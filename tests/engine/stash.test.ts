import { describe, expect, it } from 'vitest';
import { CARDS, HERO } from '../../src/engine/data';
import { newRun } from '../../src/engine/game';
import {
  addTestItems, applySleeve, DEBUG, bagGrid, CLASS_CARD_LIMIT, deck, findSpace, footprint, GEAR, inBox, inGrid, inSlot, move,
  closeSell, itemValue, newProfile, openSell, packForRun, removeSleeve, repair, sell, SELL_GRID, sellTotal, shopPrice, toggleClassCard,
  vendorValue, whyNot, carryGrids, create, returnFromRun, stow, thing, whyNotSell, cardLevel, deckboxSlots, gainLevel, slotTiers, whyNotChoose, type Profile, type Thing, type Where,
} from '../../src/engine/stash';

const find = (p: Profile, gear: string) => p.things.find((t) => t.gear === gear)!;
/** A new character plus these items. */
function withItems(...items: [string, Where][]): Profile {
  const p = newProfile();
  for (const [gear, where] of items) p.things.push({ uid: `x${p.things.length}`, gear, at: where });
  return p;
}

/** The items these tests rely on, kept apart from debug.json so its list can change. */
const KIT = [
  'frame-pack', 'rucksack', 'satchel', 'vault-deckbox', 'reinforced-deckbox', 'warmaul', 'shortsword', 'honed-edge', 'buckler',
  'scale-coat', 'iron-cap', 'treads', 'lantern', 'copper-ring', 'bone-ring', 'cog-amulet', 'sleeve', 'sleeve',
];
/** A new character with the test kit, some found cards and coins in the stash. */
function stocked(): Profile {
  const p = newProfile();
  const add = (gear: string, extra: Partial<Thing> = {}) => {
    const at = findSpace(p, gear, 'stash')!;
    p.things.push({ uid: `t${p.next++}`, gear, at, ...extra });
  };
  for (const gear of KIT) add(gear);
  for (const card of ['cinder-volley', 'siphon-blade', 'stalwart-stance', 'reckless-charge']) add('card', { card });
  add('coins', { count: 99 });
  add('coins', { count: 51 });
  return p;
}

/** Fills every free stash cell with sleeves. */
function fillStash(p: Profile) {
  for (let y = 0; y < 12; y++) for (let x = 0; x < 10; x++) {
    const spot = at('stash', x, y);
    if (!whyNot({ ...p, things: [...p.things, { uid: 'probe', gear: 'sleeve', at: { box: '' } }] }, 'probe', spot)) {
      p.things.push({ uid: `fill${x},${y}`, gear: 'sleeve', at: spot });
    }
  }
}

const at = (grid: string, x: number, y: number, turned = false) => ({ grid, x, y, turned });

/** Every grid item is inside its grid and overlaps nothing. */
function checkGrids(p: Profile) {
  const grids = new Set(p.things.flatMap((t) => ('grid' in t.at ? [t.at.grid] : [])));
  for (const grid of grids) {
    const cells = new Set<string>();
    for (const t of inGrid(p, grid) as (Thing & { at: { x: number; y: number; turned: boolean } })[]) {
      const f = footprint(t, t.at.turned);
      for (let x = t.at.x; x < t.at.x + f.w; x++) for (let y = t.at.y; y < t.at.y + f.h; y++) {
        expect(cells.has(`${x},${y}`)).toBe(false);
        cells.add(`${x},${y}`);
      }
    }
  }
}

describe('a new character', () => {
  it('has only the starting deckbox and the class cards', () => {
    const p = newProfile();
    expect(p.things.map((t) => t.gear)).toEqual(['starter-deckbox']);
    expect(inSlot(p, 'deckbox')?.gear).toBe('starter-deckbox');
    expect(deck(p)).toEqual(HERO.deck);
    expect(CLASS_CARD_LIMIT).toBe(7);
  });

  it('starts a run with the deckbox as the hand', () => {
    const hand = newRun(1, packForRun(newProfile())).hand;
    expect([...hand].sort()).toEqual([...HERO.deck].sort());
    // Fastest initiative on the left.
    expect(hand.map((c) => CARDS[c].initiative)).toEqual(hand.map((c) => CARDS[c].initiative).sort((a, b) => a - b));
  });
});

