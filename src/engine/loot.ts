import poolsJson from '../data/lootpools.json';
import { CARDS, ENEMIES, RULES } from './data';
import { next, pick } from './rng';
import { GEAR, shopPrice, stackMax, type Rarity } from './stash';

/**
 * A loot pool from lootpools.json. Coins are rolled first, then each of the pool's slots in turn. A slot holds
 * something `chance` of the time, from 0 to 1 (1 = always, 0.5 = half the time). Then it picks a kind by the
 * chances in its `kinds`, which add up to 1: { "trinket": 0.7, "card": 0.3 } is a trinket 70% of the time.
 * Last, it picks one item of that kind from gear.json, or for "card" one of the pool's `cards`, by rarity:
 * a common one is `rarities.common.weight` times as likely as one with weight 1. `rarityBonus` makes rarer
 * ones likelier: each step up in rarity is multiplied by (1 + rarityBonus). New items in gear.json join every
 * slot that lists their kind.
 */
export interface LootPool {
  coinsMin: number; coinsMax: number;
  rarityBonus: number;
  /** One drop each, at most. Slots give a container its shape: one likely to be gear, another a trinket. */
  slots: LootSlot[];
  /** The cards a "card" drop picks from: ids from cards.json. */
  cards: string[];
}
/**
 * One possible drop, tried `count` times (1 if left out), each try with its own `chance`. `kinds`: item kinds
 * from gear.json, such as "weapon" or "ring", or "card", with chances adding up to 1.
 */
export interface LootSlot { name: string; chance: number; count?: number; kinds: Record<string, number> }

// JSON typing merges the slots' kind lists into one type with optional keys, so it needs a cast.
export const LOOT = poolsJson as unknown as Record<string, LootPool>;

/** Items that can drop for a kind: every item of that kind, except the starting deckbox. */
export const itemsOfKind = (kind: string) => Object.values(GEAR).filter((g) => g.kind === kind && !g.starter && g.kind !== 'card' && g.kind !== 'coins').map((g) => g.id);

/** One thing rolled: an item, a card (gear "card") or a stack of coins. */
export interface Drop { gear: string; card?: string; count?: number }

const RARITIES = RULES.rarities as Record<Rarity, { weight: number; valuePerSpace: number }>;
const TIERS = Object.keys(RARITIES) as Rarity[];

export const rarityOf = (d: Drop): Rarity => ((d.card ? CARDS[d.card].rarity : GEAR[d.gear].rarity) ?? 'common') as Rarity;

/** What a shop charges for it. */
export const priceOf = (d: Drop) => shopPrice(d.gear, d.card);

export const dropName = (d: Drop) => (d.card ? CARDS[d.card].name : d.count ? `${d.count} coins` : GEAR[d.gear].name);

const between = (holder: { rng: number }, min: number, max: number) => min + pick(holder, Math.max(0, max - min) + 1);

/** Rolls a pool. `unique` never picks the same item twice, as for a shop's stock. */
export function rollPool(holder: { rng: number }, id: string, unique = false): Drop[] {
  const pool = LOOT[id];
  if (!pool) throw new Error(`There is no loot pool "${id}" in lootpools.json.`);
  const out: Drop[] = [];
  for (let left = between(holder, pool.coinsMin, pool.coinsMax); left > 0; left -= stackMax('coins')) {
    out.push({ gear: 'coins', count: Math.min(left, stackMax('coins')) });
  }
  const rarityWeight = (d: Drop) => RARITIES[rarityOf(d)].weight * (1 + pool.rarityBonus) ** TIERS.indexOf(rarityOf(d));
  const taken = new Set<string>();
  const name = (d: Drop) => d.card ?? d.gear;
  for (const slot of pool.slots.flatMap((s) => Array<LootSlot>(s.count ?? 1).fill(s))) {
    if (next(holder) >= slot.chance) continue;
    const kinds = Object.entries(slot.kinds)
      .map(([kind, chance]) => ({ chance, options: optionsOf(pool, kind).filter((d) => !taken.has(name(d))) }))
      .filter((k) => k.options.length && k.chance > 0);
    if (!kinds.length) continue;
    const { options } = kinds[weighted(holder, kinds, (k) => k.chance)];
    const drop = options[weighted(holder, options, rarityWeight)];
    out.push(drop);
    if (unique) taken.add(name(drop));
  }
  return out;
}

/** What a kind can drop in this pool: its items, or for "card" the pool's cards. */
const optionsOf = (pool: LootPool, kind: string): Drop[] =>
  kind === 'card' ? pool.cards.map((card) => ({ gear: 'card', card })) : itemsOfKind(kind).map((gear) => ({ gear }));

/** Index of a random entry, each as likely as its weight. */
function weighted<T>(holder: { rng: number }, list: T[], weight: (x: T) => number): number {
  let roll = next(holder) * list.reduce((sum, x) => sum + weight(x), 0);
  return Math.max(0, list.findIndex((x) => (roll -= weight(x)) < 0));
}

/** Mistakes in the data files, such as a pool naming an item that does not exist. */
export function lootProblems(): string[] {
  const problems: string[] = [];
  for (const [id, pool] of Object.entries(LOOT)) {
    for (const s of pool.slots) {
      const where = `Pool "${id}" slot "${s.name}"`;
      if (!(s.chance > 0 && s.chance <= 1)) problems.push(`${where} needs a chance above 0 and at most 1.`);
      if (s.count != null && !(Number.isInteger(s.count) && s.count >= 1)) problems.push(`${where} needs a count that is a whole number, 1 or more.`);
      for (const [k, chance] of Object.entries(s.kinds)) {
        if (!optionsOf(pool, k).length) problems.push(`${where} lists an item kind "${k}" with nothing in it.`);
        if (!(chance > 0)) problems.push(`${where} gives "${k}" a chance that is not above 0.`);
      }
      const total = Object.values(s.kinds).reduce((n, c) => n + c, 0);
      if (Math.abs(total - 1) > 1e-9) problems.push(`${where} has kind chances adding up to ${+total.toFixed(4)}, not 1.`);
    }
    if (pool.cards.length && !pool.slots.some((s) => 'card' in s.kinds)) problems.push(`Pool "${id}" lists cards but no slot has "card", so they never drop.`);
    for (const c of pool.cards) if (!CARDS[c]) problems.push(`Pool "${id}" lists an unknown card "${c}".`);
    if (pool.coinsMin > pool.coinsMax) problems.push(`Pool "${id}" has coinsMin above coinsMax.`);
  }
  for (const e of Object.values(ENEMIES)) if (e.loot && !LOOT[e.loot]) problems.push(`Enemy "${e.id}" uses an unknown loot pool "${e.loot}".`);
  for (const g of Object.values(GEAR)) if (g.rarity && !RARITIES[g.rarity]) problems.push(`Item "${g.id}" has an unknown rarity "${g.rarity}".`);
  return problems;
}
