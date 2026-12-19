import { describe, expect, it } from 'vitest';
import { DUNGEONS, ENEMIES, ROOMS, type Floor } from '../../src/engine/data';
import { floorSeed, generateFloor, type FloorPlan } from '../../src/engine/generate';
import { distance, fromOffset, key, neighbors, type Hex } from '../../src/engine/hex';

const PLANS = DUNGEONS['sunken-reaches'].floors;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const make = (plan: FloorPlan, seed: number) => generateFloor(plan, ROOMS, Object.values(ENEMIES), seed);

/** Every hex of a floor map by key, with what it is. */
function hexesOf(f: Floor) {
  const out = new Map<string, { at: Hex; what: string }>();
  f.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const what = f.legend[ch];
    if (what !== 'wall') out.set(key(fromOffset(c, r)), { at: fromOffset(c, r), what });
  }));
  return out;
}
const find = (hexes: ReturnType<typeof hexesOf>, what: string) => [...hexes.values()].filter((h) => h.what === what).map((h) => h.at);

/** Hexes reachable from `from`, going only through hexes that pass `ok`. */
function spread(hexes: ReturnType<typeof hexesOf>, from: Hex, ok: (what: string) => boolean) {
  const seen = new Set([key(from)]);
  const queue = [from];
  while (queue.length) {
    for (const n of neighbors(queue.pop()!)) {
      const h = hexes.get(key(n));
      if (h && !seen.has(key(n)) && ok(h.what)) { seen.add(key(n)); queue.push(n); }
    }
  }
  return seen;
}

describe('generated floors', () => {
  it('are the same for the same seed, and differ between seeds', () => {
    for (const plan of PLANS) {
      expect(make(plan, 7)).toEqual(make(plan, 7));
      expect(make(plan, 7).floor.rows).not.toEqual(make(plan, 8).floor.rows);
    }
    expect(floorSeed(1, 0)).not.toBe(floorSeed(1, 1));
    expect(floorSeed(1, 0)).not.toBe(floorSeed(2, 0));
  });

  it('have the planned rooms, each behind a door, with a wall between rooms', () => {
    for (const plan of PLANS) for (const seed of SEEDS) {
      const { floor, rooms } = make(plan, seed);
      const hexes = hexesOf(floor);
      const count = rooms.length - (plan.prepRoom ? 1 : 0);
      expect(count).toBeGreaterThanOrEqual(plan.rooms!.min);
      expect(count).toBeLessThanOrEqual(plan.rooms!.max);
      if (plan.prepRoom) expect(rooms[0]).toBe(plan.prepRoom);
      const doors = find(hexes, 'door');
      expect(doors).toHaveLength(rooms.length - 1);
      // With the doors shut, each room is on its own.
      const pieces = new Set<string>();
      let n = 0;
      for (const [k, h] of hexes) {
        if (h.what === 'door' || pieces.has(k)) continue;
        n++;
        for (const p of spread(hexes, h.at, (w) => w !== 'door')) pieces.add(p);
      }
      expect(n, `${plan.name}, seed ${seed}`).toBe(rooms.length);
    }
  });

  it('can always be crossed from the start to the exit without traps or hazards', () => {
    for (const plan of PLANS) for (const seed of SEEDS) {
      const { floor } = make(plan, seed);
      const hexes = hexesOf(floor);
      expect(find(hexes, 'start')).toHaveLength(1);
      const exits = find(hexes, plan.exit!);
      expect(exits).toHaveLength(1);
      const safe = spread(hexes, find(hexes, 'start')[0], (w) => !['obstacle', 'trap', 'hazard', 'reward', 'mender'].includes(w));
      expect(safe.has(key(exits[0])), `${plan.name}, seed ${seed}`).toBe(true);
      // No hex is sealed off by obstacles.
      const open = spread(hexes, find(hexes, 'start')[0], (w) => !['obstacle', 'reward', 'mender'].includes(w));
      for (const [k, h] of hexes) if (!['obstacle', 'reward', 'mender'].includes(h.what)) expect(open.has(k), `${plan.name}, seed ${seed}`).toBe(true);
    }
  });

  it('keep doors, the start and the exit clear, and enemies away from where the hero comes in', () => {
    let close = 0;
    for (const plan of PLANS) for (const seed of SEEDS) {
      const { floor } = make(plan, seed);
      const hexes = hexesOf(floor);
      const ends = [...find(hexes, 'door'), ...find(hexes, 'start'), ...find(hexes, plan.exit!)];
      for (const end of ends) {
        for (const n of neighbors(end)) {
          const what = hexes.get(key(n))?.what;
          expect(['floor', 'door', 'start', plan.exit, 'reward', 'mender', undefined], `${plan.name}, seed ${seed}`).toContain(what);
        }
      }
      const enemies = [...hexes.values()].filter((h) => ENEMIES[h.what]);
      expect(enemies.length).toBeGreaterThan(0);
      // At least 2 away from the start and every door, so a door can be opened and an enemy attacked in one turn.
      for (const e of enemies) {
        for (const s of [...find(hexes, 'start'), ...find(hexes, 'door')]) {
          expect(distance(e.at, s)).toBeGreaterThanOrEqual(2);
          if (distance(e.at, s) === 2) close++;
        }
      }
    }
    // And some do start that close.
    expect(close).toBeGreaterThan(0);
  });

  it('spend each room\'s enemy budget', () => {
    const plan: FloorPlan = { ...PLANS[0], rooms: { min: 2, max: 2 }, budget: { min: 2, max: 2 } };
    for (const seed of SEEDS.slice(0, 50)) {
      const hexes = hexesOf(make(plan, seed).floor);
      expect([...hexes.values()].filter((h) => ENEMIES[h.what])).toHaveLength(4);
    }
  });

  it('use only the room shapes the plan allows', () => {
    const plan: FloorPlan = { ...PLANS[0], shapes: ['hall', 'corridor'] };
    for (const seed of SEEDS.slice(0, 50)) for (const r of make(plan, seed).rooms) expect(['hall', 'corridor']).toContain(r);
  });
});
