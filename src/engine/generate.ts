/**
 * Builds a random floor from room shapes, the way a random dungeon is dealt out on the table: rooms joined in a
 * line by doors, then enemies, terrain and chests placed by rules that keep every layout fair. The result is a
 * floor in the same form as a fixed floor file, so the game loads both the same way.
 *
 * Everything here works on plain data passed in, never on the files imported by the game, so the data editor can
 * preview floors before they are saved. The same plan and seed always give the same floor.
 */

import type { Floor } from './data';
import { distance, fromOffset, key, neighbors, same, type Hex } from './hex';
import { pick, shuffle } from './rng';
import type { EnemyType } from './types';

export interface Range { min: number; max: number }

/** A room's shape, drawn in rows like a floor map: "." is floor, a space is outside the room. */
export interface RoomShape {
  id: string;
  name: string;
  /** A prep room is never turned, and also has S (start), R (reward), M (mender) and D (its door). */
  prep?: boolean;
  rows: string[];
}

/** One floor of a dungeon: a fixed floor file (`layout`), or how to generate one. Amounts are per room. */
export interface FloorPlan {
  name: string;
  layout?: string;
  /** The room shape the floor starts in, with the hero safe beside a reward and a mender. */
  prepRoom?: string;
  /** How many rooms, apart from the prep room. */
  rooms?: Range;
  /** The room shapes it may use. All of them but prep rooms if left out. */
  shapes?: string[];
  exit?: 'stairs' | 'extraction';
  /** Enemy types by how likely each is, relative to the others. */
  enemies?: Record<string, number>;
  /** Spent on enemies by their cost. */
  budget?: Range;
  obstacles?: Range;
  /** Hexes of difficult terrain, laid in small patches. */
  difficult?: Range;
  traps?: Range;
  /** Hexes of hazardous terrain, laid in small patches. */
  hazards?: Range;
  chests?: Range;
}

export interface Dungeon { id: string; name: string; floors: FloorPlan[] }

/** What the symbols in a room shape stand for. */
export const ROOM_LEGEND: Record<string, string> = { '.': 'floor', ' ': 'wall', S: 'start', R: 'reward', M: 'mender', D: 'door' };
/**
 * How far enemies start from where the hero comes in. 2 leaves one hex between them and the door, so opening a door
 * and attacking in the same turn is possible (Kris, 18 December 2026).
 */
const ENEMY_GAP = 2;
/** The amounts a generated floor plan can set, each a range per room. */
export const PLAN_AMOUNTS = ['budget', 'obstacles', 'difficult', 'traps', 'hazards', 'chests'] as const;

const LEGEND: Record<string, string> = {
  ' ': 'wall', '.': 'floor', S: 'start', D: 'door', '#': 'obstacle', '~': 'difficult', '^': 'trap', '!': 'hazard', $: 'chest', R: 'reward', M: 'mender',
};

export interface Generated {
  floor: Floor;
  /** The room shapes used, in order from the start. */
  rooms: string[];
}

type Rng = { rng: number };
interface Cell { at: Hex; ch: string }
interface Room {
  shape: RoomShape;
  hexes: Hex[];
  /** Where the hero comes in: the start, or the door from the room before. */
  entry: Hex | null;
  /** The door to the next room. */
  exit: Hex | null;
}

/** A different seed for each floor of a run, so a floor can be looked at again on its own. */
export function floorSeed(runSeed: number, floor: number): number {
  let h = Math.imul(runSeed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(floor + 1, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The hexes of a room shape, with their symbols. */
export function shapeCells(shape: RoomShape): Cell[] {
  const out: Cell[] = [];
  shape.rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== ' ') out.push({ at: fromOffset(c, r), ch }); }));
  return out;
}

export function generateFloor(plan: FloorPlan, shapes: RoomShape[], enemies: EnemyType[], seed: number): Generated {
  const rng: Rng = { rng: seed | 0 };
  const prep = plan.prepRoom ? shapes.find((s) => s.id === plan.prepRoom) : undefined;
  const pool = shapes.filter((s) => !s.prep && (!plan.shapes || plan.shapes.includes(s.id)));
  if (!pool.length) throw new Error(`${plan.name} has no room shapes to use.`);
  for (let attempt = 0; attempt < 100; attempt++) {
    const rooms = layRooms(rng, roll(rng, plan.rooms ?? { min: 1, max: 1 }), pool, prep);
    if (!rooms) continue;
    const map = furnish(rng, plan, rooms, enemies);
    return { floor: { name: plan.name, ...(prep ? { prepRoom: true } : {}), legend: legendFor(plan, enemies), rows: toRows(map) }, rooms: rooms.map((r) => r.shape.id) };
  }
  throw new Error(`Could not fit the rooms of ${plan.name} together.`);
}

