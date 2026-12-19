/**
 * What the editor knows about each data file: how it is laid out, what a new entry starts as, and hints for
 * fields, such as which values a field can take. Fields without a hint still work, as plain text, numbers,
 * yes/no, lists and groups.
 */
import {
  ABILITY_EFFECTS, ABILITY_USES, ATTACK_FIELDS, ENEMY_STEPS, GEAR_KINDS, MAP_THINGS, MODIFIER_CARDS, MOVE_FIELDS, REWARD_KINDS, floorOrder,
} from '../src/engine/checks';
import { PLAN_AMOUNTS } from '../src/engine/generate';
import { isFloorFile, type Files } from './dataset';

/**
 * list: a list of entries with ids (cards). map: named entries (loot pools). single: one group of settings
 * (rules). floor: one fixed floor map per file.
 */
export type Layout = 'list' | 'map' | 'single' | 'floor';

export interface FileDef {
  file: string;
  label: string;
  layout: Layout;
  about: string;
  /** What "Add" starts a new entry as. For a map, the value under a new name. */
  fresh?: (files: Files) => Record<string, unknown>;
}

export const FILES: FileDef[] = [
  {
    file: 'cards.json', label: 'Cards', layout: 'list', about: 'Every card: the class cards and the cards found in the dungeon.',
    fresh: () => ({ id: 'new-card', name: 'New card', initiative: 50, attack: { amount: 3, range: 1 }, move: { amount: 2, shield: 1 }, rarity: 'common' }),
  },
  {
    file: 'gear.json', label: 'Items', layout: 'list', about: 'Every item. Items of the same kind are grouped with a blank line in the file.',
    fresh: () => ({ id: 'new-item', name: 'New item', kind: 'trinket', w: 1, h: 1, rarity: 'common', text: 'Worth something to a vendor.' }),
  },
  {
    file: 'enemies.json', label: 'Enemies', layout: 'list', about: 'Enemy types and their action decks. A new enemy also needs a model in src/tabletop/pieces/models.',
    fresh: (f) => ({ id: 'new-enemy', name: 'New enemy', loot: Object.keys(f['lootpools.json'] as object)[0], hp: 3, move: 2, attack: 2, range: 1,
      actions: [{ name: 'Strike', initiative: 50, move: 0, attack: 0 }] }),
  },
  {
    file: 'lootpools.json', label: 'Loot pools', layout: 'map', about: 'What enemies, chests and shops roll. Each slot\'s kind chances add up to 1.',
    fresh: () => ({ coinsMin: 0, coinsMax: 0, rarityBonus: 0, slots: [{ name: 'drop', chance: 0.5, kinds: { trinket: 1 } }], cards: [] }),
  },
  {
    file: 'dungeons.json', label: 'Dungeons', layout: 'list',
    about: 'Each dungeon\'s floors, in order: how a floor is generated (amounts are per room), or a fixed floor file it uses. The first dungeon is the one played. Try a floor with the preview below.',
    fresh: (f) => ({ id: 'new-dungeon', name: 'New dungeon', floors: [{
      name: 'First floor', rooms: { min: 2, max: 3 }, exit: 'extraction', enemies: { [list(f, 'enemies.json')[0] ?? 'husk']: 1 },
      budget: { min: 1, max: 2 }, obstacles: { min: 1, max: 2 }, chests: { min: 0, max: 1 },
    }] }),
  },
  {
    file: 'rooms.json', label: 'Room shapes', layout: 'list',
    about: 'The shapes generated floors are built from. "." is floor and a space is outside the room. Rooms are turned and flipped at random, except prep rooms, which also have S (start), R (reward), M (mender) and D (door).',
    fresh: () => ({ id: 'new-room', name: 'New room', rows: ['.....', '......', '.....', '......'] }),
  },
  { file: 'hero.json', label: 'Hero', layout: 'single', about: 'The hero: health, basic actions, starting deck and the cards each level unlocks.' },
  { file: 'rewards.json', label: 'Prep room rewards', layout: 'single', about: 'The rewards a prep room can offer, and the mender\'s prices.' },
  { file: 'rules.json', label: 'Rules', layout: 'single', about: 'Numbers used all over the game: rarities, values, the modifier deck.' },
  { file: 'debug.json', label: 'Debug', layout: 'single', about: 'Test items and cards for the "Add test items" button at the stash.' },
];

/** The fixed floor files, in number order. */
export const floorFiles = (files: Files) => floorOrder(Object.keys(files).filter(isFloorFile));

export const defOf = (file: string): FileDef =>
  FILES.find((f) => f.file === file) ?? { file, label: file.replace(/\.json$/, ''), layout: 'floor', about: 'A fixed floor map, played when a dungeon names it. Each symbol in the rows is a hex, as set in the legend.' };

