import { enemyPath, enemyReach, heroReach, heroTargets, hexesInRange, inReach, tileAt } from './board';
import { CARDS, ENEMIES, FLOORS, FREE_MOVE, HERO, MODIFIERS, REWARDS, RULES } from './data';
import { distance, fromOffset, key, neighbors, parseKey, same, type Hex } from './hex';
import { priceOf, rollPool, type Drop } from './loot';
import { pick, shuffle } from './rng';
import {
  carryGrids, countIn, countOf, create, deck as deckOf, DEBUG, displaced, findSpace, findSpaceIn, gearBonus, GEAR, gridOf, inGrid, inSlot,
  applySleeve, beltGrid, usesLeft, move as moveThing, newProfile, removeSleeve, SLOTS, packForRun, stow, thing, whyNot as stashWhyNot, whyNotSleeve, type Ability, type Slot, type Thing, type Bonus, type Profile, type Where,
} from './stash';
import type { Action, AttackHalf, Boost, Draw, Edge, EffectKind, EnemyAction, EnemyStep, EnemyType, GameState, LootContainer, Modifier, ModifierDeck, MoveHalf, ObjectKind, PrepObject, TileKind, Turn, Unit } from './types';

/** `kit` is what the hero carries, from `packForRun`. The cards in its deckbox become the starting hand. */
export function newRun(seed: number, kit: Profile = packForRun(newProfile())): GameState {
  const inv: Profile = { ...structuredClone(kit), run: true, grids: {} };
  const hp = HERO.hp + gearBonus(inv, 'maxHp');
  const s: GameState = {
    seed, rng: seed | 0, round: 1, floor: 0, prep: false, phase: 'choose',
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

/** Replaces the map and its enemies. Health, cards and coins carry over. */
function enterFloor(s: GameState, index: number) {
  const floor = FLOORS[index];
  s.floor = index;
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
    const kinds: string[] = ['obstacle', 'difficult', 'trap', 'door', 'stairs', 'extraction'];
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
  say(s, `You enter floor ${index + 1}: ${floor.name}.`);
  if (s.prep) say(s, 'You are safe in the prep room.');
}

function newReward(s: GameState): PrepObject {
  const kind = REWARDS.kinds[pick(s, REWARDS.kinds.length)];
  if (kind !== 'shop') return { kind };
  return { kind, stock: rollPool(s, REWARDS.shop.lootPool, true).filter((d) => d.gear !== 'coins').map((drop) => ({ drop, sold: false })) };
}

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

// ---- What the player may do -------------------------------------------------

export const canRest = (s: GameState) => s.phase === 'choose' && s.discard.length >= 2;

/** Whether losing these cards negates an attack. */
export const negates = (s: GameState, lose: string[]) =>
  (lose.length === 1 && s.hand.includes(lose[0])) ||
  (lose.length === 2 && lose[0] !== lose[1] && lose.every((c) => s.discard.includes(c)));

export const canNegate = (s: GameState) => s.hand.length >= 1 || s.discard.length >= 2;

export const canDescend = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'stairs';

export const canExtract = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'extraction';

/** The attack about to be made, with bonuses from gear and boosts from items used this turn. */
export function attackHalf(s: GameState, basic: boolean): AttackHalf {
  const half = boosted(basic ? { amount: HERO.basicAttack, range: 1 } : CARDS[s.active!].attack!, itemBonus(s, 'attack'));
  const b = s.boost ?? noBoost();
  const melee = half.range <= 1;
  return { ...half, amount: half.amount + (melee ? b.meleeAttack : 0), range: half.range + (melee ? 0 : b.range), all: half.all || (melee && b.allAdjacent) };
}

export const moveHalf = (s: GameState, basic: boolean): MoveHalf =>
  boosted(basic ? { amount: HERO.basicMove } : CARDS[s.active!].move, itemBonus(s, 'move'));

export const boosted = <T extends { amount: number }>(half: T, bonus: number): T => ({ ...half, amount: half.amount + bonus });

/**
 * Total bonus from equipped gear, plus attack and move boosts from items used this turn. Takes anything
 * with an inventory, so the stash can show boosted cards too.
 */
export const itemBonus = (s: { inv?: Profile; boost?: Boost }, stat: Bonus) =>
  (s.inv ? gearBonus(s.inv, stat) : 0) + (stat === 'attack' ? s.boost?.attack ?? 0 : stat === 'move' ? s.boost?.move ?? 0 : 0);

export const noBoost = (): Boost => ({ attack: 0, meleeAttack: 0, range: 0, allAdjacent: false, move: 0 });

/** Coins in the backpack and pockets. Coins in a loot container are not the hero's yet. */
export const coins = (s: GameState) => countIn(s.inv, carryGrids(s.inv), 'coins');

export const longRestHeal = (s: GameState) => HERO.longRestHeal + itemBonus(s, 'restHeal');

/** Whether the hero is next to this prep room object, on their own turn. */
export const canUse = (s: GameState, k: string) =>
  !!s.objects[k] && (s.phase === 'choose' || s.phase === 'act') && distance(parseKey(k), s.hero.at) === 1;

export const menderPrice = (s: GameState, what: 'heal' | 'card') =>
  (what === 'heal' ? REWARDS.mender.healPrice : REWARDS.mender.cardPrice) + s.menderSales * REWARDS.mender.priceStep;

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

const enemyStats = (type: EnemyType, a: EnemyAction) => ({
  move: Math.max(0, type.move + a.move),
  attack: a.attack === null ? null : type.attack + a.attack,
  range: Math.max(1, type.range + (a.range ?? 0)),
});

export interface Threat {
  /** False before the player commits to a card, when the enemy's action for the round is still hidden. */
  revealed: boolean;
  move: number;
  attack: number | null;
  range: number;
  /** Hexes it could stop on. */
  reach: string[];
  /** Hexes it could attack without moving. For melee enemies these are in `far` instead, in the lighter shade. */
  near: string[];
  /** More hexes it could attack after moving. */
  far: string[];
}

/** Where an enemy could go and what it could hit this round, from its drawn action, or its base stats before. */
export function enemyThreat(s: GameState, e: Unit): Threat {
  const type = ENEMIES[e.type];
  const drawn = type.actions[s.enemyActions[e.type]];
  const stats = drawn ? enemyStats(type, drawn) : { move: type.move, attack: type.attack, range: type.range };
  // Each attack step reaches from every hex the enemy could be on by then: only where it stands, before it moves.
  let at = [e.at];
  let reach: Hex[] = [];
  const near = new Set<string>(), far = new Set<string>();
  for (const step of drawn ? stepsOf(drawn) : stepsOf({} as EnemyAction)) {
    if (step === 'move') {
      reach = enemyReach(s, e, stats.move);
      at = [...at, ...reach.filter((h) => !at.some((a) => same(a, h)))];
    } else if (stats.attack !== null) {
      for (const from of at) for (const k of hexesInRange(s, from, stats.range)) (same(from, e.at) ? near : far).add(k);
    }
  }
  // A melee enemy's neighbors are plain to see, so they take the lighter shade with the rest.
  if (stats.range === 1) {
    for (const k of near) far.add(k);
    near.clear();
  }
  return { revealed: !!drawn, ...stats, reach: reach.map(key), near: [...near], far: [...far].filter((k) => !near.has(k)) };
}

/** Experience kept if the run ended now. */
export const keptXp = (s: GameState) => (s.phase === 'failed' ? Math.floor(s.xp * RULES.failedRunXpShare) : s.xp);

// ---- Choosing a card or resting ---------------------------------------------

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

/** Starts a short rest: draws a random discarded card to lose, shown to the player before it is lost. */
function shortRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  const card = s.discard[pick(s, s.discard.length)];
  s.shortRest = { card, redraws: 0 };
  s.phase = 'shortRest';
  say(s, `Short rest: ${CARDS[card].name} is drawn to be lost.`);
}

/** Health the next short rest redraw costs: 1, then 2, then 3, and so on. */
export const redrawCost = (s: GameState) => (s.shortRest?.redraws ?? 0) + 1;

/** Why the player cannot redraw now, or null. A redraw may not kill the hero. */
export function whyNotRedraw(s: GameState): string | null {
  if (s.phase !== 'shortRest' || !s.shortRest) return 'You are not taking a short rest.';
  if (redrawCost(s) >= s.hero.hp) return `A redraw costs ${redrawCost(s)} health, which would kill you.`;
  return null;
}

/** Pays health to draw a different discarded card to lose. The card shown is never drawn again straight away. */
function shortRestRedraw(s: GameState) {
  const why = whyNotRedraw(s);
  need(!why, why ?? '');
  const rest = s.shortRest!;
  const cost = redrawCost(s);
  hurtHero(s, cost);
  const others = s.discard.filter((c) => c !== rest.card);
  rest.card = others[pick(s, others.length)];
  rest.redraws++;
  say(s, `You pay ${cost} health to redraw: ${CARDS[rest.card].name} is drawn to be lost.`);
}

/** Loses the card drawn and recovers the other discards. A short rest does not use the turn. */
function shortRestConfirm(s: GameState) {
  need(s.phase === 'shortRest' && !!s.shortRest, 'You are not taking a short rest.');
  const { card } = s.shortRest!;
  s.discard = s.discard.filter((c) => c !== card);
  s.lost.push(card);
  recover(s);
  s.shortRest = null;
  s.phase = 'choose';
  say(s, `Short rest: ${CARDS[card].name} is lost.`);
}

/** Commits to a long rest. Everything it does happens on the rest turn, at its initiative, after the enemies act. */
function longRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  say(s, `Round ${s.round}: you take a long rest.`);
  drawEnemyActions(s);
  s.then = 'finishRest';
  s.events.push({ t: 'order', order: turnOrder(s) });
  enemiesAct(s, () => true, 'finishRest');
}

