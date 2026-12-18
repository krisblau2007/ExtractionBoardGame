import { enemyPath, heroReach, inReach, routes, tileAt, type Step } from '../src/engine/board';
import { CARDS, ENEMIES, FREE_MOVE } from '../src/engine/data';
import { apply, attackHalf, autoKeep, canDescend, canExtract, canRest, canUse, coins, lootGrid, menderPrice, moveHalf, openable, reactions, readyItems, whyNotItem, whyNotUseItem } from '../src/engine/game';
import { priceOf } from '../src/engine/loot';
import { beltGrid, carryGrids, findSpaceIn, GEAR, inGrid, inSlot, itemValue, otherHand, SLOTS, vendorValue, type Slot, type Thing } from '../src/engine/stash';
import { distance, key, parseKey, same, type Hex } from '../src/engine/hex';
import type { Action, GameState, Unit } from '../src/engine/types';

/**
 * A planning player. It follows four rules of thumb:
 * 1. Focus on one enemy at a time, to remove attackers quickly.
 * 2. Mind enemy speed and range when choosing where to stand.
 * 3. After opening a door, hold back and let enemies come one by one.
 * 4. Head for the exit rather than clearing every enemy.
 * It never looks at hidden rooms or upcoming modifier draws. Before choosing a card it
 * averages over the enemy actions still in their decks; after, it knows what they drew.
 *
 * The 'loot' style is greedy instead: it opens every door, empties every sack and chest it can reach,
 * equips what it finds, swaps cheap loot for better, uses its items, buys the most valuable thing it
 * can afford, and only heads for the exit once nothing is left, even if that gets it killed.
 */
export type Style = 'exit' | 'loot';

export function botAction(s: GameState, style: Style = 'exit'): Action {
  // Take the card the game would: better for its own attacks, worse for enemy attacks on it.
  if (s.phase === 'pick' && s.picking) return { type: 'pickModifier', index: autoKeep(s.picking.draw.base, s.picking.draw.drawn, s.picking.draw.edge) };
  // A short rest keeps the card drawn: redrawing costs health.
  if (s.phase === 'shortRest') return { type: 'shortRestConfirm' };
  // On the long rest turn, lose the least useful discard.
  if (s.phase === 'rest') return { type: 'restLose', card: worstDiscard(s) };
  if (style === 'loot') {
    const greedy = greedyAction(s);
    if (greedy) return greedy;
  }
  const errand = prepErrand(s, style);
  if (errand) {
    if (canUse(s, errand.at)) return errand.action;
    if (s.phase === 'choose') return { type: 'playCard', card: FREE_MOVE };
    const to = [...heroReach(s, s.moving?.left ?? (s.usedMove ? 0 : moveHalf(s, false).amount), false).keys()].map(parseKey)
      .sort((a, b) => distance(a, parseKey(errand.at)) - distance(b, parseKey(errand.at)))[0];
    if (to && distance(to, parseKey(errand.at)) < distance(s.hero.at, parseKey(errand.at))) return { type: 'move', basic: false, to };
    return { type: 'endTurn' };
  }
  if (s.phase === 'defend') return defend(s);
  const ctx = context(s, style);
  if (s.phase === 'choose') return choose(s, ctx);
  if (canDescend(s) && ctx.leave) return { type: 'descend' };
  if (canExtract(s) && ctx.leave) return { type: 'extract' };
  const loot = lootHere(s);
  if (loot) return loot;
  return bestPlan(s, ctx).steps[0] ?? { type: 'endTurn' };
}

// ---- Weights ----------------------------------------------------------------

const W = {
  kill: 10,
  /** Per share of an enemy's remaining health dealt, so damage goes to one enemy at a time. */
  hurt: 5,
  /** Using a half that loses the card. */
  lost: 9,
  /** Per hex closer to the goal. */
  goal: 2,
  /** Ending a move on a loot sack or chest. */
  coin: 1.5,
  /** Damage that could come next round, as a share of damage taken now. */
  threat: 0.25,
  /** Reaching the stairs or extraction. */
  exit: 25,
  /** Per point of attack on a card played, so strong cards are kept for fights. */
  keep: 0.25,
};

