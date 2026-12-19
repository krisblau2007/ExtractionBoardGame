/**
 * The flow of a run: starting it, the actions the player can take, the turn order, the end of a round, and
 * moving between floors. The rules for each part are in the files beside this one.
 */

import { tileAt } from './board';
import { defend, pickModifier } from './combat';
import { CARDS, DEFAULT_DUNGEON, DUNGEONS, ENEMIES, FLOOR_FILES, FREE_MOVE, HERO, MODIFIERS, ROOMS, RULES, type Floor } from './data';
import { endUnitTurn } from './effects';
import { drawEnemyActions, enemiesAct, enemyStats } from './enemies';
import { floorSeed, generateFloor } from './generate';
import { heroAttack, heroMove, reveal, stopMoving } from './hero';
import { fromOffset, key } from './hex';
import { addContainer, clearEmpty, moveItem, openLoot, quickMove, removeContainer, rerollLoot, sleeveCard, takeAll, unsleeveCard } from './inventory';
import { noBoost, useItem } from './items';
import { longRest, restLose, shortRest, shortRestConfirm, shortRestRedraw } from './rests';
import { buyCard, buyHealing, buyItem, lookAt, newReward, openChest, useShrine } from './rewards';
import { shuffle } from './rng';
import { fail, need, say } from './shared';
import { deck as deckOf, gearBonus, newProfile, packForRun, type Profile } from './stash';
import type { Action, GameState, TileKind, Turn } from './types';

// ---- Starting a run and entering floors -------------------------------------

/**
 * `kit` is what the hero carries, from `packForRun`. The cards in its deckbox become the starting hand. `dungeon` is
 * an id in dungeons.json.
 */
export function newRun(seed: number, kit: Profile = packForRun(newProfile()), dungeon = DEFAULT_DUNGEON): GameState {
  if (!DUNGEONS[dungeon]) throw new Error(`There is no dungeon "${dungeon}".`);
  const inv: Profile = { ...structuredClone(kit), run: true, grids: {} };
  const hp = HERO.hp + gearBonus(inv, 'maxHp');
  const s: GameState = {
    seed, rng: seed | 0, round: 1, dungeon, floor: 0, floorName: '', floorSeed: null, floorRooms: [], prep: false, phase: 'choose',
    tiles: {}, hidden: [], enemies: [],
    hero: { id: 'hero', type: 'hero', at: { q: 0, r: 0 }, hp, maxHp: hp, effects: [] },
    xp: 0, objects: {}, inv, containers: {}, menderSales: 0,
    hand: [], discard: [], lost: [], active: null, played: null,
    usedAttack: false, usedMove: false, activeLost: false, moving: null,
    heroMods: { draw: [], discard: [], reshuffle: false },
    enemyMods: { draw: [], discard: [], reshuffle: false },
    picking: null,
    shortRest: null,
    enemyDecks: {}, enemyActions: {},
    acting: null, queue: [], underway: null, then: null, incoming: null, log: [], events: [],
    itemUse: {}, boost: noBoost(),
  };
  addToHand(s, ...deckOf(inv));
  s.heroMods.draw = shuffle(s, MODIFIERS);
  s.enemyMods.draw = shuffle(s, MODIFIERS);
  enterFloor(s, 0);
  return s;
}

/** The map of a dungeon's floor: its fixed floor file, or one generated from the run's seed. */
function floorMap(s: GameState, index: number): Floor {
  const plan = DUNGEONS[s.dungeon].floors[index];
  if (plan.layout) {
    s.floorSeed = null;
    s.floorRooms = [];
    return FLOOR_FILES[plan.layout];
  }
  s.floorSeed = floorSeed(s.seed, index);
  const made = generateFloor(plan, ROOMS, Object.values(ENEMIES), s.floorSeed);
  s.floorRooms = made.rooms;
  return made.floor;
}

/** Replaces the map and its enemies. Health, cards and coins carry over. */
function enterFloor(s: GameState, index: number) {
  const floor = floorMap(s, index);
  s.floor = index;
  s.floorName = DUNGEONS[s.dungeon].floors[index].name || floor.name;
  s.prep = !!floor.prepRoom;
  s.objects = {};
  for (const id of Object.keys(s.containers)) removeContainer(s, id);
  s.tiles = {};
  s.enemies = [];
  s.hidden = [];
  floor.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const what = floor.legend[ch];
    if (!what) throw new Error(`Unknown map symbol "${ch}" at row ${r}, column ${c} of ${floor.name}`);
    if (what === 'wall') return;
    const at = fromOffset(c, r);
    const kinds: string[] = ['obstacle', 'difficult', 'trap', 'hazard', 'door', 'stairs', 'extraction'];
    s.tiles[key(at)] = { kind: (kinds.includes(what) ? what : 'floor') as TileKind, revealed: false };
    if (what === 'door') s.tiles[key(at)].open = false;
    if (what === 'start') s.hero.at = at;
    if (what === 'reward' || what === 'mender') {
      s.tiles[key(at)].kind = 'object';
      s.objects[key(at)] = what === 'mender' ? { kind: 'mender' } : newReward(s);
    }
    if (what === 'chest') addContainer(s, 'chest', 'Supply chest', key(at), 'chest');
    const type = ENEMIES[what];
    if (type) s.hidden.push({ id: `${index}-${what}-${s.hidden.length + 1}`, type: what, at, hp: type.hp, maxHp: type.hp, effects: [] });
  }));
  reveal(s, s.hero.at);
  say(s, `You enter floor ${index + 1}: ${s.floorName}.`);
  if (s.prep) say(s, 'You are safe in the prep room.');
}

