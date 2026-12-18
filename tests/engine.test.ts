import { describe, expect, it } from 'vitest';
import { canSee, heroReach, inReach } from '../src/engine/board';
import { CARDS, ENEMIES, FLOORS, FREE_MOVE, HERO, MODIFIERS, REWARDS } from '../src/engine/data';
import { abilityState, apply, DEBUFFS, redrawCost, whyNotRedraw, attackEdge, attackHalf, autoKeep, reactions, canExtract, coins, effectTotal, keptXp, lootGrid, menderPrice, modified, moveHalf, newRun, rewardLeftBehind, turnOrder, undoKind, enemyThreat } from '../src/engine/game';
import { carryGrids, create, inGrid, newProfile, packForRun, type Slot } from '../src/engine/stash';
import { distance, key, neighbors, parseKey, round, same, type Hex } from '../src/engine/hex';
import type { Action, EnemyStep, GameEvent, GameState, Modifier, ObjectKind, Unit } from '../src/engine/types';
import { playRun } from './bot';
import { priceOf } from '../src/engine/loot';

/** An open, empty 11-by-11 board with the hero in the middle. */
function arena(edit: (s: GameState) => void = () => {}): GameState {
  const s = newRun(1);
  s.tiles = {};
  s.containers = {};
  s.inv.grids = {};
  s.inv.things = s.inv.things.filter((t) => !('grid' in t.at && t.at.grid.startsWith('loot:')));
  s.hidden = [];
  s.enemies = [];
  for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) s.tiles[key({ q, r })] = { kind: 'floor', revealed: true };
  s.hero.at = { q: 0, r: 0 };
  edit(s);
  return s;
}
/** Puts a stack of coins in the first pocket. */
export const giveCoins = (s: GameState, n: number) => { create(s.inv, 'coins', { grid: 'pocket-0', x: 0, y: 0, turned: false }, { count: n }); };
export const equip = (s: GameState, gear: string, slot: Slot) => create(s.inv, gear, { slot });
const foe = (type: string, at: Hex, hp = 50): Unit => ({ id: `${type}@${key(at)}`, type, at, hp, maxHp: hp, effects: [] });
/** Applies actions, taking every hit in full. */
const run = (s: GameState, ...actions: Action[]) => actions.reduce((t, a) => {
  let u = apply(t, a);
  while (u.phase === 'defend') u = apply(u, { type: 'defend', lose: [] });
  return u;
}, s);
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
    for (const f of FLOORS) expect(new Set(f.rows.map((r) => r.length)).size, f.name).toBe(1);
    const s = newRun(1);
    expect(s.enemies).toHaveLength(1);
    expect(s.hidden).toHaveLength(5);
    expect(Object.values(s.tiles).filter((t) => t.revealed && t.kind === 'door')).toHaveLength(1);
    expect(Object.values(s.tiles).some((t) => t.revealed && t.kind === 'extraction')).toBe(false);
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
    FLOORS.forEach((f, i) => {
      const last = i === FLOORS.length - 1;
      expect(Object.values(f.legend).includes('extraction'), f.name).toBe(last);
      expect(Object.values(f.legend).includes('stairs'), f.name).toBe(!last);
    });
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
  /** Just arrived on floor 2, with one kind of reward. */
  const arrive = (kind: ObjectKind = 'rewardChest', edit: (s: GameState) => void = () => {}) => {
    const s = newRun(1);
    s.enemies = [];
    const stairs = Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'stairs')!;
    s.tiles[stairs].revealed = true;
    s.hero.at = parseKey(stairs);
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'descend' });
    const reward = Object.values(t.objects).find((o) => o.kind !== 'mender')!;
    reward.kind = kind;
    reward.stock = kind === 'shop' ? [{ drop: { gear: 'honed-edge' }, sold: false }, { drop: { gear: 'plated-vest' }, sold: false }] : undefined;
    edit(t);
    return t;
  };
  const where = (s: GameState, kind: ObjectKind) => parseKey(Object.keys(s.objects).find((k) => s.objects[k].kind === kind)!);
  /** The same state with the hero standing next to an object. */
  const beside = (s: GameState, kind: ObjectKind) => {
    s.hero.at = neighbors(where(s, kind)).find((n) => s.tiles[key(n)]?.kind === 'floor')!;
    return s;
  };
  const doorOf = (s: GameState) => parseKey(Object.keys(s.tiles).find((k) => s.tiles[k].revealed && s.tiles[k].kind === 'door')!);
  const play: Action = { type: 'playCard', card: FREE_MOVE };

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

  it('allow the free move every turn without touching the piles', () => {
    let s = arrive();
    const piles = (t: GameState) => [t.hand, t.discard, t.lost];
    const before = piles(s);
    for (let i = 0; i < 5; i++) {
      s = run(s, play);
      expect(() => apply(s, { type: 'attack', basic: true, target: null })).toThrow('no attack');
      s = run(s, { type: 'endTurn' });
      expect(piles(s)).toEqual(before);
    }
  });

  it('count down effects during free moves', () => {
    let s = arrive('rewardChest', (a) => { a.hero.effects = [{ kind: 'exposed', amount: 1, turns: 1 }]; });
    s = run(s, play, { type: 'endTurn' });
    expect(s.hero.effects).toEqual([]);
  });

  it('vanish when the hero steps on the door, along with the free move', () => {
    const s = arrive('rewardChest', (a) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    const old = Object.keys(s.tiles).filter((k) => s.tiles[k].revealed && k !== key(doorOf(s)));
    const t = run(s, play, { type: 'move', basic: false, to: doorOf(s) });
    expect([t.prep, t.objects, t.moving]).toEqual([false, {}, { left: 3, jump: false }]);
    for (const k of old) expect(t.tiles[k]).toBeUndefined();
    expect(t.enemies.length).toBeGreaterThan(0);
    // A free move already chosen keeps working past the door: only choosing it again is gone.
    const past = neighbors(doorOf(s)).find((n) => t.tiles[key(n)]?.kind === 'floor' && !t.enemies.some((e) => same(e.at, n)))!;
    const on = run(t, { type: 'move', basic: false, to: past });
    expect([on.hero.at, on.moving]).toEqual([past, { left: 2, jump: false }]);
    const u = run(t, { type: 'endTurn' });
    expect([...u.hand, ...u.discard, ...u.lost]).not.toContain(FREE_MOVE);
    expect(() => apply(u, play)).toThrow();
  });

  it('warn before a move onto the door leaves the reward behind', () => {
    const next = (a: GameState) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; };
    const chest = run(arrive('rewardChest', next), play);
    expect(rewardLeftBehind(chest, false, doorOf(chest))).toBe('rewardChest');
    expect(rewardLeftBehind(chest, false, chest.hero.at)).toBeNull();
    // Opening the shop's window counts, even without buying anything.
    const shop = beside(arrive('shop'), 'shop');
    const browsed = run(shop, { type: 'lookAt', at: key(where(shop, 'shop')) });
    for (const t of [shop, browsed]) t.hero.at = { ...doorOf(t), q: doorOf(t).q - 1 };
    expect(rewardLeftBehind(run(shop, play), false, doorOf(shop))).toBe('shop');
    expect(rewardLeftBehind(run(browsed, play), false, doorOf(browsed))).toBeNull();
    // So does opening the chest, even when its loot is left inside.
    const opened = run(beside(arrive('rewardChest'), 'rewardChest'), { type: 'openChest' });
    opened.hero.at = { ...doorOf(opened), q: doorOf(opened).q - 1 };
    expect(rewardLeftBehind(run(opened, play), false, doorOf(opened))).toBeNull();
    const shrine = run(arrive('shrine', next), play);
    shrine.objects[key(where(shrine, 'shrine'))].used = true;
    expect(rewardLeftBehind(shrine, false, doorOf(shrine))).toBeNull();
  });

  it('never fail the run for lack of cards until the hero leaves', () => {
    const s = arrive('rewardChest', (a) => { a.lost = [...HERO.deck]; a.hand = []; a.discard = []; a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    expect(run(s, play, { type: 'endTurn' }).phase).toBe('choose');
    const out = run(s, play, { type: 'move', basic: false, to: doorOf(s) }, { type: 'endTurn' });
    expect(out.phase).toBe('failed');
  });

  it('have objects that block movement and are used from an adjacent hex', () => {
    const s = arrive('rewardChest', (a) => { a.hero.at = { ...doorOf(a), q: doorOf(a).q - 1 }; });
    expect(() => apply(s, { type: 'openChest' })).toThrow('Move next to it');
    const t = apply(beside(s, 'rewardChest'), play);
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

describe('cards', () => {
  it('never repeats a basic attack or move', () => {
    for (const c of Object.values(CARDS)) {
      expect(c.attack, c.name).not.toEqual({ amount: HERO.basicAttack, range: 1 });
      expect(c.move, c.name).not.toEqual({ amount: HERO.basicMove });
    }
  });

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

  it('gives 28 turns from 7 cards with short rests and no lost halves', () => {
    let s = arena();
    let turns = 0;
    while (s.phase !== 'failed') {
      if (s.hand.length) { s = run(s, { type: 'playCard', card: s.hand[0] }, { type: 'endTurn' }); turns++; }
      else s = run(s, { type: 'shortRest' }, { type: 'shortRestConfirm' });
    }
    expect(turns).toBe(28);
    expect(s.failReason).toBe('You ran out of cards.');
  });

  it('short rest shows the card drawn, and loses it only once confirmed', () => {
    const s = arena((a) => { a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge']; });
    const t = apply(s, { type: 'shortRest' });
    expect(t.phase).toBe('shortRest');
    expect(t.discard).toContain(t.shortRest!.card);
    expect(t.lost).toEqual([]);
    expect(() => apply(t, { type: 'playCard', card: 'rivet-lance' })).toThrow();
    const u = apply(t, { type: 'shortRestConfirm' });
    expect([u.phase, u.lost, u.hand.length, u.discard, u.shortRest, u.round]).toEqual(['choose', [t.shortRest!.card], 2, [], null, 1]);
  });

  it('short rest redraws cost 1, 2, 3 health and never draw the card shown', () => {
    const s = arena((a) => { a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge']; a.hero.hp = 12; });
    let t = apply(s, { type: 'shortRest' });
    let paid = 0;
    for (const cost of [1, 2, 3]) {
      expect(redrawCost(t)).toBe(cost);
      const shown = t.shortRest!.card;
      t = apply(t, { type: 'shortRestRedraw' });
      paid += cost;
      expect(t.shortRest!.card).not.toBe(shown);
      expect([t.hero.hp, t.shortRest!.redraws]).toEqual([12 - paid, cost]);
    }
    // 6 health left and the next costs 4; then 2 left and a redraw of 5 would kill.
    t = apply(t, { type: 'shortRestRedraw' });
    expect(t.hero.hp).toBe(2);
    expect(whyNotRedraw(t)).toMatch(/would kill you/);
    expect(() => apply(t, { type: 'shortRestRedraw' })).toThrow(/would kill you/);
    expect(apply(t, { type: 'shortRestConfirm' }).lost).toEqual([t.shortRest!.card]);
  });

  it('long rest heals on its turn, then loses the card chosen there, and takes a round', () => {
    const s = arena((a) => { a.hero.hp = 5; a.discard = ['rivet-lance', 'arc-crossbow']; a.hand = []; });
    const t = apply(s, { type: 'longRest' });
    // No card is chosen when committing: the choice waits for the rest turn.
    expect([t.phase, t.hero.hp, t.discard, t.lost]).toEqual(['rest', 5 + HERO.longRestHeal, ['rivet-lance', 'arc-crossbow'], []]);
    expect(turnOrder(t)[0]).toMatchObject({ who: 'hero', action: 'Long rest' });
    expect(() => apply(t, { type: 'restLose', card: 'bulwark-surge' })).toThrow('Choose a discarded card');
    const u = apply(t, { type: 'restLose', card: 'arc-crossbow' });
    expect([u.phase, u.hand, u.lost, u.round]).toEqual(['choose', ['rivet-lance'], ['arc-crossbow'], 2]);
  });

  it('long rest cleanses debuffs first, keeping buffs', () => {
    const s = arena((a) => {
      a.hero.hp = 5; a.discard = ['rivet-lance', 'arc-crossbow']; a.hand = [];
      a.hero.effects = [{ kind: 'exposed', amount: 1, turns: 2 }, { kind: 'exposed', amount: 1, turns: 1 }, { kind: 'shield', amount: 1, turns: 2 }];
    });
    const t = apply(s, { type: 'longRest' });
    expect(t.hero.effects).toEqual([{ kind: 'shield', amount: 1, turns: 2 }]);
    const lines = t.log.slice(-2);
    expect(lines[0]).toBe('You are cleansed of Exposed.');
    expect(lines[1]).toMatch(/^You heal/);
    expect(DEBUFFS).toEqual(['exposed']);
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

  it('hits every adjacent enemy with an area attack', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 }, 2), foe('husk', { q: -1, r: 0 }, 2), foe('husk', { q: 3, r: 0 }, 2)]; });
    const t = run(s, { type: 'playCard', card: 'sweeping-glaive' });
    t.enemies[0].at = { q: 1, r: 0 }; t.enemies[1].at = { q: -1, r: 0 }; t.enemies[2].at = { q: 3, r: 0 };
    rigMods(t);
    const u = apply(t, { type: 'attack', basic: false, target: t.enemies[0].id });
    expect(u.enemies).toHaveLength(1);
  });

  it('acts in initiative order, with the player first on ties', () => {
    const go = (husk: number, card: string) => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, husk); rigMods(a); });
      return run(s, { type: 'playCard', card });
    };
    expect(go(HUSK.lurch, 'rivet-lance').hero.hp).toBe(HERO.hp - 1); // 20 before 30
    expect(go(HUSK.shamble, 'rivet-lance').hero.hp).toBe(HERO.hp); // 50 after 30
  });

  it('reduces damage with shield', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); });
    const t = run(s, { type: 'playCard', card: 'bulwark-surge' }, { type: 'attack', basic: false, target: null }, { type: 'endTurn' });
    expect(t.hero.hp).toBe(HERO.hp - 1);
  });

  it('adds damage while exposed, except to misses', () => {
    const go = (mod: '0' | 'miss') => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = Array(20).fill(mod); });
      return run(s, { type: 'playCard', card: 'thruster-leap' }, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    };
    expect(go('0').hero.hp).toBe(HERO.hp - 3);
    expect(go('miss').hero.hp).toBe(HERO.hp);
  });

  it('lists the turn order, hidden until a card is played', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 5, r: 0 })]; rig(a, HUSK.lurch); });
    expect(turnOrder(s).map((t) => t.initiative)).toEqual([null, null]);
    const t = apply(s, { type: 'playCard', card: 'rivet-lance' });
    expect(turnOrder(t).map((o) => [o.who, o.initiative])).toEqual([['husk', 20], ['hero', 30]]);
  });

  it('keeps enemies that cannot attack this round from attacking', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.seize); });
    expect(run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' }).hero.hp).toBe(HERO.hp);
  });
});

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