/** How much a health total is worth. Each point matters more as health runs low. */
const worth = (hp: number) => (hp <= 0 ? -300 + hp : hp + 6 * Math.log(hp));

// ---- Shared per decision ----------------------------------------------------

interface Ctx {
  /** Walking cost from each hex to the goal. */
  goal: Map<string, Step> | null;
  /** Walking cost from a hex, cached by hex, for judging how fast enemies can close in. */
  fields: Map<string, Map<string, Step>>;
  /** Enemy responses already worked out, by where everyone stands and what the enemies drew. */
  seen: Map<string, { hits: number[]; later: number }>;
  /** Whether the goal is the exit. The loot style heads elsewhere first and must not leave early. */
  leave: boolean;
}

const walk = (s: GameState) => (h: Hex) => {
  const t = tileAt(s, h);
  if (!t || t.kind === 'obstacle' || t.kind === 'object' || (t.kind === 'door' && !t.open)) return Infinity;
  return t.kind === 'difficult' ? 2 : t.kind === 'trap' ? 4 : 1;
};

function context(s: GameState, style: Style = 'exit'): Ctx {
  const tiles = Object.entries(s.tiles).filter(([, t]) => t.revealed);
  const exit = tiles.find(([, t]) => t.kind === 'extraction' || t.kind === 'stairs');
  let goal: Hex | null = exit ? parseKey(exit[0]) : null;
  const target = style === 'loot' ? lootTarget(s) : null;
  if (target) goal = target;
  if (!goal) {
    // The nearest closed door, by walking distance.
    const doors = new Set(tiles.filter(([, t]) => t.kind === 'door' && !t.open).map(([k]) => k));
    const base = walk(s);
    const from = routes([s.hero.at], (h) => (doors.has(key(h)) ? 1 : base(h)), (h) => !doors.has(key(h)));
    const near = [...doors].filter((d) => from.has(d)).sort((a, b) => from.get(a)!.cost - from.get(b)!.cost)[0];
    goal = near ? parseKey(near) : null;
  }
  const base = walk(s);
  return {
    goal: goal && routes([goal], (h) => (same(h, goal!) ? 1 : base(h))),
    fields: fieldsFor(s),
    seen: new Map(),
    leave: !target,
  };
}

/** Walking costs only change when doors open or traps go off, so they are kept between decisions. */
let fieldCache = { id: '', fields: new Map<string, Map<string, Step>>() };
function fieldsFor(s: GameState) {
  const tiles = Object.values(s.tiles);
  const id = `${s.seed}|${s.floor}|${tiles.filter((t) => t.revealed).length}|${tiles.filter((t) => t.open).length}|${tiles.filter((t) => t.kind === 'trap').length}`;
  if (fieldCache.id !== id) fieldCache = { id, fields: new Map() };
  return fieldCache.fields;
}

const goalCost = (ctx: Ctx, h: Hex) => ctx.goal?.get(key(h))?.cost ?? 60;

// ---- Enemies ----------------------------------------------------------------

function drawn(s: GameState, e: Unit) {
  const type = ENEMIES[e.type];
  const a = type.actions[s.enemyActions[e.type]];
  return { init: a.initiative, move: Math.max(0, type.move + a.move), attack: a.attack === null ? null : type.attack + a.attack, range: Math.max(1, type.range + (a.range ?? 0)) };
}

/** Moves the enemies in `v` as the engine would, and returns each attack's damage before shields. */
function respond(v: GameState, foes: Unit[]): number[] {
  const hits: number[] = [];
  for (const e of [...foes].sort((a, b) => drawn(v, a).init - drawn(v, b).init)) {
    const { move, attack, range } = drawn(v, e);
    // Too far to attack this turn. It would close in a little, but that is left out.
    if (distance(e.at, v.hero.at) > move + range) continue;
    const path = enemyPath(v, e, move, range);
    if (path.length) e.at = path[path.length - 1];
    if (attack === null || !inReach(v, e.at, v.hero.at, range)) continue;
    hits.push(attack - (range > 1 && distance(e.at, v.hero.at) === 1 ? 1 : 0));
  }
  return hits;
}

