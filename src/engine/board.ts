import { ENEMIES, RULES } from './data';
import { between, distance, key, neighbors, parseKey, same, type Hex } from './hex';
import type { GameState, Unit } from './types';

export const tileAt = (s: GameState, h: Hex) => {
  const t = s.tiles[key(h)];
  return t?.revealed ? t : undefined;
};
export const enemyAt = (s: GameState, h: Hex) => s.enemies.find((e) => same(e.at, h));

export interface Step { at: Hex; cost: number; prev: Step | null }

/** Cheapest routes from `starts`. `cost` is for entering a hex; hexes failing `expand` are dead ends. */
export function routes(starts: Hex[], cost: (h: Hex) => number, expand: (h: Hex) => boolean = () => true, max = Infinity) {
  const found = new Map<string, Step>();
  const open = new Queue();
  for (const at of starts) open.push({ at, cost: 0, prev: null });
  while (open.size) {
    const cur = open.pop();
    if (found.has(key(cur.at))) continue;
    found.set(key(cur.at), cur);
    if (cur.prev && !expand(cur.at)) continue;
    for (const at of neighbors(cur.at)) {
      const c = cur.cost + cost(at);
      if (c <= max && Number.isFinite(c) && !found.has(key(at))) open.push({ at, cost: c, prev: cur });
    }
  }
  return found;
}

