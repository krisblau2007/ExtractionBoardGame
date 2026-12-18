/**
 * Attacks: modifier draws, damage, negating attacks and defending, and health lost or healed.
 */

import { CARDS, ENEMIES } from './data';
import { effectTotal } from './effects';
import { runQueue } from './enemies';
import { heroHits, heroStrikes } from './hero';
import { distance, type Hex } from './hex';
import { reactions } from './items';
import { shuffle } from './rng';
import { alive, fail, need, say } from './shared';
import type { Draw, Edge, GameState, Modifier, ModifierDeck, Unit } from './types';

// ---- Modifier draws ---------------------------------------------------------

export function modified(base: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, mod === 'x2' ? base * 2 : base + Number(mod));
}

/** How a modifier is written: a miss is the x0 card. */
export const modLabel = (m: Modifier) => (m === 'miss' ? 'x0' : m);

/** The modifier used, and with advantage or disadvantage both drawn, for the log. */
export const drawText = (d: Draw) => {
  const used = modLabel(d.drawn[d.kept!]);
  return d.edge ? `${used}, ${d.edge}: drew ${d.drawn.map(modLabel).join(' and ')}` : used;
};

/** A ranged attack at an adjacent target has disadvantage. Advantage and disadvantage together cancel out. */
export function attackEdge(from: Hex, to: Hex, range: number, advantage = false): Edge | null {
  const disadvantage = range > 1 && distance(from, to) === 1;
  if (advantage === disadvantage) return null;
  return advantage ? 'advantage' : 'disadvantage';
}

/** Which of two drawn modifiers the computer uses: the better with advantage, the worse with disadvantage. Ties keep the first. */
export function autoKeep(base: number, drawn: Modifier[], edge: Edge | null): number {
  if (drawn.length < 2) return 0;
  const [a, b] = drawn.map((m) => modified(base, m));
  return (edge === 'advantage' ? b > a : b < a) ? 1 : 0;
}

/**
 * Draws one modifier, or two with advantage or disadvantage. The player chooses whenever the choice favors them:
 * their own attack with advantage, or an enemy's attack on them with disadvantage. `kept` is null until they do.
 * Otherwise the card is the one `autoKeep` picks.
 */
export function drawModifiers(s: GameState, side: Draw['side'], attacker: string, target: string, base: number, edge: Edge | null): Draw {
  const deck = side === 'hero' ? s.heroMods : s.enemyMods;
  const drawn = Array.from({ length: edge ? 2 : 1 }, () => drawOne(s, deck, side));
  const playerPicks = edge === (side === 'hero' ? 'advantage' : 'disadvantage');
  const kept = playerPicks ? null : autoKeep(base, drawn, edge);
  const draw: Draw = { side, attacker, target, base, drawn, kept, edge };
  s.events.push({ t: 'draw', draw: structuredClone(draw), deck: structuredClone(deck) });
  return draw;
}

/** A x2 or x0 shuffles the deck at the end of the round. An empty deck is shuffled at once. */
function drawOne(s: GameState, deck: ModifierDeck, side: Draw['side']): Modifier {
  if (!deck.draw.length) {
    deck.draw = shuffle(s, deck.discard);
    deck.discard = [];
    s.events.push({ t: 'shuffle', side, deck: structuredClone(deck) });
  }
  const mod = deck.draw.pop()!;
  deck.discard.push(mod);
  if (mod === 'x2' || mod === 'miss') deck.reshuffle = true;
  return mod;
}

/**
 * The player chooses the modifier for their own attack with advantage, and for an enemy's attack on them with
 * disadvantage. They may take either card, since a different one may sometimes suit them better.
 */
