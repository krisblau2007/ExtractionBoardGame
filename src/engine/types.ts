import type { Hex } from './hex';

interface HalfEffects {
  /** Attacks on the user deal this much less. */
  shield?: number;
  /** Attacks that hit the user deal this much more. */
  exposed?: number;
  heal?: number;
  lost?: boolean;
}
export interface AttackHalf extends HalfEffects { amount: number; range: number; all?: boolean }
export interface MoveHalf extends HalfEffects { amount: number; jump?: boolean }
export interface Card { id: string; name: string; initiative: number; attack: AttackHalf | null; move: MoveHalf }

/** A passive bonus carried for the rest of the run. */
export interface Item { id: string; name: string; text: string; price: number; attack?: number; move?: number; maxHp?: number; restHeal?: number }

/** Things in a prep room that the hero uses from an adjacent hex. */
export type ObjectKind = 'chest' | 'shop' | 'shrine' | 'mender';
export type ChestLoot = { kind: 'item' | 'card'; id: string } | { kind: 'coins'; amount: number };
export interface PrepObject {
  kind: ObjectKind;
  used?: boolean;
  /** What a shop sells. */
  stock?: { item: string; sold: boolean }[];
  /** What an opened chest held. */
  loot?: ChestLoot;
}

/** Modifiers are added to the enemy's base stats. A null attack means it does not attack. */
export interface EnemyAction { name: string; initiative: number; move: number; attack: number | null }
export interface EnemyType { id: string; name: string; hp: number; move: number; attack: number; range: number; actions: EnemyAction[] }

export type TileKind = 'floor' | 'obstacle' | 'object' | 'difficult' | 'trap' | 'door' | 'stairs' | 'extraction';
export interface Tile { kind: TileKind; revealed: boolean; open?: boolean }

export type EffectKind = 'shield' | 'exposed';
/** A buff or debuff. Several of the same kind add together. */
export interface Effect {
  kind: EffectKind;
  amount: number;
  /** Wears off after the unit has ended this many more of its turns. */
  turns: number;
}
export interface Unit { id: string; type: string; at: Hex; hp: number; maxHp: number; effects: Effect[] }

export type Modifier = '0' | '+1' | '-1' | '+2' | '-2' | 'x2' | 'miss';
export interface ModifierDeck { draw: Modifier[]; discard: Modifier[]; reshuffle: boolean }

/** In 'defend', an enemy's attack is waiting for the player to take or negate it. */
export type Phase = 'choose' | 'act' | 'defend' | 'extracted' | 'failed';

/** One line of the initiative order. Initiative is null until it is revealed. */
export interface Turn {
  /** 'hero' or an enemy type. */
  who: string;
  initiative: number | null;
  /** The card or action chosen. */
  action?: string;
  move?: number;
  attack?: number | null;
}

export type GameEvent =
  | { t: 'order'; order: Turn[] }
  | { t: 'turn'; who: string }
  | { t: 'move'; id: string; path: Hex[] }
  | { t: 'attack'; id: string; target: string }
  | { t: 'hit'; id: string; amount: number; mod?: Modifier }
  | { t: 'effects'; id: string; effects: Effect[] }
  | { t: 'heal'; id: string; amount: number }
  | { t: 'die'; id: string }
  | { t: 'reveal' };

/** Plain data, so it can be saved as JSON. */
export interface GameState {
  seed: number;
  rng: number;
  round: number;
  /** Index into the list of floors. */
  floor: number;
  /** True until the hero steps on the door out of a prep room. */
  prep: boolean;
  objects: Record<string, PrepObject>;
  items: string[];
  /** Purchases from menders this run. Each one raises their prices. */
  menderSales: number;
  phase: Phase;
  failReason?: string;
  tiles: Record<string, Tile>;
  /** Enemies in rooms that have not been revealed. */
  hidden: Unit[];
  enemies: Unit[];
  hero: Unit;
  /** Coins lying on a hex. */
  loot: Record<string, number>;
  coins: number;
  xp: number;
  hand: string[];
  discard: string[];
  lost: string[];
  active: string | null;
  /** The card played this round, once the hero's turn is over. */
  played: string | null;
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
  /** Who is acting: 'hero', an enemy type, or nobody. */
  acting: string | null;
  /** Enemies still to act, and what happens once they have. */
  queue: string[];
  then: 'heroTurn' | 'endRound' | 'finishRest' | null;
  /** The attack waiting on the player in the 'defend' phase. */
  incoming: { from: string; damage: number; mod: Modifier } | null;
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
  /** Lose no cards to take the hit; one from hand or two discarded to negate it. */
  | { type: 'defend'; lose: string[] }
  | { type: 'endTurn' }
  | { type: 'openChest' }
  | { type: 'buyItem'; item: string }
  /** Recovers a lost card, if any are lost. */
  | { type: 'useShrine'; recover: string | null }
  | { type: 'buyHealing' }
  | { type: 'buyCard'; card: string }
  | { type: 'descend' }
  | { type: 'extract' };
