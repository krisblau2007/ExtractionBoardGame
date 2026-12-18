import { afterEach, describe, expect, it } from 'vitest';
import { apply, canOpen, coins, lootGrid, newRun, openable } from '../src/engine/game';
import { distance, key, parseKey } from '../src/engine/hex';
import { itemsOfKind, LOOT, lootProblems, rarityOf, rollPool, type LootPool, type LootSlot } from '../src/engine/loot';
import { bagGrid, carryGrids, create, inBox, inGrid, inSlot, move, newProfile, packForRun, returnFromRun, stow, thing, type Profile, type Slot, type Where } from '../src/engine/stash';
import type { Action, GameState, Unit } from '../src/engine/types';

const at = (grid: string, x: number, y: number, turned = false): Where => ({ grid, x, y, turned });

/** An open, empty board with the hero in the middle, holding a card in play. */
function arena(edit: (s: GameState) => void = () => {}): GameState {
  const s = newRun(1);
  s.tiles = {};
  s.containers = {};
  s.inv.grids = {};
  s.inv.things = s.inv.things.filter((t) => !('grid' in t.at));
  s.hidden = [];
  s.enemies = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) s.tiles[key({ q, r })] = { kind: 'floor', revealed: true };
  s.hero.at = { q: 0, r: 0 };
  s.heroMods.draw = Array(20).fill('0');
  edit(s);
  return s;
}
const equip = (s: GameState, gear: string, slot: Slot) => create(s.inv, gear, { slot });
const play = (s: GameState, card = 'rivet-lance') => apply(s, { type: 'playCard', card });
const pocketed = (s: GameState) => carryGrids(s.inv).flatMap((g) => inGrid(s.inv, g));

/** A slot holding something `chance` of the time, its kinds equally likely. */
const slot = (chance: number, ...kinds: string[]): LootSlot => ({ name: kinds.join('+'), chance, kinds: Object.fromEntries(kinds.map((k) => [k, 1 / kinds.length])) });
/** Swaps in a loot pool for one test. */
const saved: Record<string, LootPool> = {};
function setPool(id: string, pool: Partial<LootPool>) {
  saved[id] ??= LOOT[id];
  LOOT[id] = { coinsMin: 0, coinsMax: 0, rarityBonus: 0, slots: [], cards: [], ...pool };
}
afterEach(() => {
  for (const id of Object.keys(saved)) {
    if (saved[id]) LOOT[id] = saved[id];
    else delete LOOT[id];
    delete saved[id];
  }
});

/** A husk with 1 health beside the hero, killed by the hero's attack. Its pool always drops 5 coins and a sleeve. */
function killHusk(edit: (s: GameState) => void = () => {}): GameState {
  setPool('husk', { coinsMin: 5, coinsMax: 5, slots: [slot(1, 'sleeve')] });
  const husk: Unit = { id: 'h1', type: 'husk', at: { q: 1, r: 0 }, hp: 1, maxHp: 1, effects: [] };
  let s = arena((a) => { a.enemies = [husk]; a.enemyDecks = { husk: [4, 4], arbalist: [0, 0] }; edit(a); });
  s = play(s);
  s.enemies[0].at = { q: 1, r: 0 };
  return apply(s, { type: 'attack', basic: false, target: 'h1' });
}

describe('loot pools', () => {
  it('name only items, cards and pools that exist, with chances that add up', () => {
    expect(lootProblems()).toEqual([]);
  });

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

  it('report slots that cannot work', () => {
    setPool('test', { cards: ['siphon-blade'], slots: [{ name: 'odd', chance: 2, count: 1.5, kinds: { weapon: 0.5, trinket: 0.3, nothing: 0.1 } }] });
    expect(lootProblems().filter((p) => p.includes('"test"'))).toEqual([
      'Pool "test" slot "odd" needs a chance above 0 and at most 1.',
      'Pool "test" slot "odd" needs a count that is a whole number, 1 or more.',
      'Pool "test" slot "odd" lists an item kind "nothing" with nothing in it.',
      'Pool "test" slot "odd" has kind chances adding up to 0.9, not 1.',
      'Pool "test" lists cards but no slot has "card", so they never drop.',
    ]);
  });
});