const taken = (hits: number[], shield: number, exposed: number) => hits.reduce((sum, h) => sum + Math.max(0, h + exposed - shield), 0);

/** Damage that enemies could deal next round if the hero stays at `at`. */
function threat(v: GameState, ctx: Ctx, at: Hex): number {
  let field = ctx.fields.get(key(at));
  if (!field) {
    const base = walk(v);
    field = routes([at], (h) => (base(h) === 4 ? Infinity : base(h)), undefined, 8);
    ctx.fields.set(key(at), field);
  }
  let total = 0;
  for (const e of v.enemies) {
    const type = ENEMIES[e.type];
    const fastest = type.move + Math.max(...type.actions.map((a) => a.move));
    const steps = field.get(key(e.at))?.cost;
    const close = type.range === 1
      ? steps !== undefined && steps - 1 <= fastest
      : distance(e.at, at) <= fastest + type.range && (steps !== undefined || inReach(v, e.at, at, type.range));
    if (close) total += type.attack;
  }
  return total;
}

const effect = (u: Unit, kind: string, minTurns: number) =>
  u.effects.filter((e) => e.kind === kind && e.turns >= minTurns).reduce((sum, e) => sum + e.amount, 0);

// ---- Planning a turn --------------------------------------------------------

type Step2 = Extract<Action, { type: 'attack' | 'move' }>;
interface Plan { steps: Step2[]; score: number }
interface Bonus { shield: number; exposed: number; heal: number; lost: number }
interface Strike extends Bonus { step: Step2 | null; dealt: Map<string, number> }
interface Walk extends Bonus { step: Step2 | null; to: Hex; trap: number; coins: number }

const none = (): Bonus => ({ shield: 0, exposed: 0, heal: 0, lost: 0 });

function strikes(v: GameState, from: Hex, foes: Unit[]): Strike[] {
  const out: Strike[] = [{ step: null, dealt: new Map(), ...none() }];
  if (v.usedAttack || !CARDS[v.active!].attack) return out;
  const at = { ...v, hero: { ...v.hero, at: from }, enemies: foes };
  for (const basic of [false, true]) {
    const half = attackHalf(v, basic);
    const bonus: Bonus = { shield: half.shield ?? 0, exposed: half.exposed ?? 0, heal: half.heal ?? 0, lost: half.lost ? 1 : 0 };
    const targets = foes.filter((e) => inReach(at, from, e.at, half.range));
    const hit = (e: Unit) => Math.max(0, half.amount - (half.range > 1 && distance(from, e.at) === 1 ? 1 : 0));
    if (!targets.length) {
      if (half.shield || half.heal) out.push({ step: { type: 'attack', basic, target: null }, dealt: new Map(), ...bonus });
    } else if (half.all) {
      out.push({ step: { type: 'attack', basic, target: targets[0].id }, dealt: new Map(targets.map((e) => [e.id, hit(e)])), ...bonus });
    } else {
      for (const e of targets) out.push({ step: { type: 'attack', basic, target: e.id }, dealt: new Map([[e.id, hit(e)]]), ...bonus });
    }
  }
  return out;
}

