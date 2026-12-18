import { describe, expect, it } from 'vitest';
import { heroReach } from '../../src/engine/board';
import { REWARDS } from '../../src/engine/data';
import { apply, newRun } from '../../src/engine/game';
import { key, parseKey } from '../../src/engine/hex';
import { coins, lootGrid } from '../../src/engine/inventory';
import { priceOf } from '../../src/engine/loot';
import { menderPrice, rewardLeftBehind } from '../../src/engine/rewards';
import { carryGrids, inGrid } from '../../src/engine/stash';
import type { GameState } from '../../src/engine/types';
import { arrive, beside, doorOf, equip, freeMove, giveCoins, run, where } from '../helpers';

describe('prep room rewards', () => {
  it('have a mender and a reward that varies by run', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = newRun(seed);
      const stairs = Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'stairs')!;
      s.enemies = []; s.tiles[stairs].revealed = true; s.hero.at = parseKey(stairs);
      const here = Object.values(run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'descend' }).objects).map((o) => o.kind);
      expect(here).toHaveLength(2);
      expect(here).toContain('mender');
      here.forEach((k) => kinds.add(k));
    }
    expect([...kinds].sort()).toEqual(['mender', 'rewardChest', 'shop', 'shrine']);
  });

  it('warn before a move onto the door leaves the reward behind', () => {
    const next = (a: GameState) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; };
    const chest = run(arrive('rewardChest', next), freeMove);
    expect(rewardLeftBehind(chest, false, doorOf(chest))).toBe('rewardChest');
    expect(rewardLeftBehind(chest, false, chest.hero.at)).toBeNull();
    // Opening the shop's window counts, even without buying anything.
    const shop = beside(arrive('shop'), 'shop');
    const browsed = run(shop, { type: 'lookAt', at: key(where(shop, 'shop')) });
    for (const t of [shop, browsed]) t.hero.at = { ...doorOf(t), q: doorOf(t).q - 1 };
    expect(rewardLeftBehind(run(shop, freeMove), false, doorOf(shop))).toBe('shop');
    expect(rewardLeftBehind(run(browsed, freeMove), false, doorOf(browsed))).toBeNull();
    // So does opening the chest, even when its loot is left inside.
    const opened = run(beside(arrive('rewardChest'), 'rewardChest'), { type: 'openChest' });
    opened.hero.at = { ...doorOf(opened), q: doorOf(opened).q - 1 };
    expect(rewardLeftBehind(run(opened, freeMove), false, doorOf(opened))).toBeNull();
    const shrine = run(arrive('shrine', next), freeMove);
    shrine.objects[key(where(shrine, 'shrine'))].used = true;
    expect(rewardLeftBehind(shrine, false, doorOf(shrine))).toBeNull();
  });

  it('have objects that block movement and are used from an adjacent hex', () => {
    const s = arrive('rewardChest', (a) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    expect(() => apply(s, { type: 'openChest' })).toThrow('Move next to it');
    const t = apply(beside(s, 'rewardChest'), freeMove);
    expect(heroReach(t, 4, true).has(key(where(t, 'rewardChest')))).toBe(false);
    expect(Object.values(apply(t, { type: 'openChest' }).objects).find((o) => o.kind === 'rewardChest')!.used).toBe(true);
  });

  it('have a chest that opens once into a loot container, without taking anything for the player', () => {
    const found = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = beside(arrive('rewardChest', (a) => { a.rng = seed * 7919; }), 'rewardChest');
      const t = apply(s, { type: 'openChest' });
      const chest = Object.values(t.objects).find((o) => o.kind === 'rewardChest')!;
      expect(t.containers[chest.container!].name).toBe('Floor 2 reward chest');
      const inside = inGrid(t.inv, lootGrid(chest.container!));
      expect(inside.length).toBeGreaterThan(0);
      for (const i of inside) found.add(i.card ? 'card' : i.gear === 'coins' ? 'coins' : 'item');
      expect(carryGrids(t.inv).flatMap((g) => inGrid(t.inv, g))).toEqual([]);
      expect(() => apply(t, { type: 'openChest' })).toThrow();
    }
    expect([...found].sort()).toEqual(['card', 'coins', 'item']);
  });

  it('have a shop that sells each item once, into the backpack', () => {
    const price = priceOf({ gear: 'honed-edge' });
    const s = beside(arrive('shop', (a) => { giveCoins(a, price); equip(a, 'satchel', 'backpack'); }), 'shop');
    const t = apply(s, { type: 'buyItem', index: 0 });
    expect(coins(t)).toBe(0);
    expect(t.inv.things.find((i) => i.gear === 'honed-edge')!.at).toMatchObject({ grid: expect.stringMatching(/^bag:/) });
    expect(() => apply(t, { type: 'buyItem', index: 0 })).toThrow();
    expect(() => apply(t, { type: 'buyItem', index: 1 })).toThrow('afford');
    expect(() => apply(s, { type: 'buyItem', index: 5 })).toThrow('not for sale');
    // Without a backpack the sword does not fit in a pocket, and nothing is paid.
    const poor = beside(arrive('shop', (a) => giveCoins(a, price)), 'shop');
    expect(() => apply(poor, { type: 'buyItem', index: 0 })).toThrow('no room');
  });

  it('have a shrine that heals and restores a chosen lost card, once', () => {
    const s = beside(arrive('shrine', (a) => { a.hero.hp = 2; a.hand = a.hand.filter((c) => c !== 'arc-crossbow'); a.lost = ['arc-crossbow']; }), 'shrine');
    expect(() => apply(s, { type: 'useShrine', recover: null })).toThrow();
    const t = apply(s, { type: 'useShrine', recover: 'arc-crossbow' });
    expect([t.hero.hp, t.lost]).toEqual([2 + REWARDS.shrine.heal, []]);
    expect(t.hand).toContain('arc-crossbow');
    expect(() => apply(t, { type: 'useShrine', recover: null })).toThrow();
  });

  it('have a mender whose prices rise with every purchase', () => {
    const { heal, healPrice, cardPrice, priceStep } = REWARDS.mender;
    const s = beside(arrive('rewardChest', (a) => { giveCoins(a, 30); a.hero.hp = 1; a.hand = a.hand.filter((c) => c !== 'arc-crossbow'); a.lost = ['arc-crossbow']; }), 'mender');
    let t = apply(s, { type: 'buyHealing' });
    expect([t.hero.hp, coins(t)]).toEqual([1 + heal, 30 - healPrice]);
    t = apply(t, { type: 'buyCard', card: 'arc-crossbow' });
    expect([t.lost, coins(t)]).toEqual([[], 30 - healPrice - cardPrice - priceStep]);
    expect(menderPrice(t, 'heal')).toBe(healPrice + 2 * priceStep);
    t.hero.hp = t.hero.maxHp;
    expect(() => apply(t, { type: 'buyHealing' })).toThrow('full health');
    t.hero.hp = 1; t.inv.things = t.inv.things.filter((i) => i.gear !== 'coins');
    expect(() => apply(t, { type: 'buyHealing' })).toThrow('afford');
  });
});
