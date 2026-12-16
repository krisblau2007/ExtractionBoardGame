import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { CARDS } from '../engine/data';
import { rarityOf } from '../engine/loot';
import {
  bagGrid, beltGrid, describeGear, usesLeft, footprint, fullName, GEAR, gridSize, inGrid, inSlot, otherHand, POCKETS, SLOTS, thing, typeName, vendorValue,
  type Profile, type Slot, type Thing, type Where,
} from '../engine/stash';
import type { GameState } from '../engine/types';
import { CardFace } from './CardFace';

/**
 * Drag and drop for item grids and equipment slots, shared by the stash and the inventory during a run.
 * Click and hold picks an item up, R turns it, dropping places it, Escape puts it back. A click without
 * dragging and Ctrl+click are handed to the screen's rules.
 */

/** What the player is dragging. `grab` is the cell of the item under the pointer. */
export interface Held {
  uid: string; turned: boolean; grab: { x: number; y: number };
  start: { x: number; y: number }; px: number; py: number;
  /** A sleeve just taken off a card, which stays where it landed if not dragged. */
  unsleeved?: boolean;
}
export type Target = { where: Where } | { sleeveOn: string };

/** What a screen allows. Each may throw or report a problem; the hook shows the message. */
export interface Rules {
  whyNot(uid: string, target: Target): string | null;
  drop(uid: string, target: Target): void;
  /** A click without dragging. */
  click(uid: string): void;
  /** Ctrl+click: the quick move. */
  quick(uid: string): void;
  /** Shift+click. Returns something to drag instead, such as a sleeve just taken off. */
  shift?(t: Thing, e: ReactPointerEvent): Held | void;
  /** Extra lines for an item's tooltip. */
  hints(t: Thing): string[];
  /** A short label on an item's tile, such as "Spent" during a run. */
  status?(t: Thing): string | null;
}

export interface View {
  profile: Profile; held: Held | null; target: Target | null; ok: boolean;
  pickUp: (e: ReactPointerEvent, t: Thing) => void;
  /** Size of a grid cell, in pixels. */
  cell: number;
  /** Shows a tooltip for the thing under the pointer; null hides it. */
  peek: (t: Thing, e: ReactPointerEvent | null) => void;
  /** For card faces, so they show bonuses from equipped gear. */
  cards: GameState;
  status: (t: Thing) => string | null;
}

export function useInventory(profile: Profile, cell: number, rules: Rules) {
  const [held, setHeld] = useState<Held | null>(null);
  const [peek, setPeek] = useState<{ uid: string; x: number; y: number } | null>(null);
  const latest = useRef({ profile, held, cell, rules });
  latest.current = { profile, held, cell, rules };

  useEffect(() => {
    if (!held) return;
    const onMove = (e: PointerEvent) => setHeld((h) => h && { ...h, px: e.clientX, py: e.clientY });
    const onUp = (e: PointerEvent) => {
      const { profile: p, held: h, cell: c, rules: r } = latest.current;
      setHeld(null);
      if (!h) return;
      if (Math.hypot(e.clientX - h.start.x, e.clientY - h.start.y) < 5) return void (h.unsleeved || r.click(h.uid));
      const target = aim(p, { ...h, px: e.clientX, py: e.clientY }, c);
      if (target) r.drop(h.uid, target);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') setHeld((h) => h && { ...h, turned: !h.turned, grab: { x: h.grab.y, y: h.grab.x } });
      if (e.key === 'Escape') {
        e.stopPropagation();
        setHeld(null);
      }
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('keydown', onKey, true);
    return () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('keydown', onKey, true);
    };
  // Listeners read the latest state through `latest`, so they only change when a drag starts or ends.
  }, [!!held]);

  function pickUp(e: ReactPointerEvent, t: Thing) {
    if (e.button !== 0) return;
    e.preventDefault();
    if (e.ctrlKey) return rules.quick(t.uid);
    if (e.shiftKey && rules.shift) {
      const other = rules.shift(t, e);
      if (other) setHeld(other);
      return;
    }
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const turned = 'grid' in t.at ? t.at.turned : false;
    const f = footprint(t, turned);
    const grab = 'grid' in t.at
      ? { x: clamp(Math.floor((e.clientX - box.left) / cell), f.w), y: clamp(Math.floor((e.clientY - box.top) / cell), f.h) }
      : { x: 0, y: 0 };
    setHeld({ uid: t.uid, turned, grab, start: { x: e.clientX, y: e.clientY }, px: e.clientX, py: e.clientY });
  }

  const target = held ? aim(profile, held, cell) : null;
  const why = held && target ? rules.whyNot(held.uid, target) : null;
  const heldThing = held && thing(profile, held.uid);
  const peeking = !held && peek ? thing(profile, peek.uid) : undefined;
  const cards = { inv: profile } as unknown as GameState;
  const view: View = { profile, held, target, ok: !why, pickUp, cell, cards, status: (t) => rules.status?.(t) ?? null, peek: (t, e) => setPeek(e ? { uid: t.uid, x: e.clientX, y: e.clientY } : null) };

  const overlay = (
    <>
      {peek && peeking && <Tooltip t={peeking} at={peek} hints={rules.hints(peeking)} cards={cards} />}
      {held && heldThing && (
        <div className="ghost" style={{ left: held.px - (held.grab.x + 0.5) * cell, top: held.py - (held.grab.y + 0.5) * cell }}>
          <ItemTile t={heldThing} turned={held.turned} cell={cell} />
        </div>
      )}
      {held && why && <div className="why" role="alert" style={{ left: held.px + 16, top: held.py + 18 }}>{why}</div>}
    </>
  );
  return { view, held, why, overlay };
}

