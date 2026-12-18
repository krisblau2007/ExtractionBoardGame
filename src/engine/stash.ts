import debugJson from '../data/debug.json';
import gearJson from '../data/gear.json';
import { CARDS, HERO, RULES } from './data';

/** The outpost side of the game: the stash, what the hero wears and the cards they own. Pure data, so it can be saved as JSON. */

export type GearKind =
  | 'deckbox' | 'backpack' | 'belt' | 'weapon' | 'shield' | 'held' | 'helmet' | 'body-armor' | 'boots' | 'ring' | 'amulet'
  | 'consumable' | 'trinket' | 'sleeve' | 'coins' | 'card';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
/** What equipped gear adds to the hero. */
export type Bonus = 'attack' | 'move' | 'maxHp' | 'restHeal';
/**
 * What an ability does. Attack, range and move boosts apply to the hero's next attack or move this turn
 * (a move already under way gets the extra move at once).
 */
export interface AbilityEffect {
  attack?: number;
  /** Only for a melee attack. */
  meleeAttack?: number;
  /** Only for a ranged attack. */
  range?: number;
  /** The next melee attack hits every adjacent enemy. */
  allAdjacent?: boolean;
  move?: number;
  heal?: number;
  /** Against the attack being made on the hero. */
  shield?: number;
  negate?: boolean;
  /** The attacker's x2 modifier counts as +0. */
  noCrit?: boolean;
  clearExposed?: boolean;
  /** Discarded or lost cards returned to the hand, chosen by the player. */
  recoverDiscard?: number;
  recoverLost?: number;
  /** Restores one spent or lost ability of another item, chosen by the player. */
  refreshItem?: boolean;
}
/**
 * spent: usable again after a long rest. lost: unusable until restored. consumed: the item is used up
 * (after `uses` uses). Permanent effects are the gear's own bonus fields instead.
 */
export interface Ability { use: 'spent' | 'lost' | 'consumed'; when?: 'attacked'; effect: AbilityEffect; text: string }

export interface Gear extends Partial<Record<Bonus, number>> {
  id: string; name: string; kind: GearKind;
  text?: string;
  /** Classes that can equip it. Every class if not given. Rings and amulets fit every class. */
  classes?: string[];
  abilities?: Ability[];
  /** Uses of a consumable before it is gone. 1 if not given. */
  uses?: number;
  /** Consumable slots on a belt. */
  beltSlots?: number;
  /** Sets how often it drops and its default shop price. Common if not given. */
  rarity?: Rarity;
  /** How many fit in one space, such as 99 coins. */
  stack?: number;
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
}
export const GEAR: Record<string, Gear> = Object.fromEntries((gearJson as Gear[]).map((g) => [g.id, g]));
/** Testing aids. Turn them off with "enabled": false in debug.json. */
export const DEBUG = debugJson;

export const STASH_SIZE = { w: 10, h: 12 };
export const POCKETS = 2;
export const POCKET_SIZE = { w: 1, h: 2 };
/** Most class cards that can be taken into the dungeon. */
export const CLASS_CARD_LIMIT = HERO.classCardLimit;
export const MAX_LEVEL = HERO.maxLevel;
const LEVEL_CARDS: Record<string, string[]> = HERO.levelCards;

