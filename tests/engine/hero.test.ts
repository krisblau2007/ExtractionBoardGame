import { describe, expect, it } from 'vitest';
import { heroReach } from '../../src/engine/board';
import { HERO } from '../../src/engine/data';
import { apply } from '../../src/engine/game';
import { key, parseKey } from '../../src/engine/hex';
import { arena, fixedRun, foe, rigMods, run } from '../helpers';

describe('attacking', () => {
  it('hits every adjacent enemy with an area attack', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 }, 2), foe('husk', { q: -1, r: 0 }, 2), foe('husk', { q: 3, r: 0 }, 2)]; });
    const t = run(s, { type: 'playCard', card: 'sweeping-glaive' });
    t.enemies[0].at = { q: 1, r: 0 }; t.enemies[1].at = { q: -1, r: 0 }; t.enemies[2].at = { q: 3, r: 0 };
    rigMods(t);
    const u = apply(t, { type: 'attack', basic: false, target: t.enemies[0].id });
    expect(u.enemies).toHaveLength(1);
  });
});

describe('movement', () => {
  it('can split a move but cannot exceed it', () => {
    const t = run(arena(), { type: 'playCard', card: 'rivet-lance' }, { type: 'move', basic: false, to: { q: 2, r: 0 } });
    expect(() => apply(t, { type: 'move', basic: false, to: { q: 4, r: 0 } })).toThrow();
    const u = apply(t, { type: 'move', basic: false, to: { q: 3, r: 0 } });
    expect(u.hero.at).toEqual({ q: 3, r: 0 });
    expect(u.moving).toBeNull();
  });

  it('springs a trap once, and routes around traps when it can', () => {
    const s = arena((a) => { a.tiles['1,0'].kind = 'trap'; });
    const reach = heroReach(s, 3, false);
    expect(reach.get('2,0')!.path.map(key)).not.toContain('1,0');
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'move', basic: false, to: { q: 1, r: 0 } });
    expect(t.hero.hp).toBe(HERO.hp - 3);
    expect(t.tiles['1,0'].kind).toBe('floor');
  });

  it('opens doors, revealing the next room and its enemies', () => {
    const s = fixedRun();
    s.enemies = [];
    const [door] = Object.entries(s.tiles).find(([, t]) => t.revealed && t.kind === 'door')!;
    s.hero.at = { q: parseKey(door).q - 1, r: parseKey(door).r };
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'move', basic: false, to: parseKey(door) });
    expect(t.enemies).toHaveLength(3);
    expect(t.moving).toEqual({ left: 2, jump: false });
  });
});

describe('ending a move early', () => {
  it('gives up the rest of the move, but keeps the attack', () => {
    let s = run(arena(), { type: 'playCard', card: 'rivet-lance' });
    expect(() => apply(s, { type: 'stopMoving' })).toThrow('not partway');
    s = apply(s, { type: 'move', basic: false, to: { q: 1, r: 0 } });
    expect(s.moving).toEqual({ left: 2, jump: false });
    s = apply(s, { type: 'stopMoving' });
    expect([s.moving, s.usedMove, s.usedAttack]).toEqual([null, true, false]);
    expect(() => apply(s, { type: 'move', basic: false, to: { q: 2, r: 0 } })).toThrow('already moved');
  });
});