/** A new floor: a small open room with a start and an exit. */
export const freshFloor = (files: Files) => {
  const first = files[floorFiles(files)[0]] as { legend?: Record<string, string> } | undefined;
  return { name: 'New floor', legend: first?.legend ?? { S: 'start', E: 'extraction', '.': 'floor', ' ': 'wall' }, rows: ['.......', '.S...E.', '.......'] };
};

// ---- Hints ------------------------------------------------------------------

export interface Hint {
  /** The values the field can take, offered as a dropdown. */
  options?: (f: Files) => readonly string[];
  /** Names suggested when adding a field to this group. */
  keys?: (f: Files) => readonly string[];
  /** A long text, edited in a box of several lines. */
  long?: boolean;
  /** The field can be null, shown as a "None" checkbox. */
  nullable?: boolean;
  /** What null becomes when "None" is unticked. */
  fromNull?: unknown;
  help?: string;
}

const list = (f: Files, file: string) => (Array.isArray(f[file]) ? (f[file] as { id: string }[]).map((x) => x.id) : []);
const cards = (f: Files) => list(f, 'cards.json');
const gear = (f: Files) => list(f, 'gear.json');
const enemies = (f: Files) => list(f, 'enemies.json');
const pools = (f: Files) => Object.keys((f['lootpools.json'] as object) ?? {});
const rarities = (f: Files) => Object.keys(((f['rules.json'] as { rarities?: object })?.rarities) ?? {});
const hero = (f: Files) => [(f['hero.json'] as { id: string })?.id].filter(Boolean);
const rooms = (f: Files, prep: boolean) => (Array.isArray(f['rooms.json']) ? (f['rooms.json'] as { id: string; prep?: boolean }[]).filter((r) => !!r.prep === prep).map((r) => r.id) : []);
const RANGE_KEYS = () => ['min', 'max'];

const RARITY: Hint = { options: rarities, help: 'How often it drops, and its value per grid space.' };

