/**
 * Item abilities: boosts from gear and items, and using an ability (spent, lost or consumed).
 */

import { damageTo, heal, modified } from './combat';
import { CARDS } from './data';
import { effectTotal } from './effects';
import { addToHand, recoverLost } from './game';
import { attackHalf } from './hero';
import { need, say } from './shared';
import { type Ability, beltGrid, type Bonus, GEAR, gearBonus, inGrid, inSlot, type Profile, type Slot, SLOTS, thing, type Thing, usesLeft } from './stash';
import type { Boost, GameState } from './types';

/**
 * Total bonus from equipped gear, plus attack and move boosts from items used this turn. Takes anything
 * with an inventory, so the stash can show boosted cards too.
 */
export const itemBonus = (s: { inv?: Profile; boost?: Boost }, stat: Bonus) =>
  (s.inv ? gearBonus(s.inv, stat) : 0) + (stat === 'attack' ? s.boost?.attack ?? 0 : stat === 'move' ? s.boost?.move ?? 0 : 0);

export const noBoost = (): Boost => ({ attack: 0, meleeAttack: 0, range: 0, allAdjacent: false, move: 0 });

/** Items whose abilities can be used: equipped gear, and consumables on the equipped belt. */
export function readyItems(s: GameState): Thing[] {
  const worn = (Object.keys(SLOTS) as Slot[]).map((slot) => inSlot(s.inv, slot)).filter((t): t is Thing => !!t && !!GEAR[t.gear].abilities);
  const belt = inSlot(s.inv, 'belt');
  return [...worn, ...(belt ? inGrid(s.inv, beltGrid(belt)) : [])];
}

/** Whether an item's ability has been spent or lost this run. */
export const abilityState = (s: GameState, uid: string, i: number) => s.itemUse[`${uid}:${i}`] ?? null;

/** How many cards or abilities the player must choose to use this ability, and from where. */
export function picksFor(s: GameState, a: Ability): { from: 'discard' | 'lost' | 'items'; count: number } | null {
  const e = a.effect;
  if (e.recoverDiscard) return { from: 'discard', count: Math.min(e.recoverDiscard, s.discard.length) };
  if (e.recoverLost) return { from: 'lost', count: Math.min(e.recoverLost, s.lost.length) };
  if (e.refreshItem) return { from: 'items', count: 1 };
  return null;
}

/** Abilities that can be used against the attack being made on the hero now. */
export const reactions = (s: GameState) =>
  readyItems(s).flatMap((t) => (GEAR[t.gear].abilities ?? []).map((a, i) => ({ t, a, i }))).filter(({ t, a, i }) => a.when === 'attacked' && !whyNotUseItem(s, t.uid, i));

/** Why the hero cannot use this ability now, or null if they can. `picks` are checked only when given. */
export function whyNotUseItem(s: GameState, uid: string, i: number, picks?: string[]): string | null {
  const t = thing(s.inv, uid);
  if (!t) return 'That item is gone.';
  const g = GEAR[t.gear];
  if (!readyItems(s).includes(t)) return g.kind === 'consumable' ? 'Put it on your belt to use it.' : 'Equip it to use it.';
  const a = g.abilities?.[i];
  if (!a) return 'That item has no such ability.';
  const state = abilityState(s, uid, i);
  if (state === 'spent') return 'Spent. A long rest refreshes it.';
  if (state === 'lost') return 'Lost until something restores it.';
  const e = a.effect;
  if (a.when === 'attacked') {
    if (s.phase !== 'defend' || !s.incoming) return 'Only when you are attacked.';
    if (e.noCrit && s.incoming.mod !== 'x2') return 'Only against an attack with a x2 modifier.';
    if ((e.shield || e.negate) && s.incoming.damage === 0) return 'The attack already deals no damage.';
  } else if (s.phase !== 'choose' && s.phase !== 'act') return 'Only on your turn.';
  if (e.attack || e.meleeAttack || e.range || e.allAdjacent) {
    if (s.phase !== 'act') return 'Play a card first. It boosts your next attack.';
    if (s.usedAttack) return 'You have already attacked this turn.';
    if (!CARDS[s.active!].attack) return 'This card has no attack.';
    // A range boost needs a ranged attack, and the basic attack is melee.
    if (e.range && attackHalf(s, false).range <= 1) return 'Only for a ranged attack.';
  }
  if (e.move) {
    if (s.phase !== 'act') return 'Play a card first. It boosts your next move.';
    if (s.usedMove && !s.moving) return 'You have already moved this turn.';
  }
  if (e.heal && s.hero.hp >= s.hero.maxHp) return 'You are at full health.';
  if (e.clearExposed && !effectTotal(s.hero, 'exposed')) return 'You are not Exposed.';
  const need = picksFor(s, a);
  if (need) {
    const pool = need.from === 'discard' ? s.discard : need.from === 'lost' ? s.lost : Object.keys(s.itemUse);
    if (!pool.length) return need.from === 'items' ? 'No item ability is spent or lost.' : `You have no ${need.from === 'discard' ? 'discarded' : 'lost'} cards.`;
    if (picks && (picks.length !== need.count || new Set(picks).size !== picks.length || !picks.every((p) => pool.includes(p)))) {
      return need.from === 'items' ? 'Choose a spent or lost item ability.' : `Choose ${need.count} ${need.from === 'discard' ? 'discarded' : 'lost'} card${need.count > 1 ? 's' : ''}.`;
    }
  }
  return null;
}

export function useItem(s: GameState, uid: string, i: number, picks: string[]) {
  const why = whyNotUseItem(s, uid, i, picks);
  need(!why, why!);
  const t = thing(s.inv, uid)!;
  const g = GEAR[t.gear];
  const a = g.abilities![i];
  const e = a.effect;
  if (a.use === 'consumed') {
    const left = usesLeft(t) - 1;
    if (left > 0) t.uses = left;
    else {
      s.inv.things = s.inv.things.filter((x) => x.uid !== uid);
    }
  } else s.itemUse[`${uid}:${i}`] = a.use;
  say(s, `You use ${g.name}: ${a.text}`);

  const b = s.boost;
  b.attack += e.attack ?? 0;
  b.meleeAttack += e.meleeAttack ?? 0;
  b.range += e.range ?? 0;
  b.allAdjacent ||= !!e.allAdjacent;
  if (e.move) {
    if (s.moving) s.moving.left += e.move;
    else b.move += e.move;
  }
  if (e.heal) heal(s, e.heal);
  if (e.clearExposed) {
    s.hero.effects = s.hero.effects.filter((x) => x.kind !== 'exposed');
    s.events.push({ t: 'effects', id: 'hero', effects: structuredClone(s.hero.effects) });
  }
  const hit = s.incoming;
  if (hit && a.when === 'attacked') {
    if (e.noCrit) hit.mod = '0';
    hit.shielded += e.shield ?? 0;
    hit.negated ||= !!e.negate;
    hit.damage = hit.negated ? 0 : Math.max(0, damageTo(s.hero, modified(hit.base, hit.mod), hit.mod) - hit.shielded);
  }
  if (e.recoverDiscard) {
    s.discard = s.discard.filter((c) => !picks.includes(c));
    addToHand(s, ...picks);
  }
  if (e.recoverLost) for (const c of picks) recoverLost(s, c);
  if (e.refreshItem) delete s.itemUse[picks[0]];
}
