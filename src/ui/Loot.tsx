import { useEffect, useState, type CSSProperties } from 'react';
import { CARDS } from '../engine/data';
import { apply } from '../engine/game';
import { canOpen, lootGrid, whyNotItem, whyNotSleeveNow } from '../engine/inventory';
import { capacity, deck, DEBUG, GEAR, gridSize, inBox, inSlot, thing } from '../engine/stash';
import type { Action, GameState } from '../engine/types';
import { CardFace } from './CardFace';
import { Carried, Equipment, FoundCard, GridBox, useInventory, type Rules } from './Inventory';
import { ItemSummary, itemStatus } from './Items';

/** Equipment 6 cells, pockets and backpack 5, the container up to 6; pockets, belt, backpack slot and backpack are 11 cells tall. */
function fitCell(containerW: number): number {
  const across = (innerWidth * 0.96 - 190) / (6 + 5 + Math.max(containerW, 7.5));
  const down = (innerHeight * 0.94 - 360) / 11;
  return Math.floor(Math.max(22, Math.min(52, across, down)));
}

/**
 * The hero's inventory during a run, with a loot container beside it when one is open. Items move by
 * dragging, Ctrl+click or "Take all". Each change is a game action, so the engine checks the turn rules.
 */
export function InventoryWindow({ state, container, busy, act, onClose }: {
  state: GameState; container: string | null; busy: boolean; act: (a: Action) => Promise<unknown>; onClose: () => void;
}) {
  const open = container && state.containers[container] && canOpen(state, container) ? state.containers[container] : null;
  const grid = open ? lootGrid(open.id) : null;
  const [note, setNote] = useState('');
  const [cell, setCell] = useState(() => fitCell(grid ? gridSize(state.inv, grid)!.w : 0));
  useEffect(() => {
    const onResize = () => setCell(fitCell(grid ? gridSize(state.inv, grid)!.w : 0));
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, [grid]);

  /** Checks the action first, so a refusal shows as a note instead of an error. */
  function run(action: Action) {
    if (busy) return;
    try {
      apply(state, action);
    } catch (e) {
      return setNote((e as Error).message);
    }
    setNote('');
    void act(action);
  }

  const box = inSlot(state.inv, 'deckbox')!;
  const rules: Rules = {
    whyNot: (uid, target) => ('sleeveOn' in target ? whyNotSleeveNow(state, uid, target.sleeveOn) : whyNotItem(state, uid, target.where)),
    drop: (uid, target) => run('sleeveOn' in target ? { type: 'sleeveCard', sleeve: uid, card: target.sleeveOn } : { type: 'moveItem', uid, to: target.where }),
    click(uid) {
      const t = thing(state.inv, uid)!;
      if (!t.card) return setNote('Click and hold to pick it up, R to turn it. Ctrl+click moves it quickly.');
      if ('box' in t.at) run({ type: 'quickMove', uid, container: null });
      else run({ type: 'moveItem', uid, to: { box: box.uid } });
    },
    quick: (uid) => run({ type: 'quickMove', uid, container: open?.id ?? null }),
    // Shift+click on a sleeved card takes the sleeve off into the backpack or pockets.
    shift(t) {
      if (t.sleeved) run({ type: 'unsleeveCard', card: t.uid });
    },
    status: (t) => itemStatus(state, t),
    hints(t) {
      const inLoot = 'grid' in t.at && t.at.grid.startsWith('loot:');
      return [
        ...(t.card && !('box' in t.at) ? ['Click to put it in your deckbox. It goes straight into your hand.'] : []),
        ...(t.card && 'box' in t.at ? ['Click to take it out of your deckbox. Only cards in your hand can be taken out.'] : []),
        ...(t.sleeved ? ['Shift+click to take the sleeve off, before you play a card.'] : []),
        inLoot ? 'Ctrl+click to take it.' : open ? `Ctrl+click to put it in the ${open.name.toLowerCase()}.` : 'slot' in t.at ? 'Ctrl+click to take it off.' : '',
      ].filter(Boolean);
    },
  };
  const { view, held, why, overlay } = useInventory(state.inv, cell, rules);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  const found = inBox(state.inv, box.uid);
  const where = (card: string) => (state.hand.includes(card) ? 'In hand' : state.discard.includes(card) ? 'Discarded' : state.lost.includes(card) ? 'Lost' : 'In play');
  const aimedAtBox = view.target && 'where' in view.target && 'box' in view.target.where && view.target.where.box === box.uid;
  const turnNote = state.phase === 'act'
    ? 'Mid-turn you can fill empty equipment slots, but not take items off, swap them or change sleeves.'
    : state.phase === 'choose' ? 'Before you play a card you can equip, swap and take off items freely, and put sleeves on or take them off.' : 'You can look, but only change things on your turn.';
  const emptyBag = !inSlot(state.inv, 'backpack');

  return (
    <div className="overlay inventory-overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`inventory-window ${held ? 'holding' : ''}`} role="dialog" aria-label={open ? open.name : 'Inventory'} style={{ '--cell': `${cell}px` } as CSSProperties}>
        <header>
          <h1>{open ? open.name : 'Inventory'}</h1>
          <p className="note" role="status">{held && why ? why : note || (container && !open && state.containers[container] ? `You cannot open the ${state.containers[container].name.toLowerCase()} right now. Finish your move first.` : turnNote)}</p>
          <button className="exit" onClick={onClose}>Close</button>
        </header>
        <main>
          <Equipment view={view} />
          <Carried view={view}>{emptyBag && <p className="dim">Without a backpack, loot only fits in your pockets.</p>}</Carried>
          <div className="side">
            {open && grid && (
              <section className="container" aria-label={open.name}>
                <h2>{open.name}</h2>
                <GridBox view={view} grid={grid} />
                <div className="loot-buttons">
                  <button className="use" disabled={busy} onClick={() => run({ type: 'takeAll', container: open.id })} title="Fills your backpack, then your pockets. What does not fit stays here.">Take all</button>
                  {DEBUG.enabled && <button disabled={busy} onClick={() => run({ type: 'rerollLoot', container: open.id })} title="Debug: replaces everything in here with a new roll from its loot pool.">Roll new items</button>}
                </div>
              </section>
            )}
            <section className="deckbox" aria-label="Deckbox">
              <h2>{GEAR[box.gear].name}: {deck(state.inv).length}/{capacity(state.inv)}</h2>
              <p className="dim">Drop a found card here to add it to your hand. Cards you have discarded or lost cannot be taken out.</p>
              <div className={`box-cards ${aimedAtBox ? (view.ok ? 'ok' : 'bad') : ''}`} data-drop={`box:${box.uid}`}>
                {state.inv.chosen.map((id) => (
                  <div key={id} className="card mini class" title="Class card">
                    <span className="tag">{where(id)}</span>
                    <CardFace card={CARDS[id]} state={view.cards} />
                  </div>
                ))}
                {found.map((t) => <FoundCard key={t.uid} view={view} t={t} tag={where(t.card!)} />)}
              </div>
            </section>
            <ItemSummary state={state} />
          </div>
        </main>
        {overlay}
      </div>
    </div>
  );
}