const roll = (rng: Rng, r?: Range) => (r ? r.min + pick(rng, Math.max(0, r.max - r.min) + 1) : 0);

// ---- Laying out the rooms ---------------------------------------------------

/** Turned `turns` sixths of a circle, after a mirror flip if `flip`. */
function orient(cells: Cell[], turns: number, flip: boolean): Cell[] {
  return cells.map(({ at, ch }) => {
    let { q, r } = flip ? { q: at.q, r: -at.q - at.r } : at;
    for (let i = 0; i < turns; i++) [q, r] = [-r, q + r];
    return { at: { q, r }, ch };
  });
}
const randomTurn = (rng: Rng, cells: Cell[]) => orient(cells, pick(rng, 6), pick(rng, 2) === 1);

const roomOf = (shape: RoomShape, cells: Cell[]): Room & { cells: Cell[] } =>
  ({ shape, cells, hexes: cells.map((c) => c.at), entry: null, exit: null });

/** The rooms in a line, each joined to the one before by a door. Null if they did not fit. */
function layRooms(rng: Rng, count: number, pool: RoomShape[], prep?: RoomShape) {
  const rooms: (Room & { cells: Cell[] })[] = [];
  const doors: Hex[] = [];
  let prepDoor: Hex | null = null;
  if (prep) {
    const cells = shapeCells(prep);
    prepDoor = cells.find((c) => c.ch === 'D')?.at ?? null;
    rooms.push(roomOf(prep, cells.filter((c) => c.ch !== 'D')));
  }
  for (let i = 0; i < count; i++) {
    const prev = rooms.at(-1);
    // The same shape twice in a row feels repetitive, when there is a choice.
    const choices = shuffle(rng, pool.filter((s) => pool.length < 2 || s.id !== prev?.shape.id));
    if (!prev) {
      rooms.push(roomOf(choices[0], randomTurn(rng, shapeCells(choices[0]))));
      continue;
    }
    const next = attach(rng, rooms, doors, prev, choices, prev.shape.prep ? prepDoor : null);
    if (!next) return null;
    prev.exit = next.door;
    next.room.entry = next.door;
    doors.push(next.door);
    rooms.push(next.room);
  }
  return rooms;
}

/**
 * The next room, behind a door in the wall of `prev`. Rooms always keep a wall between them, so the door is the
 * only way through. It is placed far from where the hero came in, so each room is crossed.
 */
function attach(rng: Rng, rooms: Room[], doors: Hex[], prev: Room, choices: RoomShape[], fixedDoor: Hex | null) {
  // Hexes a new room cannot use: every room and door, and the hexes beside them.
  const taken = new Set<string>();
  for (const h of [...rooms.flatMap((r) => r.hexes), ...doors]) {
    taken.add(key(h));
    for (const n of neighbors(h)) taken.add(key(n));
  }
  const inPrev = new Set(prev.hexes.map(key));
  const inOthers = new Set(rooms.filter((r) => r !== prev).flatMap((r) => r.hexes).map(key));

  // A door beside the previous room, with the new room's first hex straight through it.
  const seen = new Set<string>();
  let options: { door: Hex; through: Hex; dir: number }[] = [];
  for (const h of prev.hexes) {
    neighbors(h).forEach((door, dir) => {
      const id = `${key(door)}|${dir}`;
      if (seen.has(id) || inPrev.has(key(door)) || (fixedDoor && !same(door, fixedDoor))) return;
      seen.add(id);
      const through = neighbors(door)[dir];
      if (neighbors(door).some((n) => inOthers.has(key(n))) || doors.some((d) => distance(d, door) < 2)) return;
      if (inPrev.has(key(through)) || neighbors(through).some((n) => inPrev.has(key(n)))) return;
      options.push({ door, through, dir });
    });
  }
  if (prev.entry) {
    const far = Math.max(0, ...options.map((o) => distance(o.door, prev.entry!)));
    options = options.filter((o) => distance(o.door, prev.entry!) >= far * 0.6);
  }
  for (const o of shuffle(rng, options).slice(0, 12)) {
    for (const shape of choices) {
      const cells = randomTurn(rng, shapeCells(shape));
      const inShape = new Set(cells.map((c) => key(c.at)));
      // A hex on the side of the shape that faces the door goes straight through it.
      const back = (o.dir + 3) % 6;
      const anchors = shuffle(rng, cells.filter((c) => !inShape.has(key(neighbors(c.at)[back]))));
      for (const a of anchors.slice(0, 6)) {
        const moved = cells.map((c) => ({ at: { q: c.at.q + o.through.q - a.at.q, r: c.at.r + o.through.r - a.at.r }, ch: c.ch }));
        if (moved.every((c) => !taken.has(key(c.at)))) return { room: roomOf(shape, moved), door: o.door };
      }
    }
  }
  return null;
}

