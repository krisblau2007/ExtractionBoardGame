import { heroReach, heroTargets, inReach, routes, tileAt } from '../src/engine/board';
import { CARDS, FREE_MOVE, ITEMS } from '../src/engine/data';
import { apply, attackHalf, canDescend, canExtract, canRest, canUse, menderPrice, moveHalf } from '../src/engine/game';
import { distance, key, parseKey, type Hex } from '../src/engine/hex';
import type { Action, GameState } from '../src/engine/types';

/** A simple, imperfect player: fights what it sees, then heads for the next door or the exit. */
export function botAction(s: GameState): Action {
  const errand = prepErrand(s);
  if (errand) {
    if (canUse(s, errand.at)) return errand.action;
    if (s.phase === 'choose') return { type: 'playCard', card: FREE_MOVE };
    const to = [...heroReach(s, s.moving?.left ?? (s.usedMove ? 0 : moveHalf(s, false).amount), false).keys()].map(parseKey)
      .sort((a, b) => distance(a, parseKey(errand.at)) - distance(b, parseKey(errand.at)))[0];
    if (to && distance(to, parseKey(errand.at)) < distance(s.hero.at, parseKey(errand.at))) return { type: 'move', basic: false, to };
    return { type: 'endTurn' };
  }
  if (s.phase === 'choose') {
    const want = s.enemies.length > 0;
    if (s.prep && canRest(s) && s.hand.length <= 4) return { type: 'longRest', lose: s.discard[0] };
    if (s.prep && !s.hand.length) return { type: 'playCard', card: FREE_MOVE };
    if (!s.hand.length || (canRest(s) && s.hand.length <= 1 && !want)) {
      const order = ['cinder-volley', 'stalwart-stance', 'siphon-blade', 'reckless-charge', 'arc-crossbow', 'overcharged-maul', 'sweeping-glaive', 'thruster-leap', 'emergency-seal', 'bulwark-surge', 'rivet-lance'];
      if (s.hero.hp <= s.hero.maxHp - 2 && s.enemies.length === 0) return { type: 'longRest', lose: order.find((c) => s.discard.includes(c))! };
      return { type: 'shortRest' };
    }
    const score = (id: string) => {
      const c = CARDS[id];
      if (c.move.heal) return s.hero.hp <= 4 ? 10 : -1;
      if (!want) return c.move.amount - c.attack!.amount - (c.attack!.shield ?? 0);
      const reach = [s.hero.at, ...[...heroReach(s, c.move.amount, !!c.move.jump).keys()].map(parseKey)];
      const hits = reach.some((h) => s.enemies.some((e) => inReach(s, h, e.at, c.attack!.range)));
      return hits ? c.attack!.amount + (c.attack!.shield ?? 0) : c.move.amount - 4;
    };
    return { type: 'playCard', card: [...s.hand].sort((a, b) => score(b) - score(a))[0] };
  }
  if (s.phase === 'defend') {
    const { damage } = s.incoming!;
    if (damage < s.hero.hp) return { type: 'defend', lose: [] };
    return { type: 'defend', lose: s.discard.length >= 2 ? s.discard.slice(0, 2) : s.hand.slice(0, 1) };
  }
  if (canDescend(s)) return { type: 'descend' };
  if (canExtract(s)) return { type: 'extract' };

  // Cards are the scarcer resource, so halves that lose the card are saved for emergencies.
  const armed = !!CARDS[s.active!].attack;
  const weak = !armed || !!attackHalf(s, false).lost;
  const half = attackHalf(s, weak);
  const targets = heroTargets(s, half.range);
  if (armed && !s.usedAttack && targets.length) {
    return { type: 'attack', basic: weak, target: targets.sort((a, b) => a.hp - b.hp)[0].id };
  }
  const left = s.moving?.left ?? (s.usedMove ? 0 : 1);
  if (left > 0) {
    const mv = s.moving ?? { left: moveHalf(s, false).amount, jump: !!moveHalf(s, false).jump };
    const m = moveHalf(s, false);
    const needHeal = !!m.heal && s.hero.hp <= 4;
    const basic = !s.moving && !!m.lost && !needHeal;
    const reach = basic ? heroReach(s, 2, false) : heroReach(s, mv.left, mv.jump);
    const options = [...reach].filter(([, r]) => !r.trap).map(([k, r]) => ({ at: parseKey(k), cost: r.cost }));
    if (s.enemies.length && !s.usedAttack) {
      const spots = options.filter((o) => s.enemies.some((e) => inReach(s, o.at, e.at, half.range)));
      if (spots.length) return { type: 'move', basic, to: spots.sort((a, b) => a.cost - b.cost)[0].at };
    }
    const goal = nextGoal(s);
    const walk = (h: Hex) => { const t = tileAt(s, h); return !t || t.kind === 'obstacle' || t.kind === 'object' || t.kind === 'trap' ? Infinity : 1; };
    const from = goal && routes([goal], walk);
    const left2 = (h: Hex) => from?.get(key(h))?.cost ?? 99;
    const best = options.sort((a, b) => left2(a.at) - left2(b.at))[0];
    if (best && left2(best.at) < left2(s.hero.at)) return { type: 'move', basic, to: best.at };
    if (needHeal && !s.moving) return { type: 'move', basic: false, to: s.hero.at };
  }
  return { type: 'endTurn' };
}

/** Something in the prep room worth walking to, and what to do there. */
function prepErrand(s: GameState): { at: string; action: Action } | null {
  if (!s.prep || (s.phase !== 'choose' && s.phase !== 'act')) return null;
  for (const [at, o] of Object.entries(s.objects)) {
    if (o.used) continue;
    if (o.kind === 'chest') return { at, action: { type: 'openChest' } };
    if (o.kind === 'shrine') return { at, action: { type: 'useShrine', recover: s.lost[0] ?? null } };
    const buy = o.stock?.find((i) => !i.sold && ITEMS[i.item].price <= s.coins);
    if (buy) return { at, action: { type: 'buyItem', item: buy.item } };
    if (o.kind === 'mender' && s.lost.length && menderPrice(s, 'card') <= s.coins) return { at, action: { type: 'buyCard', card: s.lost[0] } };
  }
  return null;
}

function nextGoal(s: GameState): Hex | null {
  if (s.enemies.length) return [...s.enemies].sort((a, b) => distance(a.at, s.hero.at) - distance(b.at, s.hero.at))[0].at;
  const all = Object.entries(s.tiles).filter(([, t]) => t.revealed);
  const goal = all.find(([, t]) => t.kind === 'extraction' || t.kind === 'stairs') ?? all.find(([, t]) => t.kind === 'door' && !t.open);
  return goal ? parseKey(goal[0]) : null;
}

export function playRun(start: GameState, check: (s: GameState) => void = () => {}): { s: GameState; actions: Action[] } {
  let s = start;
  const actions: Action[] = [];
  while (s.phase !== 'extracted' && s.phase !== 'failed') {
    if (actions.length > 1000) throw new Error('run did not end');
    const a = botAction(s);
    actions.push(a);
    s = apply(s, a);
    check(s);
  }
  return { s, actions };
}

