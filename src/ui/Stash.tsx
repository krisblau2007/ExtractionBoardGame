import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { CARDS } from '../engine/data';
import {
  addTestItems, applySleeve, bagGrid, capacity, CLASS_CARD_LIMIT, deck, findSpace, footprint, fullName, GEAR, gridSize, inBox, inGrid,
  inSlot, move, newProfile, otherHand, POCKETS, removeSleeve, repair, thing, toggleClassCard, whyNot, whyNotChoose, whyNotSleeve, SLOTS, typeName, vendorValue, type Profile, type Slot, type Thing, type Where,
} from '../engine/stash';
import type { GameState } from '../engine/types';
import { CardFace } from './CardFace';

/**
 * Everything on the stash screen is sized from one grid cell, which grows and shrinks with the window.
 * Each column of the layout needs some cells plus some pixels that do not scale (headings, gaps, borders).
 * Retune these when the layout changes: `across` is the widths side by side, `down` the tallest columns.
 */
const FIT = {
  /** Equipment 6 cells, pockets and backpack 5, deckbox at least 3 cards of 2.5, stash 10. */
  across: { cells: 6 + 5 + 7.5 + 10, px: 220 },
  /** Stash 12 cells; equipment 11; deckbox 3 rows of cards 3.2 cells tall. */
  down: [{ cells: 12, px: 150 }, { cells: 11, px: 260 }, { cells: 9.6, px: 330 }],
  min: 28, max: 72,
};

/** The largest cell size that fits the window, but never below `FIT.min`: smaller windows scroll instead. */
function fitCell(): number {
  const across = (innerWidth - FIT.across.px) / FIT.across.cells;
  const down = Math.min(...FIT.down.map((d) => (innerHeight - d.px) / d.cells));
  return Math.floor(Math.max(FIT.min, Math.min(FIT.max, across, down)));
}

const SAVE_KEY = 'profile';

/** The saved profile, or a new character if there is none or it cannot be read. */
function load(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Profile | null;
    if (p?.version === 1 && inSlot(p, 'deckbox')) return repair(p);
  } catch { /* A damaged save starts a new character. */ }
  return newProfile();
}

/** What the player is dragging. `grab` is the cell of the item under the pointer. */
interface Held {
  uid: string; turned: boolean; grab: { x: number; y: number };
  start: { x: number; y: number }; px: number; py: number;
  /** A sleeve just taken off a card with Ctrl+click. */
  unsleeved?: boolean;
}
type Target = { where: Where } | { sleeveOn: string } | null;

/** Card faces need a game state only for item bonuses, and there are none at the outpost. */
const NO_RUN = { items: [] } as unknown as GameState;

