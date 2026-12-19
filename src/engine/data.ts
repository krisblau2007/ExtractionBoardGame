import cardsJson from '../data/cards.json';
import dungeonsJson from '../data/dungeons.json';
import enemiesJson from '../data/enemies.json';
import heroJson from '../data/hero.json';
import rewardsJson from '../data/rewards.json';
import roomsJson from '../data/rooms.json';
import rulesJson from '../data/rules.json';
import type { Dungeon, RoomShape } from './generate';
import type { Card, EnemyType, Modifier, ObjectKind } from './types';

export const CARDS: Record<string, Card> = Object.fromEntries((cardsJson as Card[]).map((c) => [c.id, c]));
export const ENEMIES: Record<string, EnemyType> = Object.fromEntries((enemiesJson as EnemyType[]).map((e) => [e.id, e]));
/** A fixed floor map. One with a prep room starts the hero in a room with a reward, a mender and no enemies. */
export interface Floor { name: string; prepRoom?: boolean; legend: Record<string, string>; rows: string[] }
/** Every fixed floor file (floor1.json, floor2.json, ...) by name, such as "floor1". Dungeons name the ones they use. */
export const FLOOR_FILES: Record<string, Floor> = Object.fromEntries(
  Object.entries(import.meta.glob<Floor>('../data/floor*.json', { eager: true, import: 'default' })).map(([path, f]) => [path.replace(/^.*\/|\.json$/g, ''), f]),
);
export const DUNGEONS: Record<string, Dungeon> = Object.fromEntries((dungeonsJson as Dungeon[]).map((d) => [d.id, d]));
/** The dungeon played until there is a choice of dungeons: the first in the file. */
export const DEFAULT_DUNGEON = (dungeonsJson as Dungeon[])[0].id;
/** Room shapes that generated floors are built from. */
export const ROOMS = roomsJson as RoomShape[];
export const HERO = heroJson;
export const REWARDS = { ...rewardsJson, kinds: rewardsJson.kinds as ObjectKind[] };
/** Playable without limit in a prep room. It is never in the hand, discards or lost cards. */
export const FREE_MOVE = 'free-move';
export const RULES = rulesJson;
export const MODIFIERS: Modifier[] = Object.entries(rulesJson.modifierDeck).flatMap(([m, n]) => Array<Modifier>(n).fill(m as Modifier));