describe('loot sacks', () => {
  it('drop where the enemy died, named after it, and leave the loot in the sack', () => {
    const s = killHusk();
    const [sack] = Object.values(s.containers);
    expect([sack.name, sack.at, sack.kind]).toEqual(['Rust Husk loot sack', '1,0', 'sack']);
    expect(inGrid(s.inv, lootGrid(sack.id)).map((t) => [t.gear, t.count])).toEqual([['coins', 5], ['sleeve', undefined]]);
    expect([coins(s), pocketed(s)]).toEqual([0, []]);
  });

  it('land on the nearest open hex when the spot already holds loot or is blocked', () => {
    const s = killHusk((a) => {
      a.containers.old = { id: 'old', name: 'Old sack', kind: 'sack', at: '1,0', pool: 'husk' };
      a.tiles['2,0'].kind = 'obstacle';
    });
    const fresh = Object.values(s.containers).find((c) => c.id !== 'old')!;
    expect(fresh.at).not.toBe('1,0');
    expect(fresh.at).not.toBe('2,0');
    expect(distance(parseKey(fresh.at), { q: 1, r: 0 })).toBe(1);
  });

  it('are not dropped when the roll is empty', () => {
    setPool('husk', {});
    const husk: Unit = { id: 'h1', type: 'husk', at: { q: 1, r: 0 }, hp: 1, maxHp: 1, effects: [] };
    let s = arena((a) => { a.enemies = [husk]; a.enemyDecks = { husk: [4, 4], arbalist: [0, 0] }; });
    s = play(s);
    s.enemies[0].at = { q: 1, r: 0 };
    expect(apply(s, { type: 'attack', basic: false, target: 'h1' }).containers).toEqual({});
  });

  it('open only for a hero standing on them with any move finished', () => {
    const s = killHusk();
    const id = Object.keys(s.containers)[0];
    expect(canOpen(s, id)).toBe(false);
    const there = apply(s, { type: 'move', basic: true, to: { q: 1, r: 0 } });
    expect(there.moving).toEqual({ left: 1, jump: false });
    expect(canOpen(there, id)).toBe(false);
    expect(() => apply(there, { type: 'takeAll', container: id })).toThrow('Finish your move');
    const stopped = apply(s, { type: 'move', basic: false, to: { q: 1, r: 0 } });
    stopped.moving = null;
    expect(canOpen(stopped, id)).toBe(true);
  });
});

describe('taking loot', () => {
  /** Standing on a husk's sack holding 5 coins and a sleeve. */
  const onSack = (edit: (s: GameState) => void = () => {}) => {
    const s = killHusk(edit);
    s.hero.at = { q: 1, r: 0 };
    return { s, id: Object.keys(s.containers)[0] };
  };

  it('takes all into the backpack first, then the pockets, and the empty sack disappears once closed', () => {
    const { s, id } = onSack((a) => { equip(a, 'satchel', 'backpack'); });
    const t = apply(s, { type: 'takeAll', container: id });
    const bag = bagGrid(inSlot(t.inv, 'backpack')!);
    expect(inGrid(t.inv, bag).map((x) => x.gear).sort()).toEqual(['coins', 'sleeve']);
    expect([coins(t), Object.keys(t.containers)]).toEqual([5, [id]]);
    expect(canOpen(t, id)).toBe(true);
    expect(() => apply(t, { type: 'takeAll', container: id })).toThrow('empty');
    expect(apply(t, { type: 'closeLoot', container: id }).containers).toEqual({});
    // Ending the turn also clears it.
    expect(apply(t, { type: 'endTurn' }).containers).toEqual({});
  });

  it('leaves behind what does not fit', () => {
    const { s, id } = onSack();
    s.inv.things.find((t) => t.gear === 'sleeve')!.gear = 'warmaul';
    const t = apply(s, { type: 'takeAll', container: id });
    expect(coins(t)).toBe(5);
    expect(inGrid(t.inv, lootGrid(id)).map((x) => x.gear)).toEqual(['warmaul']);
    expect(() => apply(t, { type: 'takeAll', container: id })).toThrow('no room');
  });

  it('tops up coin stacks to 99 before using new space', () => {
    const { s, id } = onSack((a) => { create(a.inv, 'coins', at('pocket-0', 0, 0), { count: 97 }); });
    const t = apply(s, { type: 'takeAll', container: id });
    expect(pocketed(t).filter((x) => x.gear === 'coins').map((x) => x.count)).toEqual([99, 3]);
  });

  it('moves one item each way with Ctrl+click', () => {
    const { s, id } = onSack();
    const sleeve = s.inv.things.find((t) => t.gear === 'sleeve')!.uid;
    const t = apply(s, { type: 'quickMove', uid: sleeve, container: id });
    expect(thing(t.inv, sleeve)!.at).toMatchObject({ grid: 'pocket-0' });
    const back = apply(t, { type: 'quickMove', uid: sleeve, container: id });
    expect(thing(back.inv, sleeve)!.at).toMatchObject({ grid: lootGrid(id) });
  });

  it('can be rerolled for testing', () => {
    const { s, id } = onSack();
    setPool('husk', { slots: [slot(1, 'amulet')] });
    expect(inGrid(apply(s, { type: 'rerollLoot', container: id }).inv, lootGrid(id)).map((t) => t.gear)).toEqual(['cog-amulet']);
  });

  it('joins coin stacks dropped on each other', () => {
    const s = arena((a) => {
      create(a.inv, 'coins', at('pocket-0', 0, 0), { count: 60 });
      create(a.inv, 'coins', at('pocket-1', 0, 0), { count: 50 });
    });
    const [a, b] = s.inv.things.filter((t) => t.gear === 'coins');
    const t = apply(s, { type: 'moveItem', uid: b.uid, to: at('pocket-0', 0, 0) });
    expect([thing(t.inv, a.uid)!.count, thing(t.inv, b.uid)!.count]).toEqual([99, 11]);
    expect(coins(t)).toBe(110);
  });
});

