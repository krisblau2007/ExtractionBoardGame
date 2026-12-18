/**
 * Prep room rewards and objects: the reward chest, the shop, the shrine and the mender.
 */

import { heroReach } from './board';
import { heal } from './combat';
import { CARDS, REWARDS } from './data';
import { recoverLost } from './game';
import { moveHalf } from './hero';
import { distance, type Hex, key, parseKey } from './hex';
import { addContainer, coins } from './inventory';
import { priceOf, rollPool } from './loot';
import { pick } from './rng';
import { need, say } from './shared';
import { carryGrids, countOf, create, findSpaceIn, GEAR, gridOf } from './stash';
import type { GameState, ObjectKind, PrepObject } from './types';

// ---- Prep room objects ------------------------------------------------------

export function newReward(s: GameState): PrepObject {
  const kind = REWARDS.kinds[pick(s, REWARDS.kinds.length)];
  if (kind !== 'shop') return { kind };
  return { kind, stock: rollPool(s, REWARDS.shop.lootPool, true).filter((d) => d.gear !== 'coins').map((drop) => ({ drop, sold: false })) };
}

/** Whether the hero is next to this prep room object, on their own turn. */
export const canUse = (s: GameState, k: string) =>
  !!s.objects[k] && (s.phase === 'choose' || s.phase === 'act') && distance(parseKey(k), s.hero.at) === 1;

export const menderPrice = (s: GameState, what: 'heal' | 'card') =>
  (what === 'heal' ? REWARDS.mender.healPrice : REWARDS.mender.cardPrice) + s.menderSales * REWARDS.mender.priceStep;

/** The object of this kind beside the hero. */
function objectHere(s: GameState, kind: ObjectKind): PrepObject {
  const k = Object.keys(s.objects).find((o) => s.objects[o].kind === kind && canUse(s, o));
  need(k, 'Move next to it first.');
  need(!s.objects[k].used, 'You have already used this.');
  return s.objects[k];
}

/** Marks a prep room object as looked at, so leaving does not warn about it. */
export function lookAt(s: GameState, k: string) {
  need(canUse(s, k), 'Move next to it first.');
  s.objects[k].seen = true;
}

/**
 * The name of the prep room reward still waiting, if moving the hero to `to` would step on the door and
 * forfeit it without having opened it.
 */
export function rewardLeftBehind(s: GameState, basic: boolean, to: Hex): ObjectKind | null {
  if (!s.prep || s.phase !== 'act') return null;
  const budget = s.moving ?? { left: moveHalf(s, basic).amount, jump: !!moveHalf(s, basic).jump };
  const route = heroReach(s, budget.left, budget.jump).get(key(to));
  if (!route) return null;
  const steps = budget.jump ? [to] : route.path;
  if (!steps.some((h) => s.tiles[key(h)]?.kind === 'door')) return null;
  const reward = Object.values(s.objects).find((o) => o.kind !== 'mender');
  if (!reward) return null;
  const taken = reward.used || reward.seen;
  return taken ? null : reward.kind;
}

// ---- Chest ------------------------------------------------------------------

/** Rolls the chest's loot into a container, which the player then looks through. */
export function openChest(s: GameState) {
  const k = Object.keys(s.objects).find((o) => s.objects[o].kind === 'rewardChest' && canUse(s, o));
  const chest = objectHere(s, 'rewardChest');
  chest.used = true;
  chest.container = addContainer(s, 'rewardChest', `Floor ${s.floor + 1} reward chest`, k!, REWARDS.rewardChest.lootPool, true)?.id;
  say(s, 'You open the chest.');
}

// ---- Shop -------------------------------------------------------------------

/** Takes coins from the hero's stacks, smallest first. */
export function pay(s: GameState, price: number) {
  need(coins(s) >= price, 'You cannot afford that.');
  const stacks = s.inv.things.filter((t) => t.gear === 'coins' && carryGrids(s.inv).includes(gridOf(t.at) ?? '')).sort((a, b) => countOf(a) - countOf(b));
  for (const t of stacks) {
    const n = Math.min(price, countOf(t));
    t.count = countOf(t) - n;
    price -= n;
  }
  s.inv.things = s.inv.things.filter((t) => t.gear !== 'coins' || countOf(t) > 0);
}

/** What is bought goes in the backpack, or the pockets. */
export function buyItem(s: GameState, index: number) {
  const offer = objectHere(s, 'shop').stock![index];
  need(offer && !offer.sold, 'That is not for sale.');
  pay(s, priceOf(offer.drop));
  const at = findSpaceIn(s.inv, offer.drop.gear, carryGrids(s.inv));
  need(at, 'There is no room in your backpack or pockets.');
  create(s.inv, offer.drop.gear, at, offer.drop.card ? { card: offer.drop.card } : {});
  offer.sold = true;
  say(s, `You buy ${offer.drop.card ? CARDS[offer.drop.card].name : GEAR[offer.drop.gear].name}.`);
}

// ---- Shrine and mender ------------------------------------------------------

export function useShrine(s: GameState, card: string | null) {
  const shrine = objectHere(s, 'shrine');
  need(card === null ? !s.lost.length : s.lost.includes(card), 'Choose a lost card to recover.');
  shrine.used = true;
  if (card) recoverLost(s, card);
  heal(s, REWARDS.shrine.heal);
}

export function buyHealing(s: GameState) {
  objectHere(s, 'mender');
  need(s.hero.hp < s.hero.maxHp, 'You are already at full health.');
  pay(s, menderPrice(s, 'heal'));
  s.menderSales++;
  heal(s, REWARDS.mender.heal);
}

export function buyCard(s: GameState, card: string) {
  objectHere(s, 'mender');
  need(s.lost.includes(card), 'That card is not lost.');
  pay(s, menderPrice(s, 'card'));
  s.menderSales++;
  recoverLost(s, card);
}