describe('the stash grid', () => {
  const p = stocked();

  it('places the test items from debug.json without overlapping', () => {
    const q = addTestItems(newProfile());
    expect(q.things.length).toBe(1 + DEBUG.testItems.length + DEBUG.testCards.length + Math.ceil(DEBUG.testCoins / 99));
    checkGrids(q);
    checkGrids(p);
  });

  it('refuses spots that overlap or go off the edge', () => {
    const sword = find(p, 'shortsword');
    const maul = find(p, 'warmaul');
    if (!('grid' in maul.at)) throw new Error('maul not in a grid');
    expect(whyNot(p, sword.uid, at('stash', maul.at.x, maul.at.y))).toBe('Something is in the way.');
    expect(whyNot(p, sword.uid, at('stash', 9, 10))).toBe('It does not fit there.');
    expect(whyNot(p, sword.uid, at('stash', -1, 0))).toBe('It does not fit there.');
  });

  it('turns items so they fit', () => {
    const q = withItems(['shortsword', at('stash', 0, 0)]);
    const sword = find(q, 'shortsword');
    // On the bottom row, a 1x3 sword only fits on its side.
    expect(whyNot(q, sword.uid, at('stash', 7, 11, false))).toBe('It does not fit there.');
    expect(move(q, sword.uid, at('stash', 7, 11, true)).things.find((t) => t.uid === sword.uid)!.at).toEqual(at('stash', 7, 11, true));
    expect(whyNot(q, sword.uid, at('stash', 8, 11, true))).toBe('It does not fit there.');
  });

  it('can move an item onto its own old spot', () => {
    const sword = find(p, 'shortsword');
    expect(whyNot(p, sword.uid, sword.at)).toBeNull();
  });

  it('fits only small items in pockets', () => {
    expect(whyNot(p, find(p, 'sleeve').uid, at('pocket-0', 0, 0))).toBeNull();
    expect(whyNot(p, find(p, 'shortsword').uid, at('pocket-0', 0, 0))).toBe('It does not fit there.');
    // Pockets are 1x2: a 1x2 deckbox fits upright, but not on its side.
    expect(whyNot(p, find(p, 'reinforced-deckbox').uid, at('pocket-1', 0, 0))).toBeNull();
    expect(whyNot(p, find(p, 'reinforced-deckbox').uid, at('pocket-1', 0, 0, true))).toBe('It does not fit there.');
    expect(whyNot(p, find(p, 'sleeve').uid, at('pocket-2', 0, 0))).toBe('There is no space there.');
  });
});

describe('old saves', () => {
  it('move items out of spaces that no longer exist', () => {
    const p = withItems(['sleeve', at('pocket-3', 0, 0)], ['shortsword', at('pocket-0', 0, 0)]);
    const q = repair(p);
    expect(find(q, 'sleeve').at).toMatchObject({ grid: 'stash' });
    expect(find(q, 'shortsword').at).toMatchObject({ grid: 'stash' });
    checkGrids(q);
  });
});

describe('backpacks', () => {
  const p = stocked();
  const bag = find(p, 'rucksack');

  it('go in the backpack slot, and nothing else does', () => {
    const q = move(p, bag.uid, { slot: 'backpack' });
    expect(inSlot(q, 'backpack')?.uid).toBe(bag.uid);
    expect(whyNot(p, find(p, 'warmaul').uid, { slot: 'backpack' })).toBe('That does not go in the backpack slot.');
  });

  it('carry their contents with them', () => {
    let q = move(p, find(p, 'sleeve').uid, at(bagGrid(bag), 0, 0));
    q = move(q, bag.uid, { slot: 'backpack' });
    expect(inGrid(q, bagGrid(bag)).map((t) => t.gear)).toEqual(['sleeve']);
  });

  it('cannot go inside a backpack', () => {
    expect(whyNot(p, find(p, 'satchel').uid, at(bagGrid(bag), 0, 0))).toBe('A backpack cannot go inside another backpack.');
    expect(whyNot(p, bag.uid, at(bagGrid(bag), 0, 0))).toBe('A backpack cannot go inside itself.');
  });

  it('swap places when dropped on a full slot', () => {
    const q = withItems(['rucksack', { slot: 'backpack' }], ['satchel', at('stash', 0, 0)]);
    const r = move(q, find(q, 'satchel').uid, { slot: 'backpack' });
    expect(inSlot(r, 'backpack')?.gear).toBe('satchel');
    expect(find(r, 'rucksack').at).toEqual(at('stash', 0, 0));
  });

  it('send the old one to free stash space if it does not fit where the new one was', () => {
    // The 3x3 rucksack cannot take the 2x2 satchel's place, because the sleeve is in the way.
    const q = withItems(['rucksack', { slot: 'backpack' }], ['satchel', at('stash', 0, 0)], ['sleeve', at('stash', 2, 0)]);
    const r = move(q, find(q, 'satchel').uid, { slot: 'backpack' });
    expect(inSlot(r, 'backpack')?.gear).toBe('satchel');
    expect(find(r, 'rucksack').at).toEqual(at('stash', 3, 0));
    checkGrids(r);
  });

  it('refuse a swap when the stash has no room for the old one', () => {
    const q = withItems(['rucksack', { slot: 'backpack' }], ['satchel', at('stash', 0, 0)]);
    fillStash(q);
    expect(whyNot(q, find(q, 'satchel').uid, { slot: 'backpack' })).toBe('Not enough space in the stash for the Rucksack.');
  });
});

