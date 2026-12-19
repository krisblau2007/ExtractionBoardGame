/**
 * Enemies: their actions each round, how far they reach, and how they move, attack and die.
 */

import { enemyPath, enemyReach, hexesInRange, inReach } from './board';
import { attackEdge, drawModifiers, enemyHits } from './combat';
import { ENEMIES, RULES } from './data';
import { endUnitTurn } from './effects';
import { endRound } from './game';
import { type Hex, key, same } from './hex';
import { addContainer, dropSpot } from './inventory';
import { restTurn } from './rests';
import { shuffle } from './rng';
import { say } from './shared';
import type { EnemyAction, EnemyStep, EnemyType, GameState, Unit } from './types';

// ---- What an enemy can do this round ----------------------------------------

export const enemyStats = (type: EnemyType, a: EnemyAction) => ({
  move: Math.max(0, type.move + a.move),
  attack: a.attack === null ? null : type.attack + a.attack,
  range: Math.max(1, type.range + (a.range ?? 0)),
});

export interface Threat {
  /** False before the player commits to a card, when the enemy's action for the round is still hidden. */
  revealed: boolean;
  move: number;
  attack: number | null;
  range: number;
  /** Hexes it could stop on. */
  reach: string[];
  /** Hexes it could attack without moving. For melee enemies these are in `far` instead, in the lighter shade. */
  near: string[];
  /** More hexes it could attack after moving. */
  far: string[];
}

/** Where an enemy could go and what it could hit this round, from its drawn action, or its base stats before. */
export function enemyThreat(s: GameState, e: Unit): Threat {
  const type = ENEMIES[e.type];
  const drawn = type.actions[s.enemyActions[e.type]];
  const stats = drawn ? enemyStats(type, drawn) : { move: type.move, attack: type.attack, range: type.range };
  // Each attack step reaches from every hex the enemy could be on by then: only where it stands, before it moves.
  let at = [e.at];
  let reach: Hex[] = [];
  const near = new Set<string>(), far = new Set<string>();
  for (const step of drawn ? stepsOf(drawn) : stepsOf({} as EnemyAction)) {
    if (step === 'move') {
      reach = enemyReach(s, e, stats.move);
      at = [...at, ...reach.filter((h) => !at.some((a) => same(a, h)))];
    } else if (stats.attack !== null) {
      for (const from of at) for (const k of hexesInRange(s, from, stats.range)) (same(from, e.at) ? near : far).add(k);
    }
  }
  // A melee enemy's neighbors are plain to see, so they take the lighter shade with the rest.
  if (stats.range === 1) {
    for (const k of near) far.add(k);
    near.clear();
  }
  return { revealed: !!drawn, ...stats, reach: reach.map(key), near: [...near], far: [...far].filter((k) => !near.has(k)) };
}

// ---- Enemy turns ------------------------------------------------------------

/** Every type draws, so enemies revealed mid-round already have an action. */
export function drawEnemyActions(s: GameState) {
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemyDecks[type.id]?.length) s.enemyDecks[type.id] = shuffle(s, type.actions.map((_, i) => i));
    s.enemyActions[type.id] = s.enemyDecks[type.id].pop()!;
  }
}

const enemyAction = (s: GameState, e: Unit) => ENEMIES[e.type].actions[s.enemyActions[e.type]];
const stepsOf = (a: EnemyAction): EnemyStep[] => a.steps ?? ['move', 'attack'];

/**
 * Walks an enemy along its path. Each trap on the way is sprung, and each hazard hurts it. Either can kill it
 * there.
 */
function enemyWalks(s: GameState, e: Unit, path: Hex[]) {
  let from = 0;
  path.forEach((h, i) => {
    const t = s.tiles[key(h)];
    const harm = t.kind === 'trap' || t.kind === 'hazard';
    if (e.hp <= 0 || (!harm && i < path.length - 1)) return;
    s.events.push({ t: 'move', id: e.id, path: path.slice(from, i + 1) });
    e.at = h;
    from = i + 1;
    if (!harm) return;
    const amount = t.kind === 'trap' ? RULES.trapDamage : RULES.hazardDamage;
    say(s, t.kind === 'trap' ? `${ENEMIES[e.type].name} springs a trap for ${amount} damage.` : `${ENEMIES[e.type].name} takes ${amount} damage from hazardous terrain.`);
    if (t.kind === 'trap') t.kind = 'floor';
    e.hp -= amount;
    s.events.push({ t: 'hit', id: e.id, amount });
    if (e.hp <= 0) enemyDies(s, e, false);
  });
}

export function enemiesAct(s: GameState, when: (initiative: number) => boolean, then: GameState['then']) {
  const initiative = (e: Unit) => enemyAction(s, e).initiative;
  s.queue = s.enemies.filter((e) => when(initiative(e))).sort((a, b) => initiative(a) - initiative(b)).map((e) => e.id);
  s.then = then;
  runQueue(s);
}

/** Enemies act in turn, stopping whenever the player must respond to an attack. */
export function runQueue(s: GameState) {
  while (s.underway || s.queue.length) {
    if (!s.underway) {
      const id = s.queue.shift()!;
      const e = s.enemies.find((u) => u.id === id);
      if (!e) continue;
      if (s.acting !== e.type) s.events.push({ t: 'turn', who: e.type });
      s.acting = e.type;
      s.underway = { id, left: [...stepsOf(enemyAction(s, e))] };
    }
    const e = s.enemies.find((u) => u.id === s.underway!.id);
    const step = s.underway.left.shift();
    // A trap can kill an enemy partway through its action.
    if (!e || !step) {
      s.underway = null;
      if (e) endUnitTurn(s, e);
      continue;
    }
    const { move, attack, range } = enemyStats(ENEMIES[e.type], enemyAction(s, e));
    if (step === 'move') {
      enemyWalks(s, e, enemyPath(s, e, move, range, attack !== null && s.underway.left.includes('attack')));
      continue;
    }
    if (attack === null || !inReach(s, e.at, s.hero.at, range)) continue;
    s.events.push({ t: 'attack', id: e.id, target: 'hero' });
    const draw = drawModifiers(s, 'enemy', e.id, 'hero', attack, attackEdge(e.at, s.hero.at, range));
    if (draw.kept === null) {
      s.picking = { draw, rest: [], half: null };
      s.phase = 'pick';
      return;
    }
    if (!enemyHits(s, e, draw)) return;
  }
  const { then } = s;
  s.then = null;
  if (then === 'endRound') endRound(s);
  else if (then === 'heroTurn') {
    s.phase = 'act';
    s.acting = 'hero';
  } else if (then === 'finishRest') {
    restTurn(s);
  }
}

// ---- Dying ------------------------------------------------------------------

/** Removes a dead enemy, leaving its loot. Experience is only for the hero's kills. */
export function enemyDies(s: GameState, e: Unit, byHero: boolean) {
  s.events.push({ t: 'die', id: e.id });
  say(s, `${ENEMIES[e.type].name} is destroyed.`);
  if (byHero) s.xp += RULES.xpPerKill;
  const type = ENEMIES[e.type];
  if (type.loot) addContainer(s, 'sack', `${type.name} loot sack`, dropSpot(s, e.at), type.loot);
  s.enemies = s.enemies.filter((u) => u !== e);
}