function recover(s: GameState) {
  addToHand(s, ...s.discard);
  s.discard = [];
}

/** The hand is kept in initiative order, fastest on the left. */
function addToHand(s: GameState, ...cards: string[]) {
  s.hand.push(...cards);
  s.hand.sort((a, b) => CARDS[a].initiative - CARDS[b].initiative || CARDS[a].name.localeCompare(CARDS[b].name));
}

// ---- The player's turn ------------------------------------------------------

function heroAttack(s: GameState, basic: boolean, target: string | null) {
  need(s.phase === 'act' && !s.usedAttack, 'You have already attacked this turn.');
  need(CARDS[s.active!].attack, 'This card has no attack.');
  const half = attackHalf(s, basic);
  const inRange = heroTargets(s, half.range);
  const chosen = inRange.find((e) => e.id === target);
  if (target === null) need(half.shield || half.heal, 'Choose an enemy to attack.');
  else need(chosen, 'That enemy is out of reach.');
  s.usedAttack = true;
  s.moving = null;
  s.boost = { ...noBoost(), move: s.boost.move };
  useHalf(s, half);
  if (!chosen) return;
  heroStrikes(s, (half.all ? inRange : [chosen]).map((e) => e.id), half);
}

/** Whether the hero's attack on this enemy has advantage or disadvantage. */
export const heroEdge = (s: GameState, half: AttackHalf, target: Unit) => attackEdge(s.hero.at, target.at, half.range, half.advantage);

/** Attacks each target in turn. Stops in the 'pick' phase when the player must choose a modifier. */
function heroStrikes(s: GameState, targets: string[], half: AttackHalf) {
  while (targets.length) {
    const id = targets.shift()!;
    const e = s.enemies.find((u) => u.id === id)!;
    s.events.push({ t: 'attack', id: 'hero', target: id });
    const draw = drawModifiers(s, 'hero', 'hero', id, half.amount, heroEdge(s, half, e));
    if (draw.kept === null) {
      s.picking = { draw, rest: targets, half };
      s.phase = 'pick';
      return;
    }
    heroHits(s, draw);
  }
}

function heroHits(s: GameState, draw: Draw) {
  const e = s.enemies.find((u) => u.id === draw.target)!;
  const mod = draw.drawn[draw.kept!];
  const amount = damageTo(e, modified(draw.base, mod), mod);
  say(s, `You hit ${ENEMIES[e.type].name} for ${amount} (${drawText(draw)}).`);
  e.hp -= amount;
  s.events.push({ t: 'hit', id: e.id, amount, mod });
  if (e.hp <= 0) enemyDies(s, e, true);
}