// ---- Filling the rooms ------------------------------------------------------

/** Every hex of the floor by its symbol, with the start, exit and each room's contents. */
function furnish(rng: Rng, plan: FloorPlan, rooms: (Room & { cells: Cell[] })[], enemies: EnemyType[]) {
  const map = new Map<string, string>();
  for (const room of rooms) for (const c of room.cells) map.set(key(c.at), c.ch);
  for (const room of rooms) if (room.exit) map.set(key(room.exit), 'D');

  const first = rooms[0];
  if (!first.shape.prep) {
    const start = farFrom(rng, first, first.exit, map);
    map.set(key(start), 'S');
    first.entry = start;
  }
  const last = rooms.at(-1)!;
  const exit = farFrom(rng, last, last.entry, map);
  map.set(key(exit), 'E');

  const symbols = enemySymbols(plan, enemies);
  for (const room of rooms) {
    if (room.shape.prep) continue;
    const ends = [room.entry, room === last ? exit : room.exit].filter((h): h is Hex => !!h);
    fillRoom(rng, plan, room, ends, map, enemies, symbols);
  }
  return map;
}

/** An open hex of the room, among the farthest from `from` (anywhere if there is no `from`). Never beside a door. */
function farFrom(rng: Rng, room: Room, from: Hex | null, map: Map<string, string>): Hex {
  const open = room.hexes.filter((h) => map.get(key(h)) === '.' && !neighbors(h).some((n) => map.get(key(n)) === 'D'));
  const spots = open.length ? open : room.hexes.filter((h) => map.get(key(h)) === '.');
  if (!from) return spots[pick(rng, spots.length)];
  const sorted = [...spots].sort((a, b) => distance(b, from) - distance(a, from));
  return sorted[pick(rng, Math.max(1, Math.ceil(sorted.length / 4)))];
}

/** A lowercase letter for each enemy type: its first letter if free. */
function enemySymbols(plan: FloorPlan, enemies: EnemyType[]): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  for (const id of Object.keys(plan.enemies ?? {})) {
    if (!enemies.some((e) => e.id === id)) continue;
    const first = id[0]?.toLowerCase();
    const ch = first && /[a-z]/.test(first) && !used.has(first) ? first : [...'abcdefghijklmnopqrstuvwxyz'].find((c) => !used.has(c))!;
    used.add(ch);
    out[id] = ch;
  }
  return out;
}

function legendFor(plan: FloorPlan, enemies: EnemyType[]): Record<string, string> {
  const legend: Record<string, string> = { ...LEGEND, E: plan.exit ?? 'extraction' };
  for (const [id, ch] of Object.entries(enemySymbols(plan, enemies))) legend[ch] = id;
  return legend;
}

/**
 * Obstacles, terrain, traps, chests and enemies, placed by rules that keep the room fair:
 * - Nothing goes beside a door, the start or the exit, so the hero is never boxed in.
 * - Obstacles never cut the room in two, and there is always a way across that avoids traps and hazards.
 * - Enemies start at least `ENEMY_GAP` hexes from where the hero comes in, when the room is big enough.
 */
