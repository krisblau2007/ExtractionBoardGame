/**
 * The hero's turn: the halves of the played card, attacking, moving, and what happens on each hex entered.
 */

import { heroReach, heroTargets } from './board';
import { attackEdge, damageTo, drawModifiers, drawText, heal, hurtHero, modified } from './combat';
import { CARDS, ENEMIES, HERO, RULES } from './data';
import { addEffect } from './effects';
import { enemyDies } from './enemies';
import { leavePrepRoom } from './game';
import { type Hex, key, neighbors, same } from './hex';
import { itemBonus, noBoost } from './items';
import { alive, need, say } from './shared';
import type { AttackHalf, Draw, GameState, MoveHalf, Unit } from './types';

// ---- The halves of the card -------------------------------------------------

/** The attack about to be made, with bonuses from gear and boosts from items used this turn. */
export function attackHalf(s: GameState, basic: boolean): AttackHalf {
  const half = boosted(basic ? { amount: HERO.basicAttack, range: 1 } : CARDS[s.active!].attack!, itemBonus(s, 'attack'));
  const b = s.boost ?? noBoost();
  const melee = half.range <= 1;
  return { ...half, amount: half.amount + (melee ? b.meleeAttack : 0), range: half.range + (melee ? 0 : b.range), all: half.all || (melee && b.allAdjacent) };
}

export const moveHalf = (s: GameState, basic: boolean): MoveHalf =>
  boosted(basic ? { amount: HERO.basicMove } : CARDS[s.active!].move, itemBonus(s, 'move'));

export const boosted = <T extends { amount: number }>(half: T, bonus: number): T => ({ ...half, amount: half.amount + bonus });

function useHalf(s: GameState, half: AttackHalf | MoveHalf) {
  if (half.lost) s.activeLost = true;
  if (half.shield) {
    addEffect(s, s.hero, 'shield', half.shield, true);
    say(s, `You gain Shield ${half.shield}.`);
  }
  if (half.exposed) {
    addEffect(s, s.hero, 'exposed', half.exposed, true);
    say(s, `You gain Exposed ${half.exposed}.`);
  }
  if (half.heal) heal(s, half.heal);
}

// ---- Attacking --------------------------------------------------------------

export function heroAttack(s: GameState, basic: boolean, target: string | null) {
  need(s.phase === 'act' && !s.usedAttack, 'You have already attacked this turn.');
  need(CARDS[s.active!].attack, 'This card has no attack.');
  const half = attackHalf(s, basic);
  const inRange = heroTargets(s, half.range);
  const chosen = inRange.find((e) => e.id === target);
  if (target === null) need(half.shield || half.heal, 'Choose an enemy to attack.');
  else need(chosen, 'That enemy is out of reach.');
  s.usedAttack = true;
  s.moving = null;
  s.boost = { ...noBoost(), move: s.boost.move };
  useHalf(s, half);
  if (!chosen) return;
  heroStrikes(s, (half.all ? inRange : [chosen]).map((e) => e.id), half);
}

/** Whether the hero's attack on this enemy has advantage or disadvantage. */
export const heroEdge = (s: GameState, half: AttackHalf, target: Unit) => attackEdge(s.hero.at, target.at, half.range, half.advantage);

/** Attacks each target in turn. Stops in the 'pick' phase when the player must choose a modifier. */
export function heroStrikes(s: GameState, targets: string[], half: AttackHalf) {
  while (targets.length) {
    const id = targets.shift()!;
    const e = s.enemies.find((u) => u.id === id)!;
    s.events.push({ t: 'attack', id: 'hero', target: id });
    const draw = drawModifiers(s, 'hero', 'hero', id, half.amount, heroEdge(s, half, e));
    if (draw.kept === null) {
      s.picking = { draw, rest: targets, half };
      s.phase = 'pick';
      return;
    }
    heroHits(s, draw);
  }
}

export function heroHits(s: GameState, draw: Draw) {
  const e = s.enemies.find((u) => u.id === draw.target)!;
  const mod = draw.drawn[draw.kept!];
  const amount = damageTo(e, modified(draw.base, mod), mod);
  say(s, `You hit ${ENEMIES[e.type].name} for ${amount} (${drawText(draw)}).`);
  e.hp -= amount;
  s.events.push({ t: 'hit', id: e.id, amount, mod });
  if (e.hp <= 0) enemyDies(s, e, true);
}

// ---- Moving -----------------------------------------------------------------

export function heroMove(s: GameState, basic: boolean, to: Hex) {
  need(s.phase === 'act', 'You cannot move now.');
  const fresh = !s.moving;
  if (fresh) need(!s.usedMove, 'You have already moved this turn.');
  const half = fresh ? moveHalf(s, basic) : null;
  const budget = s.moving ?? { left: half!.amount, jump: !!half!.jump };
  if (fresh) s.boost.move = 0;
  const stay = same(to, s.hero.at);
  const route = heroReach(s, budget.left, budget.jump).get(key(to));
  need(stay ? fresh && (half!.heal || half!.shield) : route, 'You cannot move there.');
  s.usedMove = true;
  s.moving = { ...budget };
  if (half) useHalf(s, half);
  if (!route) return;

  s.moving.left -= route.cost;
  s.events.push({ t: 'move', id: 'hero', path: route.path });
  route.path.forEach((h, i) => {
    if (!alive(s)) return;
    s.hero.at = h;
    if (!budget.jump || i === route.path.length - 1) enterHex(s, h);
  });
  if (s.moving.left <= 0) s.moving = null;
}

export function stopMoving(s: GameState) {
  need(s.phase === 'act' && s.moving, 'You are not partway through a move.');
  s.moving = null;
  say(s, 'You end your movement early.');
}

function enterHex(s: GameState, h: Hex) {
  const t = s.tiles[key(h)];
  if (t.kind === 'door' && !t.open) {
    t.open = true;
    if (s.prep) leavePrepRoom(s);
    say(s, 'You open the door.');
    for (const n of neighbors(h)) reveal(s, n);
    s.events.push({ t: 'reveal' });
  }
  if (t.kind === 'trap') {
    t.kind = 'floor';
    say(s, `A trap deals ${RULES.trapDamage} damage.`);
    hurtHero(s, RULES.trapDamage);
  }
  // Hazardous terrain stays, and hurts every time it is entered.
  if (t.kind === 'hazard') {
    say(s, `Hazardous terrain deals ${RULES.hazardDamage} damage.`);
    hurtHero(s, RULES.hazardDamage);
  }
}

// ---- Opening doors ----------------------------------------------------------

/** Reveals the room containing `from`, up to and including its doors. */
export function reveal(s: GameState, from: Hex) {
  const queue = [from];
  while (queue.length) {
    const h = queue.pop()!;
    const t = s.tiles[key(h)];
    if (!t || t.revealed) continue;
    t.revealed = true;
    if (t.kind !== 'door') queue.push(...neighbors(h));
  }
  const seen = (u: Unit) => s.tiles[key(u.at)].revealed;
  s.enemies.push(...s.hidden.filter(seen));
  s.hidden = s.hidden.filter((u) => !seen(u));
}