function walks(v: GameState, foes: Unit[]): Walk[] {
  const out: Walk[] = [{ step: null, to: v.hero.at, trap: 0, coins: 0, ...none() }];
  const at = { ...v, enemies: foes };
  const options: { basic: boolean; left: number; jump: boolean; bonus: Bonus }[] = [];
  if (v.moving) options.push({ basic: false, left: v.moving.left, jump: v.moving.jump, bonus: none() });
  else if (!v.usedMove) {
    for (const basic of [false, true]) {
      const half = moveHalf(v, basic);
      const bonus: Bonus = { shield: half.shield ?? 0, exposed: half.exposed ?? 0, heal: half.heal ?? 0, lost: half.lost ? 1 : 0 };
      options.push({ basic, left: half.amount, jump: !!half.jump, bonus });
      if (half.heal || half.shield) out.push({ step: { type: 'move', basic, to: v.hero.at }, to: v.hero.at, trap: 0, coins: 0, ...bonus });
    }
  }
  for (const o of options) {
    for (const [k, r] of heroReach(at, o.left, o.jump)) {
      const coins = Object.values(v.containers).some((c) => c.kind !== 'rewardChest' && c.at === k) ? 1 : 0;
      out.push({ step: { type: 'move', basic: o.basic, to: parseKey(k) }, to: parseKey(k), trap: r.trap ? 3 : 0, coins, ...o.bonus });
    }
  }
  return out;
}

/** The best way to use the active card's remaining halves. `v` is in the 'act' phase. */
function bestPlan(v: GameState, ctx: Ctx): Plan {
  const card = CARDS[v.active!];
  const shieldNow = effect(v.hero, 'shield', 2);
  const exposedNow = effect(v.hero, 'exposed', 2);
  const start = goalCost(ctx, v.hero.at);
  let best: Plan = { steps: [], score: -Infinity };
  const reach = new Map<string, Walk[]>();
  const walksFor = (foes: Unit[]) => {
    const id = foes.map((e) => e.id).join();
    if (!reach.has(id)) reach.set(id, walks(v, foes));
    return reach.get(id)!;
  };

  const judge = (strike: Strike, step: Walk, first: Step2 | null, second: Step2 | null) => {
    const survivors = v.enemies.filter((e) => (strike.dealt.get(e.id) ?? 0) < e.hp).map((e) => ({ ...e, hp: e.hp - (strike.dealt.get(e.id) ?? 0) }));
    let score = 0;
    for (const e of v.enemies) {
      const d = Math.min(e.hp, strike.dealt.get(e.id) ?? 0);
      score += d >= e.hp ? W.kill + W.hurt : W.hurt * (d / e.hp);
    }
    let hp = Math.min(v.hero.maxHp, v.hero.hp - step.trap + strike.heal + step.heal);
    const kind = tileAt(v, step.to)?.kind;
    const leaves = kind === 'stairs' || kind === 'extraction';
    const w = { ...v, hero: { ...v.hero, at: step.to }, enemies: survivors };
    if (leaves) score += ctx.leave ? W.exit : -W.exit;
    else {
      const shield = shieldNow + strike.shield + step.shield;
      const exposed = exposedNow + strike.exposed + step.exposed;
      const acting = survivors.filter((e) => drawn(w, e).init >= card.initiative);
      const id = `${key(step.to)}|${survivors.map((e) => `${e.id}@${key(e.at)}${acting.includes(e) ? `#${v.enemyActions[e.type]}` : ''}`).join()}`;
      let outcome = ctx.seen.get(id);
      if (!outcome) {
        outcome = { hits: respond(w, acting), later: 0 };
        outcome.later = threat(w, ctx, step.to);
        ctx.seen.set(id, outcome);
      }
      hp -= taken(outcome.hits, shield, exposed);
      score -= W.threat * (worth(hp) - worth(hp - outcome.later));
    }
    score += worth(hp) - worth(v.hero.hp);
    score += W.goal * (start - goalCost(ctx, step.to));
    score += W.coin * step.coins;
    score -= W.lost * (strike.lost + step.lost);
    if (score > best.score) best = { steps: [first, second].filter((x): x is Step2 => !!x), score };
  };

  // Attack, then move.
  for (const strike of strikes(v, v.hero.at, v.enemies)) {
    const survivors = v.enemies.filter((e) => (strike.dealt.get(e.id) ?? 0) < e.hp);
    for (const step of walksFor(survivors)) judge(strike, step, strike.step, step.step);
  }
  // Move, then attack.
  for (const step of walksFor(v.enemies)) {
    if (!step.step) continue;
    for (const strike of strikes(v, step.to, v.enemies)) if (strike.step) judge(strike, step, step.step, strike.step);
  }
  return best;
}