function fillRoom(rng: Rng, plan: FloorPlan, room: Room, ends: Hex[], map: Map<string, string>, enemies: EnemyType[], symbols: Record<string, string>) {
  const inRoom = new Set(room.hexes.map(key));
  const reserved = new Set<string>();
  for (const e of ends) for (const h of [e, ...neighbors(e)]) reserved.add(key(h));
  const freeHexes = () => room.hexes.filter((h) => map.get(key(h)) === '.' && !reserved.has(key(h)));
  const randomFree = () => { const f = freeHexes(); return f.length ? f[pick(rng, f.length)] : null; };

  /** Whether the room is still fair: one open area, and a safe way between its ends. */
  const fair = () => {
    const walk = (ok: (ch: string) => boolean) => {
      const starts = room.hexes.filter((h) => ok(map.get(key(h))!) && neighbors(h).concat(h).some((n) => same(n, ends[0])));
      const reached = new Set(starts.map(key));
      const queue = [...starts];
      while (queue.length) {
        for (const n of neighbors(queue.pop()!)) {
          const k = key(n);
          if (inRoom.has(k) && !reached.has(k) && ok(map.get(k)!)) { reached.add(k); queue.push(n); }
        }
      }
      return reached;
    };
    const open = walk((ch) => ch !== '#');
    if (room.hexes.some((h) => map.get(key(h)) !== '#' && !open.has(key(h)))) return false;
    const safe = walk((ch) => ch !== '#' && ch !== '^' && ch !== '!');
    return ends.every((e) => inRoom.has(key(e)) ? safe.has(key(e)) : neighbors(e).some((n) => safe.has(key(n))));
  };

  /** Places `ch` on hexes, one patch at a time, taking back any patch that makes the room unfair. */
  const lay = (ch: string, count: number, patch: number) => {
    let left = count;
    for (let tries = 0; left > 0 && tries < count * 4; tries++) {
      const seed = randomFree();
      if (!seed) return;
      const hexes = [seed];
      const size = Math.min(left, 1 + pick(rng, patch));
      while (hexes.length < size) {
        const grow = hexes.flatMap(neighbors).filter((n) => map.get(key(n)) === '.' && inRoom.has(key(n)) && !reserved.has(key(n)) && !hexes.some((h) => same(h, n)));
        if (!grow.length) break;
        hexes.push(grow[pick(rng, grow.length)]);
      }
      for (const h of hexes) map.set(key(h), ch);
      if (fair()) left -= hexes.length;
      else for (const h of hexes) map.set(key(h), '.');
    }
  };

  lay('#', roll(rng, plan.obstacles), 1);
  lay('~', roll(rng, plan.difficult), 3);
  lay('!', roll(rng, plan.hazards), 2);
  lay('^', roll(rng, plan.traps), 1);
  lay('$', roll(rng, plan.chests), 1);

  // Enemies, picked by their chances until the budget is spent.
  const types = enemies.filter((e) => (plan.enemies?.[e.id] ?? 0) > 0 && symbols[e.id]);
  let budget = roll(rng, plan.budget);
  while (budget > 0) {
    const affordable = types.filter((t) => (t.cost ?? 1) <= budget);
    const total = affordable.reduce((n, t) => n + plan.enemies![t.id], 0);
    if (!total) break;
    let r = (pick(rng, 1_000_000) / 1_000_000) * total;
    const type = affordable.find((t) => (r -= plan.enemies![t.id]) < 0) ?? affordable.at(-1)!;
    const spots = room.hexes.filter((h) => ['.', '~'].includes(map.get(key(h))!) && !reserved.has(key(h)));
    if (!spots.length) break;
    const from = room.entry ?? ends[0];
    const back = spots.filter((h) => distance(h, from) >= ENEMY_GAP);
    const far = Math.max(...spots.map((h) => distance(h, from)));
    const choice = back.length ? back : spots.filter((h) => distance(h, from) === far);
    map.set(key(choice[pick(rng, choice.length)]), symbols[type.id]);
    budget -= type.cost ?? 1;
  }
}

/** The map as rows of symbols, with odd rows shifted half a hex right, as in a floor file. */
function toRows(map: Map<string, string>): string[] {
  const hexes = [...map.keys()].map((k) => { const [q, r] = k.split(',').map(Number); return { q, r, ch: map.get(k)! }; });
  const top = Math.min(...hexes.map((h) => h.r));
  // Moving every hex up by `top` keeps the shape, and puts the first row at 0.
  const cells = hexes.map((h) => { const r = h.r - top; return { c: h.q + (r - (r & 1)) / 2, r, ch: h.ch }; });
  const left = Math.min(...cells.map((c) => c.c));
  const width = Math.max(...cells.map((c) => c.c)) - left + 1;
  const rows = Array.from({ length: Math.max(...cells.map((c) => c.r)) + 1 }, () => Array<string>(width).fill(' '));
  for (const c of cells) rows[c.r][c.c - left] = c.ch;
  return rows.map((r) => r.join(''));
}
