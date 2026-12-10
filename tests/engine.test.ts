import { describe, expect, it } from 'vitest';
import { canSee, heroReach, inReach } from '../src/engine/board';
import { FLOOR, HERO, MODIFIERS } from '../src/engine/data';
import { apply, canExtract, keptXp, modified, newRun } from '../src/engine/game';
import { distance, key, neighbors, parseKey, round, type Hex } from '../src/engine/hex';
import type { Action, GameState, Unit } from '../src/engine/types';
import { playRun } from './bot';

/** An open, empty 11-by-11 board with the hero in the middle. */
function arena(edit: (s: GameState) => void = () => {}): GameState {
  const s = newRun(1);
  s.tiles = {};
  s.loot = {};
  s.hidden = [];
  s.enemies = [];
  for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) s.tiles[key({ q, r })] = { kind: 'floor', revealed: true };
  s.hero.at = { q: 0, r: 0 };
  edit(s);
  return s;
}
const foe = (type: string, at: Hex, hp = 50): Unit => ({ id: `${type}@${key(at)}`, type, at, hp, maxHp: hp });
const run = (s: GameState, ...actions: Action[]) => actions.reduce(apply, s);
/** Action indexes in enemies.json. */
const HUSK = { shamble: 0, lurch: 2, seize: 4 };
const rig = (s: GameState, husk: number) => { s.enemyDecks = { husk: [0, husk], arbalist: [0, 0] }; };
const rigMods = (s: GameState) => { s.heroMods.draw = Array(20).fill('0'); s.enemyMods.draw = Array(20).fill('0'); };

describe('hexes', () => {
  it('rounds to the nearest hex', () => {
    expect(round(1.1, -0.1)).toEqual({ q: 1, r: 0 });
    for (const n of neighbors({ q: 2, r: -3 })) expect(distance({ q: 2, r: -3 }, n)).toBe(1);
  });
});

describe('floor map', () => {
  it('is rectangular and starts with only the first room revealed', () => {
    expect(new Set(FLOOR.rows.map((r) => r.length)).size).toBe(1);
    const s = newRun(1);
    expect(s.enemies).toHaveLength(1);
    expect(s.hidden).toHaveLength(5);
    expect(Object.values(s.tiles).filter((t) => t.revealed && t.kind === 'door')).toHaveLength(1);
    expect(Object.values(s.tiles).some((t) => t.revealed && t.kind === 'extraction')).toBe(false);
  });
});