/** Removes a dead enemy, leaving its loot. Experience is only for the hero's kills. */
function enemyDies(s: GameState, e: Unit, byHero: boolean) {
  s.events.push({ t: 'die', id: e.id });
  say(s, `${ENEMIES[e.type].name} is destroyed.`);
  if (byHero) s.xp += RULES.xpPerKill;
  const type = ENEMIES[e.type];
  if (type.loot) addContainer(s, 'sack', `${type.name} loot sack`, dropSpot(s, e.at), type.loot);
  s.enemies = s.enemies.filter((u) => u !== e);
}

/**
 * The player chooses the modifier for their own attack with advantage, and for an enemy's attack on them with
 * disadvantage. They may take either card, since a different one may sometimes suit them better.
 */
function pickModifier(s: GameState, index: number) {
  need(s.phase === 'pick' && s.picking, 'There is no modifier to choose.');
  const { draw, rest, half } = s.picking;
  need(Number.isInteger(index) && index >= 0 && index < draw.drawn.length, 'Choose one of the drawn modifiers.');
  s.picking = null;
  draw.kept = index;
  s.events.push({ t: 'draw', draw: structuredClone(draw), deck: structuredClone(draw.side === 'hero' ? s.heroMods : s.enemyMods) });
  if (draw.side === 'enemy') {
    // As after defending: the rest of the queue, and what follows it, set the phase from here.
    s.phase = 'choose';
    if (enemyHits(s, s.enemies.find((u) => u.id === draw.attacker)!, draw)) runQueue(s);
    return;
  }
  s.phase = 'act';
  heroHits(s, draw);
  heroStrikes(s, rest, half!);
}

function heroMove(s: GameState, basic: boolean, to: Hex) {
  need(s.phase === 'act', 'You cannot move now.');
  const fresh = !s.moving;
  if (fresh) need(!s.usedMove, 'You have already moved this turn.');
  const half = fresh ? moveHalf(s, basic) : null;
  const budget = s.moving ?? { left: half!.amount, jump: !!half!.jump };
  if (fresh) s.boost.move = 0;
  const stay = same(to, s.hero.at);
  const route = heroReach(s, budget.left, budget.jump).get(key(to));
  need(stay ? fresh && (half!.heal || half!.shield) : route, 'You cannot move there.');
  s.usedMove = true;
  s.moving = { ...budget };
  if (half) useHalf(s, half);
  if (!route) return;

  s.moving.left -= route.cost;
  s.events.push({ t: 'move', id: 'hero', path: route.path });
  route.path.forEach((h, i) => {
    if (!alive(s)) return;
    s.hero.at = h;
    if (!budget.jump || i === route.path.length - 1) enterHex(s, h);
  });
  if (s.moving.left <= 0) s.moving = null;
}

function stopMoving(s: GameState) {
  need(s.phase === 'act' && s.moving, 'You are not partway through a move.');
  s.moving = null;
  say(s, 'You end your movement early.');
}

function enterHex(s: GameState, h: Hex) {
  const t = s.tiles[key(h)];
  if (t.kind === 'door' && !t.open) {
    t.open = true;
    if (s.prep) leavePrepRoom(s);
    say(s, 'You open the door.');
    for (const n of neighbors(h)) reveal(s, n);
    s.events.push({ t: 'reveal' });
  }
  if (t.kind === 'trap') {
    t.kind = 'floor';
    say(s, `A trap deals ${RULES.trapDamage} damage.`);
    hurtHero(s, RULES.trapDamage);
  }
}

/**
 * The name of the prep room reward still waiting, if moving the hero to `to` would step on the door and
 * forfeit it without having opened it.
 */
export function rewardLeftBehind(s: GameState, basic: boolean, to: Hex): ObjectKind | null {
  if (!s.prep || s.phase !== 'act') return null;
  const budget = s.moving ?? { left: moveHalf(s, basic).amount, jump: !!moveHalf(s, basic).jump };
  const route = heroReach(s, budget.left, budget.jump).get(key(to));
  if (!route) return null;
  const steps = budget.jump ? [to] : route.path;
  if (!steps.some((h) => s.tiles[key(h)]?.kind === 'door')) return null;
  const reward = Object.values(s.objects).find((o) => o.kind !== 'mender');
  if (!reward) return null;
  const taken = reward.used || reward.seen;
  return taken ? null : reward.kind;
}

/** The prep room vanishes behind the hero, so nothing can go back into it. */
function leavePrepRoom(s: GameState) {
  s.prep = false;
  s.objects = {};
  for (const c of Object.values(s.containers)) if (c.kind === 'rewardChest') removeContainer(s, c.id);
  for (const [k, t] of Object.entries(s.tiles)) if (t.revealed && k !== key(s.hero.at)) delete s.tiles[k];
  say(s, 'The prep room closes behind you.');
}

