import cardsJson from '../data/cards.json';
import enemiesJson from '../data/enemies.json';
import heroJson from '../data/hero.json';
import rewardsJson from '../data/rewards.json';
import rulesJson from '../data/rules.json';
import { floorOrder } from './checks';
import type { Card, EnemyType, Modifier, ObjectKind } from './types';

export const CARDS: Record<string, Card> = Object.fromEntries((cardsJson as Card[]).map((c) => [c.id, c]));
export const ENEMIES: Record<string, EnemyType> = Object.fromEntries((enemiesJson as EnemyType[]).map((e) => [e.id, e]));
/** A floor with a prep room starts the hero in a room with a reward, a mender and no enemies. */
export interface Floor { name: string; prepRoom?: boolean; legend: Record<string, string>; rows: string[] }
/** Every floor file (floor1.json, floor2.json, ...) by name, such as "floor1". */
export const FLOOR_FILES: Record<string, Floor> = Object.fromEntries(
  Object.entries(import.meta.glob<Floor>('../data/floor*.json', { eager: true, import: 'default' })).map(([path, f]) => [path.replace(/^.*\/|\.json$/g, ''), f]),
);
/** The floors in the order they are played, by the number in their file name. */
export const FLOORS: Floor[] = floorOrder(Object.keys(FLOOR_FILES)).map((name) => FLOOR_FILES[name]);
export const HERO = heroJson;
export const REWARDS = { ...rewardsJson, kinds: rewardsJson.kinds as ObjectKind[] };
/** Playable without limit in a prep room. It is never in the hand, discards or lost cards. */
export const FREE_MOVE = 'free-move';
export const RULES = rulesJson;
export const MODIFIERS: Modifier[] = Object.entries(rulesJson.modifierDeck).flatMap(([m, n]) => Array<Modifier>(n).fill(m as Modifier));
