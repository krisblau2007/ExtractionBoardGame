/**
 * The loot bot is greedy instead: it opens every door, empties every sack and chest it can reach,
 * equips what it finds, swaps cheap loot for better, uses its items, buys the most valuable thing it
 * can afford, and only heads for the exit once nothing is left, even if that gets it killed.
 * It plays as the exit bot (exitbot.ts) does whenever it has nothing greedier to do.
 */

import { routes } from '../../src/engine/board';
import { apply } from '../../src/engine/game';
import { type Hex, key, parseKey, same } from '../../src/engine/hex';
import { lootGrid, openable, whyNotItem } from '../../src/engine/inventory';
import { reactions, readyItems, whyNotUseItem } from '../../src/engine/items';
import { beltGrid, carryGrids, findSpaceIn, GEAR, inGrid, inSlot, otherHand, type Slot, SLOTS, type Thing, vendorValue } from '../../src/engine/stash';
import type { Action, GameState } from '../../src/engine/types';
import { walk, works } from './exitbot';

/** Containers the loot style has finished with, by seed, floor and id. Cleared at the start of each run. */
export const done = new Set<string>();
export const doneKey = (s: GameState, id: string) => `${s.seed}|${s.floor}|${id}`;

/** What an item is worth to the looter: coins at face value, everything else at its sell value. */
const worthOf = (t: Thing) => (t.gear === 'coins' ? t.count ?? 1 : vendorValue(t));

/** Carried items that could be dropped for something better: not equipped, not in the deckbox or on the belt. */
const spare = (s: GameState) => carryGrids(s.inv).flatMap((g) => inGrid(s.inv, g));

/** The nearest sack or chest still worth visiting, else the nearest closed door, else null for the exit. */
export function lootTarget(s: GameState): Hex | null {
  const base = walk(s);
  const doors = new Set(Object.entries(s.tiles).filter(([, t]) => t.revealed && t.kind === 'door' && !t.open).map(([k]) => k));
  const from = routes([s.hero.at], (h) => (doors.has(key(h)) ? 1 : base(h)), (h) => !doors.has(key(h)));
  const nearest = (keys: string[]) => keys.filter((k) => from.has(k)).sort((a, b) => from.get(a)!.cost - from.get(b)!.cost)[0];
  const sacks = Object.values(s.containers)
    .filter((c) => c.kind !== 'rewardChest' && s.tiles[c.at]?.revealed && !done.has(doneKey(s, c.id)) && inGrid(s.inv, lootGrid(c.id)).length)
    .map((c) => c.at);
  const k = nearest(sacks) ?? (s.prep ? undefined : nearest([...doors]));
  return k ? parseKey(k) : null;
}

/** Equipping, looting and using items, before the usual play. Null if there is nothing to do. */
export function greedyAction(s: GameState): Action | null {
  if (s.phase === 'defend') {
    const r = reactions(s)[0];
    return r ? { type: 'useItem', uid: r.t.uid, ability: r.i } : null;
  }
  if (s.phase !== 'choose' && s.phase !== 'act') return null;
  const equip = equipAction(s);
  if (equip) return equip;
  const heal = readyItems(s).flatMap((t) => (GEAR[t.gear].abilities ?? []).map((a, i) => ({ t, a, i })))
    .find(({ t, a, i }) => a.effect.heal && s.hero.hp <= s.hero.maxHp - a.effect.heal && !whyNotUseItem(s, t.uid, i));
  if (heal) return { type: 'useItem', uid: heal.t.uid, ability: heal.i };
  // Finish the move on a sack worth looting, so it can be opened.
  const under = Object.values(s.containers).find((c) => c.kind !== 'rewardChest' && same(parseKey(c.at), s.hero.at) && !done.has(doneKey(s, c.id)));
  if (under && s.moving) return { type: 'stopMoving' };
  for (const c of openable(s)) {
    if (c.kind === 'rewardChest' || done.has(doneKey(s, c.id))) continue;
    const a = greedyLoot(s, c.id);
    if (a) return a;
  }
  return null;
}

/** Puts the best item into each empty equipment slot, and consumables on the belt. */
function equipAction(s: GameState): Action | null {
  const pool = [...spare(s), ...openable(s).flatMap((c) => inGrid(s.inv, lootGrid(c.id)))].sort((a, b) => worthOf(b) - worthOf(a));
  for (const slot of Object.keys(SLOTS) as Slot[]) {
    if (slot === 'deckbox' || inSlot(s.inv, slot)) continue;
    // A two-handed item in the other hand fills this one too. Equipping here would swap it out, forever.
    const other = otherHand(s.inv, slot);
    if (other && GEAR[other.gear].twoHanded) continue;
    const t = pool.find((x) => (SLOTS[slot].takes as readonly string[]).includes(GEAR[x.gear].kind) && !whyNotItem(s, x.uid, { slot }));
    if (t) return { type: 'moveItem', uid: t.uid, to: { slot } };
  }
  const belt = inSlot(s.inv, 'belt');
  if (belt) {
    for (const t of pool.filter((x) => GEAR[x.gear].kind === 'consumable')) {
      const at = findSpaceIn(s.inv, t.gear, [beltGrid(belt)]);
      if (at && !whyNotItem(s, t.uid, at)) return { type: 'moveItem', uid: t.uid, to: at };
    }
  }
  return null;
}

/**
 * The next step in emptying a container: take the most valuable item that fits, or drop the cheapest
 * carried item into the container to make room for a better one. Marks the container done when nothing helps.
 */
export function greedyLoot(s: GameState, id: string): Action | null {
  const items = inGrid(s.inv, lootGrid(id)).sort((a, b) => worthOf(b) - worthOf(a));
  for (const t of items) {
    const take: Action = { type: 'quickMove', uid: t.uid, container: null };
    if (works(s, take)) return take;
  }
  for (const t of items) {
    for (const c of spare(s).filter((x) => worthOf(x) < worthOf(t)).sort((a, b) => worthOf(a) - worthOf(b))) {
      const drop: Action = { type: 'quickMove', uid: c.uid, container: id };
      if (!works(s, drop)) continue;
      if (works(apply(s, drop), { type: 'quickMove', uid: t.uid, container: null })) return drop;
    }
  }
  done.add(doneKey(s, id));
  return null;
}