function useHalf(s: GameState, half: AttackHalf | MoveHalf) {
  if (half.lost) s.activeLost = true;
  if (half.shield) {
    addEffect(s, s.hero, 'shield', half.shield, true);
    say(s, `You gain Shield ${half.shield}.`);
  }
  if (half.exposed) {
    addEffect(s, s.hero, 'exposed', half.exposed, true);
    say(s, `You gain Exposed ${half.exposed}.`);
  }
  if (half.heal) heal(s, half.heal);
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

function endRound(s: GameState) {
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

// ---- Prep rooms -------------------------------------------------------------

/** The object of this kind beside the hero. */
function objectHere(s: GameState, kind: ObjectKind): PrepObject {
  const k = Object.keys(s.objects).find((o) => s.objects[o].kind === kind && canUse(s, o));
  need(k, 'Move next to it first.');
  need(!s.objects[k].used, 'You have already used this.');
  return s.objects[k];
}

/** Rolls the chest's loot into a container, which the player then looks through. */
function openChest(s: GameState) {
  const k = Object.keys(s.objects).find((o) => s.objects[o].kind === 'rewardChest' && canUse(s, o));
  const chest = objectHere(s, 'rewardChest');
  chest.used = true;
  chest.container = addContainer(s, 'rewardChest', `Floor ${s.floor + 1} reward chest`, k!, REWARDS.rewardChest.lootPool, true)?.id;
  say(s, 'You open the chest.');
}

/** Takes coins from the hero's stacks, smallest first. */
function pay(s: GameState, price: number) {
  need(coins(s) >= price, 'You cannot afford that.');
  const stacks = s.inv.things.filter((t) => t.gear === 'coins' && carryGrids(s.inv).includes(gridOf(t.at) ?? '')).sort((a, b) => countOf(a) - countOf(b));
  for (const t of stacks) {
    const n = Math.min(price, countOf(t));
    t.count = countOf(t) - n;
    price -= n;
  }
  s.inv.things = s.inv.things.filter((t) => t.gear !== 'coins' || countOf(t) > 0);
}

/** What is bought goes in the backpack, or the pockets. */
function buyItem(s: GameState, index: number) {
  const offer = objectHere(s, 'shop').stock![index];
  need(offer && !offer.sold, 'That is not for sale.');
  pay(s, priceOf(offer.drop));
  const at = findSpaceIn(s.inv, offer.drop.gear, carryGrids(s.inv));
  need(at, 'There is no room in your backpack or pockets.');
  create(s.inv, offer.drop.gear, at, offer.drop.card ? { card: offer.drop.card } : {});
  offer.sold = true;
  say(s, `You buy ${offer.drop.card ? CARDS[offer.drop.card].name : GEAR[offer.drop.gear].name}.`);
}

// ---- Loot and the inventory -------------------------------------------------

export const lootGrid = (id: string) => `loot:${id}`;
const containerOfGrid = (grid: string | null) => (grid?.startsWith('loot:') ? grid.slice(5) : null);

/**
 * Rolls a pool into a new container at hex `at`. A sack or chest with nothing in it is not made. `keep`
 * makes it even when empty, as for a chest, which stays on the map either way.
 */
function addContainer(s: GameState, kind: LootContainer['kind'], name: string, at: string, pool: string, keep = false): LootContainer | null {
  const c: LootContainer = { id: `loot-${s.inv.next++}`, name, kind, at, pool };
  s.containers[c.id] = c;
  s.inv.grids = { ...s.inv.grids, [lootGrid(c.id)]: RULES.lootGrids[kind] };
  fill(s, c, rollPool(s, pool));
  if (!keep && !inGrid(s.inv, lootGrid(c.id)).length) {
    removeContainer(s, c.id);
    return null;
  }
  return c;
}

function fill(s: GameState, c: LootContainer, drops: Drop[]) {
  for (const d of drops) {
    const at = findSpace(s.inv, d.gear, lootGrid(c.id));
    if (at) create(s.inv, d.gear, at, { ...(d.card ? { card: d.card } : {}), ...(d.count ? { count: d.count } : {}) });
  }
}

function removeContainer(s: GameState, id: string) {
  const grid = lootGrid(id);
  s.inv.things = s.inv.things.filter((t) => gridOf(t.at) !== grid);
  const { [grid]: _, ...rest } = s.inv.grids ?? {};
  s.inv.grids = rest;
  delete s.containers[id];
}

/** Where a dying enemy's sack lands: its own hex, or the nearest open hex if that one is taken or blocked. */
function dropSpot(s: GameState, from: Hex): string {
  const taken = new Set(Object.values(s.containers).map((c) => c.at));
  const open = (k: string) => {
    const t = s.tiles[k];
    return !!t?.revealed && ['floor', 'difficult', 'stairs', 'extraction'].includes(t.kind) && !taken.has(k) && !s.objects[k];
  };
  const seen = new Set([key(from)]);
  const queue = [from];
  while (queue.length) {
    const h = queue.shift()!;
    if (open(key(h))) return key(h);
    for (const n of neighbors(h)) {
      if (seen.has(key(n)) || !s.tiles[key(n)]) continue;
      seen.add(key(n));
      queue.push(n);
    }
  }
  return key(from);
}

/**
 * The hero can look in a container on their turn: standing on a sack or chest once any move is finished,
 * or beside the prep room chest at any time, without interrupting a move, like the other prep room objects.
 */
export const canOpen = (s: GameState, id: string) => (!s.moving || s.containers[id]?.kind === 'rewardChest') && inReachOf(s, id);

/** Whether the hero is at the container on their turn, finished moving or not. */
export function inReachOf(s: GameState, id: string): boolean {
  const c = s.containers[id];
  if (!c || !(s.phase === 'choose' || s.phase === 'act')) return false;
  return distance(parseKey(c.at), s.hero.at) === (c.kind === 'rewardChest' ? 1 : 0);
}

/** Containers the hero is at, so they can open them, ending their move first if needed. */
export const openable = (s: GameState) => Object.values(s.containers).filter((c) => inReachOf(s, c.id));

/** Opens a sack's or chest's window. Partway through a move, this ends the move. A reward chest does not need it. */
function openLoot(s: GameState, id: string) {
  need(inReachOf(s, id), 'You are not at that container.');
  if (s.moving && s.containers[id].kind !== 'rewardChest') stopMoving(s);
}


/** Why the hero cannot move this item there now, or null if they can. */
export function whyNotItem(s: GameState, uid: string, to: Where): string | null {
  return turnRules(s, uid, to) ?? stashWhyNot(s.inv, uid, to);
}

/** The rules for changing the inventory during a run, apart from whether the item fits. */
function turnRules(s: GameState, uid: string, to: Where): string | null {
  if (!(s.phase === 'choose' || s.phase === 'act')) return 'You can only manage your inventory on your turn.';
  const t = thing(s.inv, uid);
  if (!t) return 'That item is gone.';
  for (const grid of [gridOf(t.at), gridOf(to)]) {
    const c = containerOfGrid(grid);
    if (c && !canOpen(s, c)) return s.moving ? 'Finish your move first.' : 'You are not at that container.';
  }
  if (('slot' in t.at && t.at.slot === 'deckbox') || ('slot' in to && to.slot === 'deckbox')) return 'Deckboxes cannot be changed during a run.';
  if (s.phase === 'act') {
    const stays = 'slot' in t.at && 'slot' in to && t.at.slot === to.slot;
    if ('slot' in t.at && !stays) return 'Equipped items can only be taken off or swapped before you play a card.';
    if ('slot' in to && !stays && displaced(s.inv, uid, to.slot).length) return 'Mid-turn you can only equip into an empty slot. Swap items before you play a card.';
  }
  if ('box' in t.at && !('box' in to) && !s.hand.includes(t.card!)) return 'Only cards in your hand can be taken out of the deckbox.';
  return null;
}

function moveItem(s: GameState, uid: string, to: Where) {
  const why = whyNotItem(s, uid, to);
  need(!why, why!);
  const before = structuredClone(s.inv);
  s.inv = moveThing(s.inv, uid, to);
  afterInventory(s, before);
}

/** Ctrl+click: out of a container into the backpack or pockets; otherwise into the open container, or off the body. */
function quickMove(s: GameState, uid: string, container: string | null) {
  const t = thing(s.inv, uid);
  need(t, 'That item is gone.');
  const fromLoot = containerOfGrid(gridOf(t.at));
  let grids: string[];
  if (fromLoot) grids = carryGrids(s.inv);
  else if (container && s.containers[container]) grids = [lootGrid(container)];
  else if ('slot' in t.at || 'box' in t.at) grids = carryGrids(s.inv);
  else throw new Error('Open a container to move items into it.');
  const why = turnRules(s, uid, { grid: grids[0], x: 0, y: 0, turned: false });
  need(!why, why!);
  const before = structuredClone(s.inv);
  s.inv = stow(s.inv, uid, grids);
  afterInventory(s, before);
}

/** Moves everything that fits into the backpack, then the pockets. Coins first, then the largest items. */
function takeAll(s: GameState, id: string) {
  need(canOpen(s, id), s.moving ? 'Finish your move first.' : 'You are not at that container.');
  const before = structuredClone(s.inv);
  const size = (uid: string) => { const t = thing(s.inv, uid)!; return t.gear === 'coins' ? Infinity : GEAR[t.gear].w * GEAR[t.gear].h; };
  const uids = inGrid(s.inv, lootGrid(id)).map((t) => t.uid).sort((a, b) => size(b) - size(a));
  need(uids.length, 'It is empty.');
  for (const uid of uids) {
    try { s.inv = stow(s.inv, uid, carryGrids(s.inv)); } catch { /* Left in the container. */ }
  }
  need(JSON.stringify(s.inv.things) !== JSON.stringify(before.things), 'There is no room in your backpack or pockets.');
  afterInventory(s, before);
}

function rerollLoot(s: GameState, id: string) {
  need(DEBUG.enabled, 'Debug options are turned off.');
  need(canOpen(s, id), 'You are not at that container.');
  const c = s.containers[id];
  s.inv.things = s.inv.things.filter((t) => gridOf(t.at) !== lootGrid(id));
  fill(s, c, rollPool(s, c.pool));
}

/** Keeps the hand, health and containers in step with the inventory after the player changes it. */
// ---- Item abilities ---------------------------------------------------------

/** Items whose abilities can be used: equipped gear, and consumables on the equipped belt. */
export function readyItems(s: GameState): Thing[] {
  const worn = (Object.keys(SLOTS) as Slot[]).map((slot) => inSlot(s.inv, slot)).filter((t): t is Thing => !!t && !!GEAR[t.gear].abilities);
  const belt = inSlot(s.inv, 'belt');
  return [...worn, ...(belt ? inGrid(s.inv, beltGrid(belt)) : [])];
}

/** Whether an item's ability has been spent or lost this run. */
export const abilityState = (s: GameState, uid: string, i: number) => s.itemUse[`${uid}:${i}`] ?? null;

/** How many cards or abilities the player must choose to use this ability, and from where. */
export function picksFor(s: GameState, a: Ability): { from: 'discard' | 'lost' | 'items'; count: number } | null {
  const e = a.effect;
  if (e.recoverDiscard) return { from: 'discard', count: Math.min(e.recoverDiscard, s.discard.length) };
  if (e.recoverLost) return { from: 'lost', count: Math.min(e.recoverLost, s.lost.length) };
  if (e.refreshItem) return { from: 'items', count: 1 };
  return null;
}

/** Abilities that can be used against the attack being made on the hero now. */
export const reactions = (s: GameState) =>
  readyItems(s).flatMap((t) => (GEAR[t.gear].abilities ?? []).map((a, i) => ({ t, a, i }))).filter(({ t, a, i }) => a.when === 'attacked' && !whyNotUseItem(s, t.uid, i));

/** Why the hero cannot use this ability now, or null if they can. `picks` are checked only when given. */
export function whyNotUseItem(s: GameState, uid: string, i: number, picks?: string[]): string | null {
  const t = thing(s.inv, uid);
  if (!t) return 'That item is gone.';
  const g = GEAR[t.gear];
  if (!readyItems(s).includes(t)) return g.kind === 'consumable' ? 'Put it on your belt to use it.' : 'Equip it to use it.';
  const a = g.abilities?.[i];
  if (!a) return 'That item has no such ability.';
  const state = abilityState(s, uid, i);
  if (state === 'spent') return 'Spent. A long rest refreshes it.';
  if (state === 'lost') return 'Lost until something restores it.';
  const e = a.effect;
  if (a.when === 'attacked') {
    if (s.phase !== 'defend' || !s.incoming) return 'Only when you are attacked.';
    if (e.noCrit && s.incoming.mod !== 'x2') return 'Only against an attack with a x2 modifier.';
    if ((e.shield || e.negate) && s.incoming.damage === 0) return 'The attack already deals no damage.';
  } else if (s.phase !== 'choose' && s.phase !== 'act') return 'Only on your turn.';
  if (e.attack || e.meleeAttack || e.range || e.allAdjacent) {
    if (s.phase !== 'act') return 'Play a card first. It boosts your next attack.';
    if (s.usedAttack) return 'You have already attacked this turn.';
    if (!CARDS[s.active!].attack) return 'This card has no attack.';
    // A range boost needs a ranged attack, and the basic attack is melee.
    if (e.range && attackHalf(s, false).range <= 1) return 'Only for a ranged attack.';
  }
  if (e.move) {
    if (s.phase !== 'act') return 'Play a card first. It boosts your next move.';
    if (s.usedMove && !s.moving) return 'You have already moved this turn.';
  }
  if (e.heal && s.hero.hp >= s.hero.maxHp) return 'You are at full health.';
  if (e.clearExposed && !effectTotal(s.hero, 'exposed')) return 'You are not Exposed.';
  const need = picksFor(s, a);
  if (need) {
    const pool = need.from === 'discard' ? s.discard : need.from === 'lost' ? s.lost : Object.keys(s.itemUse);
    if (!pool.length) return need.from === 'items' ? 'No item ability is spent or lost.' : `You have no ${need.from === 'discard' ? 'discarded' : 'lost'} cards.`;
    if (picks && (picks.length !== need.count || new Set(picks).size !== picks.length || !picks.every((p) => pool.includes(p)))) {
      return need.from === 'items' ? 'Choose a spent or lost item ability.' : `Choose ${need.count} ${need.from === 'discard' ? 'discarded' : 'lost'} card${need.count > 1 ? 's' : ''}.`;
    }
  }
  return null;
}

function useItem(s: GameState, uid: string, i: number, picks: string[]) {
  const why = whyNotUseItem(s, uid, i, picks);
  need(!why, why!);
  const t = thing(s.inv, uid)!;
  const g = GEAR[t.gear];
  const a = g.abilities![i];
  const e = a.effect;
  if (a.use === 'consumed') {
    const left = usesLeft(t) - 1;
    if (left > 0) t.uses = left;
    else {
      s.inv.things = s.inv.things.filter((x) => x.uid !== uid);
    }
  } else s.itemUse[`${uid}:${i}`] = a.use;
  say(s, `You use ${g.name}: ${a.text}`);

  const b = s.boost;
  b.attack += e.attack ?? 0;
  b.meleeAttack += e.meleeAttack ?? 0;
  b.range += e.range ?? 0;
  b.allAdjacent ||= !!e.allAdjacent;
  if (e.move) {
    if (s.moving) s.moving.left += e.move;
    else b.move += e.move;
  }
  if (e.heal) heal(s, e.heal);
  if (e.clearExposed) {
    s.hero.effects = s.hero.effects.filter((x) => x.kind !== 'exposed');
    s.events.push({ t: 'effects', id: 'hero', effects: structuredClone(s.hero.effects) });
  }
  const hit = s.incoming;
  if (hit && a.when === 'attacked') {
    if (e.noCrit) hit.mod = '0';
    hit.shielded += e.shield ?? 0;
    hit.negated ||= !!e.negate;
    hit.damage = hit.negated ? 0 : Math.max(0, damageTo(s.hero, modified(hit.base, hit.mod), hit.mod) - hit.shielded);
  }
  if (e.recoverDiscard) {
    s.discard = s.discard.filter((c) => !picks.includes(c));
    addToHand(s, ...picks);
  }
  if (e.recoverLost) for (const c of picks) recoverLost(s, c);
  if (e.refreshItem) delete s.itemUse[picks[0]];
}

/** Marks a prep room object as looked at, so leaving does not warn about it. */
function lookAt(s: GameState, k: string) {
  need(canUse(s, k), 'Move next to it first.');
  s.objects[k].seen = true;
}

/** Why the hero cannot sleeve this card now, or null if they can. */
export function whyNotSleeveNow(s: GameState, sleeve: string, card: string): string | null {
  if (s.phase !== 'choose') return 'Sleeves can only be put on before you play a card.';
  for (const uid of [sleeve, card]) {
    const c = containerOfGrid(gridOf(thing(s.inv, uid)?.at ?? { box: '' }));
    if (c && !canOpen(s, c)) return 'You are not at that container.';
  }
  return whyNotSleeve(s.inv, sleeve, card);
}

function sleeveCard(s: GameState, sleeve: string, card: string) {
  const why = whyNotSleeveNow(s, sleeve, card);
  need(!why, why!);
  s.inv = applySleeve(s.inv, sleeve, card);
}

function unsleeveCard(s: GameState, card: string) {
  need(s.phase === 'choose', 'Sleeves can only be taken off before you play a card.');
  const c = containerOfGrid(gridOf(thing(s.inv, card)?.at ?? { box: '' }));
  need(!c || canOpen(s, c), 'You are not at that container.');
  s.inv = removeSleeve(s.inv, card);
}

/** An emptied sack or chest disappears once its window closes, or when the turn ends. A reward chest stays. */
function clearEmpty(s: GameState) {
  for (const c of Object.values(s.containers)) {
    if (c.kind !== 'rewardChest' && !inGrid(s.inv, lootGrid(c.id)).length) removeContainer(s, c.id);
  }
}

function afterInventory(s: GameState, before: Profile) {
  const box = inSlot(s.inv, 'deckbox')!.uid;
  const cardsIn = (p: Profile) => p.things.filter((t) => 'box' in t.at && t.at.box === box).map((t) => t.card!);
  const was = cardsIn(before), now = cardsIn(s.inv);
  for (const c of now) if (!was.includes(c)) {
    addToHand(s, c);
    say(s, `${CARDS[c].name} goes into your hand.`);
  }
  for (const c of was) if (!now.includes(c)) s.hand = s.hand.filter((h) => h !== c);
  // Health goes up and down with maximum health, so taking armor off and on again never heals.
  const max = HERO.hp + gearBonus(s.inv, 'maxHp');
  const change = max - s.hero.maxHp;
  s.hero.maxHp = max;
  s.hero.hp = Math.max(1, Math.min(max, s.hero.hp + change));
}

function useShrine(s: GameState, card: string | null) {
  const shrine = objectHere(s, 'shrine');
  need(card === null ? !s.lost.length : s.lost.includes(card), 'Choose a lost card to recover.');
  shrine.used = true;
  if (card) recoverLost(s, card);
  heal(s, REWARDS.shrine.heal);
}

function buyHealing(s: GameState) {
  objectHere(s, 'mender');
  need(s.hero.hp < s.hero.maxHp, 'You are already at full health.');
  pay(s, menderPrice(s, 'heal'));
  s.menderSales++;
  heal(s, REWARDS.mender.heal);
}

function buyCard(s: GameState, card: string) {
  objectHere(s, 'mender');
  need(s.lost.includes(card), 'That card is not lost.');
  pay(s, menderPrice(s, 'card'));
  s.menderSales++;
  recoverLost(s, card);
}

function recoverLost(s: GameState, card: string) {
  s.lost = s.lost.filter((c) => c !== card);
  addToHand(s, card);
  say(s, `You recover ${CARDS[card].name}.`);
}

// ---- Enemies ----------------------------------------------------------------

/** Every type draws, so enemies revealed mid-round already have an action. */
function drawEnemyActions(s: GameState) {
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemyDecks[type.id]?.length) s.enemyDecks[type.id] = shuffle(s, type.actions.map((_, i) => i));
    s.enemyActions[type.id] = s.enemyDecks[type.id].pop()!;
  }
}

