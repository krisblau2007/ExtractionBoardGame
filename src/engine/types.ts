import type { Hex } from './hex';
import type { Drop } from './loot';
import type { Profile, Where } from './stash';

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
export interface Card { id: string; name: string; initiative: number; attack: AttackHalf | null; move: MoveHalf; rarity?: string }

/** Things in a prep room that the hero uses from an adjacent hex. */
export type ObjectKind = 'chest' | 'shop' | 'shrine' | 'mender';
export interface PrepObject {
  kind: ObjectKind;
  used?: boolean;
  /** What a shop sells. */
  stock?: { drop: Drop; sold: boolean }[];
  /** The loot container of an opened chest. */
  container?: string;
  /** The player has opened its window. */
  seen?: boolean;
}

/**
 * Something on the map holding items: a loot sack dropped by an enemy, a supply cache, or an opened
 * prep room chest. Its items are in the hero's inventory profile, in the grid `loot:<id>`.
 */
export interface LootContainer {
  id: string;
  /** Shown on its window, such as "Rust Husk loot sack". */
  name: string;
  kind: 'sack' | 'cache' | 'chest';
  /** Its hex. The hero stands on a sack or cache, and next to a chest. */
  at: string;
  /** Where its items were rolled from. */
  pool: string;
}

/** Modifiers are added to the enemy's base stats. A null attack means it does not attack. */
export interface EnemyAction { name: string; initiative: number; move: number; attack: number | null }
export interface EnemyType { id: string; name: string; hp: number; move: number; attack: number; range: number; actions: EnemyAction[]; loot?: string }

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
  /** Everything the hero carries and wears, and the contents of loot containers. Coins are in it as stacks. */
  inv: Profile;
  containers: Record<string, LootContainer>;
  /** Purchases from menders this run. Each one raises their prices. */
  menderSales: number;
  phase: Phase;
  failReason?: string;
  tiles: Record<string, Tile>;
  /** Enemies in rooms that have not been revealed. */
  hidden: Unit[];
  enemies: Unit[];
  hero: Unit;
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
  /**
   * The attack waiting on the player in the 'defend' phase. `base` is the attack before its modifier;
   * `shielded` and `negated` come from items used against it.
   */
  incoming: { from: string; base: number; mod: Modifier; damage: number; shielded: number; negated: boolean } | null;
  /** Item abilities used this run, keyed "uid:index". Spent ones refresh on a long rest. */
  itemUse: Record<string, 'spent' | 'lost'>;
  /** Boosts from items for the hero's next attack or move this turn. */
  boost: Boost;
  log: string[];
  /** What happened during the last action, for the board to animate. */
  events: GameEvent[];
}

export interface Boost { attack: number; meleeAttack: number; range: number; allAdjacent: boolean; move: number }

export type Action =
  | { type: 'playCard'; card: string }
  | { type: 'shortRest' }
  | { type: 'longRest'; lose: string }
  /** A null target uses the half for its side effects only. */
  | { type: 'attack'; basic: boolean; target: string | null }
  | { type: 'move'; basic: boolean; to: Hex }
  /** Gives up the rest of a move that is partly spent. */
  | { type: 'stopMoving' }
  /** Opens a loot container's window, ending a move that is partly spent. */
  | { type: 'openLoot'; container: string }
  /** Lose no cards to take the hit; one from hand or two discarded to negate it. */
  | { type: 'defend'; lose: string[] }
  | { type: 'endTurn' }
  | { type: 'openChest' }
  /** Buys the shop's stock at this index. */
  | { type: 'buyItem'; index: number }
  | { type: 'moveItem'; uid: string; to: Where }
  /** Ctrl+click: from a container to the backpack or pockets, or into the open container. */
  | { type: 'quickMove'; uid: string; container: string | null }
  | { type: 'takeAll'; container: string }
  /** Testing aid: replaces a container's contents with a new roll. */
  | { type: 'rerollLoot'; container: string }
  /** Closing the loot window. An empty sack or cache disappears then. */
  | { type: 'closeLoot'; container: string }
  /** Opening a prep room object's window. */
  | { type: 'lookAt'; at: string }
  /** Puts a sleeve on a found card, before playing a card. */
  | { type: 'sleeveCard'; sleeve: string; card: string }
  /** Takes the sleeve off a found card into the backpack or pockets, before playing a card. */
  | { type: 'unsleeveCard'; card: string }
  /** Uses ability `ability` of an equipped item or a consumable on the belt. `picks` are chosen cards, or "uid:index" of an item ability to restore. */
  | { type: 'useItem'; uid: string; ability: number; picks?: string[] }
  /** Recovers a lost card, if any are lost. */
  | { type: 'useShrine'; recover: string | null }
  | { type: 'buyHealing' }
  | { type: 'buyCard'; card: string }
  | { type: 'descend' }
  | { type: 'extract' };