const clamp = (n: number, size: number) => Math.max(0, Math.min(size - 1, n));

/** Where the held item would go if dropped now. */
function aim(p: Profile, h: Held, cell: number): Target | null {
  const els = document.elementsFromPoint(h.px, h.py);
  const held = thing(p, h.uid);
  if (held?.gear === 'sleeve') {
    const card = els.map((el) => el.closest<HTMLElement>('[data-thing]')).find((el) => el && thing(p, el.dataset.thing!)?.gear === 'card');
    if (card) return { sleeveOn: card.dataset.thing! };
  }
  const drop = els.map((el) => el.closest<HTMLElement>('[data-drop]')).find(Boolean);
  if (!drop) return null;
  const [kind, id] = drop.dataset.drop!.split(/:(.*)/);
  if (kind === 'slot') return { where: { slot: id as Slot } };
  if (kind === 'box') return { where: { box: id } };
  const box = drop.getBoundingClientRect();
  return {
    where: {
      grid: id,
      x: Math.floor((h.px - box.left) / cell) - h.grab.x,
      y: Math.floor((h.py - box.top) / cell) - h.grab.y,
      turned: h.turned,
    },
  };
}

/** Pointer handlers that show the tooltip for a thing. */
export const hover = (v: View, t: Thing) => ({
  onPointerMove: (e: ReactPointerEvent) => v.peek(t, e),
  onPointerLeave: () => v.peek(t, null),
});

export const sleeveTarget = (v: View, t: Thing) => (v.target && 'sleeveOn' in v.target && v.target.sleeveOn === t.uid ? (v.ok ? 'ok' : 'bad') : '');

const RARITY_NAMES: Record<string, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };

