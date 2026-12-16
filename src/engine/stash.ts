import gearJson from '../data/gear.json';
import { CARDS, HERO } from './data';

/** The outpost side of the game: the stash, what the hero wears and the cards they own. Pure data, so it can be saved as JSON. */

export type GearKind = 'deckbox' | 'backpack' | 'weapon' | 'shield' | 'held' | 'helmet' | 'body-armour' | 'boots' | 'ring' | 'amulet' | 'sleeve' | 'card';
export interface Gear {
  id: string; name: string; kind: GearKind; text: string;
  /** Size in grid cells, before turning. */
  w: number; h: number;
  /** Cards a deckbox holds, class cards included. */
  capacity?: number;
  /** The deckbox every player always has. */
  starter?: boolean;
  /** Takes both hand slots. */
  twoHanded?: boolean;
  /** The space inside a backpack. */
  grid?: { w: number; h: number };
  /** Coins a vendor pays for it. Vendors are not built yet, so everything is worth 1 for now. */
  value?: number;
}
export const GEAR: Record<string, Gear> = Object.fromEntries((gearJson as Gear[]).map((g) => [g.id, g]));

export const STASH_SIZE = { w: 10, h: 12 };
export const POCKETS = 2;
export const POCKET_SIZE = { w: 1, h: 2 };
/** Most class cards that can be taken into the dungeon. */
export const CLASS_CARD_LIMIT = HERO.classCardLimit;

/** Equipment slots and the kinds of item each one takes. */
export const SLOTS = {
  helmet: { name: 'Helmet', takes: ['helmet'] },
  amulet: { name: 'Amulet', takes: ['amulet'] },
  'hand-1': { name: 'Hand', takes: ['weapon', 'shield', 'held'] },
  body: { name: 'Body armour', takes: ['body-armour'] },
  'hand-2': { name: 'Hand', takes: ['weapon', 'shield', 'held'] },
  'ring-1': { name: 'Ring', takes: ['ring'] },
  'ring-2': { name: 'Ring', takes: ['ring'] },
  boots: { name: 'Boots', takes: ['boots'] },
  backpack: { name: 'Backpack', takes: ['backpack'] },
  deckbox: { name: 'Deckbox', takes: ['deckbox'] },
} satisfies Record<string, { name: string; takes: GearKind[] }>;
export type Slot = keyof typeof SLOTS;
/** What the other hand holds, if `slot` is a hand. */
export const otherHand = (p: Profile, slot: Slot) =>
  slot === 'hand-1' ? inSlot(p, 'hand-2') : slot === 'hand-2' ? inSlot(p, 'hand-1') : undefined;
const takes = (slot: Slot, gear: string) => (SLOTS[slot].takes as GearKind[]).includes(GEAR[gear].kind);
/**
 * Grids are 'stash', 'pocket-0' and 'pocket-1', and 'bag:<uid>' for the inside of a backpack.
 * `box` is inside a deckbox, for found cards only.
 */
export type Where =
  | { grid: string; x: number; y: number; turned: boolean }
  | { slot: Slot }
  | { box: string };

/** One item. Found cards are items; class cards are not, since they can never be lost. */
export interface Thing { uid: string; gear: string; card?: string; sleeved?: boolean; at: Where }

export interface Profile {
  version: 1;
  /** For making item ids. */
  next: number;
  things: Thing[];
  /** Class cards the character owns. */
  classCards: string[];
  /** Class cards chosen to fill the equipped deckbox. */
  chosen: string[];
}

export function newProfile(): Profile {
  const p: Profile = { version: 1, next: 1, things: [], classCards: [...HERO.deck], chosen: [...HERO.deck] };
  create(p, 'starter-deckbox', { slot: 'deckbox' });
  return p;
}

