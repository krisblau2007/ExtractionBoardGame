/**
 * The inventory during a run: coins, loot containers, moving items, and sleeves.
 */

import { CARDS, HERO, RULES } from './data';
import { addToHand } from './game';
import { stopMoving } from './hero';
import { distance, type Hex, key, neighbors, parseKey } from './hex';
import { type Drop, rollPool } from './loot';
import { need, say } from './shared';
import { applySleeve, carryGrids, countIn, create, DEBUG, displaced, findSpace, GEAR, gearBonus, gridOf, inGrid, inSlot, move as moveThing, type Profile, removeSleeve, stow, thing, type Where, whyNot as stashWhyNot, whyNotSleeve } from './stash';
import type { GameState, LootContainer } from './types';

// ---- Coins ------------------------------------------------------------------

/** Coins in the backpack and pockets. Coins in a loot container are not the hero's yet. */
export const coins = (s: GameState) => countIn(s.inv, carryGrids(s.inv), 'coins');

// ---- Loot containers --------------------------------------------------------

export const lootGrid = (id: string) => `loot:${id}`;
const containerOfGrid = (grid: string | null) => (grid?.startsWith('loot:') ? grid.slice(5) : null);

/**
 * Rolls a pool into a new container at hex `at`. A sack or chest with nothing in it is not made. `keep`
 * makes it even when empty, as for a chest, which stays on the map either way.
 */
export function addContainer(s: GameState, kind: LootContainer['kind'], name: string, at: string, pool: string, keep = false): LootContainer | null {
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

export function removeContainer(s: GameState, id: string) {
  const grid = lootGrid(id);
  s.inv.things = s.inv.things.filter((t) => gridOf(t.at) !== grid);
  const { [grid]: _, ...rest } = s.inv.grids ?? {};
  s.inv.grids = rest;
  delete s.containers[id];
}

/** Where a dying enemy's sack lands: its own hex, or the nearest open hex if that one is taken or blocked. */
export function dropSpot(s: GameState, from: Hex): string {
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
export function openLoot(s: GameState, id: string) {
  need(inReachOf(s, id), 'You are not at that container.');
  if (s.moving && s.containers[id].kind !== 'rewardChest') stopMoving(s);
}

// ---- Moving items -----------------------------------------------------------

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

export function moveItem(s: GameState, uid: string, to: Where) {
  const why = whyNotItem(s, uid, to);
  need(!why, why!);
  const before = structuredClone(s.inv);
  s.inv = moveThing(s.inv, uid, to);
  afterInventory(s, before);
}

/** Ctrl+click: out of a container into the backpack or pockets; otherwise into the open container, or off the body. */
export function quickMove(s: GameState, uid: string, container: string | null) {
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
export function takeAll(s: GameState, id: string) {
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

export function rerollLoot(s: GameState, id: string) {
  need(DEBUG.enabled, 'Debug options are turned off.');
  need(canOpen(s, id), 'You are not at that container.');
  const c = s.containers[id];
  s.inv.things = s.inv.things.filter((t) => gridOf(t.at) !== lootGrid(id));
  fill(s, c, rollPool(s, c.pool));
}


/** An emptied sack or chest disappears once its window closes, or when the turn ends. A reward chest stays. */
export function clearEmpty(s: GameState) {
  for (const c of Object.values(s.containers)) {
    if (c.kind !== 'rewardChest' && !inGrid(s.inv, lootGrid(c.id)).length) removeContainer(s, c.id);
  }
}

/** Keeps the hand, health and containers in step with the inventory after the player changes it. */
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

// ---- Sleeves ----------------------------------------------------------------

/** Why the hero cannot sleeve this card now, or null if they can. */
export function whyNotSleeveNow(s: GameState, sleeve: string, card: string): string | null {
  if (s.phase !== 'choose') return 'Sleeves can only be put on before you play a card.';
  for (const uid of [sleeve, card]) {
    const c = containerOfGrid(gridOf(thing(s.inv, uid)?.at ?? { box: '' }));
    if (c && !canOpen(s, c)) return 'You are not at that container.';
  }
  return whyNotSleeve(s.inv, sleeve, card);
}

export function sleeveCard(s: GameState, sleeve: string, card: string) {
  const why = whyNotSleeveNow(s, sleeve, card);
  need(!why, why!);
  s.inv = applySleeve(s.inv, sleeve, card);
}

export function unsleeveCard(s: GameState, card: string) {
  need(s.phase === 'choose', 'Sleeves can only be taken off before you play a card.');
  const c = containerOfGrid(gridOf(thing(s.inv, card)?.at ?? { box: '' }));
  need(!c || canOpen(s, c), 'You are not at that container.');
  s.inv = removeSleeve(s.inv, card);
}
