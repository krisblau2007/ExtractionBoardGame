import { LOOT, rarityOf, rollPool, type Drop } from '../../src/engine/loot';
import { GEAR, itemValue } from '../../src/engine/stash';

/** What one loot pool gives, averaged over many rolls. */
export interface PoolStats {
  pool: string;
  coins: number;
  items: number;
  /** Items that are worn or held: everything but consumables, trinkets, cards and sleeves. */
  gear: number;
  trinkets: number;
  /** Share of rolls with no item, only coins or nothing. */
  noItem: number;
  /** Vendor value of the items, coins left out. */
  itemValue: number;
  /** Coins plus item value. */
  total: number;
  /** Share of rolls with at least one item of this rarity or better. */
  rarePlus: number;
  epicPlus: number;
}

const TIER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const NOT_GEAR = ['consumable', 'trinket', 'card', 'sleeve', 'coins'];
const kindOf = (d: Drop) => GEAR[d.gear].kind;

/** Rolls every pool `rolls` times from a fixed seed, so results only change when the pools or items do. */
export function poolStats(rolls = 20_000): PoolStats[] {
  return Object.keys(LOOT).map((pool) => {
    const holder = { rng: 12345 };
    const sum = { coins: 0, items: 0, gear: 0, trinkets: 0, noItem: 0, itemValue: 0, rarePlus: 0, epicPlus: 0 };
    for (let i = 0; i < rolls; i++) {
      const drops = rollPool(holder, pool);
      const items = drops.filter((d) => d.gear !== 'coins');
      const best = Math.max(-1, ...items.map((d) => TIER.indexOf(rarityOf(d))));
      sum.coins += drops.filter((d) => d.gear === 'coins').reduce((n, d) => n + (d.count ?? 0), 0);
      sum.items += items.length;
      sum.gear += items.filter((d) => !NOT_GEAR.includes(kindOf(d))).length;
      sum.trinkets += items.filter((d) => kindOf(d) === 'trinket').length;
      sum.noItem += items.length ? 0 : 1;
      sum.itemValue += items.reduce((n, d) => n + itemValue(d.gear, d.card), 0);
      sum.rarePlus += best >= 2 ? 1 : 0;
      sum.epicPlus += best >= 3 ? 1 : 0;
    }
    const avg = (n: number) => n / rolls;
    return {
      pool, coins: avg(sum.coins), items: avg(sum.items), gear: avg(sum.gear), trinkets: avg(sum.trinkets), noItem: avg(sum.noItem),
      itemValue: avg(sum.itemValue), total: avg(sum.coins + sum.itemValue), rarePlus: avg(sum.rarePlus), epicPlus: avg(sum.epicPlus),
    };
  });
}

/** The stats as a markdown table. */
export function poolTable(stats = poolStats()): string[] {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return [
    '| Pool | Coins | Items | Gear | Trinkets | No item | Item value | Total value | Rare or better | Epic or better |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...stats.map((s) => `| ${s.pool} | ${s.coins.toFixed(1)} | ${s.items.toFixed(2)} | ${s.gear.toFixed(2)} | ${s.trinkets.toFixed(2)} | ${pct(s.noItem)} | ${s.itemValue.toFixed(1)} | ${s.total.toFixed(1)} | ${pct(s.rarePlus)} | ${pct(s.epicPlus)} |`),
  ];
}