/** Full name, type, details and vendor value of a thing, beside the pointer and kept on screen. Cards also show their face. */
function Tooltip({ t, at, hints, cards }: { t: Thing; at: { x: number; y: number }; hints: string[]; cards: GameState }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    el.style.left = `${at.x + 18 + w > innerWidth ? Math.max(8, at.x - 18 - w) : at.x + 18}px`;
    el.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, at.y - h / 2))}px`;
  });
  const g = GEAR[t.gear];
  const details = [
    g.twoHanded && 'Takes both hand slots.',
    g.capacity && `Holds ${g.capacity} cards.`,
    g.grid && `Holds ${g.grid.w}x${g.grid.h}.`,
    g.kind === 'consumable' && (g.uses ?? 1) > 1 && `${usesLeft(t)} of ${g.uses} uses left.`,
    g.beltSlots && `Holds ${g.beltSlots} consumable${g.beltSlots > 1 ? 's' : ''}.`,
    ...describeGear(t.gear),
  ].filter(Boolean) as string[];
  const rarity = g.kind === 'coins' ? null : rarityOf({ gear: t.gear, card: t.card });
  return (
    <div className="peek" ref={ref} role="tooltip">
      {t.card && (
        <div className={`card ${t.sleeved ? 'sleeved' : ''}`}>
          <span className="tag">{t.sleeved ? 'Sleeved' : 'Found'}</span>
          <CardFace card={CARDS[t.card]} state={cards} />
        </div>
      )}
      <div className="info">
        <b>{fullName(t)}</b>
        <span className="type">{rarity && <i className={`rarity-${rarity}`}>{RARITY_NAMES[rarity]} </i>}{typeName(t)}</span>
        {details.map((d) => <p key={d}>{d}</p>)}
        {hints.map((d) => <p key={d} className="hint">{d}</p>)}
        <footer>
          <span className="value" title="Vendor value"><i className="coin" aria-label="coins" />{vendorValue(t)}</span>
          <span>{g.w}x{g.h}</span>
        </footer>
      </div>
    </div>
  );
}

export function GridBox({ view, grid }: { view: View; grid: string }) {
  const { profile, held, target, ok, pickUp, cell } = view;
  const size = gridSize(profile, grid);
  if (!size) return null;
  const aimed = target && 'where' in target && 'grid' in target.where && target.where.grid === grid ? target.where : null;
  const heldThing = held && thing(profile, held.uid);
  const cells: CSSProperties = { width: size.w * cell, height: size.h * cell, backgroundSize: `${cell}px ${cell}px` };
  return (
    <div className="grid" style={cells} data-drop={`grid:${grid}`}>
      {inGrid(profile, grid).map((t) => {
        if (!('grid' in t.at)) return null;
        const f = footprint(t, t.at.turned);
        return (
          <div key={t.uid} className={`item ${held?.uid === t.uid ? 'lifted' : ''} ${sleeveTarget(view, t)}`} data-thing={t.uid}
            style={{ left: t.at.x * cell, top: t.at.y * cell, width: f.w * cell, height: f.h * cell }}
            onPointerDown={(e) => { view.peek(t, null); pickUp(e, t); }} {...hover(view, t)}>
            <ItemTile t={t} turned={t.at.turned} cell={cell} status={view.status(t)} />
          </div>
        );
      })}
      {aimed && heldThing && (() => {
        const f = footprint(heldThing, aimed.turned);
        return <div className={`preview ${ok ? 'ok' : 'bad'}`} style={{ left: aimed.x * cell, top: aimed.y * cell, width: f.w * cell, height: f.h * cell }} />;
      })()}
    </div>
  );
}

export function SlotBox({ view, slot, size }: { view: View; slot: Slot; size: { w: number; h: number } }) {
  const { profile, held, target, ok, pickUp, cell } = view;
  const t = inSlot(profile, slot);
  const aimed = target && 'where' in target && 'slot' in target.where && target.where.slot === slot;
  const other = otherHand(profile, slot);
  const blockedBy = !t && other && GEAR[other.gear].twoHanded ? GEAR[other.gear].name : null;
  return (
    <div className="slot-wrap">
      <span>{SLOTS[slot].name}</span>
      <div className={`slot ${aimed ? (ok ? 'ok' : 'bad') : ''} ${blockedBy ? 'blocked' : ''}`} data-drop={`slot:${slot}`} style={{ width: size.w * cell, height: size.h * cell }}>
        {t
          ? <div className={`item ${held?.uid === t.uid ? 'lifted' : ''}`} style={{ inset: 0 }} data-thing={t.uid} onPointerDown={(e) => { view.peek(t, null); pickUp(e, t); }} {...hover(view, t)}>
              <ItemTile t={t} turned={false} cell={cell} fill status={view.status(t)} />
            </div>
          : blockedBy ? <em>Used by the two-handed {blockedBy}</em> : size.w * size.h > 1 && <em>Empty</em>}
      </div>
    </div>
  );
}

/** `fill` sizes the tile to its slot rather than to the item. Words too long for the tile are cut short with "…". */
export function ItemTile({ t, turned, cell, fill, status }: { t: Thing; turned: boolean; cell: number; fill?: boolean; status?: string | null }) {
  const g = GEAR[t.gear];
  const f = footprint(t, turned);
  const rarity = g.kind === 'coins' ? 'coins' : rarityOf({ gear: t.gear, card: t.card });
  // Uses left show everywhere; spent and lost only during a run, through `status`.
  const label = status ?? (g.kind === 'consumable' && (g.uses ?? 1) > 1 ? `${usesLeft(t)}/${g.uses}` : null);
  const used = status === 'Spent' || status === 'Lost' || status === 'Used';
  return (
    <div className={`tile kind-${g.kind} rarity-${rarity} ${t.sleeved ? 'sleeved' : ''} ${used ? 'used' : ''}`} style={fill ? { width: '100%', height: '100%' } : { width: f.w * cell, height: f.h * cell }}>
      <span className="name">{fullName(t).split(' ').map((word, i) => <span key={i}>{word}</span>)}</span>
      {g.kind === 'deckbox' && <small>{g.capacity} cards</small>}
      {g.twoHanded && <small className="two-handed">Two-handed</small>}
      {label && <small className="status">{label}</small>}
    </div>
  );
}

/** The equipment slots, laid out like a body: a ring on each side of the boots, the belt between the hands, the deckbox top right. The backpack slot is with the pockets. */
export function Equipment({ view }: { view: View }) {
  return (
    <section className="loadout" aria-label="Equipment">
      <h2>Equipment</h2>
      <div className="doll">
        <div style={{ gridArea: 'helmet' }}><SlotBox view={view} slot="helmet" size={{ w: 2, h: 2 }} /></div>
        <div style={{ gridArea: 'amulet' }}><SlotBox view={view} slot="amulet" size={{ w: 1, h: 1 }} /></div>
        <div style={{ gridArea: 'hand1' }}><SlotBox view={view} slot="hand-1" size={{ w: 2, h: 4 }} /></div>
        <div style={{ gridArea: 'body' }}><SlotBox view={view} slot="body" size={{ w: 2, h: 3 }} /></div>
        <div style={{ gridArea: 'hand2' }}><SlotBox view={view} slot="hand-2" size={{ w: 2, h: 4 }} /></div>
        <div style={{ gridArea: 'ring1' }} className="ring left"><SlotBox view={view} slot="ring-1" size={{ w: 1, h: 1 }} /></div>
        <div style={{ gridArea: 'ring2' }} className="ring right"><SlotBox view={view} slot="ring-2" size={{ w: 1, h: 1 }} /></div>
        <div style={{ gridArea: 'belt' }}><SlotBox view={view} slot="belt" size={{ w: 2, h: 1 }} /></div>
        <div style={{ gridArea: 'boots' }}><SlotBox view={view} slot="boots" size={{ w: 2, h: 2 }} /></div>
        <div style={{ gridArea: 'deckbox' }}><SlotBox view={view} slot="deckbox" size={{ w: 1, h: 2 }} /></div>
      </div>
    </section>
  );
}

/** The pockets and the inside of the equipped backpack. */
export function Carried({ view, children }: { view: View; children?: ReactNode }) {
  const bag = inSlot(view.profile, 'backpack');
  const belt = inSlot(view.profile, 'belt');
  return (
    <section className="carried" aria-label="Pockets and backpack">
      <h2>Pockets</h2>
      <div className="pockets">
        {Array.from({ length: POCKETS }, (_, i) => <GridBox key={i} view={view} grid={`pocket-${i}`} />)}
      </div>
      {belt && <><h2>{GEAR[belt.gear].name}</h2><GridBox view={view} grid={beltGrid(belt)} /></>}
      <h2>Backpack</h2>
      <SlotBox view={view} slot="backpack" size={{ w: 2, h: 2 }} />
      {bag
        ? <><h2>{GEAR[bag.gear].name}</h2><GridBox view={view} grid={bagGrid(bag)} /></>
        : <p className="dim">No backpack equipped.</p>}
      {children}
    </section>
  );
}

/** A found card in a deckbox, which can be dragged out. `tag` overrides its label. */
export function FoundCard({ view, t, tag }: { view: View; t: Thing; tag?: string }) {
  return (
    <div className={`card mini loose ${t.sleeved ? 'sleeved' : ''} ${view.held?.uid === t.uid ? 'lifted' : ''} ${sleeveTarget(view, t)}`}
      data-thing={t.uid} onPointerDown={(e) => { view.peek(t, null); view.pickUp(e, t); }} {...hover(view, t)}>
      <span className="tag">{tag ?? (t.sleeved ? 'Sleeved' : 'Found')}</span>
      <CardFace card={CARDS[t.card!]} state={view.cards} />
    </div>
  );
}