// ---- Choosing a card --------------------------------------------------------

/** Possible enemy draws: each type's distinct actions still in its deck. */
function scenarios(s: GameState): Record<string, number>[] {
  const types = [...new Set(s.enemies.map((e) => e.type))];
  const options = types.map((t) => {
    const left = s.enemyDecks[t]?.length ? s.enemyDecks[t] : ENEMIES[t].actions.map((_, i) => i);
    const seen = new Set<string>();
    return left.filter((i) => {
      const a = ENEMIES[t].actions[i];
      const id = `${a.initiative}/${a.move}/${a.attack}`;
      return !seen.has(id) && seen.add(id);
    });
  });
  const count = Math.max(1, ...options.map((o) => o.length));
  return Array.from({ length: count }, (_, j) => Object.fromEntries(types.map((t, i) => [t, options[i][j % options[i].length]])));
}

function cardScore(s: GameState, ctx: Ctx, id: string, draws: Record<string, number>[]): number {
  const card = CARDS[id];
  let total = 0;
  for (const enemyActions of draws) {
    const v: GameState = {
      ...s, phase: 'act', active: id, enemyActions, usedAttack: false, usedMove: false, moving: null,
      enemies: s.enemies.map((e) => ({ ...e })),
    };
    // Faster enemies act before the hero.
    const hits = respond(v, v.enemies.filter((e) => drawn(v, e).init < card.initiative));
    const before = taken(hits, effect(s.hero, 'shield', 1), effect(s.hero, 'exposed', 1));
    v.hero = { ...s.hero, hp: s.hero.hp - before };
    total += worth(v.hero.hp) - worth(s.hero.hp) + (v.hero.hp > 0 ? bestPlan(v, ctx).score : 0);
  }
  const strength = (card.attack?.amount ?? 0) + (card.attack?.shield ?? 0);
  return total / draws.length - W.keep * strength;
}

/** Cards worth least, lost first when resting. */
const LOSE_FIRST = ['cinder-volley', 'stalwart-stance', 'siphon-blade', 'reckless-charge', 'arc-crossbow', 'overcharged-maul', 'sweeping-glaive', 'thruster-leap', 'emergency-seal', 'bulwark-surge', 'rivet-lance'];

function choose(s: GameState, ctx: Ctx): Action {
  if (s.prep) {
    if (canRest(s) && s.hand.length <= 4) return { type: 'longRest' };
    return { type: 'playCard', card: FREE_MOVE };
  }
  if (!s.hand.length) {
    // A long rest gives the enemies a free round, so only take one when they cannot reach.
    const safe = threat(s, ctx, s.hero.at) === 0;
    return safe && s.hero.hp < s.hero.maxHp ? { type: 'longRest' } : { type: 'shortRest' };
  }
  const draws = scenarios(s);
  const scored = s.hand.map((id) => ({ id, score: cardScore(s, ctx, id, draws) }));
  return { type: 'playCard', card: scored.reduce((a, b) => (b.score > a.score ? b : a)).id };
}

const worstDiscard = (s: GameState) => [...LOSE_FIRST, ...s.discard].find((c) => s.discard.includes(c))!;

function defend(s: GameState): Action {
  const { damage } = s.incoming!;
  const left = s.hero.hp - damage;
  // Items that work when attacked can bring the game here without cards to negate with.
  const canPay = s.hand.length >= 1 || s.discard.length >= 2;
  if (!canPay || left > 2 || (left > 0 && damage < 3)) return { type: 'defend', lose: [] };
  // One card from the hand costs less than two discards, unless it is the last one.
  if (s.discard.length >= 2 && s.hand.length <= 1) {
    const two = [...LOSE_FIRST, ...s.discard].filter((c) => s.discard.includes(c)).slice(0, 2);
    return { type: 'defend', lose: two };
  }
  return { type: 'defend', lose: [[...LOSE_FIRST, ...s.hand].find((c) => s.hand.includes(c))!] };
}

