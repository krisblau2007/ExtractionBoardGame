import type { Hex } from './hex';

export interface AttackHalf { amount: number; range: number; all?: boolean; shield?: number; heal?: number; lost?: boolean }
export interface MoveHalf { amount: number; jump?: boolean; shield?: number; heal?: number; lost?: boolean }
export interface Card { id: string; name: string; initiative: number; attack: AttackHalf; move: MoveHalf }

/** Modifiers are added to the enemy's base stats. A null attack means it does not attack. */
export interface EnemyAction { name: string; initiative: number; move: number; attack: number | null }
export interface EnemyType { id: string; name: string; hp: number; move: number; attack: number; range: number; actions: EnemyAction[] }

export type TileKind = 'floor' | 'obstacle' | 'difficult' | 'trap' | 'door' | 'extraction';
export interface Tile { kind: TileKind; revealed: boolean; open?: boolean }

export interface Unit { id: string; type: string; at: Hex; hp: number; maxHp: number }

export type Modifier = '0' | '+1' | '-1' | '+2' | '-2' | 'x2' | 'miss';
export interface ModifierDeck { draw: Modifier[]; discard: Modifier[]; reshuffle: boolean }

export type Phase = 'choose' | 'act' | 'extracted' | 'failed';

export type GameEvent =
  | { t: 'move'; id: string; path: Hex[] }
  | { t: 'attack'; id: string; target: string }
  | { t: 'hit'; id: string; amount: number; mod?: Modifier }
  | { t: 'heal'; id: string; amount: number }
  | { t: 'die'; id: string }
  | { t: 'reveal' };

/** Plain data, so it can be saved as JSON. */
export interface GameState {
  seed: number;
  rng: number;
  round: number;
  phase: Phase;
  failReason?: string;
  tiles: Record<string, Tile>;
  /** Enemies in rooms that have not been revealed. */
  hidden: Unit[];
  enemies: Unit[];
  hero: Unit;
  heroShield: number;
  /** Coins lying on a hex. */
  loot: Record<string, number>;
  coins: number;
  xp: number;
  hand: string[];
  discard: string[];
  lost: string[];
  active: string | null;
  usedAttack: boolean;
  usedMove: boolean;
  activeLost: boolean;
  /** Set while a move is partly spent. */
  moving: { left: number; jump: boolean } | null;
  heroMods: ModifierDeck;
  enemyMods: ModifierDeck;
  enemyDecks: Record<string, number[]>;
  /** Index of the action each enemy type drew this round. */
  enemyActions: Record<string, number>;
  log: string[];
  /** What happened during the last action, for the board to animate. */
  events: GameEvent[];
}

export type Action =
  | { type: 'playCard'; card: string }
  | { type: 'shortRest' }
  | { type: 'longRest'; lose: string }
  /** A null target uses the half for its side effects only. */
  | { type: 'attack'; basic: boolean; target: string | null }
  | { type: 'move'; basic: boolean; to: Hex }
  | { type: 'endTurn' }
  | { type: 'extract' };