describe('equipment slots', () => {
  const p = stocked();

  it('take only their kinds of item', () => {
    for (const [gear, slot] of [['iron-cap', 'helmet'], ['scale-coat', 'body'], ['treads', 'boots'], ['cog-amulet', 'amulet'], ['copper-ring', 'ring-2']] as const) {
      expect(inSlot(move(p, find(p, gear).uid, { slot }), slot)?.gear).toBe(gear);
    }
    expect(whyNot(p, find(p, 'iron-cap').uid, { slot: 'boots' })).toBe('That does not go in the boots slot.');
    expect(whyNot(p, find(p, 'copper-ring').uid, { slot: 'amulet' })).toBe('That does not go in the amulet slot.');
  });

  it('hold a weapon, shield or held item in either hand', () => {
    expect(whyNot(p, find(p, 'lantern').uid, { slot: 'hand-1' })).toBeNull();
    let q = move(p, find(p, 'shortsword').uid, { slot: 'hand-1' });
    q = move(q, find(q, 'buckler').uid, { slot: 'hand-2' });
    // The 1x3 sword does not fit in the lantern's 1x2 space, so it goes to free stash space.
    const r = move(q, find(q, 'lantern').uid, { slot: 'hand-1' });
    expect(inSlot(r, 'hand-1')?.gear).toBe('lantern');
    expect(find(r, 'shortsword').at).toMatchObject({ grid: 'stash' });
    checkGrids(r);
    expect(whyNot(q, find(q, 'iron-cap').uid, { slot: 'hand-1' })).toBe('That does not go in the hand slot.');
    // Swapping hands.
    q = move(q, find(q, 'shortsword').uid, { slot: 'hand-2' });
    expect([inSlot(q, 'hand-1')?.gear, inSlot(q, 'hand-2')?.gear]).toEqual(['buckler', 'shortsword']);
  });

  it('give both hands to a two-handed weapon', () => {
    const q = move(p, find(p, 'warmaul').uid, { slot: 'hand-1' });
    // A one-handed item in the other hand sends the two-handed one back to the stash.
    const other = move(q, find(q, 'buckler').uid, { slot: 'hand-2' });
    expect([inSlot(other, 'hand-1'), inSlot(other, 'hand-2')?.gear]).toEqual([undefined, 'buckler']);
    expect(find(other, 'warmaul').at).toMatchObject({ grid: 'stash' });
    checkGrids(other);
    // So does one dropped on the two-handed item itself, even where it does not fit the old spot.
    const same = move(q, find(q, 'shortsword').uid, { slot: 'hand-1' });
    expect([inSlot(same, 'hand-1')?.gear, find(same, 'warmaul').at]).toEqual(['shortsword', expect.objectContaining({ grid: 'stash' })]);
    checkGrids(same);
    // Unless the stash is full.
    const full = withItems(['warmaul', { slot: 'hand-1' }], ['shortsword', at('stash', 0, 0)]);
    fillStash(full);
    expect(whyNot(full, find(full, 'shortsword').uid, { slot: 'hand-2' })).toBe('Not enough space in the stash for the Warmaul.');
    // Swapping a one-handed item for the two-handed one is fine, if the warmaul fits where it was.
    const roomy = withItems(['warmaul', { slot: 'hand-1' }], ['lantern', at('stash', 0, 0)]);
    const swapped = move(roomy, find(roomy, 'lantern').uid, { slot: 'hand-1' });
    expect([inSlot(swapped, 'hand-1')?.gear, find(swapped, 'warmaul').at]).toEqual(['lantern', at('stash', 0, 0)]);
    const r = move(p, find(p, 'buckler').uid, { slot: 'hand-2' });
    expect(whyNot(r, find(r, 'warmaul').uid, { slot: 'hand-1' })).toBe('The Warmaul needs both hands. Empty your other hand first.');
    // It can move from one hand to the other.
    expect(inSlot(move(q, find(q, 'warmaul').uid, { slot: 'hand-2' }), 'hand-2')?.gear).toBe('warmaul');
  });

  it('do not swap into a slot that cannot take the other item', () => {
    let q = move(p, find(p, 'copper-ring').uid, { slot: 'ring-1' });
    q = move(q, find(q, 'cog-amulet').uid, { slot: 'amulet' });
    // A ring cannot move onto the amulet slot, so nothing swaps.
    expect(whyNot(q, find(q, 'copper-ring').uid, { slot: 'amulet' })).toBe('That does not go in the amulet slot.');
  });
});

