/**
 * Buffs and debuffs, such as Shield and Exposed.
 */

import { ENEMIES } from './data';
import { say } from './shared';
import type { EffectKind, GameState, Unit } from './types';

export const effectTotal = (u: Unit, kind: EffectKind) =>
  u.effects.filter((e) => e.kind === kind).reduce((sum, e) => sum + e.amount, 0);

/** Lasts to the end of the unit's next turn. A unit's current turn does not count as its next. */
export function addEffect(s: GameState, u: Unit, kind: EffectKind, amount: number, ownTurn: boolean) {
  u.effects.push({ kind, amount, turns: ownTurn ? 2 : 1 });
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}

/** Effects that hurt the unit. A cleanse removes them. */
export const DEBUFFS: EffectKind[] = ['exposed'];

/** Removes every debuff from the unit. Buffs stay. */
export function cleanse(s: GameState, u: Unit) {
  const gone = [...new Set(u.effects.filter((e) => DEBUFFS.includes(e.kind)).map((e) => e.kind))];
  if (!gone.length) return;
  u.effects = u.effects.filter((e) => !DEBUFFS.includes(e.kind));
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
  say(s, `${u.id === 'hero' ? 'You are' : `${ENEMIES[u.type].name} is`} cleansed of ${gone.map((k) => k[0].toUpperCase() + k.slice(1)).join(' and ')}.`);
}

export function endUnitTurn(s: GameState, u: Unit) {
  if (!u.effects.length) return;
  for (const e of u.effects) e.turns--;
  u.effects = u.effects.filter((e) => e.turns > 0);
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}
