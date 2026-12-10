import { heroReach, heroTargets, inReach, routes, tileAt } from '../src/engine/board';
import { CARDS } from '../src/engine/data';
import { apply, attackHalf, canExtract, canRest, moveHalf } from '../src/engine/game';
import { distance, key, parseKey, type Hex } from '../src/engine/hex';
import type { Action, GameState } from '../src/engine/types';

/** A simple, imperfect player: fights what it sees, then heads for the next door or the exit. */
export function botAction(s: GameState): Action {
  if (s.phase === 'choose') {
    const want = s.enemies.length > 0;
    if (!s.hand.length || (canRest(s) && s.hand.length <= 1 && !want)) {
      const order = ['arc-crossbow', 'overcharged-maul', 'sweeping-glaive', 'thruster-leap', 'emergency-seal', 'bulwark-surge', 'rivet-lance'];
      if (s.hero.hp <= s.hero.maxHp - 2 && s.enemies.length === 0) return { type: 'longRest', lose: order.find((c) => s.discard.includes(c))! };
      return { type: 'shortRest' };
    }
    const score = (id: string) => {
      const c = CARDS[id];
      if (c.move.heal) return s.hero.maxHp - s.hero.hp >= 5 ? 10 : -5;
      if (!want) return c.move.amount - c.attack.amount - (c.attack.shield ?? 0);
      const reach = [s.hero.at, ...[...heroReach(s, c.move.amount, !!c.move.jump).keys()].map(parseKey)];
      const hits = reach.some((h) => s.enemies.some((e) => inReach(s, h, e.at, c.attack.range)));
      return hits ? c.attack.amount + (c.attack.shield ?? 0) : c.move.amount - 4;
    };
    return { type: 'playCard', card: [...s.hand].sort((a, b) => score(b) - score(a))[0] };
  }
  if (canExtract(s)) return { type: 'extract' };

  const half = attackHalf(s, false);
  const targets = heroTargets(s, half.range);
  if (!s.usedAttack && targets.length) {
    return { type: 'attack', basic: false, target: targets.sort((a, b) => a.hp - b.hp)[0].id };
  }
  const left = s.moving?.left ?? (s.usedMove ? 0 : 1);
  if (left > 0) {
    const mv = s.moving ?? { left: moveHalf(s, false).amount, jump: !!moveHalf(s, false).jump };
    const m = moveHalf(s, false);
    const needHeal = !!m.heal && s.hero.maxHp - s.hero.hp >= 4;
    const basic = !s.moving && !!m.lost && !needHeal;
    const reach = basic ? heroReach(s, 2, false) : heroReach(s, mv.left, mv.jump);
    const options = [...reach].filter(([, r]) => !r.trap).map(([k, r]) => ({ at: parseKey(k), cost: r.cost }));
    if (s.enemies.length && !s.usedAttack) {
      const spots = options.filter((o) => s.enemies.some((e) => inReach(s, o.at, e.at, half.range)));
      if (spots.length) return { type: 'move', basic, to: spots.sort((a, b) => a.cost - b.cost)[0].at };
    }
    const goal = nextGoal(s);
    const walk = (h: Hex) => { const t = tileAt(s, h); return !t || t.kind === 'obstacle' || t.kind === 'trap' ? Infinity : 1; };
    const from = goal && routes([goal], walk);
    const left2 = (h: Hex) => from?.get(key(h))?.cost ?? 99;
    const best = options.sort((a, b) => left2(a.at) - left2(b.at))[0];
    if (best && left2(best.at) < left2(s.hero.at)) return { type: 'move', basic, to: best.at };
    if (needHeal && !s.moving) return { type: 'move', basic: false, to: s.hero.at };
  }
  return { type: 'endTurn' };
}

function nextGoal(s: GameState): Hex | null {
  if (s.enemies.length) return [...s.enemies].sort((a, b) => distance(a.at, s.hero.at) - distance(b.at, s.hero.at))[0].at;
  const all = Object.entries(s.tiles).filter(([, t]) => t.revealed);
  const goal = all.find(([, t]) => t.kind === 'extraction') ?? all.find(([, t]) => t.kind === 'door' && !t.open);
  return goal ? parseKey(goal[0]) : null;
}

export function playRun(start: GameState, check: (s: GameState) => void = () => {}): { s: GameState; actions: Action[] } {
  let s = start;
  const actions: Action[] = [];
  while (s.phase === 'choose' || s.phase === 'act') {
    if (actions.length > 1000) throw new Error('run did not end');
    const a = botAction(s);
    actions.push(a);
    s = apply(s, a);
    check(s);
  }
  return { s, actions };
}

