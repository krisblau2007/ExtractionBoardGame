import { describe, expect, it } from 'vitest';
import { FREE_MOVE, HERO } from '../../src/engine/data';
import { apply, canExtract, keptXp, newRun, turnOrder, undoKind } from '../../src/engine/game';
import { key, neighbors, parseKey, same } from '../../src/engine/hex';
import { coins } from '../../src/engine/inventory';
import { create } from '../../src/engine/stash';
import type { Action, GameState } from '../../src/engine/types';
import { arena, arrive, doorOf, equip, fixedRun, foe, freeMove, giveCoins, HUSK, rig, rigMods, run } from '../helpers';

describe('floor map', () => {
  it('starts with only the first room revealed', () => {
    const s = fixedRun();
    expect(s.enemies).toHaveLength(1);
    expect(s.hidden).toHaveLength(5);
    expect(Object.values(s.tiles).filter((t) => t.revealed && t.kind === 'door')).toHaveLength(1);
    expect(Object.values(s.tiles).some((t) => t.revealed && t.kind === 'extraction')).toBe(false);
  });

  it('is generated from the run\'s seed, the same every time', () => {
    const s = newRun(5);
    expect(s.floorSeed).not.toBeNull();
    expect(s.floorRooms).toHaveLength(3);
    expect(newRun(5).tiles).toEqual(s.tiles);
    expect(newRun(6).tiles).not.toEqual(s.tiles);
    expect(Object.values(s.tiles).filter((t) => t.revealed && t.kind === 'door')).toHaveLength(1);
    expect(s.hidden.length).toBeGreaterThan(0);
  });
});

describe('floors', () => {
  /** On the stairs of floor 1, with a card in play. */
  const onStairs = () => {
    const s = newRun(1);
    s.enemies = [];
    const [k] = Object.entries(s.tiles).find(([, t]) => t.kind === 'stairs')!;
    s.tiles[k].revealed = true;
    s.hero.at = parseKey(k);
    s.hero.hp = 7;
    giveCoins(s, 4);
    s.discard = ['arc-crossbow', 'bulwark-surge'];
    s.hand = ['rivet-lance', 'thruster-leap'];
    return apply(s, { type: 'playCard', card: 'rivet-lance' });
  };

  it('only allow extraction on the last floor', () => {
    expect(() => apply(onStairs(), { type: 'extract' })).toThrow();
  });

  it('carry health, cards and coins down, into a prep room', () => {
    const s = apply(onStairs(), { type: 'descend' });
    expect([s.phase, s.floor, s.prep, s.hero.hp, coins(s)]).toEqual(['choose', 1, true, 7, 4]);
    expect([s.hand, s.discard]).toEqual([['thruster-leap'], ['arc-crossbow', 'bulwark-surge', 'rivet-lance']]);
    expect(s.enemies).toEqual([]);
    const shown = Object.values(s.tiles).filter((t) => t.revealed);
    expect(shown.filter((t) => t.kind === 'door')).toHaveLength(1);
    expect(shown).toHaveLength(26);
  });

  it('let the hero rest unharmed in the prep room', () => {
    const s = run(onStairs(), { type: 'descend' }, { type: 'longRest' }, { type: 'restLose', card: 'arc-crossbow' });
    expect([s.phase, s.prep, s.hero.hp]).toEqual(['choose', true, 7 + HERO.longRestHeal]);
  });
});

