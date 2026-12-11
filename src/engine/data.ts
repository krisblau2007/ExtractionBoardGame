import cardsJson from '../data/cards.json';
import enemiesJson from '../data/enemies.json';
import floor1 from '../data/floor1.json';
import floor2 from '../data/floor2.json';
import itemsJson from '../data/items.json';
import heroJson from '../data/hero.json';
import rewardsJson from '../data/rewards.json';
import rulesJson from '../data/rules.json';
import type { Card, EnemyType, Item, Modifier, ObjectKind } from './types';

export const CARDS: Record<string, Card> = Object.fromEntries((cardsJson as Card[]).map((c) => [c.id, c]));
export const ENEMIES: Record<string, EnemyType> = Object.fromEntries((enemiesJson as EnemyType[]).map((e) => [e.id, e]));
/** A floor with a prep room starts the hero in a room with a reward, a mender and no enemies. */
export interface Floor { name: string; prepRoom?: boolean; legend: Record<string, string>; rows: string[] }
export const FLOORS: Floor[] = [floor1, floor2];
export const HERO = heroJson;
export const ITEMS: Record<string, Item> = Object.fromEntries((itemsJson as Item[]).map((i) => [i.id, i]));
export const REWARDS = { ...rewardsJson, kinds: rewardsJson.kinds as ObjectKind[] };
/** Playable without limit in a prep room. It is never in the hand, discards or lost cards. */
export const FREE_MOVE = 'free-move';
export const RULES = rulesJson;
export const MODIFIERS: Modifier[] = Object.entries(rulesJson.modifierDeck).flatMap(([m, n]) => Array<Modifier>(n).fill(m as Modifier));