/** Cheapest step first; among equal costs, the one added first. Keeps routes the same on every run. */
class Queue {
  private heap: { step: Step; n: number }[] = [];
  private added = 0;
  get size() { return this.heap.length; }
  private less(i: number, j: number) {
    const a = this.heap[i], b = this.heap[j];
    return a.step.cost < b.step.cost || (a.step.cost === b.step.cost && a.n < b.n);
  }
  private swap(i: number, j: number) { [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]]; }
  push(step: Step) {
    this.heap.push({ step, n: this.added++ });
    for (let i = this.heap.length - 1; i > 0 && this.less(i, (i - 1) >> 1); i = (i - 1) >> 1) this.swap(i, (i - 1) >> 1);
  }
  pop(): Step {
    const top = this.heap[0].step;
    const last = this.heap.pop()!;
    if (this.heap.length) {
      this.heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.heap.length && this.less(l, m)) m = l;
        if (r < this.heap.length && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
}

export function pathOf(step: Step): Hex[] {
  const out: Hex[] = [];
  for (let s: Step | null = step; s?.prev; s = s.prev) out.unshift(s.at);
  return out;
}

/** Walls and closed doors block sight; obstacles and units do not. */
export function canSee(s: GameState, a: Hex, b: Hex): boolean {
  return [1e-4, -1e-4].some((n) =>
    between(a, b, n).every((h) => {
      const t = tileAt(s, h);
      return t && !(t.kind === 'door' && !t.open);
    }));
}

export const inReach = (s: GameState, a: Hex, b: Hex, range: number) => distance(a, b) <= range && canSee(s, a, b);

export const heroTargets = (s: GameState, range: number): Unit[] => s.enemies.filter((e) => inReach(s, s.hero.at, e.at, range));

const blocks = (kind: string) => kind === 'obstacle' || kind === 'object';
/** Traps and hazardous terrain: walked into only when there is no other way. */
export const harms = (kind: string) => kind === 'trap' || kind === 'hazard';
const terrainCost = (kind: string) => (blocks(kind) ? Infinity : kind === 'difficult' ? RULES.difficultCost : 1);

export interface Reach { path: Hex[]; cost: number; trap: boolean }

/** Every hex the hero can stop on. Routes that avoid traps and hazards are preferred. */
export function heroReach(s: GameState, left: number, jump: boolean): Map<string, Reach> {
  const out = new Map<string, Reach>();
  for (const allowTraps of [false, true]) {
    const cost = (h: Hex) => {
      const t = tileAt(s, h);
      if (!t) return Infinity;
      if (jump) return 1;
      if (enemyAt(s, h) || (harms(t.kind) && !allowTraps)) return Infinity;
      return terrainCost(t.kind);
    };
    const expand = (h: Hex) => {
      const t = tileAt(s, h)!;
      return !(t.kind === 'door' && !t.open);
    };
    for (const [k, step] of routes([s.hero.at], cost, expand, left)) {
      const t = s.tiles[k];
      if (out.has(k) || same(step.at, s.hero.at) || enemyAt(s, step.at) || blocks(t.kind)) continue;
      if (harms(t.kind) && !allowTraps) continue;
      out.set(k, { path: pathOf(step), cost: step.cost, trap: allowTraps });
    }
  }
  return out;
}

/** What it costs an enemy to enter a hex. Enemies never walk into traps, hazards, closed doors or the hero. */
const enemyCost = (s: GameState) => (h: Hex) => {
  const t = tileAt(s, h);
  if (!t || same(h, s.hero.at) || harms(t.kind) || (t.kind === 'door' && !t.open)) return Infinity;
  return terrainCost(t.kind);
};
/** Whether an enemy may stop here: not on another enemy. It may pass through them. */
const freeFor = (s: GameState, e: Unit) => (h: Hex) => !s.enemies.some((o) => o.id !== e.id && same(o.at, h));

interface TrapStep { at: Hex; cost: number; traps: number; prev: TrapStep | null }

/**
 * Every way an enemy could walk with this move when it is willing to cross traps and hazards: for each hex and
 * movement spent, the route through the fewest of them.
 */
function trapRoutes(s: GameState, e: Unit, move: number): TrapStep[] {
  const cost = (h: Hex) => {
    const t = tileAt(s, h);
    if (!t || same(h, s.hero.at) || (t.kind === 'door' && !t.open)) return Infinity;
    return harms(t.kind) ? 1 : terrainCost(t.kind);
  };
  const byCost: TrapStep[][] = Array.from({ length: move + 1 }, () => []);
  const fewest = new Map<string, number>();
  byCost[0].push({ at: e.at, cost: 0, traps: 0, prev: null });
  for (let c = 0; c <= move; c++) {
    for (const step of byCost[c]) {
      for (const at of neighbors(step.at)) {
        const next = c + cost(at);
        if (next > move) continue;
        const traps = step.traps + (harms(tileAt(s, at)!.kind) ? 1 : 0);
        const id = `${key(at)}|${next}`;
        if ((fewest.get(id) ?? Infinity) <= traps) continue;
        fewest.set(id, traps);
        byCost[next].push({ at, cost: next, traps, prev: step });
      }
    }
  }
  return byCost.flat();
}

const trapPath = (step: TrapStep) => {
  const out: Hex[] = [];
  for (let t: TrapStep | null = step; t?.prev; t = t.prev) out.unshift(t.at);
  return out;
};

/** Every hex an enemy could stop on with this move, its own included, also across traps. */
export function enemyReach(s: GameState, e: Unit, move: number): Hex[] {
  const seen = new Map<string, Hex>();
  for (const step of trapRoutes(s, e, move)) seen.set(key(step.at), step.at);
  return [...seen.values()].filter(freeFor(s, e));
}

/** Hexes the hero could stand on that an attack of this range from `from` would reach. */
export function hexesInRange(s: GameState, from: Hex, range: number): string[] {
  return Object.keys(s.tiles).filter((k) => {
    const h = parseKey(k);
    const t = tileAt(s, h);
    return t && !blocks(t.kind) && !same(h, from) && inReach(s, from, h, range);
  });
}

/**
 * Where an enemy walks this turn: towards the nearest hex it can attack from. Empty if it stays put. It avoids
 * traps, unless crossing them is the only way it can attack this turn (`attacks`): then it takes the route
 * through the fewest traps, and the shortest of those.
 */
export function enemyPath(s: GameState, e: Unit, move: number, range = ENEMIES[e.type].range, attacks = true): Hex[] {
  const cost = enemyCost(s);
  const free = freeFor(s, e);
  const canAttackFrom = (h: Hex) => free(h) && inReach(s, h, s.hero.at, range);
  // Ranged enemies step out of melee if they can; otherwise an enemy in reach stays.
  const cramped = range > 1 && distance(e.at, s.hero.at) === 1;
  if (canAttackFrom(e.at) && !cramped) return [];

  const reach = [...routes([e.at], cost, undefined, move).values()].filter((st) => free(st.at));
  const spots = reach.filter((st) => canAttackFrom(st.at) && (range === 1 || distance(st.at, s.hero.at) > 1));
  if (spots.length) return pathOf(spots.reduce((a, b) => (b.cost < a.cost ? b : a)));
  if (cramped) return [];
  if (attacks) {
    const risky = trapRoutes(s, e, move).filter((st) => canAttackFrom(st.at) && (range === 1 || distance(st.at, s.hero.at) > 1));
    if (risky.length) return trapPath(risky.reduce((a, b) => (b.traps < a.traps || (b.traps === a.traps && b.cost < a.cost) ? b : a)));
  }

  // Out of reach this turn: close in, never onto a trap. When traps block every way, it still comes as close as it
  // can, judging the distance as if it could cross them later.
  const across = (h: Hex) => (harms(tileAt(s, h)?.kind ?? '') ? 1 : cost(h));
  let plan = cost;
  let goals: Hex[] = [];
  for (const c of [cost, across]) {
    const everywhere = [...routes([e.at], c).values()];
    goals = everywhere.filter((st) => canAttackFrom(st.at)).map((st) => st.at);
    // All attack spots taken: queue up behind the others.
    if (!goals.length) goals = everywhere.filter((st) => inReach(s, st.at, s.hero.at, range)).map((st) => st.at);
    plan = c;
    if (goals.length) break;
  }
  if (!goals.length) return [];
  const toGoal = routes(goals, plan);
  const left = (h: Hex) => toGoal.get(key(h))?.cost ?? Infinity;
  const best = reach.reduce((a, b) => (left(b.at) < left(a.at) ? b : a));
  return left(best.at) < left(e.at) ? pathOf(best) : [];
}