describe('negating attacks', () => {
  /** Two husks about to hit, at the moment the first attack lands. */
  const attacked = (edit: (s: GameState) => void = () => {}) => {
    const s = arena((a) => {
      a.enemies = [foe('husk', { q: 1, r: 0 }), foe('husk', { q: -1, r: 0 })];
      a.hand = ['rivet-lance', 'sweeping-glaive'];
      a.discard = ['arc-crossbow', 'bulwark-surge', 'thruster-leap'];
      rig(a, HUSK.shamble); rigMods(a); edit(a);
    });
    const t = apply(s, { type: 'playCard', card: 'rivet-lance' });
    return apply(t, { type: 'endTurn' });
  };

  it('asks before damage is dealt, once per attack, then ends the round', () => {
    let s = attacked();
    expect([s.phase, s.hero.hp, s.incoming!.damage]).toEqual(['defend', HERO.hp, 2]);
    s = apply(s, { type: 'defend', lose: ['sweeping-glaive'] });
    expect([s.phase, s.hero.hp, s.lost]).toEqual(['defend', HERO.hp, ['sweeping-glaive']]);
    s = apply(s, { type: 'defend', lose: ['arc-crossbow', 'rivet-lance'] });
    expect([s.phase, s.hero.hp, s.round]).toEqual(['choose', HERO.hp, 2]);
    expect(s.discard).toEqual(['bulwark-surge', 'thruster-leap']);
    expect(s.lost).toHaveLength(3);
  });

  it('rejects any other payment', () => {
    const s = attacked();
    for (const lose of [['arc-crossbow'], ['arc-crossbow', 'arc-crossbow'], ['sweeping-glaive', 'arc-crossbow'], ['overcharged-maul']]) {
      expect(() => apply(s, { type: 'defend', lose })).toThrow();
    }
    expect(apply(s, { type: 'defend', lose: [] }).hero.hp).toBe(HERO.hp - 2);
  });

  it('offers items that work when attacked, even without cards to negate with', () => {
    let s = attacked((a) => { equip(a, 'buckler', 'hand-2'); a.discard = ['arc-crossbow']; a.hand = ['rivet-lance']; });
    expect([s.phase, reactions(s).length]).toEqual(['defend', 1]);
    const buckler = s.inv.things.find((t) => t.gear === 'buckler')!.uid;
    s = apply(s, { type: 'useItem', uid: buckler, ability: 0 });
    expect(s.incoming!.damage).toBe(1);
    expect(() => apply(s, { type: 'useItem', uid: buckler, ability: 0 })).toThrow('Spent');
    // The second husk's attack is taken in full: the buckler is spent.
    s = run(s, { type: 'defend', lose: [] });
    expect([s.phase, s.hero.hp]).toEqual(['choose', HERO.hp - 1 - 2]);
  });

  it('does not ask about misses, or when there are not enough cards', () => {
    expect(attacked((a) => { a.enemyMods.draw = Array(20).fill('miss'); }).phase).toBe('choose');
    const poor = attacked((a) => { a.hand = ['rivet-lance']; a.discard = []; });
    expect(poor.hero.hp).toBe(HERO.hp - 4);
  });

  it('works for attacks before the hero acts', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.lurch); rigMods(a); });
    const t = apply(apply(s, { type: 'playCard', card: 'rivet-lance' }), { type: 'defend', lose: ['arc-crossbow'] });
    expect([t.phase, t.active, t.hero.hp]).toEqual(['act', 'rivet-lance', HERO.hp]);
  });

  it('lets a resting hero spend discards on an attack, and the rest loses from what is left', () => {
    const s = arena((a) => {
      a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a);
      a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge'];
    });
    const t = apply(s, { type: 'longRest' });
    // Spending two leaves one, which the rest loses, so there is nothing to play.
    expect(apply(t, { type: 'defend', lose: ['rivet-lance', 'arc-crossbow'] }).failReason).toBe('You ran out of cards.');
    const u = run(t, { type: 'defend', lose: [] }, { type: 'restLose', card: 'rivet-lance' });
    expect([u.phase, u.hand, u.hero.hp]).toEqual(['choose', ['bulwark-surge', 'arc-crossbow'], HERO.hp]);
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
    let rounds = 0, hp = 0, floor2 = 0, hp2 = 0, cards2 = 0;
    for (let seed = 1; seed <= 300; seed++) {
      let floor = 0;
      const { s } = playRun(newRun(seed), (st) => {
        if (st.floor !== floor) { floor = st.floor; hp2 += st.hero.hp; cards2 += st.hand.length + st.discard.length; }
        const cards = [...st.hand, ...st.discard, ...st.lost, ...(st.active ? [st.active] : [])];
        expect(new Set(cards).size).toBe(cards.length);
        expect(cards).toEqual(expect.arrayContaining(HERO.deck));
        const spots = [st.hero, ...st.enemies].map((u) => key(u.at));
        expect(new Set(spots).size).toBe(spots.length);
        for (const u of st.enemies) {
          expect(['obstacle', 'object']).not.toContain(st.tiles[key(u.at)].kind);
          expect(same(u.at, st.hero.at)).toBe(false);
          expect(inReach(st, u.at, u.at, 0)).toBe(true);
        }
      });
      const k = s.failReason ?? 'Extracted';
      tally[k] = (tally[k] ?? 0) + 1;
      rounds += s.round; hp += s.hero.hp;
      if (s.floor === 1) floor2++;
    }
    console.log(tally, 'average rounds', rounds / 300, 'hp', hp / 300, 'reached floor 2', floor2, 'with hp', hp2 / floor2, 'cards', cards2 / floor2);
    // The bot extracts in about 86% of runs. Kris plays better, so a drop here means the bot or the game broke.
    expect(tally.Extracted).toBeGreaterThan(240);
  }, 120_000);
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
    const d = newRun(1);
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