export function StashScreen({ onEnter }: { onEnter: (deck: string[]) => void }) {
  const [profile, setProfile] = useState(load);
  const [held, setHeld] = useState<Held | null>(null);
  const [note, setNote] = useState('');
  const [cell, setCell] = useState(fitCell);
  useEffect(() => {
    const onResize = () => setCell(fitCell());
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);
  const latest = useRef({ profile, held, cell: 0 });
  latest.current = { profile, held, cell };

  useEffect(() => localStorage.setItem(SAVE_KEY, JSON.stringify(profile)), [profile]);

  const change = (f: () => Profile) => {
    try {
      setProfile(f());
      setNote('');
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  useEffect(() => {
    if (!held) return;
    const onMove = (e: PointerEvent) => setHeld((h) => h && { ...h, px: e.clientX, py: e.clientY });
    const onUp = (e: PointerEvent) => {
      const { profile: p, held: h } = latest.current;
      setHeld(null);
      if (!h) return;
      // A sleeve just taken off a card stays where it landed in the stash.
      if (Math.hypot(e.clientX - h.start.x, e.clientY - h.start.y) < 5) return void (h.unsleeved || quick(p, h.uid));
      const target = aim(p, { ...h, px: e.clientX, py: e.clientY }, latest.current.cell);
      if (!target) return;
      if ('sleeveOn' in target) change(() => applySleeve(p, h.uid, target.sleeveOn));
      else change(() => move(p, h.uid, target.where));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') setHeld((h) => h && { ...h, turned: !h.turned, grab: { x: h.grab.y, y: h.grab.x } });
      if (e.key === 'Escape') setHeld(null);
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('keydown', onKey);
    };
  // Listeners read the latest state through `latest`, so they only change when a drag starts or ends.
  }, [!!held]);

  /** A click without dragging moves a card into or out of the deckbox. */
  function quick(p: Profile, uid: string) {
    const t = thing(p, uid)!;
    if (GEAR[t.gear].kind !== 'card') return setNote('Click and hold to pick it up. Press R while holding it to turn it.');
    const box = inSlot(p, 'deckbox')!;
    if ('box' in t.at) {
      const spot = findSpace(p, t.gear, 'stash');
      if (!spot) return setNote('There is no room in the stash.');
      return change(() => move(p, uid, spot));
    }
    change(() => move(p, uid, { box: box.uid }));
  }

  function pickUp(e: ReactPointerEvent, t: Thing) {
    if (e.button !== 0) return;
    e.preventDefault();
    if (e.ctrlKey && t.sleeved) {
      // The sleeve comes off into the stash and is picked up at once, so it can be dragged onto another card.
      let next: Profile;
      try {
        next = removeSleeve(profile, t.uid);
      } catch (err) {
        return setNote((err as Error).message);
      }
      const sleeve = next.things[next.things.length - 1];
      setProfile(next);
      setNote('');
      return setHeld({ uid: sleeve.uid, turned: false, grab: { x: 0, y: 0 }, start: { x: e.clientX, y: e.clientY }, px: e.clientX, py: e.clientY, unsleeved: true });
    }
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const turned = 'grid' in t.at ? t.at.turned : false;
    const f = footprint(t, turned);
    const inGridNow = 'grid' in t.at;
    const grab = inGridNow
      ? { x: clamp(Math.floor((e.clientX - box.left) / cell), f.w), y: clamp(Math.floor((e.clientY - box.top) / cell), f.h) }
      : { x: 0, y: 0 };
    setHeld({ uid: t.uid, turned, grab, start: { x: e.clientX, y: e.clientY }, px: e.clientX, py: e.clientY });
    setNote('');
  }

  const target = held ? aim(profile, held, cell) : null;
  const why = !held || !target ? null : 'sleeveOn' in target ? whyNotSleeve(profile, held.uid, target.sleeveOn) : whyNot(profile, held.uid, target.where);
  const [peek, setPeek] = useState<{ uid: string; x: number; y: number } | null>(null);
  const peeking = !held && peek ? thing(profile, peek.uid) : undefined;
  const view: View = { profile, held, target, ok: !why, pickUp, cell, peek: (t, e) => setPeek(e ? { uid: t.uid, x: e.clientX, y: e.clientY } : null) };

  const box = inSlot(profile, 'deckbox')!;
  const bag = inSlot(profile, 'backpack');
  const cards = deck(profile);
  const found = inBox(profile, box.uid);
  /** Empty slots that a class card could still go in. */
  const classRoom = Math.min(CLASS_CARD_LIMIT - profile.chosen.length, capacity(profile) - cards.length);
  const heldThing = held && thing(profile, held.uid);

  return (
    <div className={`stash-screen ${held ? 'holding' : ''}`} style={{ '--cell': `${cell}px` } as CSSProperties}>
      <header>
        <h1>Stash</h1>
        <p className="note" role="status">{held && why ? why : note || 'Click and hold an item to pick it up. Press R to turn it while holding it.'}</p>
        <button onClick={() => change(() => addTestItems(profile))} title="Adds some items to try the stash with, until they can be found in the dungeon.">Add test items</button>
        <button onClick={() => confirm('Start again with a new character? Everything in the stash is lost.') && change(newProfile)}>New character</button>
        <button className="exit" onClick={() => onEnter(cards)}>Enter the dungeon</button>
      </header>

      <main>
        <section className="loadout" aria-label="Equipment">
          <h2>Equipment</h2>
          <div className="doll">
            <div style={{ gridArea: 'helmet' }}><SlotBox view={view} slot="helmet" size={{ w: 2, h: 2 }} /></div>
            <div style={{ gridArea: 'amulet' }}><SlotBox view={view} slot="amulet" size={{ w: 1, h: 1 }} /></div>
            <div style={{ gridArea: 'hand1' }}><SlotBox view={view} slot="hand-1" size={{ w: 2, h: 4 }} /></div>
            <div style={{ gridArea: 'body' }}><SlotBox view={view} slot="body" size={{ w: 2, h: 3 }} /></div>
            <div style={{ gridArea: 'hand2' }}><SlotBox view={view} slot="hand-2" size={{ w: 2, h: 4 }} /></div>
            <div style={{ gridArea: 'rings' }} className="rings">
              <SlotBox view={view} slot="ring-1" size={{ w: 1, h: 1 }} />
              <SlotBox view={view} slot="ring-2" size={{ w: 1, h: 1 }} />
            </div>
            <div style={{ gridArea: 'boots' }}><SlotBox view={view} slot="boots" size={{ w: 2, h: 2 }} /></div>
          </div>
          <div className="slots">
            <SlotBox view={view} slot="backpack" size={{ w: 3, h: 3 }} />
            <SlotBox view={view} slot="deckbox" size={{ w: 1, h: 2 }} />
          </div>
        </section>

        <section className="carried" aria-label="Pockets and backpack">
          <h2>Pockets</h2>
          <div className="pockets">
            {Array.from({ length: POCKETS }, (_, i) => <GridBox key={i} view={view} grid={`pocket-${i}`} />)}
          </div>
          {bag && (
            <>
              <h2>{GEAR[bag.gear].name}</h2>
              <GridBox view={view} grid={bagGrid(bag)} />
            </>
          )}
        </section>

        <section className="deckbox" aria-label="Deckbox">
          <h2>{GEAR[box.gear].name}</h2>
          <p className="dim">
            Your hand for the next run: <b>{cards.length}/{capacity(profile)}</b> cards, including <b>{profile.chosen.length}/{CLASS_CARD_LIMIT}</b> class cards.
            Click a card to take it out.
          </p>
          <div
            className={`box-cards ${target && 'where' in target && 'box' in target.where && target.where.box === box.uid ? (view.ok ? 'ok' : 'bad') : ''}`}
            data-drop={`box:${box.uid}`}
          >
            {profile.chosen.map((id) => (
              <button key={id} className="card mini class" onClick={() => change(() => toggleClassCard(profile, id))} title="Class card. Click to take it out.">
                <span className="tag">Class</span>
                <CardFace card={CARDS[id]} state={NO_RUN} />
              </button>
            ))}
            {found.map((t) => (
              <div key={t.uid} className={`card mini loose ${t.sleeved ? 'sleeved' : ''} ${held?.uid === t.uid ? 'lifted' : ''} ${sleeveTarget(view, t)}`}
                data-thing={t.uid} onPointerDown={(e) => { view.peek(t, null); pickUp(e, t); }} {...hover(view, t)}>
                <span className="tag">{t.sleeved ? 'Sleeved' : 'Found'}</span>
                <CardFace card={CARDS[t.card!]} state={NO_RUN} />
              </div>
            ))}
            {Array.from({ length: Math.max(0, capacity(profile) - cards.length) }, (_, i) => (
              i < classRoom
                ? <div key={i} className="card mini empty for-class"><b>Class or found card</b></div>
                : <div key={i} className="card mini empty"><b>Found card only</b><small>Class cards are limited to {CLASS_CARD_LIMIT}</small></div>
            ))}
          </div>

          <h2>Class cards</h2>
          <p className="dim">Never lost. Click one to put it in your deckbox.</p>
          <div className="box-cards pool">
            {profile.classCards.filter((id) => !profile.chosen.includes(id)).map((id) => {
              const why = whyNotChoose(profile, id);
              return (
                <button key={id} className="card mini" disabled={!!why} title={why ?? 'Click to put it in your deckbox.'} onClick={() => change(() => toggleClassCard(profile, id))}>
                  <CardFace card={CARDS[id]} state={NO_RUN} />
                </button>
              );
            })}
            {profile.classCards.length === profile.chosen.length && <p className="dim">All your class cards are in the deckbox.</p>}
          </div>
        </section>

        <section className="stash" aria-label="Stash">
          <h2>Stash</h2>
          <GridBox view={view} grid="stash" />
        </section>
      </main>

      {peek && peeking && <Tooltip t={peeking} at={peek} inBox={'box' in peeking.at} />}

      {held && heldThing && (
        <div className="ghost" style={{ left: held.px - (held.grab.x + 0.5) * cell, top: held.py - (held.grab.y + 0.5) * cell }}>
          <ItemTile t={heldThing} turned={held.turned} cell={cell} />
        </div>
      )}
      {held && why && <div className="why" role="alert" style={{ left: held.px + 16, top: held.py + 18 }}>{why}</div>}
    </div>
  );
}

interface View {
  profile: Profile; held: Held | null; target: Target; ok: boolean;
  pickUp: (e: ReactPointerEvent, t: Thing) => void;
  /** Size of a grid cell, in pixels. */
  cell: number;
  /** Shows a tooltip for the thing under the pointer; null hides it. */
  peek: (t: Thing, e: ReactPointerEvent | null) => void;
}

/** Pointer handlers that show the tooltip for a thing. */
const hover = (v: View, t: Thing) => ({
  onPointerMove: (e: ReactPointerEvent) => v.peek(t, e),
  onPointerLeave: () => v.peek(t, null),
});

/** Full name, type, details and vendor value of a thing, beside the pointer and kept on screen. Cards also show their face. */
function Tooltip({ t, at, inBox }: { t: Thing; at: { x: number; y: number }; inBox: boolean }) {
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
    g.text,
  ].filter(Boolean) as string[];
  const hints = t.card
    ? [inBox ? 'Click to put it in the stash, or drag it.' : 'Click to put it in your deckbox, or drag it.', ...(t.sleeved ? ['Ctrl+click to remove the sleeve, or Ctrl+drag to move it to another card.'] : [])]
    : [];
  return (
    <div className="peek" ref={ref} role="tooltip">
      {t.card && (
        <div className={`card ${t.sleeved ? 'sleeved' : ''}`}>
          <span className="tag">{t.sleeved ? 'Sleeved' : 'Found'}</span>
          <CardFace card={CARDS[t.card]} state={NO_RUN} />
        </div>
      )}
      <div className="info">
        <b>{fullName(t)}</b>
        <span className="type">{typeName(t)}</span>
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

const clamp = (n: number, size: number) => Math.max(0, Math.min(size - 1, n));

/** Where the held item would go if dropped now. */
function aim(p: Profile, h: Held, cell: number): Target {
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

const sleeveTarget = (v: View, t: Thing) => (v.target && 'sleeveOn' in v.target && v.target.sleeveOn === t.uid ? (v.ok ? 'ok' : 'bad') : '');

function GridBox({ view, grid }: { view: View; grid: string }) {
  const { profile, held, target, ok, pickUp, cell } = view;
  const size = gridSize(profile, grid)!;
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
            <ItemTile t={t} turned={t.at.turned} cell={cell} />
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

function SlotBox({ view, slot, size }: { view: View; slot: Slot; size: { w: number; h: number } }) {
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
              <ItemTile t={t} turned={false} cell={cell} fill />
            </div>
          : blockedBy ? <em>Used by the two-handed {blockedBy}</em> : size.w * size.h > 1 && <em>Empty</em>}
      </div>
    </div>
  );
}

/** `fill` sizes the tile to its slot rather than to the item. Words too long for the tile are cut short with "…". */
function ItemTile({ t, turned, cell, fill }: { t: Thing; turned: boolean; cell: number; fill?: boolean }) {
  const g = GEAR[t.gear];
  const f = footprint(t, turned);
  return (
    <div className={`tile kind-${g.kind} ${t.sleeved ? 'sleeved' : ''}`} style={fill ? { width: '100%', height: '100%' } : { width: f.w * cell, height: f.h * cell }}>
      <span className="name">{fullName(t).split(' ').map((word, i) => <span key={i}>{word}</span>)}</span>
      {g.kind === 'deckbox' && <small>{g.capacity} cards</small>}
      {g.twoHanded && <small className="two-handed">Two-handed</small>}
    </div>
  );
}