// ---- Actions ----------------------------------------------------------------

/** Applies one player action and returns the new state. Throws if the action is not allowed. */
export function apply(prev: GameState, action: Action): GameState {
  const s = structuredClone(prev);
  s.events = [];
  switch (action.type) {
    case 'playCard': playCard(s, action.card); break;
    case 'shortRest': shortRest(s); break;
    case 'shortRestRedraw': shortRestRedraw(s); break;
    case 'shortRestConfirm': shortRestConfirm(s); break;
    case 'longRest': longRest(s); break;
    case 'restLose': restLose(s, action.card); break;
    case 'attack': heroAttack(s, action.basic, action.target); break;
    case 'move': heroMove(s, action.basic, action.to); break;
    case 'stopMoving': stopMoving(s); break;
    case 'openLoot': openLoot(s, action.container); break;
    case 'defend': defend(s, action.lose); break;
    case 'pickModifier': pickModifier(s, action.index); break;
    case 'endTurn': endTurn(s); break;
    case 'openChest': openChest(s); break;
    case 'buyItem': buyItem(s, action.index); break;
    case 'moveItem': moveItem(s, action.uid, action.to); break;
    case 'quickMove': quickMove(s, action.uid, action.container); break;
    case 'takeAll': takeAll(s, action.container); break;
    case 'rerollLoot': rerollLoot(s, action.container); break;
    case 'closeLoot': clearEmpty(s); break;
    case 'lookAt': lookAt(s, action.at); break;
    case 'sleeveCard': sleeveCard(s, action.sleeve, action.card); break;
    case 'unsleeveCard': unsleeveCard(s, action.card); break;
    case 'useItem': useItem(s, action.uid, action.ability, action.picks ?? []); break;
    case 'useShrine': useShrine(s, action.recover); break;
    case 'buyHealing': buyHealing(s); break;
    case 'buyCard': buyCard(s, action.card); break;
    case 'descend': descend(s); break;
    case 'extract': extract(s); break;
  }
  return s;
}

/**
 * How an action affects undo, given the state before and after it:
 * - 'step': it can be undone, back to `prev`.
 * - 'keep': it adds no step of its own, but an earlier step undone also undoes it (moving gear, sleeves).
 * - 'lock': it cannot be undone, nor can anything before it. It drew a random number, revealed something hidden,
 *   spent money at a prep room object, or ended the hero's turn.
 */
export type UndoKind = 'step' | 'keep' | 'lock';
const KEEPS: Action['type'][] = ['moveItem', 'quickMove', 'takeAll', 'closeLoot', 'sleeveCard', 'unsleeveCard'];
const STEPS: Action['type'][] = ['move', 'stopMoving', 'useItem', 'attack'];
export function undoKind(prev: GameState, action: Action, next: GameState): UndoKind {
  // Modifier decks are shuffled ahead, so a draw need not move the random number generator.
  if (next.rng !== prev.rng || next.events.some((e) => e.t === 'draw')) return 'lock';
  if (next.phase !== prev.phase || next.floor !== prev.floor || next.round !== prev.round) return 'lock';
  // Revealing a room, or leaving the prep room by its one-way door.
  if (next.events.some((e) => e.t === 'reveal') || (prev.prep && !next.prep)) return 'lock';
  if (KEEPS.includes(action.type)) return 'keep';
  // An attack only gets here when nothing was drawn: a heal or shield used without attacking.
  return STEPS.includes(action.type) && (next.phase === 'act' || next.phase === 'choose') ? 'step' : 'lock';
}

// ---- Turns and rounds -------------------------------------------------------

