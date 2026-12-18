import { describe, expect, it } from 'vitest';
import { canSee, heroReach } from '../../src/engine/board';
import { key, neighbors } from '../../src/engine/hex';
import { arena } from '../helpers';

describe('movement', () => {
  it('charges 2 for difficult hexes and blocks obstacles unless jumping', () => {
    const s = arena((a) => {
      for (const n of neighbors(a.hero.at)) a.tiles[key(n)].kind = 'obstacle';
      a.tiles['1,0'].kind = 'difficult';
    });
    expect(heroReach(s, 1, false).size).toBe(0);
    expect([...heroReach(s, 2, false).keys()]).toEqual(['1,0']);
    const jump = heroReach(s, 2, true);
    expect(jump.has('0,2')).toBe(true);
    expect(jump.has('0,1')).toBe(false);
  });
});

describe('sight', () => {
  it('lets closed doors block sight', () => {
    const s = arena((a) => { a.tiles['1,0'] = { kind: 'door', open: false, revealed: true }; });
    expect(canSee(s, s.hero.at, { q: 2, r: 0 })).toBe(false);
    s.tiles['1,0'].open = true;
    expect(canSee(s, s.hero.at, { q: 2, r: 0 })).toBe(true);
  });
});