/** Items for trying out the stash until they can be found in the dungeon. */
export function addTestItems(prev: Profile): Profile {
  const p = structuredClone(prev);
  const found = ['cinder-volley', 'siphon-blade', 'stalwart-stance', 'reckless-charge'];
  const gearList = [
    'frame-pack', 'rucksack', 'satchel', 'vault-deckbox', 'reinforced-deckbox', 'warmaul', 'shortsword', 'buckler',
    'scale-coat', 'iron-cap', 'treads', 'lantern', 'copper-ring', 'bone-ring', 'cog-amulet',
    'sleeve', 'sleeve', 'sleeve', 'sleeve', 'sleeve', 'card', 'card', 'card', 'card',
  ];
  for (const gear of gearList) {
    const at = findSpace(p, gear, 'stash');
    if (at) create(p, gear, at, gear === 'card' ? { card: found.shift() } : {});
  }
  return p;
}

function create(p: Profile, gear: string, at: Where, extra: Partial<Thing> = {}): Thing {
  const t: Thing = { uid: `t${p.next++}`, gear, at, ...extra };
  p.things.push(t);
  return t;
}

/** Moves items that no longer fit where they are, such as after pockets changed size, into free stash space. */
export function repair(prev: Profile): Profile {
  const p = structuredClone(prev);
  for (const t of p.things) {
    if (!('grid' in t.at) || !roomAt(p, t.gear, t.at, t.uid)) continue;
    const spot = findSpace(p, t.gear, 'stash', t.uid);
    if (spot) t.at = spot;
  }
  return p;
}

// ---- Looking things up ------------------------------------------------------

export const thing = (p: Profile, uid: string) => p.things.find((t) => t.uid === uid);
export const inSlot = (p: Profile, slot: Slot) => p.things.find((t) => 'slot' in t.at && t.at.slot === slot);
export const inGrid = (p: Profile, grid: string) => p.things.filter((t) => 'grid' in t.at && t.at.grid === grid);
export const inBox = (p: Profile, box: string) => p.things.filter((t) => 'box' in t.at && t.at.box === box);
export const bagGrid = (bag: Thing) => `bag:${bag.uid}`;

/** The cards the hero takes into the dungeon: the chosen class cards, then found cards. */
export function deck(p: Profile): string[] {
  const box = inSlot(p, 'deckbox')!;
  return [...p.chosen, ...inBox(p, box.uid).map((t) => t.card!)];
}

export function capacity(p: Profile, box = inSlot(p, 'deckbox')!) {
  return GEAR[box.gear].capacity!;
}

export function gridSize(p: Profile, grid: string): { w: number; h: number } | null {
  if (grid === 'stash') return STASH_SIZE;
  if (/^pocket-\d+$/.test(grid)) return Number(grid.slice(7)) < POCKETS ? POCKET_SIZE : null;
  const bag = grid.startsWith('bag:') ? thing(p, grid.slice(4)) : undefined;
  return bag ? GEAR[bag.gear].grid ?? null : null;
}

export const footprint = (t: Thing | string, turned: boolean) => {
  const g = GEAR[typeof t === 'string' ? t : t.gear];
  return turned ? { w: g.h, h: g.w } : { w: g.w, h: g.h };
};

/** The first free spot in a grid, trying each way round. */
export function findSpace(p: Profile, gear: string, grid: string, ignore?: string): Where | null {
  const size = gridSize(p, grid);
  if (!size) return null;
  for (const turned of [false, true]) {
    for (let y = 0; y < size.h; y++) {
      for (let x = 0; x < size.w; x++) {
        const at = { grid, x, y, turned };
        if (!roomAt(p, gear, at, ignore)) return at;
      }
    }
  }
  return null;
}

// ---- Rules ------------------------------------------------------------------

/** Why an item of this kind cannot sit at this grid spot, or null if it can. */
function roomAt(p: Profile, gear: string, to: { grid: string; x: number; y: number; turned: boolean }, ignore?: string): string | null {
  const size = gridSize(p, to.grid);
  if (!size) return 'There is no space there.';
  if (GEAR[gear].grid && to.grid.startsWith('bag:')) return 'A backpack cannot go inside another backpack.';
  const f = footprint(gear, to.turned);
  if (to.x < 0 || to.y < 0 || to.x + f.w > size.w || to.y + f.h > size.h) return 'It does not fit there.';
  for (const o of inGrid(p, to.grid)) {
    if (o.uid === ignore || !('grid' in o.at)) continue;
    const g = footprint(o, o.at.turned);
    if (to.x < o.at.x + g.w && o.at.x < to.x + f.w && to.y < o.at.y + g.h && o.at.y < to.y + f.h) return 'Something is in the way.';
  }
  return null;
}

