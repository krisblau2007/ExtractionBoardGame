import { describe, expect, it } from 'vitest';
import { ENEMIES, HERO } from '../../src/engine/data';
import { enemyThreat } from '../../src/engine/enemies';
import { apply } from '../../src/engine/game';
import { distance, type Hex, key, neighbors, parseKey } from '../../src/engine/hex';
import type { EnemyStep, GameState } from '../../src/engine/types';
import { arena, foe, HUSK, rig, rigMods, run } from '../helpers';

describe('enemy actions', () => {
  it('keeps enemies that cannot attack this round from attacking', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.seize); });
    expect(run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' }).hero.hp).toBe(HERO.hp);
  });
});

describe('enemy reach', () => {
  const ARB = { loose: 0, snap: 2 };
  it('shows base numbers before the round is revealed', () => {
    const s = arena((a) => { a.enemies = [foe('arbalist', { q: 3, r: 0 })]; });
    const t = enemyThreat(s, s.enemies[0]);
    expect([t.revealed, t.move, t.attack, t.range]).toEqual([false, 2, 2, 3]);
  });

  it('shades what a ranged enemy hits from where it stands apart from what it hits after moving', () => {
    const s = arena((a) => { a.enemies = [foe('arbalist', { q: 3, r: 0 })]; });
    const t = enemyThreat(s, s.enemies[0]);
    expect(t.near).toContain('0,0');
    expect(t.near).not.toContain('-1,0');
    expect(t.far).toContain('-2,0');
    expect(t.far).not.toContain('-3,0');
    expect(t.near.filter((k) => t.far.includes(k))).toEqual([]);
    expect(t.reach).toEqual(expect.arrayContaining(['3,0', '2,0', '1,0']));
    expect(t.reach).not.toContain('0,0');
  });

  it('shades everything a melee enemy can hit in the lighter shade, the hexes beside it included', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 3, r: 0 })]; });
    const t = enemyThreat(s, s.enemies[0]);
    expect(t.near).toEqual([]);
    for (const n of neighbors({ q: 3, r: 0 })) expect(t.far).toContain(key(n));
    expect(t.far).toContain('0,0');
  });

  /** Gives the first action of an enemy type these steps for the test. */
  const withSteps = (type: string, steps: EnemyStep[], test: () => void) => {
    const a = ENEMIES[type].actions[0];
    a.steps = steps;
    try { test(); } finally { delete a.steps; }
  };
  const revealedFoe = (type: string, at: Hex) => run(arena((a) => { a.enemies = [foe(type, at)]; a.enemyDecks = { husk: [0, 0], arbalist: [0, 0] }; rigMods(a); }), { type: 'playCard', card: 'rivet-lance' });

  it('shades only the first attack dark when an enemy attacks before it moves', () => {
    withSteps('arbalist', ['attack', 'move'], () => {
      const t = enemyThreat(revealedFoe('arbalist', { q: 3, r: 0 }), foe('arbalist', { q: 3, r: 0 }));
      expect([t.near.length > 0, t.far, t.reach.length > 1]).toEqual([true, [], true]);
    });
    withSteps('husk', ['attack', 'move'], () => {
      const t = enemyThreat(revealedFoe('husk', { q: 3, r: 0 }), foe('husk', { q: 3, r: 0 }));
      expect(t.near).toEqual([]);
      expect(t.far.sort()).toEqual(neighbors({ q: 3, r: 0 }).map(key).sort());
    });
  });

  it('shades attack, move, attack: dark for the first, light for the second', () => {
    withSteps('arbalist', ['attack', 'move', 'attack'], () => {
      const t = enemyThreat(revealedFoe('arbalist', { q: 3, r: 0 }), foe('arbalist', { q: 3, r: 0 }));
      expect(t.near).toContain('0,0');
      expect(t.far).toContain('-2,0');
    });
  });

  it('acts in the order of its steps, attacking twice', () => {
    withSteps('husk', ['attack', 'move', 'attack'], () => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; a.enemyDecks = { husk: [0, 0], arbalist: [0, 0] }; rigMods(a); });
      const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
      expect(t.hero.hp).toBe(HERO.hp - 4);
      expect(t.underway).toBeNull();
    });
  });

  it('waits for the player to respond between attacks, then carries on', () => {
    withSteps('husk', ['attack', 'move', 'attack'], () => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; a.enemyDecks = { husk: [0, 0], arbalist: [0, 0] }; rigMods(a); a.hand = ['rivet-lance', 'arc-crossbow', 'bulwark-surge']; });
      let t = apply(apply(s, { type: 'playCard', card: 'rivet-lance' }), { type: 'endTurn' });
      expect(t.phase).toBe('defend');
      t = apply(t, { type: 'defend', lose: ['arc-crossbow'] });
      expect(t.phase).toBe('defend');
      t = apply(t, { type: 'defend', lose: [] });
      expect(t.hero.hp).toBe(HERO.hp - 2);
    });
  });

  /** A one-hex-wide corridor along r = 0, with a trap at 2,0. */
  const corridor = (edit: (s: GameState) => void) => arena((a) => {
    for (const k of Object.keys(a.tiles)) if (parseKey(k).r !== 0) delete a.tiles[k];
    a.tiles['2,0'].kind = 'trap';
    a.enemyDecks = { husk: [0, 0], arbalist: [0, 0] };
    rigMods(a);
    edit(a);
  });

  it('walks an enemy through a trap when that is its only way to attack this turn', () => {
    const s = corridor((a) => { a.enemies = [foe('husk', { q: 3, r: 0 })]; });
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect(t.enemies[0].at).toEqual({ q: 1, r: 0 });
    expect(t.enemies[0].hp).toBe(50 - 3);
    expect(t.tiles['2,0'].kind).toBe('floor');
    expect(t.hero.hp).toBe(HERO.hp - 2);
  });

  it('keeps an enemy off a trap when it could not attack anyway, and kills it on one', () => {
    const far = corridor((a) => { a.enemies = [foe('husk', { q: 4, r: 0 })]; });
    const t = run(far, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    // Crossing the trap would not bring it into reach, so it comes as close as it can and stops before it.
    expect(t.enemies[0].at).toEqual({ q: 3, r: 0 });
    expect(t.tiles['2,0'].kind).toBe('trap');
    const weak = corridor((a) => { a.enemies = [foe('husk', { q: 3, r: 0 }, 2)]; a.xp = 0; });
    const u = run(weak, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect([u.enemies.length, u.hero.hp, u.xp]).toEqual([0, HERO.hp, 0]);
  });

  it('prefers a way around a trap', () => {
    // Lurch is Move 3: enough to go around.
    const s = arena((a) => { a.tiles['2,0'].kind = 'trap'; a.enemies = [foe('husk', { q: 3, r: 0 })]; a.enemyDecks = { husk: [0, HUSK.lurch], arbalist: [0, 0] }; rigMods(a); });
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect(t.tiles['2,0'].kind).toBe('trap');
    expect(distance(t.enemies[0].at, t.hero.at)).toBe(1);
  });

  it('follows the action drawn, with its range change, and attacks with it', () => {
    const arbalist = ENEMIES.arbalist.actions[ARB.loose];
    arbalist.range = 1;
    try {
      const s = arena((a) => { a.enemies = [foe('arbalist', { q: 4, r: 0 })]; a.enemyDecks = { arbalist: [0, ARB.loose] }; rigMods(a); });
      const t = run(s, { type: 'playCard', card: 'rivet-lance' });
      const threat = enemyThreat(t, t.enemies[0]);
      expect([threat.revealed, threat.range]).toEqual([true, 4]);
      // In range 4 already, so it shoots without moving.
      const u = run(t, { type: 'endTurn' });
      expect(u.enemies[0].at).toEqual({ q: 4, r: 0 });
      expect(u.hero.hp).toBe(HERO.hp - 2);
    } finally {
      delete arbalist.range;
    }
  });

  it('shows no attack shading for an action with no attack', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 3, r: 0 })]; rig(a, HUSK.seize); }), { type: 'playCard', card: 'rivet-lance' });
    const t = enemyThreat(s, s.enemies[0]);
    expect([t.attack, t.near.length, t.far.length]).toEqual([null, 0, 0]);
  });
});