describe('equipment during a run', () => {
  const withBag = () => arena((a) => {
    const bag = equip(a, 'satchel', 'backpack');
    create(a.inv, 'servo-greaves', at(bagGrid(bag), 0, 0));
    create(a.inv, 'treads', at(bagGrid(bag), 0, 2, true));
  });
  const uidOf = (s: GameState, gear: string) => s.inv.things.find((t) => t.gear === gear)!.uid;

  it('can be swapped and taken off before a card is played', () => {
    let s = withBag();
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'treads'), to: { slot: 'boots' } });
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'servo-greaves'), to: { slot: 'boots' } });
    expect(inSlot(s.inv, 'boots')!.gear).toBe('servo-greaves');
    expect(thing(s.inv, uidOf(s, 'treads'))!.at).toMatchObject({ grid: expect.stringMatching(/^bag:/) });
  });

  it('mid-turn only fills empty slots', () => {
    let s = play(withBag());
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'treads'), to: { slot: 'boots' } });
    expect(() => apply(s, { type: 'moveItem', uid: uidOf(s, 'servo-greaves'), to: { slot: 'boots' } })).toThrow('empty slot');
    const bag = bagGrid(inSlot(s.inv, 'backpack')!);
    expect(() => apply(s, { type: 'moveItem', uid: uidOf(s, 'treads'), to: at(bag, 2, 0) })).toThrow('before you play a card');
    expect(() => apply(s, { type: 'quickMove', uid: uidOf(s, 'treads'), container: null })).toThrow('before you play a card');
  });

  it('raises and lowers health with armor, so taking it off and on never heals', () => {
    let s = arena((a) => { create(a.inv, 'bastion-plate', at('pocket-0', 0, 0)); a.inv.grids = { [lootGrid('x')]: { w: 3, h: 3 } }; });
    s.inv.things.find((t) => t.gear === 'bastion-plate')!.at = at(lootGrid('x'), 0, 0);
    // A chest, which stays when emptied. The hero stands beside it.
    s.containers.x = { id: 'x', name: 'Test', kind: 'rewardChest', at: '1,0', pool: 'chest' };
    s.hero.hp = 10;
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'bastion-plate'), to: { slot: 'body' } });
    expect([s.hero.hp, s.hero.maxHp]).toEqual([13, 15]);
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'bastion-plate'), to: at(lootGrid('x'), 0, 0) });
    expect([s.hero.hp, s.hero.maxHp]).toEqual([10, 12]);
    // Taking it off never kills.
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'bastion-plate'), to: { slot: 'body' } });
    s.hero.hp = 2;
    s = apply(s, { type: 'moveItem', uid: uidOf(s, 'bastion-plate'), to: at(lootGrid('x'), 0, 0) });
    expect(s.hero.hp).toBe(1);
  });

  it('never changes the deckbox', () => {
    const s = arena((a) => { create(a.inv, 'vault-deckbox', at('pocket-0', 0, 0)); });
    expect(() => apply(s, { type: 'moveItem', uid: uidOf(s, 'vault-deckbox'), to: { slot: 'deckbox' } })).toThrow('Deckboxes');
  });
});

