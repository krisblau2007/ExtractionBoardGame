/**
 * Mistakes in the data files: a card naming an item that does not exist, a map with a ragged edge, loot chances
 * that do not add up. The tests run these on the real files, and the data editor runs them on every change, so
 * it never saves a broken file. Everything here works on plain data passed in, never on the files imported
 * by the game, so the editor can check its changes before they are saved.
 */

import type { Floor } from './data';
import { generateFloor, PLAN_AMOUNTS, shapeCells, type Dungeon, type Range, type RoomShape } from './generate';
import { distance, key, neighbors, type Hex } from './hex';
import type { LootPool } from './loot';
import type { AbilityEffect, Gear, GearKind, Rarity } from './stash';
import type { Card, EnemyStep, EnemyType, Modifier, ObjectKind } from './types';

/** Every data file, as the editor and the tests hand them over. */
export interface DataSet {
  cards: Card[];
  gear: Gear[];
  enemies: EnemyType[];
  lootpools: Record<string, LootPool>;
  hero: Hero;
  rules: Rules;
  rewards: Rewards;
  debug: Debug;
  /** Fixed floors, by file name without ".json", such as "floor1". Dungeons name the ones they use. */
  floors: Record<string, Floor>;
  rooms: RoomShape[];
  dungeons: Dungeon[];
}
export interface Hero {
  id: string; name: string; hp: number; basicAttack: number; basicMove: number; longRestHeal: number; longRestInitiative: number;
  classCardLimit: number; maxLevel: number; levelCards: Record<string, string[]>; deck: string[];
}
export interface Rules {
  rarities: Record<string, { weight: number; valuePerSpace: number }>;
  lootGrids: Record<string, { w: number; h: number }>;
  modifierDeck: Record<string, number>;
  [rule: string]: unknown;
}
export interface Rewards {
  kinds: string[];
  rewardChest: { lootPool: string };
  shop: { lootPool: string };
  [kind: string]: unknown;
}
export interface Debug { enabled: boolean; testItems: string[]; testCards: string[]; testCoins: number }

// Lists of allowed values. Each is written as a record of the type, so the type checker notices when one is
// added to the game and not here.
const keysOf = <K extends string>(r: Record<K, true>) => Object.keys(r) as K[];
export const GEAR_KINDS = keysOf<GearKind>({
  deckbox: true, backpack: true, belt: true, weapon: true, shield: true, held: true, helmet: true, 'body-armor': true, boots: true,
  ring: true, amulet: true, consumable: true, trinket: true, sleeve: true, coins: true, card: true,
});
export const RARITIES = keysOf<Rarity>({ common: true, uncommon: true, rare: true, epic: true, legendary: true });
export const ABILITY_USES = ['spent', 'lost', 'consumed'] as const;
export const ABILITY_EFFECTS = keysOf<keyof AbilityEffect>({
  attack: true, meleeAttack: true, range: true, allAdjacent: true, move: true, heal: true, shield: true, negate: true, noCrit: true,
  clearExposed: true, recoverDiscard: true, recoverLost: true, refreshItem: true,
});
export const ENEMY_STEPS = keysOf<EnemyStep>({ move: true, attack: true });
export const MODIFIER_CARDS = keysOf<Modifier>({ '0': true, '+1': true, '-1': true, '+2': true, '-2': true, x2: true, miss: true });
export const REWARD_KINDS = keysOf<Exclude<ObjectKind, 'mender'>>({ rewardChest: true, shop: true, shrine: true });
/** What a map symbol can stand for, apart from enemies (named by their id). */
export const MAP_THINGS = ['wall', 'floor', 'start', 'door', 'obstacle', 'difficult', 'trap', 'hazard', 'stairs', 'extraction', 'chest', 'reward', 'mender'];
/** Fields a card half can have. */
export const ATTACK_FIELDS = ['amount', 'range', 'shield', 'exposed', 'heal', 'lost', 'all', 'advantage'];
export const MOVE_FIELDS = ['amount', 'jump', 'shield', 'exposed', 'heal', 'lost'];

