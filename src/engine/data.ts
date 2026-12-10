import cardsJson from '../data/cards.json';
import enemiesJson from '../data/enemies.json';
import floor1 from '../data/floor1.json';
import heroJson from '../data/hero.json';
import rulesJson from '../data/rules.json';
import type { Card, EnemyType, Modifier } from './types';

export const CARDS: Record<string, Card> = Object.fromEntries((cardsJson as Card[]).map((c) => [c.id, c]));
export const ENEMIES: Record<string, EnemyType> = Object.fromEntries((enemiesJson as EnemyType[]).map((e) => [e.id, e]));
export const FLOOR: { name: string; legend: Record<string, string>; rows: string[] } = floor1;
export const HERO = heroJson;
export const RULES = rulesJson;
export const MODIFIERS: Modifier[] = Object.entries(rulesJson.modifierDeck).flatMap(([m, n]) => Array<Modifier>(n).fill(m as Modifier));
