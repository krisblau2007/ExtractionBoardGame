import { useState, type ReactNode } from 'react';
import { CARDS } from '../engine/data';
import { abilityState, picksFor, readyItems, whyNotUseItem } from '../engine/items';
import { GEAR, inSlot, SLOTS, thing, usesLeft, type Ability, type GearKind, type Slot, type Thing } from '../engine/stash';
import type { Action, GameState } from '../engine/types';
import { CardFace } from './CardFace';
import { Modal } from './Modal';

/** A small line icon for each kind of item, drawn in a 24 by 24 box. */
const ICONS: Partial<Record<GearKind, ReactNode>> = {
  boots: <path d="M7 3h5v9l7 3v4H5V12z M5 19h14" />,
  weapon: <path d="M18 3h3v3L11 16l-3-3z M8 13l3 3-2 2-3-3z M6 16l-3 3 2 2 3-3" />,
  shield: <path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" />,
  helmet: <path d="M4 15a8 8 0 0 1 16 0v3H4z M12 7v11" />,
  'body-armor': <path d="M8 3l4 3 4-3 4 3-2 5v10H6V11L4 6z" />,
  ring: <><circle cx="12" cy="14" r="6" /><path d="M10 5h4l-2 3z" /></>,
  amulet: <><path d="M6 3c0 6 3 9 6 9s6-3 6-9" /><circle cx="12" cy="16" r="4" /></>,
  held: <path d="M9 3h6v3H9z M7 6h10v14H7z M12 10v6 M9 13h6" />,
  consumable: <path d="M10 3h4v5l4 8a3 3 0 0 1-3 5H9a3 3 0 0 1-3-5l4-8z M8 14h8" />,
};

export const ItemIcon = ({ kind }: { kind: GearKind }) => (
  <svg className="item-icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[kind] ?? <rect x="5" y="5" width="14" height="14" />}</svg>
);

/** Names an item ability from its "uid:index" key. */
function abilityName(s: GameState, k: string): string {
  const [uid, i] = k.split(':');
  const t = thing(s.inv, uid);
  if (!t) return 'A missing item';
  return `${GEAR[t.gear].name}: ${GEAR[t.gear].abilities![Number(i)].text}`;
}

const boostsAttack = (a: Ability) => !!(a.effect.attack || a.effect.meleeAttack || a.effect.range || a.effect.allAdjacent);

type Choosing = { uid: string; ability: number; picks: string[] };

/**
 * Item abilities that can be used right now, for the bottom row beside the cards. Nothing else is shown:
 * while a move is aimed or under way only move boosts show, and while an attack is aimed only attack boosts.
 * Permanent bonuses are not here; they show on the cards instead.
 */
export function ItemBar({ state, busy, act, aiming }: {
  state: GameState; busy: boolean; act: (a: Action) => unknown; aiming: 'attack' | 'move' | null;
}) {
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const moving = aiming === 'move' || !!state.moving;
  const ready = readyItems(state).flatMap((t) => (GEAR[t.gear].abilities ?? []).map((a, i) => ({ t, a, i })))
    .filter(({ t, i }) => !whyNotUseItem(state, t.uid, i))
    .filter(({ a }) => !(aiming === 'attack' && a.effect.move) && !(moving && boostsAttack(a)));
  if (!ready.length && !choosing) return null;

  const use = (t: Thing, i: number) => {
    if (picksFor(state, GEAR[t.gear].abilities![i])) setChoosing({ uid: t.uid, ability: i, picks: [] });
    else void act({ type: 'useItem', uid: t.uid, ability: i });
  };

  return (
    <div className="group item-bar" role="group" aria-label="Items">
      <h3>Items</h3>
      {ready.map(({ t, a, i }) => {
        const g = GEAR[t.gear];
        return (
          <button key={`${t.uid}:${i}`} className="item-use" disabled={busy} onClick={() => use(t, i)}
            title={`${a.use === 'consumed' ? 'Used up' : a.use === 'spent' ? 'Spent until a long rest' : 'Lost until restored'} once used.`}>
            <ItemIcon kind={g.kind} />
            <strong>{g.name}</strong>
            <span>{a.text}</span>
            {g.kind === 'consumable' && (g.uses ?? 1) > 1 && <small>{usesLeft(t)} of {g.uses} uses</small>}
          </button>
        );
      })}
      {choosing && <Picker state={state} busy={busy} choosing={choosing} setChoosing={setChoosing} act={act} />}
    </div>
  );
}