/** Floor file names in number order: floor1, floor2, ... floor10. */
export const floorOrder = (names: string[]) => [...names].sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')));

/** Items that can drop for a kind: every item of that kind, except the starting deckbox. */
export const dropsOfKind = (gear: Gear[], kind: string) => gear.filter((g) => g.kind === kind && !g.starter && g.kind !== 'card' && g.kind !== 'coins');

const whole = (n: unknown, min = -Infinity): n is number => Number.isInteger(n) && (n as number) >= min;
const text = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';

/** Every problem found, as sentences. An empty list means the data is fine. */
export function dataProblems(d: DataSet): string[] {
  const out: string[] = [];
  try {
    checkFiles(d, out);
  } catch (e) {
    // A file shaped so differently that a check broke on it.
    out.push(`The data could not be checked: ${(e as Error).message}`);
  }
  return out;
}

function checkFiles(d: DataSet, out: string[]) {
  const shape: [string, boolean][] = [
    ['cards.json must be a list', Array.isArray(d.cards)],
    ['gear.json must be a list', Array.isArray(d.gear)],
    ['enemies.json must be a list', Array.isArray(d.enemies)],
    ['lootpools.json must be a group of pools', typeof d.lootpools === 'object' && !Array.isArray(d.lootpools)],
    ['rooms.json must be a list', Array.isArray(d.rooms)],
    ['dungeons.json must be a list', Array.isArray(d.dungeons)],
  ];
  for (const [problem, ok] of shape) if (!ok) out.push(`${problem}.`);
  if (out.length) return;

  const cards = new Set(d.cards.map((c) => c.id));
  const gear = new Set(d.gear.map((g) => g.id));
  const enemies = new Set(d.enemies.map((e) => e.id));
  const pools = new Set(Object.keys(d.lootpools));
  const rarities = new Set(Object.keys(d.rules.rarities));

  const unique = (file: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!text(id)) out.push(`${file} has an entry without an id.`);
      else if (seen.has(id)) out.push(`${file} has two entries with the id "${id}".`);
      seen.add(id);
    }
  };
  unique('cards.json', d.cards.map((c) => c.id));
  unique('gear.json', d.gear.map((g) => g.id));
  unique('enemies.json', d.enemies.map((e) => e.id));

  // Cards
  for (const c of d.cards) {
    const at = `Card "${c.id}"`;
    if (!text(c.name)) out.push(`${at} needs a name.`);
    if (!whole(c.initiative, 1) || c.initiative > 99) out.push(`${at} needs an initiative from 1 to 99.`);
    if (c.attack !== null) {
      if (typeof c.attack !== 'object') out.push(`${at} needs an attack, or null for none.`);
      else {
        if (!whole(c.attack.amount, 0)) out.push(`${at} needs an attack amount of 0 or more.`);
        if (!whole(c.attack.range, 1)) out.push(`${at} needs an attack range of 1 or more.`);
        for (const k of Object.keys(c.attack)) if (!ATTACK_FIELDS.includes(k)) out.push(`${at} has an unknown attack field "${k}".`);
        if (c.attack.amount === d.hero.basicAttack && c.attack.range === 1 && Object.keys(c.attack).length === 2) out.push(`${at} has an attack that is only the basic attack.`);
      }
    }
    if (typeof c.move !== 'object' || c.move === null) out.push(`${at} needs a move.`);
    else {
      if (!whole(c.move.amount, 0)) out.push(`${at} needs a move amount of 0 or more.`);
      for (const k of Object.keys(c.move)) if (!MOVE_FIELDS.includes(k)) out.push(`${at} has an unknown move field "${k}".`);
      if (c.move.amount === d.hero.basicMove && Object.keys(c.move).length === 1) out.push(`${at} has a move that is only the basic move.`);
    }
    if (c.rarity !== undefined && !rarities.has(c.rarity)) out.push(`${at} has an unknown rarity "${c.rarity}".`);
    if (c.level !== undefined && !whole(c.level, 1)) out.push(`${at} needs a level of 1 or more.`);
  }

  // Gear
  for (const g of d.gear) {
    const at = `Item "${g.id}"`;
    if (!text(g.name)) out.push(`${at} needs a name.`);
    if (!GEAR_KINDS.includes(g.kind)) out.push(`${at} has an unknown kind "${g.kind}".`);
    if (!whole(g.w, 1) || !whole(g.h, 1)) out.push(`${at} needs a width and height of 1 or more.`);
    if (g.rarity !== undefined && !rarities.has(g.rarity)) out.push(`${at} has an unknown rarity "${g.rarity}".`);
    for (const cls of g.classes ?? []) if (cls !== d.hero.id) out.push(`${at} names an unknown class "${cls}".`);
    if (g.kind === 'backpack' && !(g.grid && whole(g.grid.w, 1) && whole(g.grid.h, 1))) out.push(`${at} is a backpack, so it needs a grid with a width and height.`);
    if (g.kind === 'belt' && !whole(g.beltSlots, 1)) out.push(`${at} is a belt, so it needs beltSlots of 1 or more.`);
    if (g.kind === 'deckbox' && !whole(g.capacity, 1)) out.push(`${at} is a deckbox, so it needs a capacity.`);
    for (const [i, a] of (g.abilities ?? []).entries()) {
      const ab = `${at} ability ${i + 1}`;
      if (!ABILITY_USES.includes(a.use)) out.push(`${ab} needs a use: ${ABILITY_USES.join(', ')}.`);
      if (a.when !== undefined && a.when !== 'attacked') out.push(`${ab} has an unknown "when" (only "attacked" exists).`);
      if (!text(a.text)) out.push(`${ab} needs a text.`);
      for (const k of Object.keys(a.effect ?? {})) if (!(ABILITY_EFFECTS as string[]).includes(k)) out.push(`${ab} has an unknown effect "${k}".`);
      if (!a.effect || !Object.keys(a.effect).length) out.push(`${ab} needs an effect.`);
      if (a.use === 'consumed' && g.kind !== 'consumable') out.push(`${ab} is consumed, but the item is not a consumable.`);
    }
  }

  // Enemies
  for (const e of d.enemies) {
    const at = `Enemy "${e.id}"`;
    if (!text(e.name)) out.push(`${at} needs a name.`);
    if (!whole(e.hp, 1)) out.push(`${at} needs 1 or more health.`);
    if (!whole(e.move, 0) || !whole(e.attack, 0) || !whole(e.range, 1)) out.push(`${at} needs a move and attack of 0 or more, and a range of 1 or more.`);
    if (!whole(e.cost, 1)) out.push(`${at} needs a cost of 1 or more: what it takes from a room's enemy budget.`);
    if (e.loot !== undefined && !pools.has(e.loot)) out.push(`${at} uses an unknown loot pool "${e.loot}".`);
    if (!Array.isArray(e.actions) || !e.actions.length) out.push(`${at} needs at least one action.`);
    for (const [i, a] of (e.actions ?? []).entries()) {
      const ac = `${at} action ${i + 1}`;
      if (!text(a.name)) out.push(`${ac} needs a name.`);
      if (!whole(a.initiative, 1) || a.initiative > 99) out.push(`${ac} needs an initiative from 1 to 99.`);
      if (!whole(a.move)) out.push(`${ac} needs a move change, 0 for none.`);
      if (a.attack !== null && !whole(a.attack)) out.push(`${ac} needs an attack change, 0 for none, or null for no attack.`);
      if (a.range !== undefined && !whole(a.range)) out.push(`${ac} needs a range change that is a whole number.`);
      for (const s of a.steps ?? []) if (!ENEMY_STEPS.includes(s)) out.push(`${ac} has an unknown step "${s}".`);
    }
  }

  // Loot pools
  for (const [id, pool] of Object.entries(d.lootpools)) {
    const options = (kind: string) => (kind === 'card' ? pool.cards.length : dropsOfKind(d.gear, kind).length);
    for (const s of pool.slots) {
      const where = `Pool "${id}" slot "${s.name}"`;
      if (!(s.chance > 0 && s.chance <= 1)) out.push(`${where} needs a chance above 0 and at most 1.`);
      if (s.count != null && !(Number.isInteger(s.count) && s.count >= 1)) out.push(`${where} needs a count that is a whole number, 1 or more.`);
      for (const [k, chance] of Object.entries(s.kinds)) {
        if (!options(k)) out.push(`${where} lists an item kind "${k}" with nothing in it.`);
        if (!(chance > 0)) out.push(`${where} gives "${k}" a chance that is not above 0.`);
      }
      const total = Object.values(s.kinds).reduce((n, c) => n + c, 0);
      if (Math.abs(total - 1) > 1e-9) out.push(`${where} has kind chances adding up to ${+total.toFixed(4)}, not 1.`);
    }
    if (pool.cards.length && !pool.slots.some((s) => 'card' in s.kinds)) out.push(`Pool "${id}" lists cards but no slot has "card", so they never drop.`);
    for (const c of pool.cards) if (!cards.has(c)) out.push(`Pool "${id}" lists an unknown card "${c}".`);
    if (pool.coinsMin > pool.coinsMax) out.push(`Pool "${id}" has coinsMin above coinsMax.`);
  }

  // The hero
  for (const c of d.hero.deck) if (!cards.has(c)) out.push(`The hero's deck has an unknown card "${c}".`);
  if (d.hero.deck.length > d.hero.classCardLimit) out.push(`The hero's deck has more cards than the class card limit (${d.hero.classCardLimit}).`);
  for (const [level, list] of Object.entries(d.hero.levelCards)) {
    if (!whole(Number(level), 2) || Number(level) > d.hero.maxLevel) out.push(`The hero has cards for level ${level}, which is not from 2 to maxLevel (${d.hero.maxLevel}).`);
    for (const c of list) if (!cards.has(c)) out.push(`The hero's level ${level} cards have an unknown card "${c}".`);
  }

  // Rules
  for (const [r, v] of Object.entries(d.rules.rarities)) {
    if (!(RARITIES as string[]).includes(r)) out.push(`rules.json has an unknown rarity "${r}".`);
    if (!(v.weight > 0) || !(v.valuePerSpace > 0)) out.push(`Rarity "${r}" needs a weight and valuePerSpace above 0.`);
  }
  for (const r of RARITIES) if (!rarities.has(r)) out.push(`rules.json is missing the rarity "${r}".`);
  for (const [m, n] of Object.entries(d.rules.modifierDeck)) {
    if (!(MODIFIER_CARDS as string[]).includes(m)) out.push(`The modifier deck has an unknown card "${m}".`);
    if (!whole(n, 0)) out.push(`The modifier deck needs a whole number of "${m}" cards.`);
  }
  for (const kind of ['sack', 'chest', 'rewardChest']) {
    const g = d.rules.lootGrids[kind];
    if (!g || !whole(g.w, 1) || !whole(g.h, 1)) out.push(`rules.json needs a loot grid size for "${kind}".`);
  }

  // Prep room rewards
  for (const k of d.rewards.kinds) if (!(REWARD_KINDS as string[]).includes(k)) out.push(`rewards.json has an unknown reward kind "${k}".`);
  if (!d.rewards.kinds.length) out.push('rewards.json needs at least one reward kind.');
  for (const k of ['rewardChest', 'shop'] as const) if (!pools.has(d.rewards[k]?.lootPool)) out.push(`The ${k === 'shop' ? 'shop' : 'reward chest'} uses an unknown loot pool "${d.rewards[k]?.lootPool}".`);

  // Debug
  for (const g of d.debug.testItems) if (!gear.has(g)) out.push(`debug.json has an unknown test item "${g}".`);
  for (const c of d.debug.testCards) if (!cards.has(c)) out.push(`debug.json has an unknown test card "${c}".`);

  // Fixed floors
  const found: Record<string, Map<string, number>> = {};
  for (const name of floorOrder(Object.keys(d.floors))) {
    const f = d.floors[name];
    const at = `Floor "${name}"`;
    if (!text(f.name)) out.push(`${at} needs a name.`);
    if (!Array.isArray(f.rows) || !f.rows.length) { out.push(`${at} needs rows.`); continue; }
    if (new Set(f.rows.map((r) => r.length)).size > 1) out.push(`${at} has rows of different lengths. Pad them with spaces (walls).`);
    const count = found[name] = new Map<string, number>();
    for (const row of f.rows) for (const ch of row) {
      const what = f.legend[ch];
      if (what === undefined) { out.push(`${at} uses the symbol "${ch}", which is not in its legend.`); continue; }
      count.set(what, (count.get(what) ?? 0) + 1);
    }
    for (const [ch, what] of Object.entries(f.legend)) {
      if (!MAP_THINGS.includes(what) && !enemies.has(what)) out.push(`${at} legend has "${ch}" for "${what}", which is not a map thing or an enemy.`);
    }
    if (count.get('start') !== 1) out.push(`${at} needs exactly one start.`);
    if (!count.get('stairs') && !count.get('extraction')) out.push(`${at} needs stairs or an extraction point.`);
    if (f.prepRoom && !(count.get('reward') && count.get('mender') && count.get('door'))) out.push(`${at} has a prep room, so it needs a reward, a mender and a door.`);
  }

  // Room shapes
  unique('rooms.json', d.rooms.map((r) => r.id));
  const freeMove = d.cards.find((c) => c.id === 'free-move')?.move?.amount ?? 4;
  for (const room of d.rooms) {
    const at = `Room "${room.id}"`;
    if (!text(room.name)) out.push(`${at} needs a name.`);
    if (!Array.isArray(room.rows) || !room.rows.length) { out.push(`${at} needs rows.`); continue; }
    const allowed = room.prep ? '. SRMD' : '. ';
    const bad = [...new Set(room.rows.join(''))].filter((ch) => !allowed.includes(ch));
    if (bad.length) out.push(`${at} uses ${bad.map((ch) => `"${ch}"`).join(', ')}. Rooms use "." for floor and a space for outside${room.prep ? ', and S, R, M and D in a prep room' : ''}.`);
    const cells = shapeCells(room);
    const hexes = cells.filter((c) => c.ch !== 'D');
    if (hexes.length < 7) out.push(`${at} needs at least 7 hexes.`);
    if (hexes.length && reachable(hexes.map((c) => c.at), hexes[0].at, () => true).size < hexes.length) out.push(`${at} is in more than one piece.`);
    if (!room.prep) continue;
    const n = (ch: string) => cells.filter((c) => c.ch === ch).length;
    if (['S', 'R', 'M', 'D'].some((ch) => n(ch) !== 1)) { out.push(`${at} is a prep room, so it needs one each of S (start), R (reward), M (mender) and D (door).`); continue; }
    const door = cells.find((c) => c.ch === 'D')!.at;
    if (!hexes.some((c) => distance(c.at, door) === 1)) out.push(`${at} has its door away from the room. Put D beside it.`);
    // Kris's rule: the free move reaches every part of the room.
    const open = cells.filter((c) => c.ch !== 'R' && c.ch !== 'M').map((c) => c.at);
    const steps = reachable(open, cells.find((c) => c.ch === 'S')!.at, () => true);
    if (open.some((h) => (steps.get(key(h)) ?? Infinity) > freeMove)) out.push(`${at} has hexes (or a door) the free move (Move ${freeMove}) cannot reach from the start.`);
  }

  // Dungeons
  unique('dungeons.json', d.dungeons.map((x) => x.id));
  const rooms = new Map(d.rooms.map((r) => [r.id, r]));
  const range = (r: Range | undefined, min: number) => r !== undefined && whole(r.min, min) && whole(r.max, min) && r.min <= r.max;
  for (const dungeon of d.dungeons) {
    const at = `Dungeon "${dungeon.id}"`;
    if (!text(dungeon.name)) out.push(`${at} needs a name.`);
    if (!Array.isArray(dungeon.floors) || !dungeon.floors.length) { out.push(`${at} needs at least one floor.`); continue; }
    dungeon.floors.forEach((plan, i) => {
      const fa = `${at} floor ${i + 1}`;
      const last = i === dungeon.floors.length - 1;
      const want = last ? 'extraction' : 'stairs';
      if (!text(plan.name)) out.push(`${fa} needs a name.`);
      if (plan.layout !== undefined) {
        const count = found[plan.layout];
        if (!count) { out.push(`${fa} uses an unknown floor file "${plan.layout}".`); return; }
        if (!count.get(want)) out.push(`${fa} uses ${plan.layout}, which needs ${last ? 'an extraction point, as the last floor' : 'stairs to the next floor'}.`);
        if (count.get(last ? 'stairs' : 'extraction')) out.push(`${fa} uses ${plan.layout}, which cannot have ${last ? 'stairs, as the last floor' : 'an extraction point, as it is not the last floor'}.`);
        return;
      }
      if (plan.exit !== want) out.push(`${fa} needs the exit "${want}"${last ? ', as the last floor' : ''}.`);
      if (!range(plan.rooms, 1)) out.push(`${fa} needs a room count: a whole min and max, 1 or more, with min no bigger than max.`);
      for (const k of PLAN_AMOUNTS) if (plan[k] !== undefined && !range(plan[k], 0)) out.push(`${fa} needs ${k} as a whole min and max, 0 or more, with min no bigger than max.`);
      if (plan.prepRoom !== undefined && !rooms.get(plan.prepRoom)?.prep) out.push(`${fa} has a prep room "${plan.prepRoom}" that is not a prep room shape.`);
      for (const s of plan.shapes ?? []) if (!rooms.has(s) || rooms.get(s)!.prep) out.push(`${fa} uses an unknown room shape "${s}".`);
      for (const [e, w] of Object.entries(plan.enemies ?? {})) {
        if (!enemies.has(e)) out.push(`${fa} has an unknown enemy "${e}".`);
        if (typeof w !== 'number' || w < 0) out.push(`${fa} needs a chance of 0 or more for "${e}".`);
      }
      if ((plan.budget?.max ?? 0) > 0 && !Object.values(plan.enemies ?? {}).some((w) => w > 0)) out.push(`${fa} has an enemy budget but no enemies.`);
      // The rooms must fit together. A few tries is enough to catch shapes or counts that never fit.
      if (out.length) return;
      for (const seed of [1, 2, 3]) {
        try { generateFloor(plan, d.rooms, d.enemies, seed); } catch (e) { out.push(`${fa} could not be generated: ${(e as Error).message}`); break; }
      }
    });
  }
}

/** Walking distance from `from` to every hex of `hexes` it can reach, by key. */
function reachable(hexes: Hex[], from: Hex, ok: (h: Hex) => boolean): Map<string, number> {
  const inside = new Set(hexes.map(key));
  const out = new Map([[key(from), 0]]);
  const queue = [from];
  while (queue.length) {
    const h = queue.shift()!;
    for (const n of neighbors(h)) {
      if (!inside.has(key(n)) || out.has(key(n)) || !ok(n)) continue;
      out.set(key(n), out.get(key(h))! + 1);
      queue.push(n);
    }
  }
  return out;
}