export function pickModifier(s: GameState, index: number) {
  need(s.phase === 'pick' && s.picking, 'There is no modifier to choose.');
  const { draw, rest, half } = s.picking;
  need(Number.isInteger(index) && index >= 0 && index < draw.drawn.length, 'Choose one of the drawn modifiers.');
  s.picking = null;
  draw.kept = index;
  s.events.push({ t: 'draw', draw: structuredClone(draw), deck: structuredClone(draw.side === 'hero' ? s.heroMods : s.enemyMods) });
  if (draw.side === 'enemy') {
    // As after defending: the rest of the queue, and what follows it, set the phase from here.
    s.phase = 'choose';
    if (enemyHits(s, s.enemies.find((u) => u.id === draw.attacker)!, draw)) runQueue(s);
    return;
  }
  s.phase = 'act';
  heroHits(s, draw);
  heroStrikes(s, rest, half!);
}

// ---- Damage -----------------------------------------------------------------

/** An attack's damage after the target's effects. */
export function damageTo(target: Unit, amount: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, amount + effectTotal(target, 'exposed') - effectTotal(target, 'shield'));
}

export function hurtHero(s: GameState, amount: number, mod?: Modifier) {
  s.hero.hp = Math.max(0, s.hero.hp - amount);
  s.events.push({ t: 'hit', id: 'hero', amount, mod });
  if (s.hero.hp === 0) {
    s.events.push({ t: 'die', id: 'hero' });
    fail(s, 'You were killed.');
  }
}

export function heal(s: GameState, amount: number) {
  const healed = Math.min(amount, s.hero.maxHp - s.hero.hp);
  if (!healed) return;
  s.hero.hp += healed;
  s.events.push({ t: 'heal', id: 'hero', amount: healed });
  say(s, `You heal ${healed}.`);
}

// ---- Enemy attacks on the hero ----------------------------------------------

/** Whether losing these cards negates an attack. */
export const negates = (s: GameState, lose: string[]) =>
  (lose.length === 1 && s.hand.includes(lose[0])) ||
  (lose.length === 2 && lose[0] !== lose[1] && lose.every((c) => s.discard.includes(c)));

export const canNegate = (s: GameState) => s.hand.length >= 1 || s.discard.length >= 2;

/** Lands an enemy's attack with the modifier kept. False when play stops: the player must respond, or is dead. */
export function enemyHits(s: GameState, e: Unit, draw: Draw): boolean {
  const mod = draw.drawn[draw.kept!];
  const damage = damageTo(s.hero, modified(draw.base, mod), mod);
  s.incoming = { from: e.id, base: draw.base, mod, damage, shielded: 0, negated: false };
  // The player is asked when they could negate the attack, or have an item to use against it.
  if (damage > 0) {
    const was = s.phase;
    s.phase = 'defend';
    if (canNegate(s) || reactions(s).length) return false;
    s.phase = was;
  }
  takeHit(s);
  return alive(s);
}

function takeHit(s: GameState) {
  const { from, damage, mod } = s.incoming!;
  s.incoming = null;
  say(s, `${attackerName(s, from)} hits you for ${damage} (${modLabel(mod)}).`);
  hurtHero(s, damage, mod);
}

export function defend(s: GameState, lose: string[]) {
  need(s.phase === 'defend', 'There is no attack to respond to.');
  need(!lose.length || negates(s, lose), 'Lose one card from your hand or two discarded cards.');
  // runQueue and takeHit set the phase from here; this only clears 'defend'.
  s.phase = 'choose';
  if (lose.length) {
    s.hand = s.hand.filter((c) => !lose.includes(c));
    s.discard = s.discard.filter((c) => !lose.includes(c));
    s.lost.push(...lose);
    say(s, `You lose ${lose.map((c) => CARDS[c].name).join(' and ')} to negate ${attackerName(s, s.incoming!.from)}'s attack.`);
    s.events.push({ t: 'hit', id: 'hero', amount: 0 });
    s.incoming = null;
  } else takeHit(s);
  if (!alive(s)) return;
  runQueue(s);
}

const attackerName = (s: GameState, id: string) => ENEMIES[s.enemies.find((e) => e.id === id)!.type].name;