describe('deckboxes', () => {
  const p = stocked();
  const starter = inSlot(p, 'deckbox')!;
  const card = find(p, 'card');

  it('always keep one equipped', () => {
    const fresh = newProfile();
    expect(whyNot(fresh, inSlot(fresh, 'deckbox')!.uid, findSpace(fresh, 'starter-deckbox', 'stash')!)).toMatch(/always need a deckbox/);
  });

  it('swap with the equipped one', () => {
    const better = find(p, 'reinforced-deckbox');
    const q = move(p, better.uid, { slot: 'deckbox' });
    expect(inSlot(q, 'deckbox')?.uid).toBe(better.uid);
    expect(find(q, 'starter-deckbox').at).toEqual(better.at);
    // Class cards follow the equipped deckbox.
    expect(deck(q)).toEqual(HERO.deck);
  });

  it('hold class cards and found cards up to their capacity', () => {
    let q = move(p, card.uid, { box: starter.uid });
    expect(deck(q)).toEqual([...HERO.deck, card.card]);
    const other = p.things.filter((t) => t.gear === 'card')[1];
    expect(whyNot(q, other.uid, { box: starter.uid })).toBe('The deckbox is full.');
    // Taking out a class card makes room for a found one.
    q = toggleClassCard(q, HERO.deck[0]);
    q = move(q, other.uid, { box: starter.uid });
    expect(deck(q).length).toBe(GEAR['starter-deckbox'].capacity);
    expect(() => toggleClassCard(q, HERO.deck[0])).toThrow('The deckbox is full.');
  });

  it('take at most 7 class cards, even in a bigger deckbox', () => {
    const q = toggleClassCard(newProfile(), HERO.deck[0]);
    const r = { ...q, classCards: [...q.classCards, 'stalwart-stance'] };
    const s = toggleClassCard(r, 'stalwart-stance');
    expect(() => toggleClassCard(s, HERO.deck[0])).toThrow('You can take at most 7 class cards.');
  });

  it('only take cards', () => {
    expect(whyNot(p, find(p, 'sleeve').uid, { box: starter.uid })).toBe('Only cards go in a deckbox.');
  });

  it('keep their own found cards when swapped', () => {
    const better = find(p, 'reinforced-deckbox');
    let q = move(p, better.uid, { slot: 'deckbox' });
    const [a, b] = q.things.filter((t) => t.gear === 'card');
    q = move(q, a.uid, { box: better.uid });
    q = move(q, b.uid, { box: better.uid });
    expect(deck(q).length).toBe(9);
    q = move(q, find(q, 'starter-deckbox').uid, { slot: 'deckbox' });
    expect(deck(q)).toEqual(HERO.deck);
    expect(inBox(q, better.uid).length).toBe(2);
  });

  it('cannot be equipped if their cards would not fit', () => {
    // Not reachable in play yet: a starting deckbox holding two found cards.
    const q = withItems(['reinforced-deckbox', at('stash', 0, 0)]);
    const starter = inSlot(q, 'deckbox')!;
    q.things.push({ uid: 'c1', gear: 'card', card: 'siphon-blade', at: { box: starter.uid } }, { uid: 'c2', gear: 'card', card: 'cinder-volley', at: { box: starter.uid } });
    const r = move(q, find(q, 'reinforced-deckbox').uid, { slot: 'deckbox' });
    expect(whyNot(r, starter.uid, { slot: 'deckbox' })).toMatch(/holds 8 cards/);
  });
});

