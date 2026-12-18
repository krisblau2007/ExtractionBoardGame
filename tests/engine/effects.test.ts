import { describe, expect, it } from 'vitest';
import { HERO } from '../../src/engine/data';
import { effectTotal } from '../../src/engine/effects';
import { apply } from '../../src/engine/game';
import type { Action } from '../../src/engine/types';
import { arena, foe, HUSK, rigMods, run } from '../helpers';

describe('buffs and debuffs', () => {
  /** A husk next to the hero that shambles (initiative 50, attack 2) every round. */
  const fight = () => arena((a) => {
    a.enemies = [foe('husk', { q: 1, r: 0 })];
    a.enemyDecks = { husk: Array(9).fill(HUSK.shamble), arbalist: Array(9).fill(0) };
    rigMods(a);
  });
  const bulwark: Action[] = [
    { type: 'playCard', card: 'bulwark-surge' },
    { type: 'attack', basic: false, target: null },
    { type: 'move', basic: false, to: { q: 0, r: 0 } },
  ];

  it('adds two shields together, removing 2 damage', () => {
    const s = run(fight(), ...bulwark);
    expect(effectTotal(s.hero, 'shield')).toBe(2);
    expect(run(s, { type: 'endTurn' }).hero.hp).toBe(HERO.hp);
    s.enemyMods.draw = Array(20).fill('+1');
    expect(run(s, { type: 'endTurn' }).hero.hp).toBe(HERO.hp - 1);
  });

  it('last until the end of the next turn, before slower enemies act', () => {
    let s = run(fight(), ...bulwark, { type: 'endTurn' });
    expect([s.round, effectTotal(s.hero, 'shield')]).toEqual([2, 2]);
    s = run(s, { type: 'playCard', card: 'rivet-lance' });
    expect(effectTotal(s.hero, 'shield')).toBe(2);
    s = run(s, { type: 'endTurn' });
    expect([effectTotal(s.hero, 'shield'), s.hero.hp]).toEqual([0, HERO.hp - 2]);
  });

  it('still apply to faster enemies on the next turn', () => {
    let s = run(fight(), ...bulwark, { type: 'endTurn' });
    s = run(s, { type: 'playCard', card: 'emergency-seal' }); // 60, so the husk goes first
    expect(s.hero.hp).toBe(HERO.hp);
  });

  it('let shield and exposed offset each other, each on its own timer', () => {
    let s = run(fight(), { type: 'playCard', card: 'thruster-leap' }, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    expect(s.hero.hp).toBe(HERO.hp - 3);
    s = run(s, ...bulwark);
    expect([effectTotal(s.hero, 'shield'), effectTotal(s.hero, 'exposed')]).toEqual([2, 1]);
    s = run(s, { type: 'endTurn' });
    expect([effectTotal(s.hero, 'shield'), effectTotal(s.hero, 'exposed'), s.hero.hp]).toEqual([2, 0, HERO.hp - 3]);
  });

  it('count a long rest as a turn', () => {
    let s = run(fight(), ...bulwark, { type: 'endTurn' });
    s.discard.push(s.hand.pop()!);
    s = run(s, { type: 'longRest' }, { type: 'restLose', card: 'bulwark-surge' });
    expect([s.hero.hp, effectTotal(s.hero, 'shield')]).toEqual([HERO.hp, 0]);
  });

  it('work on enemies too, until the end of their next turn', () => {
    let s = fight();
    s.enemies[0].effects = [{ kind: 'shield', amount: 1, turns: 1 }, { kind: 'shield', amount: 1, turns: 1 }];
    s = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'attack', basic: false, target: 'husk@1,0' });
    expect(s.enemies[0].hp).toBe(49);
    expect(run(s, { type: 'endTurn' }).enemies[0].effects).toEqual([]);
  });

  it('wear off an enemy whose attack was negated', () => {
    let s = fight();
    s.enemies[0].effects = [{ kind: 'exposed', amount: 1, turns: 1 }];
    s = run(s, { type: 'playCard', card: 'rivet-lance' });
    s = apply(apply(s, { type: 'endTurn' }), { type: 'defend', lose: ['arc-crossbow'] });
    expect([s.hero.hp, s.enemies[0].effects]).toEqual([HERO.hp, []]);
  });
});
