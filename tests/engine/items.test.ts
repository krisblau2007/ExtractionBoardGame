import { describe, expect, it } from 'vitest';
import { CARDS, HERO } from '../../src/engine/data';
import { apply, newRun } from '../../src/engine/game';
import { attackHalf, moveHalf } from '../../src/engine/hero';
import { abilityState } from '../../src/engine/items';
import { create, newProfile, packForRun } from '../../src/engine/stash';
import type { GameState } from '../../src/engine/types';
import { arena, equip, run } from '../helpers';

describe('items', () => {
  const uidOf = (s: GameState, gear: string) => s.inv.things.find((t) => t.gear === gear)!.uid;

  it('boost the next attack or move once, and spent abilities come back on a long rest', () => {
    let s = arena((a) => { equip(a, 'honed-edge', 'hand-1'); equip(a, 'servo-greaves', 'boots'); });
    const edge = uidOf(s, 'honed-edge');
    expect(() => apply(s, { type: 'useItem', uid: edge, ability: 0 })).toThrow('Play a card first');
    s = run(s, { type: 'playCard', card: 'rivet-lance' });
    // Servo Greaves are permanent: always +1 move.
    expect(moveHalf(s, false).amount).toBe(CARDS['rivet-lance'].move!.amount + 1);
    s = apply(s, { type: 'useItem', uid: edge, ability: 0 });
    expect(attackHalf(s, false).amount).toBe(CARDS['rivet-lance'].attack!.amount + 2);
    expect(abilityState(s, edge, 0)).toBe('spent');
    expect(() => apply(s, { type: 'useItem', uid: edge, ability: 0 })).toThrow('Spent');
    s = run(s, { type: 'endTurn' });
    expect(abilityState(s, edge, 0)).toBe('spent');
    s.hand = []; s.discard = ['rivet-lance', 'arc-crossbow'];
    s = run(s, { type: 'longRest' }, { type: 'restLose', card: 'arc-crossbow' });
    expect(abilityState(s, edge, 0)).toBeNull();
  });

  it('use lost abilities once, until something restores them', () => {
    let s = arena((a) => {
      equip(a, 'field-kit', 'hand-2');
      const belt = equip(a, 'rope-belt', 'belt');
      create(a.inv, 'tinkers-oil', { grid: `belt:${belt.uid}`, x: 0, y: 0, turned: false });
      a.hero.hp = 4;
    });
    const kit = uidOf(s, 'field-kit');
    s = apply(s, { type: 'useItem', uid: kit, ability: 0 });
    expect([s.hero.hp, abilityState(s, kit, 0)]).toEqual([7, 'lost']);
    s = apply(s, { type: 'useItem', uid: uidOf(s, 'tinkers-oil'), ability: 0, picks: [`${kit}:0`] });
    expect(abilityState(s, kit, 0)).toBeNull();
    expect(s.inv.things.some((t) => t.gear === 'tinkers-oil')).toBe(false);
  });

  it('use consumables only from the belt, and some have several uses', () => {
    let s = arena((a) => {
      const belt = equip(a, 'leather-belt', 'belt');
      create(a.inv, 'field-medkit', { grid: `belt:${belt.uid}`, x: 0, y: 0, turned: false });
      create(a.inv, 'bandage', { grid: 'pocket-0', x: 0, y: 0, turned: false });
      a.hero.hp = 1;
    });
    expect(() => apply(s, { type: 'useItem', uid: uidOf(s, 'bandage'), ability: 0 })).toThrow('belt');
    const kit = uidOf(s, 'field-medkit');
    s = apply(s, { type: 'useItem', uid: kit, ability: 0 });
    s = apply(s, { type: 'useItem', uid: kit, ability: 0 });
    expect(s.hero.hp).toBe(7);
    s.hero.hp = 1;
    s = apply(s, { type: 'useItem', uid: kit, ability: 0 });
    expect(s.hero.hp).toBe(4);
    expect(s.inv.things.some((t) => t.uid === kit)).toBe(false);
  });

  it('let only consumables go on the belt', () => {
    const s = arena((a) => { equip(a, 'rope-belt', 'belt'); });
    const t = create(s.inv, 'brass-cog', { grid: 'pocket-0', x: 0, y: 0, turned: false });
    const belt = s.inv.things.find((x) => x.gear === 'rope-belt')!;
    expect(() => apply(s, { type: 'moveItem', uid: t.uid, to: { grid: `belt:${belt.uid}`, x: 0, y: 0, turned: false } })).toThrow('consumables');
  });

  it('do nothing while carried in the backpack', () => {
    const s = arena((a) => {
      const bag = equip(a, 'satchel', 'backpack');
      create(a.inv, 'servo-greaves', { grid: `bag:${bag.uid}`, x: 0, y: 0, turned: false });
    });
    expect(moveHalf(run(s, { type: 'playCard', card: 'rivet-lance' }), false).amount).toBe(3);
  });

  it('add health from the start of a run when worn into it', () => {
    const kit = packForRun(newProfile());
    create(kit, 'bastion-plate', { slot: 'body' });
    expect(newRun(1, kit).hero).toMatchObject({ hp: HERO.hp + 3, maxHp: HERO.hp + 3 });
  });
});