/** Why the item cannot move there, or null if it can. */
export function whyNot(p: Profile, uid: string, to: Where): string | null {
  const t = thing(p, uid);
  if (!t) return 'That item is gone.';
  const g = GEAR[t.gear];
  if ('grid' in to && to.grid === bagGrid(t)) return 'A backpack cannot go inside itself.';
  if (inSlot(p, 'deckbox') === t && !('slot' in to && to.slot === 'deckbox')) {
    return 'You always need a deckbox. To change it, drop another deckbox on this slot.';
  }
  if ('grid' in to) return roomAt(p, t.gear, to, uid);

  if ('slot' in to) {
    const plan = slotPlan(p, t, to.slot);
    return typeof plan === 'string' ? plan : null;
  }

  if (g.kind !== 'card') return 'Only cards go in a deckbox.';
  const box = thing(p, to.box);
  if (!box || GEAR[box.gear].kind !== 'deckbox') return 'That is not a deckbox.';
  if ('box' in t.at && t.at.box === to.box) return null;
  const used = inBox(p, to.box).length + (inSlot(p, 'deckbox') === box ? p.chosen.length : 0);
  if (used >= capacity(p, box)) return 'The deckbox is full.';
  return null;
}

/**
 * What equipping `t` in `slot` moves out of the way: the item already there, and a two-handed item in the
 * other hand. Each goes where `t` came from if it fits, or else to free space in the stash.
 * Returns why it cannot be done instead, if it cannot.
 */
function slotPlan(p: Profile, t: Thing, slot: Slot): string | [Thing, Where][] {
  const g = GEAR[t.gear];
  if (!takes(slot, t.gear)) return `That does not go in the ${SLOTS[slot].name.toLowerCase()} slot.`;
  const out: Thing[] = [];
  const old = inSlot(p, slot);
  if (old && old !== t) out.push(old);
  const other = otherHand(p, slot);
  if (other && other !== t) {
    if (GEAR[other.gear].twoHanded) out.push(other);
    else if (g.twoHanded) return `The ${g.name} needs both hands. Empty your other hand first.`;
  }
  if (slot === 'deckbox' && old !== t && p.chosen.length + inBox(p, t.uid).length > capacity(p, t)) {
    return `That deckbox holds ${capacity(p, t)} cards, but you have chosen ${p.chosen.length} class cards and it has ${inBox(p, t.uid).length} found cards.`;
  }

  const from = t.at;
  let q: Profile = { ...p, things: p.things.map((o) => (o === t ? { ...o, at: { slot } } : o)) };
  const moves: [Thing, Where][] = [];
  for (const d of out) {
    const free = (at: Where) => { q = { ...q, things: q.things.map((o) => (o.uid === d.uid ? { ...o, at } : o)) }; moves.push([d, at]); };
    // Out of the way first, so it is not in its own way.
    q = { ...q, things: q.things.map((o) => (o.uid === d.uid ? { ...o, at: { box: '' } } : o)) };
    if ('grid' in from && from.grid !== bagGrid(d) && !roomAt(q, d.gear, from, d.uid)) free(from);
    else if ('slot' in from && takes(from.slot, d.gear) && !inSlot(q, from.slot)) free(from);
    else {
      const spot = findSpace(q, d.gear, 'stash', d.uid);
      if (!spot) return `Not enough space in the stash for the ${GEAR[d.gear].name}.`;
      free(spot);
    }
  }
  return moves;
}

