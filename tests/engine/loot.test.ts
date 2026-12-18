import { afterEach, describe, expect, it } from 'vitest';
import { itemsOfKind, LOOT, rarityOf, rollPool } from '../../src/engine/loot';
import { restorePools, setPool, slot } from '../helpers';

afterEach(restorePools);

describe('loot pools', () => {
  it('roll coins, then one drop per slot, with coins in stacks of up to 99', () => {
    setPool('test', { coinsMin: 150, coinsMax: 150, slots: [slot(1, 'sleeve'), slot(1, 'sleeve')] });
    const drops = rollPool({ rng: 1 }, 'test');
    expect(drops).toEqual([{ gear: 'coins', count: 99 }, { gear: 'coins', count: 51 }, { gear: 'sleeve' }, { gear: 'sleeve' }]);
    setPool('test', { coinsMin: 0, coinsMax: 3, slots: [slot(0.5, 'sleeve')] });
    for (let seed = 1; seed < 60; seed++) {
      const d = rollPool({ rng: seed }, 'test');
      expect(d.filter((x) => x.gear !== 'coins').length).toBeLessThanOrEqual(1);
      expect(d.filter((x) => x.gear === 'coins').reduce((n, x) => n + x.count!, 0)).toBeLessThanOrEqual(3);
    }
  });

  it('fill each slot as often as its chance', () => {
    setPool('test', { slots: [slot(1, 'sleeve'), slot(0.5, 'sleeve')] });
    const h = { rng: 11 };
    const counts = Array.from({ length: 4000 }, () => rollPool(h, 'test').length);
    expect(Math.min(...counts)).toBe(1);
    expect(Math.max(...counts)).toBe(2);
    expect(counts.filter((n) => n === 2).length / 4000).toBeCloseTo(0.5, 1);
  });

  it('try a slot count times, each try with its own chance', () => {
    setPool('test', { slots: [{ ...slot(0.5, 'sleeve'), count: 4 }] });
    const h = { rng: 5 };
    const counts = Array.from({ length: 4000 }, () => rollPool(h, 'test').length);
    expect(Math.min(...counts)).toBe(0);
    expect(Math.max(...counts)).toBe(4);
    // Four tries at a half: 2 on average, all four 1 time in 16.
    expect(counts.reduce((n, c) => n + c, 0) / 4000).toBeCloseTo(2, 1);
    expect(counts.filter((n) => n === 4).length / 4000).toBeCloseTo(1 / 16, 1);
    expect(LOOT['prep-shop'].slots[0].count).toBe(3);
  });

  it('roll any item of the kinds listed, including items added to gear.json later', () => {
    expect(itemsOfKind('weapon').sort()).toEqual(['honed-edge', 'shortsword', 'warmaul']);
    expect(itemsOfKind('deckbox')).not.toContain('starter-deckbox');
    setPool('test', { slots: [slot(1, 'weapon')] });
    const seen = new Set<string>();
    for (let seed = 1; seed < 400; seed++) seen.add(rollPool({ rng: seed }, 'test')[0].gear);
    expect([...seen].sort()).toEqual(['honed-edge', 'shortsword', 'warmaul']);
  });

  it('pick each kind by its chance, with "card" picking from the pool\'s cards', () => {
    setPool('test', { cards: ['siphon-blade'], slots: [{ name: 'one', chance: 1, kinds: { amulet: 0.25, weapon: 0.5, card: 0.25 } }] });
    const holder = { rng: 3 };
    const tally: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const d = rollPool(holder, 'test')[0];
      const kind = d.card ? d.card : d.gear === 'cog-amulet' ? 'amulet' : 'weapon';
      tally[kind] = (tally[kind] ?? 0) + 1;
    }
    expect(tally.amulet / 4000).toBeCloseTo(0.25, 1);
    expect(tally.weapon / 4000).toBeCloseTo(0.5, 1);
    expect(tally['siphon-blade'] / 4000).toBeCloseTo(0.25, 1);
  });

  it('pick common items of a kind more often, and rarer ones more with a rarity bonus', () => {
    const share = (bonus: number) => {
      setPool('test', { rarityBonus: bonus, slots: [slot(1, 'weapon')] });
      const holder = { rng: 7 };
      let rare = 0;
      for (let i = 0; i < 2000; i++) if (rollPool(holder, 'test')[0].gear !== 'shortsword') rare++;
      return rare / 2000;
    };
    expect([rarityOf({ gear: 'shortsword' }), rarityOf({ gear: 'warmaul' }), rarityOf({ gear: 'honed-edge' })]).toEqual(['common', 'rare', 'rare']);
    // One common at weight 100 against two rares at 15.
    expect(share(0)).toBeCloseTo(30 / 130, 1);
    expect(share(2)).toBeGreaterThan(0.6);
  });

  it('never repeat an item when unique, as for a shop', () => {
    setPool('test', { slots: [{ ...slot(1, 'weapon', 'held'), count: 4 }] });
    for (let seed = 1; seed < 20; seed++) {
      expect(new Set(rollPool({ rng: seed }, 'test', true).map((d) => d.gear)).size).toBe(4);
    }
  });

  it('give each chest a gear slot and a trinket slot that mostly hold those', () => {
    const gear = (k: string) => !['trinket', 'consumable', 'card', 'sleeve'].includes(k);
    for (const id of ['chest', 'reward-chest']) {
      const named = (n: string) => LOOT[id].slots.find((s) => s.name === n)!;
      expect(Object.entries(named('gear').kinds).filter(([k]) => gear(k)).reduce((n, [, c]) => n + c, 0)).toBeGreaterThan(0.8);
      expect(named('trinket').kinds.trinket).toBeGreaterThanOrEqual(0.6);
    }
  });
});