describe('cards', () => {
  it('plays one card, uses both halves in either order, then discards it', () => {
    for (const flip of [false, true]) {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; });
      const halves: Action[] = [{ type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'move', basic: false, to: { q: 0, r: 1 } }];
      const t = run(s, { type: 'playCard', card: 'rivet-lance' }, ...(flip ? halves.reverse() : halves));
      expect(() => apply(t, halves[0])).toThrow();
      expect(() => apply(t, { type: 'playCard', card: 'arc-crossbow' })).toThrow();
      const end = apply(t, { type: 'endTurn' });
      expect(end.discard).toEqual(['rivet-lance']);
      expect(end.hand).toHaveLength(6);
    }
  });

  it('loses a card only if its lost half is used', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; });
    const t = apply(s, { type: 'playCard', card: 'overcharged-maul' });
    const full = run(t, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    const basic = run(t, { type: 'attack', basic: true, target: 'husk@1,0' }, { type: 'endTurn' });
    expect(full.lost).toEqual(['overcharged-maul']);
    expect(basic.discard).toEqual(['overcharged-maul']);
  });

  it('gives 28 turns from 7 cards with short rests and no lost halves', () => {
    let s = arena();
    let turns = 0;
    while (s.phase !== 'failed') {
      if (s.hand.length) { s = run(s, { type: 'playCard', card: s.hand[0] }, { type: 'endTurn' }); turns++; }
      else s = apply(s, { type: 'shortRest' });
    }
    expect(turns).toBe(28);
    expect(s.failReason).toBe('You ran out of cards.');
  });

  it('long rest loses the chosen card, heals and takes a round', () => {
    const s = arena((a) => { a.hero.hp = 5; a.discard = ['rivet-lance', 'arc-crossbow']; a.hand = []; });
    const t = apply(s, { type: 'longRest', lose: 'arc-crossbow' });
    expect(t.hand).toEqual(['rivet-lance']);
    expect(t.lost).toEqual(['arc-crossbow']);
    expect(t.hero.hp).toBe(5 + HERO.longRestHeal);
    expect(t.round).toBe(2);
  });

  it('does not change the previous state', () => {
    const s = newRun(3);
    const before = JSON.stringify(s);
    apply(s, { type: 'playCard', card: 'rivet-lance' });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('combat', () => {
  it('has a 20-card modifier deck and applies modifiers', () => {
    expect(MODIFIERS).toHaveLength(20);
    expect([modified(3, 'miss'), modified(3, 'x2'), modified(1, '-2'), modified(3, '+1')]).toEqual([0, 6, 0, 4]);
  });

  it('gives ranged attacks disadvantage against adjacent targets', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; a.heroMods.draw = ['miss', 'x2']; });
    const t = run(s, { type: 'playCard', card: 'arc-crossbow' });
    t.heroMods.draw = ['miss', 'x2'];
    expect(apply(t, { type: 'attack', basic: false, target: 'husk@1,0' }).enemies[0].hp).toBe(50);
  });

  it('hits every adjacent enemy with an area attack, and dead enemies drop a coin', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 }, 2), foe('husk', { q: -1, r: 0 }, 2), foe('husk', { q: 3, r: 0 }, 2)]; });
    const t = apply(s, { type: 'playCard', card: 'sweeping-glaive' });
    t.enemies[0].at = { q: 1, r: 0 }; t.enemies[1].at = { q: -1, r: 0 }; t.enemies[2].at = { q: 3, r: 0 };
    rigMods(t);
    const u = apply(t, { type: 'attack', basic: false, target: t.enemies[0].id });
    expect(u.enemies).toHaveLength(1);
    expect(u.loot['1,0']).toBe(1);
  });

  it('acts in initiative order, with the player first on ties', () => {
    const go = (husk: number, card: string) => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, husk); rigMods(a); });
      return apply(s, { type: 'playCard', card });
    };
    expect(go(HUSK.lurch, 'rivet-lance').hero.hp).toBe(HERO.hp - 1); // 20 before 30
    expect(go(HUSK.shamble, 'rivet-lance').hero.hp).toBe(HERO.hp); // 50 after 30
  });

  it('reduces damage with shield until the round ends', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); });
    const t = run(s, { type: 'playCard', card: 'bulwark-surge' }, { type: 'attack', basic: false, target: null }, { type: 'endTurn' });
    expect(t.hero.hp).toBe(HERO.hp - 1);
    expect(t.heroShield).toBe(0);
  });

  it('keeps enemies that cannot attack this round from attacking', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.seize); });
    expect(run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' }).hero.hp).toBe(HERO.hp);
  });
});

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
    const s = newRun(1);
    s.enemies = [];
    const [door] = Object.entries(s.tiles).find(([, t]) => t.revealed && t.kind === 'door')!;
    s.hero.at = { q: parseKey(door).q - 1, r: parseKey(door).r };
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'move', basic: false, to: parseKey(door) });
    expect(t.enemies).toHaveLength(3);
    expect(t.moving).toEqual({ left: 2, jump: false });
  });

  it('lets closed doors block sight', () => {
    const s = arena((a) => { a.tiles['1,0'] = { kind: 'door', open: false, revealed: true }; });
    expect(canSee(s, s.hero.at, { q: 2, r: 0 })).toBe(false);
    s.tiles['1,0'].open = true;
    expect(canSee(s, s.hero.at, { q: 2, r: 0 })).toBe(true);
  });
});

describe('ending a run', () => {
  it('extracts only from the extraction point', () => {
    const s = apply(arena((a) => { a.xp = 5; }), { type: 'playCard', card: 'rivet-lance' });
    expect(() => apply(s, { type: 'extract' })).toThrow();
    s.tiles['0,0'].kind = 'extraction';
    expect(canExtract(s)).toBe(true);
    const t = apply(s, { type: 'extract' });
    expect([t.phase, keptXp(t)]).toEqual(['extracted', 5]);
  });

  it('keeps half the experience on death', () => {
    const s = arena((a) => { a.hero.hp = 1; a.xp = 5; a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); });
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect([t.phase, keptXp(t)]).toEqual(['failed', 2]);
  });
});

describe('whole runs', () => {
  it('replays identically from the same seed', () => {
    const { s, actions } = playRun(newRun(42));
    expect(actions.reduce(apply, newRun(42))).toEqual(s);
  });

  it('stays consistent over 300 bot runs', () => {
    const tally: Record<string, number> = {};
    let rounds = 0, hp = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { s } = playRun(newRun(seed), (st) => {
        const cards = [...st.hand, ...st.discard, ...st.lost, ...(st.active ? [st.active] : [])];
        expect(cards.sort()).toEqual([...HERO.deck].sort());
        const spots = [st.hero, ...st.enemies].map((u) => key(u.at));
        expect(new Set(spots).size).toBe(spots.length);
        for (const u of st.enemies) {
          expect(st.tiles[key(u.at)].kind).not.toBe('obstacle');
          expect(inReach(st, u.at, u.at, 0)).toBe(true);
        }
      });
      const k = s.failReason ?? 'Extracted';
      tally[k] = (tally[k] ?? 0) + 1;
      rounds += s.round; hp += s.hero.hp;
    }
    console.log(tally, 'average rounds', rounds / 300, 'hp', hp / 300);
    expect(tally.Extracted).toBeGreaterThan(30);
  });
});
