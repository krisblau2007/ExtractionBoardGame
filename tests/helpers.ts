/** Shared setup for the engine tests. */

import type { DataSet } from '../src/engine/checks';
import { CARDS, DUNGEONS, ENEMIES, FLOOR_FILES, FREE_MOVE, HERO, REWARDS, ROOMS, RULES } from '../src/engine/data';
import { apply, newRun } from '../src/engine/game';
import { type Hex, key, neighbors, parseKey } from '../src/engine/hex';
import { LOOT, type LootPool, type LootSlot } from '../src/engine/loot';
import { create, DEBUG, GEAR, type Slot } from '../src/engine/stash';
import type { Action, GameState, ObjectKind, Unit } from '../src/engine/types';

// ---- A board to test on -----------------------------------------------------

/** A run on the fixed floors (floor1.json and floor2.json), for tests that need to know where things are. */
export const fixedRun = (seed = 1) => newRun(seed, undefined, 'old-gatehouse');

/** An open, empty 11-by-11 board with the hero in the middle. */
export function arena(edit: (s: GameState) => void = () => {}): GameState {
  const s = newRun(1);
  s.tiles = {};
  s.containers = {};
  s.inv.grids = {};
  s.inv.things = s.inv.things.filter((t) => !('grid' in t.at && t.at.grid.startsWith('loot:')));
  s.hidden = [];
  s.enemies = [];
  for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) s.tiles[key({ q, r })] = { kind: 'floor', revealed: true };
  s.hero.at = { q: 0, r: 0 };
  edit(s);
  return s;
}
/** Puts a stack of coins in the first pocket. */
export const giveCoins = (s: GameState, n: number) => { create(s.inv, 'coins', { grid: 'pocket-0', x: 0, y: 0, turned: false }, { count: n }); };
export const equip = (s: GameState, gear: string, slot: Slot) => create(s.inv, gear, { slot });
export const foe = (type: string, at: Hex, hp = 50): Unit => ({ id: `${type}@${key(at)}`, type, at, hp, maxHp: hp, effects: [] });
/** Applies actions, taking every hit in full. */
export const run = (s: GameState, ...actions: Action[]) => actions.reduce((t, a) => {
  let u = apply(t, a);
  while (u.phase === 'defend') u = apply(u, { type: 'defend', lose: [] });
  return u;
}, s);
/** Action indexes in enemies.json. */
export const HUSK = { shamble: 0, lurch: 2, seize: 4 };
export const rig = (s: GameState, husk: number) => { s.enemyDecks = { husk: [0, husk], arbalist: [0, 0] }; };
export const rigMods = (s: GameState) => { s.heroMods.draw = Array(20).fill('0'); s.enemyMods.draw = Array(20).fill('0'); };

// ---- Prep rooms -------------------------------------------------------------

/** Just arrived on floor 2, with one kind of reward. */
export const arrive = (kind: ObjectKind = 'rewardChest', edit: (s: GameState) => void = () => {}) => {
  const s = newRun(1);
  s.enemies = [];
  const stairs = Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'stairs')!;
  s.tiles[stairs].revealed = true;
  s.hero.at = parseKey(stairs);
  const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'descend' });
  const reward = Object.values(t.objects).find((o) => o.kind !== 'mender')!;
  reward.kind = kind;
  reward.stock = kind === 'shop' ? [{ drop: { gear: 'honed-edge' }, sold: false }, { drop: { gear: 'plated-vest' }, sold: false }] : undefined;
  edit(t);
  return t;
};
export const where = (s: GameState, kind: ObjectKind) => parseKey(Object.keys(s.objects).find((k) => s.objects[k].kind === kind)!);
/** The same state with the hero standing next to an object. */
export const beside = (s: GameState, kind: ObjectKind) => {
  s.hero.at = neighbors(where(s, kind)).find((n) => s.tiles[key(n)]?.kind === 'floor')!;
  return s;
};
export const doorOf = (s: GameState) => parseKey(Object.keys(s.tiles).find((k) => s.tiles[k].revealed && s.tiles[k].kind === 'door')!);
export const freeMove: Action = { type: 'playCard', card: FREE_MOVE };

// ---- Loot pools -------------------------------------------------------------

/** A slot holding something `chance` of the time, its kinds equally likely. */
export const slot = (chance: number, ...kinds: string[]): LootSlot => ({ name: kinds.join('+'), chance, kinds: Object.fromEntries(kinds.map((k) => [k, 1 / kinds.length])) });
/** Swaps in a loot pool for one test. */
const saved: Record<string, LootPool> = {};
export function setPool(id: string, pool: Partial<LootPool>) {
  saved[id] ??= LOOT[id];
  LOOT[id] = { coinsMin: 0, coinsMax: 0, rarityBonus: 0, slots: [], cards: [], ...pool };
}

/** Puts back every pool swapped by setPool. Call it in afterEach in any file that uses setPool. */
export function restorePools() {
  for (const id of Object.keys(saved)) {
    if (saved[id]) LOOT[id] = saved[id];
    else delete LOOT[id];
    delete saved[id];
  }
}

// ---- Data checks ------------------------------------------------------------

/** A copy of every data file as the game loaded it, to run the data checks on or to break on purpose. */
export const currentData = (): DataSet => structuredClone({
  cards: Object.values(CARDS), gear: Object.values(GEAR), enemies: Object.values(ENEMIES), lootpools: LOOT,
  hero: HERO, rules: RULES as unknown as DataSet['rules'], rewards: REWARDS, debug: DEBUG, floors: FLOOR_FILES, rooms: ROOMS, dungeons: Object.values(DUNGEONS),
});