const enemyAction = (s: GameState, e: Unit) => ENEMIES[e.type].actions[s.enemyActions[e.type]];
const stepsOf = (a: EnemyAction): EnemyStep[] => a.steps ?? ['move', 'attack'];

/** Walks an enemy along its path. Each trap on the way is sprung, and can kill it there. */
function enemyWalks(s: GameState, e: Unit, path: Hex[]) {
  let from = 0;
  path.forEach((h, i) => {
    const t = s.tiles[key(h)];
    if (e.hp <= 0 || (t.kind !== 'trap' && i < path.length - 1)) return;
    s.events.push({ t: 'move', id: e.id, path: path.slice(from, i + 1) });
    e.at = h;
    from = i + 1;
    if (t.kind !== 'trap') return;
    t.kind = 'floor';
    e.hp -= RULES.trapDamage;
    say(s, `${ENEMIES[e.type].name} springs a trap for ${RULES.trapDamage} damage.`);
    s.events.push({ t: 'hit', id: e.id, amount: RULES.trapDamage });
    if (e.hp <= 0) enemyDies(s, e, false);
  });
}

function enemiesAct(s: GameState, when: (initiative: number) => boolean, then: GameState['then']) {
  const initiative = (e: Unit) => enemyAction(s, e).initiative;
  s.queue = s.enemies.filter((e) => when(initiative(e))).sort((a, b) => initiative(a) - initiative(b)).map((e) => e.id);
  s.then = then;
  runQueue(s);
}

