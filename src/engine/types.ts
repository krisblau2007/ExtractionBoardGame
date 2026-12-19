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
/** `advantage`: draw two modifiers and choose one. */
export interface AttackHalf extends HalfEffects { amount: number; range: number; all?: boolean; advantage?: boolean }
export interface MoveHalf extends HalfEffects { amount: number; jump?: boolean }
export interface Card { id: string; name: string; initiative: number; attack: AttackHalf | null; move: MoveHalf; rarity?: string; /** Class cards: the character level that unlocks it. 1 if not given. */ level?: number }

/** Things in a prep room that the hero uses from an adjacent hex. */
export type ObjectKind = 'rewardChest' | 'shop' | 'shrine' | 'mender';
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
 * Something on the map holding items: a loot sack dropped by an enemy, a supply chest, or an opened
 * reward chest in a prep room. Its items are in the hero's inventory profile, in the grid `loot:<id>`.
 */
export interface LootContainer {
  id: string;
  /** Shown on its window, such as "Rust Husk loot sack". */
  name: string;
  kind: 'sack' | 'chest' | 'rewardChest';
  /** Its hex. The hero stands on a sack or chest, and next to a reward chest. */
  at: string;
  /** Where its items were rolled from. */
  pool: string;
}

/** Modifiers are added to the enemy's base stats. A null attack means it does not attack. */
export type EnemyStep = 'move' | 'attack';
/**
 * An enemy action card. Move, attack and range are added to the enemy's own. `steps` is the order it acts in,
 * such as ["attack", "move", "attack"]; it is ["move", "attack"] when left out.
 */
export interface EnemyAction { name: string; initiative: number; move: number; attack: number | null; range?: number; steps?: EnemyStep[] }
export interface EnemyType {
  id: string; name: string; hp: number; move: number; attack: number; range: number; actions: EnemyAction[]; loot?: string;
  /** What it takes from a room's enemy budget when floors are generated. */
  cost: number;
}

export type TileKind = 'floor' | 'obstacle' | 'object' | 'difficult' | 'trap' | 'hazard' | 'door' | 'stairs' | 'extraction';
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
/** `reshuffle` is set when a x2 or a miss (x0) is drawn: the deck is then shuffled at the end of the round. */
export interface ModifierDeck { draw: Modifier[]; discard: Modifier[]; reshuffle: boolean }

/**
 * Advantage draws two modifiers and uses the better; disadvantage draws two and uses the worse. Together they cancel
 * out. A ranged attack at an adjacent target has disadvantage.
 */
export type Edge = 'advantage' | 'disadvantage';

/** The modifiers drawn for one attack. `kept` is the index of the one used, or null while the hero chooses. */
export interface Draw {
  side: 'hero' | 'enemy';
  attacker: string;
  target: string;
  /** The attack before its modifier. */
  base: number;
  drawn: Modifier[];
  kept: number | null;
  edge: Edge | null;
}

/**
 * In 'defend', an enemy's attack is waiting for the player to take or negate it. In 'pick', the player is choosing
 * one of two drawn modifiers: for their own attack with advantage, or an enemy's attack on them with disadvantage.
 * In 'shortRest', a randomly drawn discard is shown, and the player loses it or pays health to redraw.
 * In 'rest', it is the hero's long rest turn: they have been cleansed and healed, and choose a discarded card to lose.
 */
export type Phase = 'choose' | 'act' | 'pick' | 'defend' | 'shortRest' | 'rest' | 'extracted' | 'failed';

/** One line of the initiative order. Initiative is null until it is revealed. */
export interface Turn {
  /** 'hero' or an enemy type. */
  who: string;
  initiative: number | null;
  /** The card or action chosen. */
  action?: string;
  move?: number;
  attack?: number | null;
  range?: number;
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
  | { t: 'reveal' }
  /** Modifiers drawn for an attack, shown before the hit lands, with the deck as it is after the draw. */
  | { t: 'draw'; draw: Draw; deck: ModifierDeck }
  /** A modifier deck was shuffled. */
  | { t: 'shuffle'; side: 'hero' | 'enemy'; deck: ModifierDeck };

/** Plain data, so it can be saved as JSON. */
export interface GameState {
  seed: number;
  rng: number;
  round: number;
  /** The dungeon being played, by its id in dungeons.json. */
  dungeon: string;
  /** Index into the dungeon's floors. */
  floor: number;
  floorName: string;
  /** For a generated floor: the seed it was made from and its room shapes, in order. Null and empty for a fixed floor. */
  floorSeed: number | null;
  floorRooms: string[];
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
  /** In the 'pick' phase: the draw to choose from. For the hero's attack, also its half and the other targets still to hit. */
  picking: { draw: Draw; rest: string[]; half: AttackHalf | null } | null;
  /** A short rest waiting for the player: the discarded card drawn to be lost, and how many redraws were paid for. */
  shortRest: { card: string; redraws: number } | null;
  enemyDecks: Record<string, number[]>;
  /** Index of the action each enemy type drew this round. */
  enemyActions: Record<string, number>;
  /** Who is acting: 'hero', an enemy type, or nobody. */
  acting: string | null;
  /** Enemies still to act, and what happens once they have. */
  queue: string[];
  /** The enemy acting, and the steps of its action still to come. Kept while play stops for the player to respond. */
  underway: { id: string; left: EnemyStep[] } | null;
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
  /** Draws a random discarded card to lose. Then `shortRestRedraw` pays health to draw another, or `shortRestConfirm` loses it. */
  | { type: 'shortRest' }
  | { type: 'shortRestRedraw' }
  | { type: 'shortRestConfirm' }
  /** Commits to a long rest. The card to lose is chosen on the rest turn, with `restLose`. */
  | { type: 'longRest' }
  | { type: 'restLose'; card: string }
  /** A null target uses the half for its side effects only. */
  | { type: 'attack'; basic: boolean; target: string | null }
  | { type: 'move'; basic: boolean; to: Hex }
  /** Gives up the rest of a move that is partly spent. */
  | { type: 'stopMoving' }
  /** Opens a loot container's window, ending a move that is partly spent. */
  | { type: 'openLoot'; container: string }
  /** Lose no cards to take the hit; one from hand or two discarded to negate it. */
  | { type: 'defend'; lose: string[] }
  /** Which of the two drawn modifiers to use, in the 'pick' phase. */
  | { type: 'pickModifier'; index: number }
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
  /** Closing the loot window. An empty sack or chest disappears then. */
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