/** Hints by file, then by path inside an entry (or the file, for single files): "abilities.*.use". "*" matches any. */
const HINTS: Record<string, Record<string, Hint>> = {
  'cards.json': {
    '': { keys: () => ['rarity', 'level'] },
    initiative: { help: 'Lower acts first, 1 to 99.' },
    attack: { nullable: true, fromNull: { amount: 3, range: 1 }, keys: () => ATTACK_FIELDS, help: 'The top half. Tick None for a card with no attack.' },
    move: { keys: () => MOVE_FIELDS, help: 'The bottom half.' },
    rarity: RARITY,
    level: { help: 'Class cards only: the character level that unlocks it.' },
  },
  'gear.json': {
    '': { keys: () => ['text', 'rarity', 'classes', 'abilities', 'uses', 'beltSlots', 'capacity', 'grid', 'stack', 'twoHanded', 'starter', 'attack', 'move', 'maxHp', 'restHeal'] },
    kind: { options: () => GEAR_KINDS, help: 'Which slot it goes in, and which loot pool slots can drop it.' },
    rarity: RARITY,
    w: { help: 'Width in grid spaces.' },
    h: { help: 'Height in grid spaces.' },
    text: { long: true },
    'classes.*': { options: hero },
    classes: { help: 'Classes that can equip it. Leave the field out for every class.' },
    'abilities.*': { keys: () => ['when'] },
    'abilities.*.use': { options: () => ABILITY_USES, help: 'spent: back after a long rest. lost: back only when restored. consumed: used up.' },
    'abilities.*.when': { options: () => ['attacked'], help: 'Leave the field out for an ability used on your turn.' },
    'abilities.*.effect': { keys: () => ABILITY_EFFECTS },
    'abilities.*.text': { long: true },
    attack: { help: 'Permanent: added to every attack.' },
    move: { help: 'Permanent: added to every move.' },
    maxHp: { help: 'Permanent: more maximum health.' },
  },
  'enemies.json': {
    loot: { options: pools, help: 'The loot pool its sack rolls from.' },
    range: { help: '1 is melee.' },
    cost: { help: 'What it takes from a room\'s enemy budget on a generated floor.' },
    'actions.*': { keys: () => ['range', 'steps'] },
    'actions.*.attack': { nullable: true, fromNull: 0, help: 'Added to its attack. Tick None for an action with no attack.' },
    'actions.*.move': { help: 'Added to its move.' },
    'actions.*.range': { help: 'Added to its range.' },
    'actions.*.steps.*': { options: () => ENEMY_STEPS },
    'actions.*.steps': { help: 'The order it acts in. Leave the field out for move, then attack.' },
  },
  'lootpools.json': {
    rarityBonus: { help: 'Each step up in rarity is multiplied by 1 + this.' },
    'cards.*': { options: cards },
    cards: { help: 'The cards a "card" drop picks from.' },
    'slots.*': { keys: () => ['count'] },
    'slots.*.chance': { help: 'From 0 to 1: how often the slot holds anything.' },
    'slots.*.count': { help: 'How many times the slot is tried. 1 if left out.' },
    'slots.*.kinds': { keys: () => [...GEAR_KINDS.filter((k) => k !== 'coins' && k !== 'card'), 'card'], help: 'Chances of each kind, adding up to 1.' },
  },
  'hero.json': {
    'deck.*': { options: cards },
    'levelCards.*.*': { options: cards },
    levelCards: { help: 'The cards each level unlocks, by level.' },
  },
  'rewards.json': {
    'kinds.*': { options: () => REWARD_KINDS },
    '*.lootPool': { options: pools },
  },
  'rules.json': {
    modifierDeck: { keys: () => MODIFIER_CARDS, help: 'How many of each modifier card are in a deck.' },
  },
  'debug.json': {
    'testItems.*': { options: gear },
    'testCards.*': { options: cards },
  },
  'dungeons.json': {
    'floors.*': { keys: () => ['layout', 'rooms', 'exit', 'prepRoom', 'shapes', 'enemies', ...PLAN_AMOUNTS] },
    'floors.*.layout': { options: (f) => floorFiles(f).map((n) => n.replace(/\.json$/, '')), help: 'Play this fixed floor file instead of generating one. Its other fields are then not used.' },
    'floors.*.rooms': { keys: RANGE_KEYS, help: 'How many rooms, not counting the prep room.' },
    'floors.*.exit': { options: () => ['stairs', 'extraction'], help: 'Stairs to the next floor, or extraction on the last floor.' },
    'floors.*.prepRoom': { options: (f) => rooms(f, true), help: 'The floor starts in this prep room, with a reward and a mender.' },
    'floors.*.shapes.*': { options: (f) => rooms(f, false) },
    'floors.*.shapes': { help: 'The room shapes this floor may use. Leave the field out for all of them.' },
    'floors.*.enemies': { keys: enemies, help: 'Each enemy type\'s chance, compared with the others: 2 is twice as likely as 1.' },
    'floors.*.budget': { keys: RANGE_KEYS, help: 'Per room: spent on enemies, by the cost of each type.' },
    'floors.*.obstacles': { keys: RANGE_KEYS, help: 'Per room.' },
    'floors.*.difficult': { keys: RANGE_KEYS, help: 'Hexes of difficult terrain per room, in small patches.' },
    'floors.*.traps': { keys: RANGE_KEYS, help: 'Per room.' },
    'floors.*.hazards': { keys: RANGE_KEYS, help: 'Hexes of hazardous terrain per room, in small patches.' },
    'floors.*.chests': { keys: RANGE_KEYS, help: 'Supply chests per room.' },
  },
  'rooms.json': {
    '': { keys: () => ['prep'] },
    prep: { help: 'A prep room: never turned, and has S, R, M and D. Every hex must be within the free move of the start.' },
  },
  floor: {
    '': { keys: () => ['prepRoom'] },
    'legend.*': { options: (f) => [...MAP_THINGS, ...enemies(f)] },
    legend: { help: 'What each symbol in the rows stands for. A space is a wall.' },
    prepRoom: { help: 'The floor starts in a prep room, with a reward and a mender.' },
  },
};

/** The hint for a field, by the file and its path inside the entry. List indexes match "*". */
export function hintFor(file: string, path: (string | number)[]): Hint {
  const table = HINTS[isFloorFile(file) ? 'floor' : file] ?? {};
  for (const [pattern, hint] of Object.entries(table)) {
    const want = pattern ? pattern.split('.') : [];
    if (want.length === path.length && want.every((w, i) => w === '*' || (typeof path[i] === 'string' && w === path[i]))) return hint;
  }
  return {};
}

/** What a field added by name starts as, when the name says what it is. */
export const FIELD_DEFAULTS: Record<string, unknown> = {
  shield: 1, exposed: 1, heal: 1, lost: true, all: true, advantage: true, jump: true, range: 1, rarity: 'common', level: 2,
  text: '', classes: [], abilities: [{ use: 'spent', effect: { heal: 1 }, text: 'Heal 1.' }], uses: 3, beltSlots: 1, capacity: 8,
  grid: { w: 3, h: 3 }, stack: 99, twoHanded: true, starter: true, attack: 1, move: 1, maxHp: 1, restHeal: 1, meleeAttack: 1,
  allAdjacent: true, negate: true, noCrit: true, clearExposed: true, recoverDiscard: 1, recoverLost: 1, refreshItem: true,
  when: 'attacked', count: 1, steps: ['move', 'attack'], prepRoom: true, prep: true, cost: 1, layout: 'floor1', exit: 'stairs',
  shapes: [], enemies: {}, rooms: { min: 1, max: 2 }, budget: { min: 1, max: 2 }, obstacles: { min: 0, max: 2 }, difficult: { min: 0, max: 3 },
  traps: { min: 0, max: 1 }, hazards: { min: 0, max: 2 }, chests: { min: 0, max: 1 },
};