/** Enemies act in turn, stopping whenever the player must respond to an attack. */
function runQueue(s: GameState) {
  while (s.underway || s.queue.length) {
    if (!s.underway) {
      const id = s.queue.shift()!;
      const e = s.enemies.find((u) => u.id === id);
      if (!e) continue;
      if (s.acting !== e.type) s.events.push({ t: 'turn', who: e.type });
      s.acting = e.type;
      s.underway = { id, left: [...stepsOf(enemyAction(s, e))] };
    }
    const e = s.enemies.find((u) => u.id === s.underway!.id);
    const step = s.underway.left.shift();
    // A trap can kill an enemy partway through its action.
    if (!e || !step) {
      s.underway = null;
      if (e) endUnitTurn(s, e);
      continue;
    }
    const { move, attack, range } = enemyStats(ENEMIES[e.type], enemyAction(s, e));
    if (step === 'move') {
      enemyWalks(s, e, enemyPath(s, e, move, range, attack !== null && s.underway.left.includes('attack')));
      continue;
    }
    if (attack === null || !inReach(s, e.at, s.hero.at, range)) continue;
    s.events.push({ t: 'attack', id: e.id, target: 'hero' });
    const draw = drawModifiers(s, 'enemy', e.id, 'hero', attack, attackEdge(e.at, s.hero.at, range));
    if (draw.kept === null) {
      s.picking = { draw, rest: [], half: null };
      s.phase = 'pick';
      return;
    }
    if (!enemyHits(s, e, draw)) return;
  }
  const { then } = s;
  s.then = null;
  if (then === 'endRound') endRound(s);
  else if (then === 'heroTurn') {
    s.phase = 'act';
    s.acting = 'hero';
  } else if (then === 'finishRest') {
    restTurn(s);
  }
}