/** Something in the prep room worth walking to, and what to do there. */
function prepErrand(s: GameState, style: Style = 'exit'): { at: string; action: Action } | null {
  if (!s.prep || (s.phase !== 'choose' && s.phase !== 'act')) return null;
  for (const [at, o] of Object.entries(s.objects)) {
    if (o.kind === 'rewardChest' && o.container) {
      // The loot style takes from the chest item by item, in greedyAction, once it stands beside it.
      if (style === 'loot' && !done.has(doneKey(s, o.container)) && inGrid(s.inv, lootGrid(o.container)).length) {
        // Walk over first; the action is only used once beside the chest.
        if (!canUse(s, at)) return { at, action: { type: 'endTurn' } };
        const a = greedyLoot(s, o.container);
        if (a) return { at, action: a };
      }
      if (style === 'exit' && works(s, { type: 'takeAll', container: o.container })) return { at, action: { type: 'takeAll', container: o.container } };
    }
    if (o.used) continue;
    if (o.kind === 'rewardChest') return { at, action: { type: 'openChest' } };
    if (o.kind === 'shrine') return { at, action: { type: 'useShrine', recover: s.lost[0] ?? null } };
    const affordable = (o.stock ?? []).map((i, index) => ({ i, index }))
      .filter(({ i }) => !i.sold && priceOf(i.drop) <= coins(s) && findSpaceIn(s.inv, i.drop.gear, carryGrids(s.inv)));
    if (style === 'loot') affordable.sort((a, b) => itemValue(b.i.drop.gear, b.i.drop.card) - itemValue(a.i.drop.gear, a.i.drop.card));
    const buy = affordable[0]?.index;
    if (buy !== undefined && buy >= 0) return { at, action: { type: 'buyItem', index: buy } };
    if (o.kind === 'mender' && s.lost.length && menderPrice(s, 'card') <= coins(s)) return { at, action: { type: 'buyCard', card: s.lost[0] } };
    if (o.kind === 'mender' && s.hero.hp <= s.hero.maxHp - 3 && menderPrice(s, 'heal') <= coins(s)) return { at, action: { type: 'buyHealing' } };
  }
  return null;
}

/** Takes what fits from a loot sack or chest the hero is standing on. */
function lootHere(s: GameState): Action | null {
  for (const c of openable(s)) {
    const a: Action = { type: 'takeAll', container: c.id };
    if (c.kind !== 'rewardChest' && works(s, a)) return a;
  }
  return null;
}

const works = (s: GameState, a: Action) => {
  try {
    apply(s, a);
    return true;
  } catch {
    return false;
  }
};

export function playRun(start: GameState, check: (s: GameState) => void = () => {}, style: Style = 'exit'): { s: GameState; actions: Action[] } {
  let s = start;
  const actions: Action[] = [];
  done.clear();
  while (s.phase !== 'extracted' && s.phase !== 'failed') {
    if (actions.length > 3000) throw new Error('run did not end');
    const a = botAction(s, style);
    actions.push(a);
    s = apply(s, a);
    check(s);
  }
  return { s, actions };
}


// ---- The loot style ---------------------------------------------------------

/** Containers the loot style has finished with, by seed, floor and id. Cleared at the start of each run. */
const done = new Set<string>();
const doneKey = (s: GameState, id: string) => `${s.seed}|${s.floor}|${id}`;

/** What an item is worth to the looter: coins at face value, everything else at its sell value. */
const worthOf = (t: Thing) => (t.gear === 'coins' ? t.count ?? 1 : vendorValue(t));

/** Carried items that could be dropped for something better: not equipped, not in the deckbox or on the belt. */
const spare = (s: GameState) => carryGrids(s.inv).flatMap((g) => inGrid(s.inv, g));

/** The nearest sack or chest still worth visiting, else the nearest closed door, else null for the exit. */
function lootTarget(s: GameState): Hex | null {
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
function greedyAction(s: GameState): Action | null {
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
function greedyLoot(s: GameState, id: string): Action | null {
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