describe('sleeves during a run', () => {
  const withSleeve = () => arena((a) => {
    create(a.inv, 'sleeve', at('pocket-0', 0, 0));
    create(a.inv, 'card', at('pocket-1', 0, 0), { card: 'siphon-blade' });
  });
  const uids = (s: GameState) => [s.inv.things.find((t) => t.gear === 'sleeve')!.uid, s.inv.things.find((t) => t.card)!.uid];

  it('go on found cards before a card is played', () => {
    const s = withSleeve();
    const [sleeve, card] = uids(s);
    const t = apply(s, { type: 'sleeveCard', sleeve, card });
    expect([thing(t.inv, card)!.sleeved, thing(t.inv, sleeve)]).toEqual([true, undefined]);
  });

  it('wait until the next planning phase once a card is played', () => {
    const s = play(withSleeve());
    const [sleeve, card] = uids(s);
    expect(() => apply(s, { type: 'sleeveCard', sleeve, card })).toThrow('before you play a card');
  });

  it('come off into the backpack or pockets, also only before a card is played', () => {
    let s = withSleeve();
    const [sleeve, card] = uids(s);
    s = apply(s, { type: 'sleeveCard', sleeve, card });
    expect(() => apply(play(s), { type: 'unsleeveCard', card })).toThrow('before you play a card');
    const t = apply(s, { type: 'unsleeveCard', card });
    expect(thing(t.inv, card)!.sleeved).toBe(false);
    expect(t.inv.things.find((x) => x.gear === 'sleeve')!.at).toMatchObject({ grid: 'pocket-0' });
    // With both pockets full, there is nowhere for it.
    create(s.inv, 'copper-ring', at('pocket-0', 0, 0));
    create(s.inv, 'copper-ring', at('pocket-0', 0, 1));
    create(s.inv, 'copper-ring', at('pocket-1', 0, 1));
    expect(() => apply(s, { type: 'unsleeveCard', card })).toThrow('no room');
  });
});

describe('found cards during a run', () => {
  const withCard = (card = 'siphon-blade') => arena((a) => {
    a.inv.chosen = a.inv.chosen.slice(0, 6);
    a.hand = [...a.inv.chosen];
    create(a.inv, 'card', at('pocket-0', 0, 0), { card });
  });
  const box = (s: GameState) => inSlot(s.inv, 'deckbox')!.uid;

  it('go into the hand when put in the deckbox, while it has room', () => {
    const s = withCard();
    const uid = s.inv.things.find((t) => t.card)!.uid;
    const t = apply(s, { type: 'moveItem', uid, to: { box: box(s) } });
    expect(t.hand).toContain('siphon-blade');
    expect(inBox(t.inv, box(t)).map((x) => x.card)).toEqual(['siphon-blade']);
    t.inv.chosen.push('a', 'b');
    create(t.inv, 'card', at('pocket-1', 0, 0), { card: 'cinder-volley' });
    expect(() => apply(t, { type: 'moveItem', uid: t.inv.things.find((x) => x.card === 'cinder-volley')!.uid, to: { box: box(t) } })).toThrow('full');
  });

  it('come out of the deckbox only from the hand', () => {
    let s = withCard();
    const uid = s.inv.things.find((t) => t.card)!.uid;
    s = apply(s, { type: 'moveItem', uid, to: { box: box(s) } });
    const out: Action = { type: 'moveItem', uid, to: at('pocket-1', 0, 0) };
    s.hand = s.hand.filter((c) => c !== 'siphon-blade');
    s.discard.push('siphon-blade');
    expect(() => apply(s, out)).toThrow('Only cards in your hand');
    s.discard = [];
    s.hand.push('siphon-blade');
    expect(apply(s, out).hand).not.toContain('siphon-blade');
  });

  it('cannot be a second copy of a card already in the deckbox', () => {
    const s = withCard('rivet-lance');
    const uid = s.inv.things.find((t) => t.card)!.uid;
    expect(() => apply(s, { type: 'moveItem', uid, to: { box: box(s) } })).toThrow('already in the deckbox');
  });
});

