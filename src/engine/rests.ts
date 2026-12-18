/**
 * Short and long rests.
 */

import { heal, hurtHero } from './combat';
import { CARDS, HERO } from './data';
import { cleanse, endUnitTurn } from './effects';
import { drawEnemyActions, enemiesAct } from './enemies';
import { endRound, recover, turnOrder } from './game';
import { itemBonus } from './items';
import { pick } from './rng';
import { need, say } from './shared';
import type { GameState } from './types';

export const canRest = (s: GameState) => s.phase === 'choose' && s.discard.length >= 2;

export const longRestHeal = (s: GameState) => HERO.longRestHeal + itemBonus(s, 'restHeal');

/** Starts a short rest: draws a random discarded card to lose, shown to the player before it is lost. */
export function shortRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  const card = s.discard[pick(s, s.discard.length)];
  s.shortRest = { card, redraws: 0 };
  s.phase = 'shortRest';
  say(s, `Short rest: ${CARDS[card].name} is drawn to be lost.`);
}

/** Health the next short rest redraw costs: 1, then 2, then 3, and so on. */
export const redrawCost = (s: GameState) => (s.shortRest?.redraws ?? 0) + 1;

/** Why the player cannot redraw now, or null. A redraw may not kill the hero. */
export function whyNotRedraw(s: GameState): string | null {
  if (s.phase !== 'shortRest' || !s.shortRest) return 'You are not taking a short rest.';
  if (redrawCost(s) >= s.hero.hp) return `A redraw costs ${redrawCost(s)} health, which would kill you.`;
  return null;
}

/** Pays health to draw a different discarded card to lose. The card shown is never drawn again straight away. */
export function shortRestRedraw(s: GameState) {
  const why = whyNotRedraw(s);
  need(!why, why ?? '');
  const rest = s.shortRest!;
  const cost = redrawCost(s);
  hurtHero(s, cost);
  const others = s.discard.filter((c) => c !== rest.card);
  rest.card = others[pick(s, others.length)];
  rest.redraws++;
  say(s, `You pay ${cost} health to redraw: ${CARDS[rest.card].name} is drawn to be lost.`);
}

/** Loses the card drawn and recovers the other discards. A short rest does not use the turn. */
export function shortRestConfirm(s: GameState) {
  need(s.phase === 'shortRest' && !!s.shortRest, 'You are not taking a short rest.');
  const { card } = s.shortRest!;
  s.discard = s.discard.filter((c) => c !== card);
  s.lost.push(card);
  recover(s);
  s.shortRest = null;
  s.phase = 'choose';
  say(s, `Short rest: ${CARDS[card].name} is lost.`);
}

/** Commits to a long rest. Everything it does happens on the rest turn, at its initiative, after the enemies act. */
export function longRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  say(s, `Round ${s.round}: you take a long rest.`);
  drawEnemyActions(s);
  s.then = 'finishRest';
  s.events.push({ t: 'order', order: turnOrder(s) });
  enemiesAct(s, () => true, 'finishRest');
}

/**
 * The long rest turn: cleanse, heal and refresh spent items, then lose a discarded card. With two or more
 * discards the player chooses, after seeing how the round went. Discards spent negating attacks this round may
 * leave one, which is lost, or none, so nothing is lost or recovered.
 */
export function restTurn(s: GameState) {
  s.events.push({ t: 'turn', who: 'hero' });
  cleanse(s, s.hero);
  heal(s, longRestHeal(s));
  for (const [k, use] of Object.entries(s.itemUse)) if (use === 'spent') delete s.itemUse[k];
  if (s.discard.length >= 2) {
    s.phase = 'rest';
    s.acting = 'hero';
    return;
  }
  if (s.discard.length === 1) loseOnRest(s, s.discard[0]);
  else say(s, 'You have no discarded cards to lose or recover.');
  endRest(s);
}

export function restLose(s: GameState, card: string) {
  need(s.phase === 'rest', 'You are not resting.');
  need(s.discard.includes(card), 'Choose a discarded card to lose.');
  loseOnRest(s, card);
  endRest(s);
}

function loseOnRest(s: GameState, card: string) {
  s.discard = s.discard.filter((c) => c !== card);
  s.lost.push(card);
  say(s, `Long rest: ${CARDS[card].name} is lost.`);
}

function endRest(s: GameState) {
  recover(s);
  endUnitTurn(s, s.hero);
  endRound(s);
}