/** Choosing the cards to recover or the item ability to restore, before using an item. */
function Picker({ state, busy, choosing, setChoosing, act }: {
  state: GameState; busy: boolean; act: (a: Action) => unknown; choosing: Choosing; setChoosing: (c: Choosing | null) => void;
}) {
  const t = thing(state.inv, choosing.uid);
  if (!t) return null;
  const need = picksFor(state, GEAR[t.gear].abilities![choosing.ability])!;
  const toggle = (o: string) => setChoosing({
    ...choosing,
    picks: choosing.picks.includes(o) ? choosing.picks.filter((p) => p !== o) : [...choosing.picks, o].slice(-need.count),
  });
  const why = whyNotUseItem(state, choosing.uid, choosing.ability, choosing.picks);
  const what = need.from === 'discard' ? 'discarded card' : need.from === 'lost' ? 'lost card' : 'item ability to restore';
  return (
    <Modal title={GEAR[t.gear].name} onClose={() => setChoosing(null)}>
      <p>Choose {need.count} {what}{need.count > 1 ? 's' : ''}.</p>
      {need.from === 'items' ? (
        <ul className="pick">
          {Object.keys(state.itemUse).map((o) => (
            <li key={o}>
              <button className={choosing.picks.includes(o) ? 'on' : ''} aria-pressed={choosing.picks.includes(o)} onClick={() => toggle(o)}>
                {abilityName(state, o)} ({state.itemUse[o]})
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="hand">
          {(need.from === 'discard' ? state.discard : state.lost).map((c) => (
            <button key={c} className={`card ${choosing.picks.includes(c) ? 'picked' : ''}`} aria-pressed={choosing.picks.includes(c)} onClick={() => toggle(c)}>
              <CardFace card={CARDS[c]} state={state} />
            </button>
          ))}
        </div>
      )}
      <div className="bar">
        <button className="use" disabled={busy || !!why} title={why ?? undefined} onClick={() => { void act({ type: 'useItem', ...choosing }); setChoosing(null); }}>Use {GEAR[t.gear].name}</button>
        <button onClick={() => setChoosing(null)}>Cancel</button>
      </div>
    </Modal>
  );
}

/** A short label of how an item's abilities stand this run, such as "Spent" or "2/3" uses. Null if there is nothing to show. */
export function itemStatus(state: GameState, t: Thing): string | null {
  const g = GEAR[t.gear];
  if (g.kind === 'consumable') return (g.uses ?? 1) > 1 ? `${usesLeft(t)}/${g.uses}` : null;
  const states = (g.abilities ?? []).map((_, i) => abilityState(state, t.uid, i));
  if (!states.some(Boolean)) return null;
  if (states.every((x) => x === 'lost')) return 'Lost';
  if (states.every((x) => x === 'spent')) return 'Spent';
  return states.every(Boolean) ? 'Used' : 'Part used';
}

const PERMANENT = { attack: 'attack', move: 'move', maxHp: 'health', restHeal: 'healing on a long rest' } as const;
type Permanent = keyof typeof PERMANENT;

/** What each equipped item and belt consumable gives, and what is spent, lost or used up, for the inventory window. */
export function ItemSummary({ state }: { state: GameState }) {
  const worn = (Object.keys(SLOTS) as Slot[]).map((slot) => inSlot(state.inv, slot)).filter((t): t is Thing => !!t);
  const doesSomething = (t: Thing) => !!GEAR[t.gear].abilities || (Object.keys(PERMANENT) as Permanent[]).some((b) => GEAR[t.gear][b]);
  const items = [...new Set([...worn.filter(doesSomething), ...readyItems(state)])];
  return (
    <section className="item-summary" aria-label="Item effects">
      <h2>Item effects</h2>
      {!items.length && <p className="dim">Nothing you have equipped does anything yet. Consumables work from a belt.</p>}
      <ul>
        {items.map((t) => {
          const g = GEAR[t.gear];
          const bonuses = (Object.keys(PERMANENT) as Permanent[]).filter((b) => g[b]);
          return (
            <li key={t.uid}>
              <ItemIcon kind={g.kind} />
              <div>
                <strong>{g.name}</strong>
                {g.kind === 'consumable' && (g.uses ?? 1) > 1 && <small> {usesLeft(t)} of {g.uses} uses left</small>}
                {bonuses.map((b) => <p key={b}><b className="ready">Permanent</b> +{g[b]} {PERMANENT[b]}</p>)}
                {(g.abilities ?? []).map((a, i) => {
                  const used = abilityState(state, t.uid, i);
                  const label = used === 'spent' ? 'Spent, back after a long rest' : used === 'lost' ? 'Lost until restored'
                    : a.use === 'consumed' ? 'Ready, used up' : a.use === 'spent' ? 'Ready, spent when used' : 'Ready, lost when used';
                  return <p key={i} className={used ?? ''}><b className={used ? '' : 'ready'}>{label}:</b> {a.text}</p>;
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