/**
 * The long rest turn: cleanse, heal and refresh spent items, then lose a discarded card. With two or more
 * discards the player chooses, after seeing how the round went. Discards spent negating attacks this round may
 * leave one, which is lost, or none, so nothing is lost or recovered.
 */
function restTurn(s: GameState) {
  s.events.push({ t: 'turn', who: 'hero' });
  cleanse(s, s.hero);
  heal(s, longRestHeal(s));
  for (const [k, use] of Object.entries(s.itemUse)) if (use === 'spent') delete s.itemUse[k];
  if (s.discard.length >= 2) {
    s.phase = 'rest';
    s.acting = 'hero';
    return;
  }
  if (s.discard.length === 1) loseOnRest(s, s.discard[0]);
  else say(s, 'You have no discarded cards to lose or recover.');
  endRest(s);
}

function restLose(s: GameState, card: string) {
  need(s.phase === 'rest', 'You are not resting.');
  need(s.discard.includes(card), 'Choose a discarded card to lose.');
  loseOnRest(s, card);
  endRest(s);
}

function loseOnRest(s: GameState, card: string) {
  s.discard = s.discard.filter((c) => c !== card);
  s.lost.push(card);
  say(s, `Long rest: ${CARDS[card].name} is lost.`);
}

function endRest(s: GameState) {
  recover(s);
  endUnitTurn(s, s.hero);
  endRound(s);
}

/** Lands an enemy's attack with the modifier kept. False when play stops: the player must respond, or is dead. */
function enemyHits(s: GameState, e: Unit, draw: Draw): boolean {
  const mod = draw.drawn[draw.kept!];
  const damage = damageTo(s.hero, modified(draw.base, mod), mod);
  s.incoming = { from: e.id, base: draw.base, mod, damage, shielded: 0, negated: false };
  // The player is asked when they could negate the attack, or have an item to use against it.
  if (damage > 0) {
    const was = s.phase;
    s.phase = 'defend';
    if (canNegate(s) || reactions(s).length) return false;
    s.phase = was;
  }
  takeHit(s);
  return alive(s);
}

function takeHit(s: GameState) {
  const { from, damage, mod } = s.incoming!;
  s.incoming = null;
  say(s, `${attackerName(s, from)} hits you for ${damage} (${modLabel(mod)}).`);
  hurtHero(s, damage, mod);
}

function defend(s: GameState, lose: string[]) {
  need(s.phase === 'defend', 'There is no attack to respond to.');
  need(!lose.length || negates(s, lose), 'Lose one card from your hand or two discarded cards.');
  // runQueue and takeHit set the phase from here; this only clears 'defend'.
  s.phase = 'choose';
  if (lose.length) {
    s.hand = s.hand.filter((c) => !lose.includes(c));
    s.discard = s.discard.filter((c) => !lose.includes(c));
    s.lost.push(...lose);
    say(s, `You lose ${lose.map((c) => CARDS[c].name).join(' and ')} to negate ${attackerName(s, s.incoming!.from)}'s attack.`);
    s.events.push({ t: 'hit', id: 'hero', amount: 0 });
    s.incoming = null;
  } else takeHit(s);
  if (!alive(s)) return;
  runQueue(s);
}

