import { describe, expect, it } from 'vitest';
import { CARDS, HERO } from '../src/engine/data';
import { newRun } from '../src/engine/game';
import {
  addTestItems, applySleeve, DEBUG, bagGrid, CLASS_CARD_LIMIT, deck, findSpace, footprint, GEAR, inBox, inGrid, inSlot, move,
  newProfile, packForRun, removeSleeve, repair, toggleClassCard, whyNot, type Profile, type Thing, type Where,
} from '../src/engine/stash';

const find = (p: Profile, gear: string) => p.things.find((t) => t.gear === gear)!;
/** A new character plus these items. */
function withItems(...items: [string, Where][]): Profile {
  const p = newProfile();
  for (const [gear, where] of items) p.things.push({ uid: `x${p.things.length}`, gear, at: where });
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
  const p = addTestItems(newProfile());

  it('places the test items from debug.json without overlapping', () => {
    expect(p.things.length).toBe(1 + DEBUG.testItems.length + DEBUG.testCards.length + Math.ceil(DEBUG.testCoins / 99));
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
  const p = addTestItems(newProfile());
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
  const p = addTestItems(newProfile());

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
  const p = addTestItems(newProfile());
  const starter = inSlot(p, 'deckbox')!;
  const card = find(p, 'card');

  it('always keep one equipped', () => {
    expect(whyNot(p, starter.uid, findSpace(p, 'starter-deckbox', 'stash')!)).toMatch(/always need a deckbox/);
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

describe('sleeves', () => {
  const p = addTestItems(newProfile());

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