/** Equipment slots and the kinds of item each one takes. */
export const SLOTS = {
  helmet: { name: 'Helmet', takes: ['helmet'] },
  amulet: { name: 'Amulet', takes: ['amulet'] },
  'hand-1': { name: 'Hand', takes: ['weapon', 'shield', 'held'] },
  body: { name: 'Body armor', takes: ['body-armor'] },
  'hand-2': { name: 'Hand', takes: ['weapon', 'shield', 'held'] },
  'ring-1': { name: 'Ring', takes: ['ring'] },
  'ring-2': { name: 'Ring', takes: ['ring'] },
  boots: { name: 'Boots', takes: ['boots'] },
  backpack: { name: 'Backpack', takes: ['backpack'] },
  belt: { name: 'Belt', takes: ['belt'] },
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

/** One item. Found cards are items; class cards are not, since they can never be lost. `count` is for stacks such as coins. */
/** `uses` is how many uses a consumable has left, if it has been used. */
export interface Thing { uid: string; gear: string; card?: string; sleeved?: boolean; count?: number; uses?: number; at: Where }

/** Uses a consumable has left. */
export const usesLeft = (t: Thing) => t.uses ?? GEAR[t.gear].uses ?? 1;

export interface Profile {
  version: 1;
  /** For making item ids. */
  next: number;
  things: Thing[];
  /** Class cards the character owns. */
  classCards: string[];
  /** Class cards chosen to fill the equipped deckbox. */
  chosen: string[];
  /** The character's level. Each level unlocks its class cards, and adds a deckbox slot for higher level class cards. */
  level: number;
  /** During a run: what the hero carries, without the stash, which cannot be reached. */
  run?: boolean;
  /** Grids other than the stash, pockets and backpacks, such as loot containers during a run, with their sizes. */
  grids?: Record<string, { w: number; h: number }>;
}

export function newProfile(): Profile {
  const p: Profile = { version: 1, next: 1, things: [], classCards: [...HERO.deck], chosen: [...HERO.deck], level: 1 };
  create(p, 'starter-deckbox', { slot: 'deckbox' });
  return p;
}

/** The items, cards and coins listed in debug.json, for testing. */
export function addTestItems(prev: Profile): Profile {
  const p = structuredClone(prev);
  const add = (gear: string, extra: Partial<Thing>) => {
    const at = findSpace(p, gear, 'stash');
    if (at) create(p, gear, at, extra);
  };
  for (const gear of DEBUG.testItems) add(gear, {});
  for (const card of DEBUG.testCards) add('card', { card });
  for (let left = DEBUG.testCoins; left > 0; left -= stackMax('coins')) add('coins', { count: Math.min(left, stackMax('coins')) });
  return p;
}

export function create(p: Profile, gear: string, at: Where, extra: Partial<Thing> = {}): Thing {
  const t: Thing = { uid: `t${p.next++}`, gear, at, ...extra };
  p.things.push(t);
  return t;
}

/** Moves items that no longer fit where they are, such as after pockets changed size, into free stash space. */
export function repair(prev: Profile): Profile {
  const p = structuredClone(prev);
  // Saves from before levels.
  p.level ??= 1;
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
export const beltGrid = (belt: Thing) => `belt:${belt.uid}`;
/** The grid inside an item, if it has one: a backpack's space or a belt's slots. */
const innerGrid = (t: Thing) => (GEAR[t.gear].grid ? bagGrid(t) : GEAR[t.gear].beltSlots ? beltGrid(t) : null);

/** The cards the hero takes into the dungeon: the chosen class cards, then found cards. */
export function deck(p: Profile): string[] {
  const box = inSlot(p, 'deckbox')!;
  return [...p.chosen, ...inBox(p, box.uid).map((t) => t.card!)];
}

export function capacity(p: Profile, box = inSlot(p, 'deckbox')!) {
  return GEAR[box.gear].capacity!;
}

export function gridSize(p: Profile, grid: string): { w: number; h: number } | null {
  if (grid === 'stash') return p.run ? null : STASH_SIZE;
  if (p.grids?.[grid]) return p.grids[grid];
  if (/^pocket-\d+$/.test(grid)) return Number(grid.slice(7)) < POCKETS ? POCKET_SIZE : null;
  if (grid.startsWith('belt:')) {
    const belt = thing(p, grid.slice(5));
    return belt && GEAR[belt.gear].beltSlots ? { w: GEAR[belt.gear].beltSlots!, h: 1 } : null;
  }
  const bag = grid.startsWith('bag:') ? thing(p, grid.slice(4)) : undefined;
  return bag ? GEAR[bag.gear].grid ?? null : null;
}

export const footprint = (t: Thing | string, turned: boolean) => {
  const g = GEAR[typeof t === 'string' ? t : t.gear];
  return turned ? { w: g.h, h: g.w } : { w: g.w, h: g.h };
};

export const countOf = (t: Thing) => t.count ?? 1;
export const stackMax = (gear: string) => GEAR[gear].stack ?? 1;
export const gridOf = (at: Where) => ('grid' in at ? at.grid : null);

/** The backpack's grid and the pockets: where carried items go, in the order they are filled. */
export function carryGrids(p: Profile): string[] {
  const bag = inSlot(p, 'backpack');
  return [...(bag ? [bagGrid(bag)] : []), ...Array.from({ length: POCKETS }, (_, i) => `pocket-${i}`)];
}

/** Where an item pushed out of a slot goes: the stash, or during a run the backpack and pockets. */
const spillGrids = (p: Profile) => (p.run ? carryGrids(p) : ['stash']);
const noRoomIn = (p: Profile, name: string) =>
  p.run ? `There is no room in your backpack or pockets for the ${name}.` : `Not enough space in the stash for the ${name}.`;

/** Whether the item goes with the hero into the dungeon: equipped, in the pockets or backpack, or in the deckbox. */
export function carried(p: Profile, t: Thing): boolean {
  if ('slot' in t.at) return true;
  if ('box' in t.at) return inSlot(p, 'deckbox')?.uid === t.at.box;
  if (t.at.grid.startsWith('bag:')) return inSlot(p, 'backpack')?.uid === t.at.grid.slice(4);
  if (t.at.grid.startsWith('belt:')) return inSlot(p, 'belt')?.uid === t.at.grid.slice(5);
  return t.at.grid.startsWith('pocket-');
}

/** Total of a stackable item, such as coins, in these grids. */
export const countIn = (p: Profile, grids: string[], gear: string) =>
  p.things.filter((t) => t.gear === gear && grids.includes(gridOf(t.at) ?? '')).reduce((sum, t) => sum + countOf(t), 0);

/** Total bonus from equipped gear. */
export const gearBonus = (p: Profile, stat: Bonus) =>
  (Object.keys(SLOTS) as Slot[]).reduce((sum, slot) => sum + (GEAR[inSlot(p, slot)?.gear ?? '']?.[stat] ?? 0), 0);

/** The first free spot in any of these grids, in order. */
export function findSpaceIn(p: Profile, gear: string, grids: string[], ignore?: string): Where | null {
  for (const grid of grids) {
    const at = findSpace(p, gear, grid, ignore);
    if (at) return at;
  }
  return null;
}

/** The first free spot in a grid, trying each way round. */
export function findSpace(p: Profile, gear: string, grid: string, ignore?: string): Where | null {
  const size = gridSize(p, grid);
  if (!size) return null;
  // A backpack never goes inside one.
  if (GEAR[gear].grid && grid.startsWith('bag:')) return null;
  if (grid.startsWith('belt:') && GEAR[gear].kind !== 'consumable') return null;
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
  if (to.grid.startsWith('belt:') && GEAR[gear].kind !== 'consumable') return 'Only consumables go on a belt.';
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
  if ('slot' in to && g.classes && !g.classes.includes(HERO.id)) return `Only ${g.classes.join(' and ')} characters can use the ${g.name}.`;
  if (inSlot(p, 'deckbox') === t && !('slot' in to && to.slot === 'deckbox')) {
    return 'You always need a deckbox. To change it, drop another deckbox on this slot.';
  }
  if ('grid' in to) return stackAt(p, t, to) ? null : roomAt(p, t.gear, to, uid);

  if ('slot' in to) {
    const plan = slotPlan(p, t, to.slot);
    return typeof plan === 'string' ? plan : null;
  }

  if (g.kind !== 'card') return 'Only cards go in a deckbox.';
  const box = thing(p, to.box);
  if (!box || GEAR[box.gear].kind !== 'deckbox') return 'That is not a deckbox.';
  if ('box' in t.at && t.at.box === to.box) return null;
  const equipped = inSlot(p, 'deckbox') === box;
  if (inBox(p, to.box).some((o) => o.card === t.card) || (equipped && p.chosen.includes(t.card!))) return 'That card is already in the deckbox.';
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
    if ('grid' in from && from.grid !== innerGrid(d) && !roomAt(q, d.gear, from, d.uid)) free(from);
    else if ('slot' in from && takes(from.slot, d.gear) && !inSlot(q, from.slot)) free(from);
    else {
      const spot = findSpaceIn(q, d.gear, spillGrids(q).filter((g) => g !== innerGrid(d)), d.uid);
      if (!spot) return noRoomIn(p, GEAR[d.gear].name);
      free(spot);
    }
  }
  return moves;
}

/** What equipping `uid` in `slot` would push out: the item there, and a two-handed item in the other hand. */
export function displaced(p: Profile, uid: string, slot: Slot): Thing[] {
  const plan = slotPlan(p, thing(p, uid)!, slot);
  return typeof plan === 'string' ? [] : plan.map(([d]) => d);
}

/** The stack at this spot that the held stack can join, if any. */
function stackAt(p: Profile, t: Thing, to: { grid: string; x: number; y: number }): Thing | undefined {
  if (!GEAR[t.gear].stack) return undefined;
  return inGrid(p, to.grid).find((o) => o.uid !== t.uid && o.gear === t.gear && 'grid' in o.at && o.at.x === to.x && o.at.y === to.y && countOf(o) < stackMax(o.gear));
}

/** Moves an item, moving whatever is in the way of a slot. A stack dropped on a stack joins it. Throws if it cannot. */
export function move(prev: Profile, uid: string, to: Where): Profile {
  const why = whyNot(prev, uid, to);
  if (why) throw new Error(why);
  const p = structuredClone(prev);
  const t = thing(p, uid)!;
  const onto = 'grid' in to ? stackAt(p, t, to) : undefined;
  if (onto) {
    join(p, t, onto);
    return p;
  }
  if ('slot' in to) {
    for (const [d, at] of slotPlan(p, t, to.slot) as [Thing, Where][]) thing(p, d.uid)!.at = at;
  }
  t.at = to;
  return p;
}

/** Adds as much of stack `t` to `onto` as fits. `t` is gone if all of it fits. */
function join(p: Profile, t: Thing, onto: Thing) {
  const n = Math.min(countOf(t), stackMax(onto.gear) - countOf(onto));
  onto.count = countOf(onto) + n;
  t.count = countOf(t) - n;
  if (!t.count) p.things = p.things.filter((o) => o !== t);
}

/**
 * Moves an item to the first room in these grids, in order: Ctrl+click and "Take all". Stacks top up
 * existing stacks first. Part of a stack may move when the rest does not fit. Throws if nothing moves.
 */
export function stow(prev: Profile, uid: string, grids: string[]): Profile {
  const p = structuredClone(prev);
  const t = thing(p, uid);
  if (!t) throw new Error('That item is gone.');
  if (inSlot(p, 'deckbox') === t) throw new Error('You always need a deckbox. To change it, drop another deckbox on this slot.');
  const name = fullName(t);
  const targets = grids.filter((g) => g !== innerGrid(t) && g !== gridOf(t.at));
  const before = countOf(t);
  if (GEAR[t.gear].stack) {
    for (const o of targets.flatMap((g) => inGrid(p, g))) {
      if (o.gear === t.gear && countOf(o) < stackMax(o.gear)) join(p, t, o);
      if (!p.things.includes(t)) return p;
    }
  }
  const at = findSpaceIn(p, t.gear, targets, t.uid);
  if (at) {
    t.at = at;
    return p;
  }
  if (countOf(t) < before) return p;
  throw new Error(p.run && grids.every((g) => !g.startsWith('loot:')) ? `There is no room in your backpack or pockets for the ${name}.` : `There is no room for the ${name}.`);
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

/** Takes the sleeve off a card and puts it in free space: the stash, or during a run the backpack and pockets. Throws if it cannot. */
export function removeSleeve(prev: Profile, card: string): Profile {
  const c = thing(prev, card);
  if (!c?.sleeved) throw new Error('That card has no sleeve.');
  const spot = findSpaceIn(prev, 'sleeve', spillGrids(prev));
  if (!spot) throw new Error(noRoomIn(prev, 'sleeve'));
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
  const n = cardLevel(card);
  if (n > p.level) return `That card needs level ${n}. You are level ${p.level}.`;
  if (!tiersFit(p.level, [...p.chosen, card])) {
    return `Your deckbox has no slot left for a level ${n} card. Take out a class card of level ${n} or higher first.`;
  }
  return null;
}

// ---- Levels -----------------------------------------------------------------

/** The level of a class card. Cards without one are level 1. Found cards have no level limit. */
export const cardLevel = (card: string) => CARDS[card]?.level ?? 1;

/**
 * The highest class card level each deckbox slot takes, from the top: at level 3, one slot for level 3 or less,
 * one for level 2 or less, and the rest level 1. Found cards go in any slot.
 */
export function slotTiers(level: number, capacity: number): number[] {
  return Array.from({ length: capacity }, (_, i) => Math.max(1, level - i));
}

/** Whether these class cards fit a character of this level: the n-th highest no higher than the n-th slot takes. */
export function tiersFit(level: number, cards: string[]): boolean {
  return cards.map(cardLevel).sort((a, b) => b - a).every((n, i) => n <= Math.max(1, level - i));
}

export interface BoxSlot { tier: number; card?: string; found?: Thing }

/**
 * The equipped deckbox's slots, sorted for the player: each class card, highest level first, in the lowest slot
 * that takes it, then found cards in the lowest slots left. What stays empty shows what can still go in.
 */
export function deckboxSlots(p: Profile): BoxSlot[] {
  const slots: BoxSlot[] = slotTiers(p.level, capacity(p)).map((tier) => ({ tier }));
  const free = (n: number) => slots.findLast((s) => !s.card && !s.found && s.tier >= n);
  for (const card of [...p.chosen].sort((a, b) => cardLevel(b) - cardLevel(a))) {
    const s = free(cardLevel(card));
    if (s) s.card = card;
  }
  for (const t of inBox(p, inSlot(p, 'deckbox')!.uid)) {
    const s = free(1);
    if (s) s.found = t;
  }
  return slots;
}

/** Raises the character a level and unlocks that level's class cards. For testing, until there is experience. */
export function gainLevel(prev: Profile): Profile {
  if (prev.level >= MAX_LEVEL) throw new Error(`Level ${MAX_LEVEL} is the highest level for now.`);
  const p = structuredClone(prev);
  p.level++;
  for (const card of LEVEL_CARDS[p.level] ?? []) if (!p.classCards.includes(card)) p.classCards.push(card);
  return p;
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
  helmet: 'Helmet', 'body-armor': 'Body armor', boots: 'Boots', ring: 'Ring', amulet: 'Amulet', sleeve: 'Sleeve', coins: 'Coins', card: 'Found card',
  belt: 'Belt', consumable: 'Consumable (used from a belt)', trinket: 'Trinket (sell it)',
};

/** The full name of a thing, as shown in its tooltip. */
export const fullName = (t: Thing) => (t.card ? CARDS[t.card].name : GEAR[t.gear].stack ? `${countOf(t)} ${GEAR[t.gear].name.toLowerCase()}` : GEAR[t.gear].name);

/** What sort of thing it is, for tooltips: "Two-handed weapon", "Sleeved card" and so on. */
export function typeName(t: Thing): string {
  const g = GEAR[t.gear];
  if (g.twoHanded) return 'Two-handed weapon';
  if (t.card && t.sleeved) return 'Sleeved card';
  return KIND_NAMES[g.kind];
}

type RarityRule = { weight: number; valuePerSpace: number };
const RARITY_RULES = RULES.rarities as Record<Rarity, RarityRule>;
const rarityOfThing = (gear: string, card?: string) => ((card ? CARDS[card].rarity : GEAR[gear].rarity) ?? 'common') as Rarity;

/** Coins a vendor pays: spaces taken times the rarity's value per space, twice that for trinkets. Coins are not sold. */
export function itemValue(gear: string, card?: string): number {
  const g = GEAR[gear];
  if (g.kind === 'coins') return 0;
  return g.w * g.h * RARITY_RULES[rarityOfThing(gear, card)].valuePerSpace * (g.kind === 'trinket' ? RULES.trinketValue : 1);
}
/** A partly used consumable is worth its share of uses left: 1 of 3 uses is a third of the value. */
export const vendorValue = (t: Thing) => Math.round((itemValue(t.gear, t.card) * usesLeft(t)) / (GEAR[t.gear].uses ?? 1));

/** What a shop charges: the sell value times the markup, so buying to sell again never pays. */
export const shopPrice = (gear: string, card?: string) => itemValue(gear, card) * RULES.shopMarkup;

/** The full text of what an item does, for tooltips and the shop. */
export function describeGear(gear: string): string[] {
  const g = GEAR[gear];
  const lines = (g.abilities ?? []).map((a) => `${a.use === 'consumed' ? (g.uses ?? 1) > 1 ? `${g.uses} uses` : 'Single use' : a.use === 'spent' ? 'Spent' : 'Lost'}: ${a.text}`);
  if (g.text) lines.push(g.text);
  if (g.classes) lines.push(`Class: ${g.classes.map((c) => c[0].toUpperCase() + c.slice(1)).join(', ')}`);
  return lines;
}

// ---- Selling ------------------------------------------------------------------

/** The grid items are put in to be sold at the stash. */
export const SELL_GRID = 'sell';
export const SELL_SIZE = { w: 6, h: 6 };

export function openSell(prev: Profile): Profile {
  return { ...prev, grids: { ...prev.grids, [SELL_GRID]: SELL_SIZE } };
}

/** Why this item cannot be sold, or null if it can. */
export function whyNotSell(p: Profile, t: Thing): string | null {
  const g = GEAR[t.gear];
  if (g.starter) return 'Your starting deckbox cannot be sold.';
  if (g.kind === 'coins') return 'Coins are already money.';
  const inner = innerGrid(t);
  if ((inner && inGrid(p, inner).length) || inBox(p, t.uid).length) return `Empty the ${g.name} first.`;
  return null;
}

export const sellTotal = (p: Profile) => inGrid(p, SELL_GRID).reduce((sum, t) => sum + vendorValue(t), 0);

/** Sells everything in the sell grid, putting the coins in the stash. Throws if the stash has no room for them. */
export function sell(prev: Profile): Profile {
  const p = structuredClone(prev);
  const selling = inGrid(p, SELL_GRID);
  for (const t of selling) {
    const why = whyNotSell(p, t);
    if (why) throw new Error(why);
  }
  let total = sellTotal(p);
  p.things = p.things.filter((t) => !selling.includes(t));
  for (const stack of inGrid(p, 'stash').filter((t) => t.gear === 'coins')) {
    const n = Math.min(total, stackMax('coins') - countOf(stack));
    stack.count = countOf(stack) + n;
    total -= n;
  }
  while (total > 0) {
    const at = findSpace(p, 'coins', 'stash');
    if (!at) throw new Error('There is no room in the stash for the coins.');
    const n = Math.min(total, stackMax('coins'));
    create(p, 'coins', at, { count: n });
    total -= n;
  }
  return p;
}

/** Closes the sell window, putting anything still in it back in the stash. Throws if the stash has no room. */
export function closeSell(prev: Profile): Profile {
  let p = structuredClone(prev);
  for (const t of inGrid(p, SELL_GRID)) p = stow(p, t.uid, ['stash']);
  const { [SELL_GRID]: _, ...rest } = p.grids ?? {};
  return { ...p, grids: rest };
}

export function cardSummary(id: string): string {
  const c = CARDS[id];
  const attack = c.attack ? `Attack ${c.attack.amount}${c.attack.range > 1 ? `, range ${c.attack.range}` : ''}` : 'No attack';
  return `${c.name} (initiative ${c.initiative}): ${attack}; Move ${c.move.amount}`;
}

// ---- Runs -------------------------------------------------------------------

/** What the hero takes into the dungeon: everything carried, without the stash. */
export function packForRun(p: Profile): Profile {
  const kit = structuredClone(p);
  kit.things = kit.things.filter((t) => carried(p, t));
  kit.run = true;
  kit.grids = {};
  return kit;
}

/** The profile after a run, and the names of what was lost or put in the stash. */
export interface RunOutcome { profile: Profile; lost: string[]; stashed: string[] }

/**
 * Brings the hero home. After extracting, everything carried stays where it is. After failing, all of it
 * is lost except the starting deckbox, which is equipped again, class cards and sleeved cards. Sleeved
 * cards go in the starting deckbox, or the stash if it is full.
 */
export function returnFromRun(home: Profile, kit: Profile, extracted: boolean): RunOutcome {
  const p = structuredClone(home);
  p.next = Math.max(home.next, kit.next);
  p.things = p.things.filter((t) => !carried(home, t));
  const brought = kit.things.filter((t) => !gridOf(t.at)?.startsWith('loot:')).map((t) => structuredClone(t));
  if (extracted) {
    p.things.push(...brought);
    return { profile: p, lost: [], stashed: [] };
  }

  const lost: string[] = [];
  const stashed: string[] = [];
  let starter = p.things.find((t) => GEAR[t.gear].starter) ?? brought.find((t) => GEAR[t.gear].starter);
  if (starter && !p.things.includes(starter)) p.things.push(starter);
  if (!starter) starter = create(p, 'starter-deckbox', { slot: 'deckbox' });
  starter.at = { slot: 'deckbox' };
  for (const t of brought) {
    if (t === starter) continue;
    if (!(t.card && t.sleeved)) {
      lost.push(fullName(t));
      continue;
    }
    if (p.chosen.length + inBox(p, starter.uid).length < capacity(p, starter)) {
      p.things.push({ ...t, at: { box: starter.uid } });
      continue;
    }
    const spot = findSpace(p, 'card', 'stash');
    if (spot) {
      p.things.push({ ...t, at: spot });
      stashed.push(fullName(t));
    } else lost.push(`${fullName(t)} (sleeved, but there was no room for it)`);
  }
  return { profile: p, lost, stashed };
}
