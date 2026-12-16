import { ENEMIES, RULES } from './data';
import { between, distance, key, neighbors, same, type Hex } from './hex';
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
const terrainCost = (kind: string) => (blocks(kind) ? Infinity : kind === 'difficult' ? RULES.difficultCost : 1);

export interface Reach { path: Hex[]; cost: number; trap: boolean }

/** Every hex the hero can stop on. Routes that avoid traps are preferred. */
export function heroReach(s: GameState, left: number, jump: boolean): Map<string, Reach> {
  const out = new Map<string, Reach>();
  for (const allowTraps of [false, true]) {
    const cost = (h: Hex) => {
      const t = tileAt(s, h);
      if (!t) return Infinity;
      if (jump) return 1;
      if (enemyAt(s, h) || (t.kind === 'trap' && !allowTraps)) return Infinity;
      return terrainCost(t.kind);
    };
    const expand = (h: Hex) => {
      const t = tileAt(s, h)!;
      return !(t.kind === 'door' && !t.open);
    };
    for (const [k, step] of routes([s.hero.at], cost, expand, left)) {
      const t = s.tiles[k];
      if (out.has(k) || same(step.at, s.hero.at) || enemyAt(s, step.at) || blocks(t.kind)) continue;
      if (t.kind === 'trap' && !allowTraps) continue;
      out.set(k, { path: pathOf(step), cost: step.cost, trap: allowTraps });
    }
  }
  return out;
}

/** Where an enemy walks this turn: towards the nearest hex it can attack from. Empty if it stays put. */
export function enemyPath(s: GameState, e: Unit, move: number): Hex[] {
  const range = ENEMIES[e.type].range;
  const cost = (h: Hex) => {
    const t = tileAt(s, h);
    if (!t || same(h, s.hero.at) || t.kind === 'trap' || (t.kind === 'door' && !t.open)) return Infinity;
    return terrainCost(t.kind);
  };
  const free = (h: Hex) => !s.enemies.some((o) => o.id !== e.id && same(o.at, h));
  const canAttackFrom = (h: Hex) => free(h) && inReach(s, h, s.hero.at, range);
  // Ranged enemies step out of melee if they can; otherwise an enemy in reach stays.
  const cramped = range > 1 && distance(e.at, s.hero.at) === 1;
  if (canAttackFrom(e.at) && !cramped) return [];

  const reach = [...routes([e.at], cost, undefined, move).values()].filter((st) => free(st.at));
  const spots = reach.filter((st) => canAttackFrom(st.at) && (range === 1 || distance(st.at, s.hero.at) > 1));
  if (spots.length) return pathOf(spots.reduce((a, b) => (b.cost < a.cost ? b : a)));
  if (cramped) return [];

  const everywhere = [...routes([e.at], cost).values()];
  let goals = everywhere.filter((st) => canAttackFrom(st.at)).map((st) => st.at);
  // All attack spots taken: queue up behind the others.
  if (!goals.length) goals = everywhere.filter((st) => inReach(s, st.at, s.hero.at, range)).map((st) => st.at);
  if (!goals.length) return [];
  const toGoal = routes(goals, cost);
  const left = (h: Hex) => toGoal.get(key(h))?.cost ?? Infinity;
  const best = reach.reduce((a, b) => (left(b.at) < left(a.at) ? b : a));
  return left(best.at) < left(e.at) ? pathOf(best) : [];
}