describe('modifier deck', () => {
  /** The events of one kind from an action. */
  const of = <T extends GameEvent['t']>(s: GameState, t: T) => s.events.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);
  /** Cards are drawn from the end of the pile, so the last one listed comes first. */
  const stack = (...mods: Modifier[]) => [...Array<Modifier>(10).fill('0'), ...mods];

  it('shows the draw between the attack and the hit', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = stack('+1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    expect(t.events.map((e) => e.t)).toEqual(['attack', 'draw', 'hit']);
    const [d] = of(t, 'draw');
    expect([d.draw.base, d.draw.drawn, d.draw.kept, d.draw.edge, d.deck.discard]).toEqual([3, ['+1'], 0, null, ['+1']]);
    expect(t.enemies[0].hp).toBe(50 - 4);
  });

  it('gives the hero disadvantage with a ranged attack on an adjacent enemy, keeping the worse card', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'arc-crossbow' });
    s.heroMods.draw = stack('+2', '-1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    const [d] = of(t, 'draw');
    expect([d.draw.drawn, d.draw.kept, d.draw.edge, t.phase]).toEqual([['-1', '+2'], 0, 'disadvantage', 'act']);
    expect(t.enemies[0].hp).toBe(50 - 1);
    expect(t.log.at(-1)).toBe('You hit Rust Husk for 1 (-1, disadvantage: drew -1 and +2).');
  });

  it('draws one card for a ranged attack on an enemy further away', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 3, r: 0 })]; }), { type: 'playCard', card: 'arc-crossbow' });
    s.heroMods.draw = stack('+2', '-1');
    const [d] = of(apply(s, { type: 'attack', basic: false, target: 'husk@3,0' }), 'draw');
    expect([d.draw.drawn, d.draw.edge]).toEqual([['-1'], null]);
  });

  it('lets the player choose the card for an enemy attacking them with disadvantage, either one', () => {
    const s = arena((a) => {
      a.enemies = [foe('arbalist', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = stack('+2', '-1');
      // Walled in, so it cannot step back out of melee before shooting.
      for (const [k, tile] of Object.entries(a.tiles)) if (k !== '0,0' && k !== '1,0') tile.kind = 'obstacle';
    });
    const t = apply(run(s, { type: 'playCard', card: 'rivet-lance' }), { type: 'endTurn' });
    const [d] = of(t, 'draw');
    expect([t.phase, d.draw.side, d.draw.drawn, d.draw.kept, d.draw.edge, t.incoming, t.hero.hp]).toEqual(['pick', 'enemy', ['-1', '+2'], null, 'disadvantage', null, HERO.hp]);
    expect(() => apply(t, { type: 'defend', lose: [] })).toThrow();
    // The worse card for the arbalist: Attack 2 - 1, then the hit can be negated as usual.
    const worse = apply(t, { type: 'pickModifier', index: 0 });
    expect([worse.phase, worse.incoming?.damage, of(worse, 'draw')[0].draw.kept]).toEqual(['defend', 1, 0]);
    // The better card for it is allowed too. Taking the hit ends the round.
    const better = run(t, { type: 'pickModifier', index: 1 });
    expect([better.phase, better.hero.hp, better.round]).toEqual(['choose', HERO.hp - 4, 2]);
  });

  it('lets the hero choose either card with advantage, even the lower one', () => {
    const card = CARDS['rivet-lance'];
    const was = card.attack!;
    card.attack = { ...was, advantage: true };
    try {
      const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
      s.heroMods.draw = stack('-1', '+2');
      const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
      expect([t.phase, t.picking?.draw.drawn, t.picking?.draw.kept, t.enemies[0].hp]).toEqual(['pick', ['+2', '-1'], null, 50]);
      expect(() => apply(t, { type: 'endTurn' })).toThrow();
      expect(() => apply(t, { type: 'pickModifier', index: 2 })).toThrow();
      const u = apply(t, { type: 'pickModifier', index: 1 });
      expect([u.phase, u.picking, u.enemies[0].hp, of(u, 'draw')[0].draw.kept]).toEqual(['act', null, 50 - 2, 1]);
    } finally {
      card.attack = was;
    }
  });

  it('cancels advantage and disadvantage out, and lets the computer keep the better or worse card', () => {
    const at = { q: 0, r: 0 }, next = { q: 1, r: 0 }, far = { q: 3, r: 0 };
    expect([attackEdge(at, next, 3), attackEdge(at, next, 3, true), attackEdge(at, far, 3, true), attackEdge(at, next, 1)]).toEqual(['disadvantage', null, 'advantage', null]);
    expect([autoKeep(2, ['x2', '+1'], 'advantage'), autoKeep(2, ['x2', '+1'], 'disadvantage'), autoKeep(2, ['+1', '+1'], 'disadvantage')]).toEqual([0, 1, 0]);
  });

  for (const mod of ['x2', 'miss'] as const) {
    it(`shuffles the hero's deck at the end of the round after a ${mod === 'miss' ? 'x0' : mod}, not before`, () => {
      const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
      s.heroMods.draw = stack(mod);
      const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
      expect([t.heroMods.reshuffle, t.heroMods.draw.length, t.heroMods.discard]).toEqual([true, 10, [mod]]);
      expect(of(t, 'shuffle')).toEqual([]);
      // run takes the husk's hit, so the round can end.
      const u = run(t, { type: 'endTurn' });
      expect([u.heroMods.reshuffle, u.heroMods.draw.length, u.heroMods.discard, of(u, 'shuffle').map((e) => e.side)]).toEqual([false, 11, [], ['hero']]);
      expect(u.log).toContain('Your modifier deck is shuffled, since a x2 or x0 was drawn.');
    });
  }

  it('does not shuffle after other cards', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = stack('+2');
    const u = run(s, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    expect([u.heroMods.reshuffle, u.heroMods.draw.length, u.heroMods.discard]).toEqual([false, 10, ['+2']]);
  });

  it("shuffles the enemies' deck at the end of the round after an enemy draws a x2", () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = stack('x2'); });
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect([t.round, t.enemyMods.reshuffle, t.enemyMods.draw.length, t.enemyMods.discard]).toEqual([2, false, 11, []]);
  });

  it('shuffles the discards back in at once when the deck runs out', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = [];
    s.heroMods.discard = Array(5).fill('+1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    expect(t.events.map((e) => e.t)).toEqual(['attack', 'shuffle', 'draw', 'hit']);
    expect([t.heroMods.draw.length, t.heroMods.discard]).toEqual([4, ['+1']]);
  });
});