/** Moves an item, moving whatever is in the way of a slot. Throws if it cannot. */
export function move(prev: Profile, uid: string, to: Where): Profile {
  const why = whyNot(prev, uid, to);
  if (why) throw new Error(why);
  const p = structuredClone(prev);
  const t = thing(p, uid)!;
  if ('slot' in to) {
    for (const [d, at] of slotPlan(p, t, to.slot) as [Thing, Where][]) thing(p, d.uid)!.at = at;
  }
  t.at = to;
  return p;
}

export function whyNotSleeve(p: Profile, sleeve: string, card: string): string | null {
  if (thing(p, sleeve)?.gear !== 'sleeve') return 'That is not a sleeve.';
  const c = thing(p, card);
  if (c?.gear !== 'card') return 'Sleeves go on cards.';
  if (c.sleeved) return 'That card is already sleeved.';
  return null;
}

/** Puts a sleeve on a found card. The sleeve is used up. */
export function applySleeve(prev: Profile, sleeve: string, card: string): Profile {
  const why = whyNotSleeve(prev, sleeve, card);
  if (why) throw new Error(why);
  const p = structuredClone(prev);
  p.things = p.things.filter((t) => t.uid !== sleeve);
  thing(p, card)!.sleeved = true;
  return p;
}

/** Takes the sleeve off a card and puts it in free stash space. Throws if it cannot. */
export function removeSleeve(prev: Profile, card: string): Profile {
  const c = thing(prev, card);
  if (!c?.sleeved) throw new Error('That card has no sleeve.');
  const spot = findSpace(prev, 'sleeve', 'stash');
  if (!spot) throw new Error('Not enough space in the stash for the sleeve.');
  const p = structuredClone(prev);
  thing(p, card)!.sleeved = false;
  create(p, 'sleeve', spot);
  return p;
}

export function whyNotChoose(p: Profile, card: string): string | null {
  if (!p.classCards.includes(card)) return 'You do not own that class card.';
  if (p.chosen.includes(card)) return null;
  if (p.chosen.length >= CLASS_CARD_LIMIT) return `You can take at most ${CLASS_CARD_LIMIT} class cards.`;
  if (deck(p).length >= capacity(p)) return 'The deckbox is full.';
  return null;
}

/** Adds a class card to the deckbox, or takes it out. */
export function toggleClassCard(prev: Profile, card: string): Profile {
  const p = structuredClone(prev);
  if (p.chosen.includes(card)) p.chosen = p.chosen.filter((c) => c !== card);
  else {
    const why = whyNotChoose(p, card);
    if (why) throw new Error(why);
    const order = p.classCards;
    p.chosen = [...p.chosen, card].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }
  return p;
}

/** A short description of a card, for tooltips. */
const KIND_NAMES: Record<GearKind, string> = {
  deckbox: 'Deckbox', backpack: 'Backpack', weapon: 'One-handed weapon', shield: 'Shield (one hand)', held: 'Held item (one hand)',
  helmet: 'Helmet', 'body-armour': 'Body armour', boots: 'Boots', ring: 'Ring', amulet: 'Amulet', sleeve: 'Sleeve', card: 'Found card',
};

/** The full name of a thing, as shown in its tooltip. */
export const fullName = (t: Thing) => (t.card ? CARDS[t.card].name : GEAR[t.gear].name);

/** What sort of thing it is, for tooltips: "Two-handed weapon", "Sleeved card" and so on. */
export function typeName(t: Thing): string {
  const g = GEAR[t.gear];
  if (g.twoHanded) return 'Two-handed weapon';
  if (t.card && t.sleeved) return 'Sleeved card';
  return KIND_NAMES[g.kind];
}

/** Coins a vendor would pay for it. */
export const vendorValue = (t: Thing) => GEAR[t.gear].value ?? 1;

export function cardSummary(id: string): string {
  const c = CARDS[id];
  const attack = c.attack ? `Attack ${c.attack.amount}${c.attack.range > 1 ? `, range ${c.attack.range}` : ''}` : 'No attack';
  return `${c.name} (initiative ${c.initiative}): ${attack}; Move ${c.move.amount}`;
}