describe('prep rooms', () => {
  it('allow the free move every turn without touching the piles', () => {
    let s = arrive();
    const piles = (t: GameState) => [t.hand, t.discard, t.lost];
    const before = piles(s);
    for (let i = 0; i < 5; i++) {
      s = run(s, freeMove);
      expect(() => apply(s, { type: 'attack', basic: true, target: null })).toThrow('no attack');
      s = run(s, { type: 'endTurn' });
      expect(piles(s)).toEqual(before);
    }
  });

  it('count down effects during free moves', () => {
    let s = arrive('rewardChest', (a) => { a.hero.effects = [{ kind: 'exposed', amount: 1, turns: 1 }]; });
    s = run(s, freeMove, { type: 'endTurn' });
    expect(s.hero.effects).toEqual([]);
  });

  it('vanish when the hero steps on the door, along with the free move', () => {
    const s = arrive('rewardChest', (a) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    const old = Object.keys(s.tiles).filter((k) => s.tiles[k].revealed && k !== key(doorOf(s)));
    const t = run(s, freeMove, { type: 'move', basic: false, to: doorOf(s) });
    expect([t.prep, t.objects, t.moving]).toEqual([false, {}, { left: 3, jump: false }]);
    for (const k of old) expect(t.tiles[k]).toBeUndefined();
    expect(t.enemies.length).toBeGreaterThan(0);
    // A free move already chosen keeps working past the door: only choosing it again is gone.
    const past = neighbors(doorOf(s)).find((n) => t.tiles[key(n)]?.kind === 'floor' && !t.enemies.some((e) => same(e.at, n)))!;
    const on = run(t, { type: 'move', basic: false, to: past });
    expect([on.hero.at, on.moving]).toEqual([past, { left: 2, jump: false }]);
    const u = run(t, { type: 'endTurn' });
    expect([...u.hand, ...u.discard, ...u.lost]).not.toContain(FREE_MOVE);
    expect(() => apply(u, freeMove)).toThrow();
  });

  it('never fail the run for lack of cards until the hero leaves', () => {
    const s = arrive('rewardChest', (a) => { a.lost = [...HERO.deck]; a.hand = []; a.discard = []; a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    expect(run(s, freeMove, { type: 'endTurn' }).phase).toBe('choose');
    const out = run(s, freeMove, { type: 'move', basic: false, to: doorOf(s) }, { type: 'endTurn' });
    expect(out.phase).toBe('failed');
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
    const t = run(s, { type: 'playCard', card: 'overcharged-maul' });
    const full = run(t, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    const basic = run(t, { type: 'attack', basic: true, target: 'husk@1,0' }, { type: 'endTurn' });
    expect(full.lost).toEqual(['overcharged-maul']);
    expect(basic.discard).toEqual(['overcharged-maul']);
  });

  it('does not change the previous state', () => {
    const s = newRun(3);
    const before = JSON.stringify(s);
    apply(s, { type: 'playCard', card: 'rivet-lance' });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('turn order', () => {
  it('acts in initiative order, with the player first on ties', () => {
    const go = (husk: number, card: string) => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, husk); rigMods(a); });
      return run(s, { type: 'playCard', card });
    };
    expect(go(HUSK.lurch, 'rivet-lance').hero.hp).toBe(HERO.hp - 1); // 20 before 30
    expect(go(HUSK.shamble, 'rivet-lance').hero.hp).toBe(HERO.hp); // 50 after 30
  });

  it('lists the turn order, hidden until a card is played', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 5, r: 0 })]; rig(a, HUSK.lurch); });
    expect(turnOrder(s).map((t) => t.initiative)).toEqual([null, null]);
    const t = apply(s, { type: 'playCard', card: 'rivet-lance' });
    expect(turnOrder(t).map((o) => [o.who, o.initiative])).toEqual([['husk', 20], ['hero', 30]]);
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

describe('undo', () => {
  const kindOf = (s: GameState, a: Action) => { const t = apply(s, a); return [undoKind(s, a, t), t] as const; };
  const playing = () => run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rigMods(a); }), { type: 'playCard', card: 'bulwark-surge' });

  it('can undo moves, ending a move early, and item uses', () => {
    let s = run(arena((a) => { equip(a, 'honed-edge', 'hand-1'); }), { type: 'playCard', card: 'rivet-lance' });
    let kind;
    [kind, s] = kindOf(s, { type: 'move', basic: false, to: { q: 0, r: 1 } });
    expect(kind).toBe('step');
    [kind, s] = kindOf(s, { type: 'stopMoving' });
    expect(kind).toBe('step');
    [kind] = kindOf(s, { type: 'useItem', uid: s.inv.things.find((t) => t.gear === 'honed-edge')!.uid, ability: 0 });
    expect(kind).toBe('step');
  });

  it('can undo a move onto a trap', () => {
    const s = run(arena((a) => { a.tiles['1,0'].kind = 'trap'; }), { type: 'playCard', card: 'rivet-lance' });
    expect(kindOf(s, { type: 'move', basic: false, to: { q: 1, r: 0 } })[0]).toBe('step');
  });

  it('cannot undo an attack that draws a modifier, but can undo a shield used without attacking', () => {
    const s = playing();
    expect(kindOf(s, { type: 'attack', basic: false, target: 'husk@1,0' })[0]).toBe('lock');
    expect(kindOf(s, { type: 'attack', basic: false, target: null })[0]).toBe('step');
  });

  it('cannot undo playing a card, resting, ending the turn or opening a door', () => {
    const s = arena((a) => { a.hand = ['rivet-lance']; a.discard = ['arc-crossbow', 'bulwark-surge']; });
    expect(kindOf(s, { type: 'playCard', card: 'rivet-lance' })[0]).toBe('lock');
    expect(kindOf(s, { type: 'shortRest' })[0]).toBe('lock');
    expect(kindOf(s, { type: 'longRest' })[0]).toBe('lock');
    expect(kindOf(playing(), { type: 'endTurn' })[0]).toBe('lock');
    const d = fixedRun();
    d.enemies = [];
    const [door] = Object.entries(d.tiles).find(([, t]) => t.revealed && t.kind === 'door')!;
    d.hero.at = { q: parseKey(door).q - 1, r: parseKey(door).r };
    expect(kindOf(run(d, { type: 'playCard', card: 'rivet-lance' }), { type: 'move', basic: false, to: parseKey(door) })[0]).toBe('lock');
  });

  it('cannot undo opening loot or using prep room objects', () => {
    const s = arena((a) => { a.objects['2,0'] = { kind: 'shrine' }; a.objects['0,1'] = { kind: 'rewardChest' }; });
    s.hero.at = { q: 1, r: 0 };
    expect(kindOf(s, { type: 'lookAt', at: '2,0' })[0]).toBe('lock');
  });

  it('adds no step for moving gear, so it goes back with the step before it', () => {
    const s = run(arena((a) => { create(a.inv, 'honed-edge', { grid: 'pocket-0', x: 0, y: 0, turned: false }); }), { type: 'playCard', card: 'rivet-lance' });
    const uid = s.inv.things.find((t) => t.gear === 'honed-edge')!.uid;
    expect(kindOf(s, { type: 'moveItem', uid, to: { slot: 'hand-1' } })[0]).toBe('keep');
  });
});