describe('returning from a run', () => {
  /** A stash holding a sword, and a hero carrying a satchel with a ring and coins, a sleeved card and an upgraded deckbox. */
  function setup() {
    const home = newProfile();
    create(home, 'shortsword', at('stash', 0, 0));
    const starter = inSlot(home, 'deckbox')!;
    starter.at = at('stash', 3, 0);
    const box = create(home, 'reinforced-deckbox', { slot: 'deckbox' });
    const bag = create(home, 'satchel', { slot: 'backpack' });
    create(home, 'copper-ring', at(bagGrid(bag), 0, 0));
    create(home, 'card', { box: box.uid }, { card: 'siphon-blade', sleeved: true });
    create(home, 'card', { box: box.uid }, { card: 'cinder-volley' });
    const kit = packForRun(home);
    create(kit, 'coins', at('pocket-0', 0, 0), { count: 40 });
    kit.grids = { 'loot:x': { w: 3, h: 3 } };
    create(kit, 'lantern', at('loot:x', 0, 0));
    return { home, kit };
  }
  const names = (p: Profile) => p.things.map((t) => t.card ?? t.gear).sort();

  it('takes only carried things into the dungeon', () => {
    const { kit } = setup();
    expect(names(kit)).not.toContain('shortsword');
    expect(names(kit)).not.toContain('starter-deckbox');
    expect(kit.run).toBe(true);
  });

  it('keeps everything carried after extracting, where it was, but not what was left in containers', () => {
    const { home, kit } = setup();
    const { profile } = returnFromRun(home, kit, true);
    expect(names(profile)).toEqual(['card', 'cinder-volley', 'coins', 'copper-ring', 'reinforced-deckbox', 'satchel', 'shortsword', 'siphon-blade', 'starter-deckbox'].filter((n) => n !== 'card').sort());
    expect(inSlot(profile, 'deckbox')!.gear).toBe('reinforced-deckbox');
    expect(profile.run).toBeUndefined();
  });

  it('after failing, keeps the stash, the starting deckbox and sleeved cards only', () => {
    const { home, kit } = setup();
    const { profile, lost } = returnFromRun(home, kit, false);
    expect(names(profile)).toEqual(['shortsword', 'siphon-blade', 'starter-deckbox']);
    const starter = inSlot(profile, 'deckbox')!;
    expect(starter.gear).toBe('starter-deckbox');
    expect(inBox(profile, starter.uid).map((t) => t.card)).toEqual(['siphon-blade']);
    expect(lost.sort()).toEqual(['40 coins', 'Cinder Volley', 'Copper Ring', 'Reinforced Deckbox', 'Satchel']);
  });

  it('puts sleeved cards in the stash when the starting deckbox is full', () => {
    const { home, kit } = setup();
    home.chosen = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const { profile, stashed } = returnFromRun(home, kit, false);
    expect(profile.things.find((t) => t.card === 'siphon-blade')!.at).toMatchObject({ grid: 'stash' });
    expect(stashed).toEqual(['Siphon Blade']);
  });

  it('moves items between the stash and the backpack with Ctrl+click', () => {
    const { home } = setup();
    const sword = home.things.find((t) => t.gear === 'shortsword')!;
    const out = stow(home, sword.uid, carryGrids(home));
    expect(thing(out, sword.uid)!.at).toMatchObject({ grid: expect.stringMatching(/^bag:/) });
    expect(thing(stow(out, sword.uid, ['stash']), sword.uid)!.at).toMatchObject({ grid: 'stash' });
    expect(() => move(out, sword.uid, at('pocket-0', 0, 0))).toThrow('fit');
  });
});

describe('opening a container partway through a move', () => {
  it('ends the move first for a sack, but not for the prep room chest', () => {
    const s = arena((a) => {
      a.inv.grids = { [lootGrid('c')]: { w: 3, h: 3 } };
      a.containers.c = { id: 'c', name: 'Floor 2 reward chest', kind: 'rewardChest', at: '1,0', pool: 'chest' };
      a.containers.s = { id: 's', name: 'Sack', kind: 'sack', at: '0,0', pool: 'chest' };
    });
    const t = play(s);
    t.moving = { left: 2, jump: false };
    expect([canOpen(t, 'c'), canOpen(t, 's')]).toEqual([true, false]);
    expect(apply(t, { type: 'openLoot', container: 'c' }).moving).toEqual({ left: 2, jump: false });
    expect(openable(t).map((c) => c.id).sort()).toEqual(['c', 's']);
    const u = apply(t, { type: 'openLoot', container: 's' });
    expect([u.moving, canOpen(u, 'c'), canOpen(u, 's'), u.phase]).toEqual([null, true, true, 'act']);
    expect(() => apply(t, { type: 'openLoot', container: 'far' })).toThrow('not at that container');
  });
});