const attackerName = (s: GameState, id: string) => ENEMIES[s.enemies.find((e) => e.id === id)!.type].name;

// ---- Buffs and debuffs ------------------------------------------------------

export const effectTotal = (u: Unit, kind: EffectKind) =>
  u.effects.filter((e) => e.kind === kind).reduce((sum, e) => sum + e.amount, 0);

/** Lasts to the end of the unit's next turn. A unit's current turn does not count as its next. */
function addEffect(s: GameState, u: Unit, kind: EffectKind, amount: number, ownTurn: boolean) {
  u.effects.push({ kind, amount, turns: ownTurn ? 2 : 1 });
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}

/** Effects that hurt the unit. A cleanse removes them. */
export const DEBUFFS: EffectKind[] = ['exposed'];

/** Removes every debuff from the unit. Buffs stay. */
function cleanse(s: GameState, u: Unit) {
  const gone = [...new Set(u.effects.filter((e) => DEBUFFS.includes(e.kind)).map((e) => e.kind))];
  if (!gone.length) return;
  u.effects = u.effects.filter((e) => !DEBUFFS.includes(e.kind));
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
  say(s, `${u.id === 'hero' ? 'You are' : `${ENEMIES[u.type].name} is`} cleansed of ${gone.map((k) => k[0].toUpperCase() + k.slice(1)).join(' and ')}.`);
}

function endUnitTurn(s: GameState, u: Unit) {
  if (!u.effects.length) return;
  for (const e of u.effects) e.turns--;
  u.effects = u.effects.filter((e) => e.turns > 0);
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}

/** An attack's damage after the target's effects. */
function damageTo(target: Unit, amount: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, amount + effectTotal(target, 'exposed') - effectTotal(target, 'shield'));
}

// ---- Shared -----------------------------------------------------------------

export function modified(base: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, mod === 'x2' ? base * 2 : base + Number(mod));
}

/** How a modifier is written: a miss is the x0 card. */
export const modLabel = (m: Modifier) => (m === 'miss' ? 'x0' : m);

/** The modifier used, and with advantage or disadvantage both drawn, for the log. */
const drawText = (d: Draw) => {
  const used = modLabel(d.drawn[d.kept!]);
  return d.edge ? `${used}, ${d.edge}: drew ${d.drawn.map(modLabel).join(' and ')}` : used;
};

/** A ranged attack at an adjacent target has disadvantage. Advantage and disadvantage together cancel out. */
export function attackEdge(from: Hex, to: Hex, range: number, advantage = false): Edge | null {
  const disadvantage = range > 1 && distance(from, to) === 1;
  if (advantage === disadvantage) return null;
  return advantage ? 'advantage' : 'disadvantage';
}

/** Which of two drawn modifiers the computer uses: the better with advantage, the worse with disadvantage. Ties keep the first. */
export function autoKeep(base: number, drawn: Modifier[], edge: Edge | null): number {
  if (drawn.length < 2) return 0;
  const [a, b] = drawn.map((m) => modified(base, m));
  return (edge === 'advantage' ? b > a : b < a) ? 1 : 0;
}

/**
 * Draws one modifier, or two with advantage or disadvantage. The player chooses whenever the choice favors them:
 * their own attack with advantage, or an enemy's attack on them with disadvantage. `kept` is null until they do.
 * Otherwise the card is the one `autoKeep` picks.
 */
function drawModifiers(s: GameState, side: Draw['side'], attacker: string, target: string, base: number, edge: Edge | null): Draw {
  const deck = side === 'hero' ? s.heroMods : s.enemyMods;
  const drawn = Array.from({ length: edge ? 2 : 1 }, () => drawOne(s, deck, side));
  const playerPicks = edge === (side === 'hero' ? 'advantage' : 'disadvantage');
  const kept = playerPicks ? null : autoKeep(base, drawn, edge);
  const draw: Draw = { side, attacker, target, base, drawn, kept, edge };
  s.events.push({ t: 'draw', draw: structuredClone(draw), deck: structuredClone(deck) });
  return draw;
}

/** A x2 or x0 shuffles the deck at the end of the round. An empty deck is shuffled at once. */
function drawOne(s: GameState, deck: ModifierDeck, side: Draw['side']): Modifier {
  if (!deck.draw.length) {
    deck.draw = shuffle(s, deck.discard);
    deck.discard = [];
    s.events.push({ t: 'shuffle', side, deck: structuredClone(deck) });
  }
  const mod = deck.draw.pop()!;
  deck.discard.push(mod);
  if (mod === 'x2' || mod === 'miss') deck.reshuffle = true;
  return mod;
}

function hurtHero(s: GameState, amount: number, mod?: Modifier) {
  s.hero.hp = Math.max(0, s.hero.hp - amount);
  s.events.push({ t: 'hit', id: 'hero', amount, mod });
  if (s.hero.hp === 0) {
    s.events.push({ t: 'die', id: 'hero' });
    fail(s, 'You were killed.');
  }
}

function heal(s: GameState, amount: number) {
  const healed = Math.min(amount, s.hero.maxHp - s.hero.hp);
  if (!healed) return;
  s.hero.hp += healed;
  s.events.push({ t: 'heal', id: 'hero', amount: healed });
  say(s, `You heal ${healed}.`);
}

/** Reveals the room containing `from`, up to and including its doors. */
function reveal(s: GameState, from: Hex) {
  const queue = [from];
  while (queue.length) {
    const h = queue.pop()!;
    const t = s.tiles[key(h)];
    if (!t || t.revealed) continue;
    t.revealed = true;
    if (t.kind !== 'door') queue.push(...neighbors(h));
  }
  const seen = (u: Unit) => s.tiles[key(u.at)].revealed;
  s.enemies.push(...s.hidden.filter(seen));
  s.hidden = s.hidden.filter((u) => !seen(u));
}

function fail(s: GameState, reason: string) {
  s.phase = 'failed';
  s.failReason = reason;
  say(s, reason);
}

const alive = (s: GameState) => s.phase !== 'failed';

function say(s: GameState, line: string) {
  s.log.push(line);
  if (s.log.length > 60) s.log.shift();
}

function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