/** Who acts when this round, fastest first. */
export function turnOrder(s: GameState): Turn[] {
  const resting = s.then === 'finishRest' || s.phase === 'rest';
  // While slower enemies act, the played card is already on top of the discards or lost cards.
  const played = s.active ?? s.played;
  const card = played ? CARDS[played] : null;
  const order: Turn[] = [{
    who: 'hero',
    initiative: card?.initiative ?? (resting ? HERO.longRestInitiative : null),
    action: card?.name ?? (resting ? 'Long rest' : undefined),
  }];
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemies.some((e) => e.type === type.id)) continue;
    const a = type.actions[s.enemyActions[type.id]];
    order.push(a
      ? { who: type.id, initiative: a.initiative, action: a.name, ...enemyStats(type, a) }
      : { who: type.id, initiative: null });
  }
  // The sort is stable and the hero is first, so the hero wins ties.
  return order.sort((a, b) => (a.initiative ?? 0) - (b.initiative ?? 0));
}

function playCard(s: GameState, id: string) {
  need(s.phase === 'choose', 'You have already played a card this turn.');
  need(id === FREE_MOVE ? s.prep : s.hand.includes(id), 'That card is not in your hand.');
  s.hand = s.hand.filter((c) => c !== id);
  s.active = id;
  say(s, `Round ${s.round}: you play ${CARDS[id].name} (${CARDS[id].initiative}).`);
  drawEnemyActions(s);
  s.events.push({ t: 'order', order: turnOrder(s) });
  // On a tie the player goes first.
  enemiesAct(s, (i) => i < CARDS[id].initiative, 'heroTurn');
}

/** Puts the played card away and returns it. */
function finishCard(s: GameState): string {
  clearEmpty(s);
  const id = s.active!;
  if (id !== FREE_MOVE) (s.activeLost ? s.lost : s.discard).push(id);
  s.active = null;
  s.played = id;
  s.activeLost = false;
  s.usedAttack = s.usedMove = false;
  s.moving = null;
  s.boost = noBoost();
  endUnitTurn(s, s.hero);
  return id;
}

function endTurn(s: GameState) {
  need(s.phase === 'act', 'Play a card first.');
  const id = finishCard(s);
  enemiesAct(s, (i) => i >= CARDS[id].initiative, 'endRound');
}

/** Leaves for the next floor at once, so slower enemies do not act. */
function descend(s: GameState) {
  need(canDescend(s), 'You are not on the stairs.');
  finishCard(s);
  enterFloor(s, s.floor + 1);
  endRound(s);
}

function extract(s: GameState) {
  need(canExtract(s), 'You are not on the extraction point.');
  s.phase = 'extracted';
  say(s, 'You extract.');
}

export function endRound(s: GameState) {
  for (const side of ['hero', 'enemy'] as const) {
    const deck = side === 'hero' ? s.heroMods : s.enemyMods;
    if (!deck.reshuffle) continue;
    deck.draw = shuffle(s, [...deck.draw, ...deck.discard]);
    deck.discard = [];
    deck.reshuffle = false;
    s.events.push({ t: 'shuffle', side, deck: structuredClone(deck) });
    say(s, `${side === 'hero' ? 'Your' : 'The enemy'} modifier deck is shuffled, since a x2 or x0 was drawn.`);
  }
  s.enemyActions = {};
  s.acting = null;
  s.played = null;
  s.round++;
  s.phase = 'choose';
  // In a prep room the free move is always playable.
  if (!s.prep && !s.hand.length && s.discard.length < 2) fail(s, 'You ran out of cards.');
}

// ---- The hand ---------------------------------------------------------------

export function recover(s: GameState) {
  addToHand(s, ...s.discard);
  s.discard = [];
}

/** The hand is kept in initiative order, fastest on the left. */
export function addToHand(s: GameState, ...cards: string[]) {
  s.hand.push(...cards);
  s.hand.sort((a, b) => CARDS[a].initiative - CARDS[b].initiative || CARDS[a].name.localeCompare(CARDS[b].name));
}

export function recoverLost(s: GameState, card: string) {
  s.lost = s.lost.filter((c) => c !== card);
  addToHand(s, card);
  say(s, `You recover ${CARDS[card].name}.`);
}

// ---- Floors, prep rooms and the end of a run --------------------------------

export const canDescend = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'stairs';

export const canExtract = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'extraction';

/** The prep room vanishes behind the hero, so nothing can go back into it. */
export function leavePrepRoom(s: GameState) {
  s.prep = false;
  s.objects = {};
  for (const c of Object.values(s.containers)) if (c.kind === 'rewardChest') removeContainer(s, c.id);
  for (const [k, t] of Object.entries(s.tiles)) if (t.revealed && k !== key(s.hero.at)) delete s.tiles[k];
  say(s, 'The prep room closes behind you.');
}

/** Experience kept if the run ended now. */
export const keptXp = (s: GameState) => (s.phase === 'failed' ? Math.floor(s.xp * RULES.failedRunXpShare) : s.xp);
