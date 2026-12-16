import poolsJson from '../data/lootpools.json';
import { CARDS, ENEMIES, RULES } from './data';
import { next, pick } from './rng';
import { GEAR, stackMax, type Rarity } from './stash';

/**
 * A loot pool from lootpools.json. Coins are rolled separately from the drops. Each drop first picks an
 * entry of `loot` by its likeliness: an entry with likeliness 3 comes up three times as often as one with
 * 1. Then it picks one item of that kind from gear.json, or for "card" one of the pool's `cards`, by
 * rarity: a common one is `rarities.common.weight` times as likely as one with weight 1. `rarityBonus`
 * makes rarer ones likelier: each step up in rarity is multiplied by (1 + rarityBonus). New items in
 * gear.json join every pool that lists their kind.
 */
export interface LootPool {
  coinsMin: number; coinsMax: number;
  dropsMin: number; dropsMax: number;
  rarityBonus: number;
  /** Item kinds from gear.json, such as "weapon" or "ring", or "card". */
  loot: { itemKind: string; likeliness: number }[];
  /** The cards a "card" drop picks from: ids from cards.json. */
  cards: string[];
}
export const LOOT: Record<string, LootPool> = poolsJson;

/** Items that can drop for a kind: every item of that kind, except the starting deckbox. */
export const itemsOfKind = (kind: string) => Object.values(GEAR).filter((g) => g.kind === kind && !g.starter && g.kind !== 'card' && g.kind !== 'coins').map((g) => g.id);

/** One thing rolled: an item, a card (gear "card") or a stack of coins. */
export interface Drop { gear: string; card?: string; count?: number }

const RARITIES = RULES.rarities as Record<Rarity, { weight: number; price: number }>;
const TIERS = Object.keys(RARITIES) as Rarity[];

export const rarityOf = (d: Drop): Rarity => ((d.card ? CARDS[d.card].rarity : GEAR[d.gear].rarity) ?? 'common') as Rarity;

/** What a shop charges: the item's own price, or its rarity's. */
export const priceOf = (d: Drop) => (d.card ? undefined : GEAR[d.gear].price) ?? RARITIES[rarityOf(d)].price;

export const dropName = (d: Drop) => (d.card ? CARDS[d.card].name : d.count ? `${d.count} coins` : GEAR[d.gear].name);

const between = (holder: { rng: number }, min: number, max: number) => min + pick(holder, Math.max(0, max - min) + 1);

/** Rolls a pool. `unique` never picks the same entry twice, as for a shop's stock. */
export function rollPool(holder: { rng: number }, id: string, unique = false): Drop[] {
  const pool = LOOT[id];
  if (!pool) throw new Error(`There is no loot pool "${id}" in lootpools.json.`);
  const out: Drop[] = [];
  for (let left = between(holder, pool.coinsMin, pool.coinsMax); left > 0; left -= stackMax('coins')) {
    out.push({ gear: 'coins', count: Math.min(left, stackMax('coins')) });
  }
  const kinds = pool.loot
    .map((e) => ({
      likeliness: e.likeliness,
      options: e.itemKind === 'card' ? pool.cards.map((card): Drop => ({ gear: 'card', card })) : itemsOfKind(e.itemKind).map((gear): Drop => ({ gear })),
    }))
    .filter((k) => k.options.length && k.likeliness > 0);
  const rarityWeight = (d: Drop) => RARITIES[rarityOf(d)].weight * (1 + pool.rarityBonus) ** TIERS.indexOf(rarityOf(d));
  for (let n = between(holder, pool.dropsMin, pool.dropsMax); n > 0 && kinds.length; n--) {
    const k = weighted(holder, kinds, (x) => x.likeliness);
    const { options } = kinds[k];
    const i = weighted(holder, options, rarityWeight);
    out.push(options[i]);
    if (!unique) continue;
    options.splice(i, 1);
    if (!options.length) kinds.splice(k, 1);
  }
  return out;
}

/** Index of a random entry, each as likely as its weight. */
function weighted<T>(holder: { rng: number }, list: T[], weight: (x: T) => number): number {
  let roll = next(holder) * list.reduce((sum, x) => sum + weight(x), 0);
  return Math.max(0, list.findIndex((x) => (roll -= weight(x)) < 0));
}

/** Mistakes in the data files, such as a pool naming an item that does not exist. */
export function lootProblems(): string[] {
  const problems: string[] = [];
  for (const [id, pool] of Object.entries(LOOT)) {
    for (const { itemKind: k, likeliness } of pool.loot) {
      if (k === 'card' ? !pool.cards.length : !itemsOfKind(k).length) problems.push(`Pool "${id}" lists an item kind "${k}" with nothing in it.`);
      if (!(likeliness > 0)) problems.push(`Pool "${id}" gives "${k}" a likeliness that is not above 0.`);
    }
    if (pool.cards.length && !pool.loot.some((e) => e.itemKind === 'card')) problems.push(`Pool "${id}" lists cards but no "card" entry in its loot, so they never drop.`);
    for (const c of pool.cards) if (!CARDS[c]) problems.push(`Pool "${id}" lists an unknown card "${c}".`);
    if (pool.coinsMin > pool.coinsMax || pool.dropsMin > pool.dropsMax) problems.push(`Pool "${id}" has a minimum above its maximum.`);
  }
  for (const e of Object.values(ENEMIES)) if (e.loot && !LOOT[e.loot]) problems.push(`Enemy "${e.id}" uses an unknown loot pool "${e.loot}".`);
  for (const g of Object.values(GEAR)) if (g.rarity && !RARITIES[g.rarity]) problems.push(`Item "${g.id}" has an unknown rarity "${g.rarity}".`);
  return problems;
}