describe('levels', () => {
  const [l2a, l2b] = HERO.levelCards['2'];
  const [l3a, l3b] = HERO.levelCards['3'];
  const level = (n: number) => {
    let p = newProfile();
    while (p.level < n) p = gainLevel(p);
    return p;
  };
  /** A character of this level with only these class cards chosen. */
  const choosing = (n: number, ...cards: string[]) => {
    let p = level(n);
    for (const c of HERO.deck) p = toggleClassCard(p, c);
    for (const c of cards) p = toggleClassCard(p, c);
    return p;
  };
  const labels = (p: Profile) => deckboxSlots(p).filter((s) => !s.card && !s.found).map((s) => s.tier);

  it('start at level 1, with only level 1 cards', () => {
    const p = newProfile();
    expect(p.level).toBe(1);
    expect(p.classCards).toEqual(HERO.deck);
    expect(HERO.deck.every((c) => cardLevel(c) === 1)).toBe(true);
  });

  it('unlock both offered cards on each level, up to the highest', () => {
    const p = level(3);
    expect(p.classCards).toEqual([...HERO.deck, l2a, l2b, l3a, l3b]);
    expect(() => gainLevel(p)).toThrow(/highest level/);
  });

  it('give one slot per level above 1, from the top', () => {
    expect(slotTiers(1, 8)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(slotTiers(2, 8)).toEqual([2, 1, 1, 1, 1, 1, 1, 1]);
    expect(slotTiers(3, 8)).toEqual([3, 2, 1, 1, 1, 1, 1, 1]);
    expect(slotTiers(5, 4)).toEqual([5, 4, 3, 2]);
  });

  it('never allow two level 3 cards at level 3', () => {
    const p = choosing(3, l3a);
    expect(whyNotChoose(p, l3b)).toMatch(/no slot left for a level 3 card/);
    expect(() => toggleClassCard(p, l3b)).toThrow();
    // A level 2 card still fits.
    expect(whyNotChoose(p, l2a)).toBeNull();
  });

  it('let a lower card use a higher slot', () => {
    // Two level 2 cards at level 3: one in the "3 or less" slot, one in the "2 or less".
    const p = choosing(3, l2a, l2b);
    expect(labels(p)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(whyNotChoose(p, l3a)).toMatch(/no slot left for a level 3 card/);
  });

  it('let the player swap level cards whenever they like, at the stash', () => {
    let p = choosing(3, l3a, l2a);
    p = toggleClassCard(toggleClassCard(p, l3a), l3b);
    p = toggleClassCard(toggleClassCard(p, l2a), l2b);
    expect(p.chosen.sort()).toEqual([l2b, l3b].sort());
  });

  it('refuse cards above the character level', () => {
    const p = { ...choosing(2), classCards: [...level(2).classCards, l3a] };
    expect(whyNotChoose(p, l3a)).toMatch(/needs level 3/);
  });

  it('sort the deckbox so the empty slots show what can still go in', () => {
    // Level 3, all seven level 1 cards: the top two slots are free, with one of them for found cards only.
    expect(labels(level(3))).toEqual([3]);
    // A level 2 card takes the "2 or less" slot, leaving "3 or less".
    expect(labels(choosing(3, l2a))).toEqual([3, 1, 1, 1, 1, 1, 1]);
    // A level 3 card takes the top slot.
    expect(labels(choosing(3, l3a))).toEqual([2, 1, 1, 1, 1, 1, 1]);
  });

  it('put no level on found cards', () => {
    // Seven level 1 class cards and a found card fill the "Lvl 3 or less" slot at level 3.
    const p = level(3);
    const box = inSlot(p, 'deckbox')!;
    const q = { ...p, things: [...p.things, { uid: 'c1', gear: 'card', card: 'cinder-volley', at: { box: box.uid } }] };
    expect(labels(q)).toEqual([]);
    expect(deckboxSlots(q).find((s) => s.found)?.tier).toBe(3);
  });

  it('start old saves at level 1', () => {
    const { level: _, ...old } = newProfile();
    expect(repair(old as Profile).level).toBe(1);
  });
});

describe('sleeves', () => {
  const p = stocked();

  it('are used up on a found card', () => {
    const sleeve = find(p, 'sleeve');
    const card = find(p, 'card');
    const q = applySleeve(p, sleeve.uid, card.uid);
    expect(q.things.find((t) => t.uid === card.uid)!.sleeved).toBe(true);
    expect(q.things.some((t) => t.uid === sleeve.uid)).toBe(false);
    expect(() => applySleeve(q, find(q, 'sleeve').uid, card.uid)).toThrow('already sleeved');
  });

  it('come off again into free stash space', () => {
    const q = applySleeve(p, find(p, 'sleeve').uid, find(p, 'card').uid);
    const card = find(q, 'card');
    const sleeves = q.things.filter((t) => t.gear === 'sleeve').length;
    const r = removeSleeve(q, card.uid);
    expect(find(r, 'card').sleeved).toBe(false);
    expect(r.things.filter((t) => t.gear === 'sleeve').length).toBe(sleeves + 1);
    checkGrids(r);
    expect(() => removeSleeve(r, card.uid)).toThrow('That card has no sleeve.');
    const full = structuredClone(q);
    fillStash(full);
    expect(() => removeSleeve(full, card.uid)).toThrow('Not enough space in the stash for the sleeve.');
  });

  it('work on cards inside a deckbox too', () => {
    const box = inSlot(p, 'deckbox')!;
    const card = find(p, 'card');
    const q = move(p, card.uid, { box: box.uid });
    expect(inBox(applySleeve(q, find(q, 'sleeve').uid, card.uid), box.uid)[0].sleeved).toBe(true);
  });
});

describe('item values', () => {
  it('are spaces times the rarity value, twice that for trinkets, and shops charge twice that', () => {
    expect(itemValue('shortsword')).toBe(1 * 3 * 2);
    expect(itemValue('honed-edge')).toBe(1 * 3 * 8);
    expect(itemValue('etched-gear-plate')).toBe(1 * 2 * 8 * 2);
    expect(itemValue('coins')).toBe(0);
    expect(shopPrice('honed-edge')).toBe(48);
  });

  it('shrink with the uses a consumable has left', () => {
    const full = itemValue('field-medkit');
    const kit = (uses?: number): Thing => ({ uid: 'k', gear: 'field-medkit', uses, at: { grid: 'stash', x: 0, y: 0, turned: false } });
    expect([vendorValue(kit()), vendorValue(kit(2)), vendorValue(kit(1))]).toEqual([full, Math.round(full * 2 / 3), Math.round(full / 3)]);
  });
});

describe('selling', () => {
  const at = (x: number, y: number): Where => ({ grid: SELL_GRID, x, y, turned: false });

  it('turns what is in the sell window into coins in the stash', () => {
    let p = openSell(withItems(
      ['coins', { grid: 'stash', x: 0, y: 0, turned: false }],
      ['honed-edge', { grid: 'stash', x: 3, y: 0, turned: false }],
      ['brass-cog', { grid: 'stash', x: 5, y: 0, turned: false }],
    ));
    find(p, 'coins').count = 90;
    p = move(p, find(p, 'honed-edge').uid, at(0, 0));
    p = move(p, find(p, 'brass-cog').uid, at(2, 0));
    const total = itemValue('honed-edge') + itemValue('brass-cog');
    expect(sellTotal(p)).toBe(total);
    const sold = sell(p);
    expect(inGrid(sold, SELL_GRID)).toEqual([]);
    expect(sold.things.filter((t) => t.gear === 'coins').reduce((n, t) => n + (t.count ?? 1), 0)).toBe(90 + total);
  });

  it('puts unsold items back in the stash when closed', () => {
    let p = openSell(withItems(['brass-cog', { grid: 'stash', x: 0, y: 0, turned: false }]));
    p = move(p, find(p, 'brass-cog').uid, at(0, 0));
    p = closeSell(p);
    expect(find(p, 'brass-cog').at).toMatchObject({ grid: 'stash' });
    expect(p.grids?.[SELL_GRID]).toBeUndefined();
  });

  it('refuses the starting deckbox, coins and full backpacks', () => {
    const p = withItems(['coins', { grid: 'stash', x: 0, y: 0, turned: false }], ['satchel', { grid: 'stash', x: 2, y: 0, turned: false }]);
    expect(whyNotSell(p, inSlot(p, 'deckbox')!)).toMatch(/starting deckbox/);
    expect(whyNotSell(p, find(p, 'coins'))).toMatch(/Coins/);
    expect(whyNotSell(p, find(p, 'satchel'))).toBeNull();
  });
});

describe('class items', () => {
  it('are equipped only by their classes', () => {
    GEAR['test-gun'] = { id: 'test-gun', name: 'Test Gun', kind: 'weapon', w: 1, h: 2, classes: ['gunner'] };
    try {
      const p = withItems(['test-gun', { grid: 'stash', x: 0, y: 0, turned: false }]);
      expect(whyNot(p, find(p, 'test-gun').uid, { slot: 'hand-1' })).toMatch(/Only gunner/);
      expect(HERO.id).toBe('reclaimer');
    } finally {
      delete GEAR['test-gun'];
    }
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
