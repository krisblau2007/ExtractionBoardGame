import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CARDS, ITEMS, REWARDS } from '../engine/data';
import { menderPrice } from '../engine/game';
import type { Action, GameState, ObjectKind, PrepObject } from '../engine/types';
import { CardFace } from './CardFace';

export const OBJECTS: Record<ObjectKind, { name: string; use: string; about: string }> = {
  chest: { name: 'Chest', use: 'Open chest', about: 'Holds an item, a card or coins.' },
  shop: { name: 'Shop', use: 'Visit shop', about: 'Sells items for coins.' },
  shrine: { name: 'Healing shrine', use: 'Use shrine', about: 'Heals you and restores a lost card for free, once.' },
  mender: { name: 'Mender', use: 'Visit mender', about: 'Sells healing and lost cards. Prices rise with every purchase.' },
};

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

/** The window for a prep room object. A chest is opened before this is shown. */
export function PrepDialog({ object, state, busy, act, onClose }: {
  object: PrepObject; state: GameState; busy: boolean; act: (a: Action) => void; onClose: () => void;
}) {
  const { hero, coins, lost } = state;
  const full = hero.hp >= hero.maxHp;
  const cards = (onPick: (id: string) => void, disabled: boolean) => (
    <div className="hand">
      {lost.map((id) => (
        <button key={id} className="card" disabled={busy || disabled} onClick={() => onPick(id)}><CardFace card={CARDS[id]} state={state} /></button>
      ))}
    </div>
  );
  return (
    <Modal title={OBJECTS[object.kind].name} onClose={onClose}>
      {object.kind === 'chest' && object.loot && (
        <>
          <p>The chest held:</p>
          {object.loot.kind === 'coins' && <p className="found">{object.loot.amount} coins</p>}
          {object.loot.kind === 'item' && <p className="found">{ITEMS[object.loot.id].name}<small>{ITEMS[object.loot.id].text}</small></p>}
          {object.loot.kind === 'card' && (
            <>
              <div className="hand"><div className="card"><CardFace card={CARDS[object.loot.id]} state={state} /></div></div>
              <p>It has been added to your hand.</p>
            </>
          )}
        </>
      )}

      {object.kind === 'shop' && (
        <>
          <p>You have {coins} coins.</p>
          <ul className="stock">
            {object.stock!.map(({ item, sold }) => (
              <li key={item}>
                <div><strong>{ITEMS[item].name}</strong><span>{ITEMS[item].text}</span></div>
                <button disabled={busy || sold || coins < ITEMS[item].price} onClick={() => act({ type: 'buyItem', item })}>{sold ? 'Bought' : `${ITEMS[item].price} coins`}</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {object.kind === 'shrine' && (object.used ? <p>The shrine has gone dark. You have {hero.hp} of {hero.maxHp} health.</p> : (
        <>
          <p>Heals up to {REWARDS.shrine.heal}. You have {hero.hp} of {hero.maxHp} health.</p>
          {lost.length
            ? <><p>Choose a lost card to recover:</p>{cards((id) => act({ type: 'useShrine', recover: id }), false)}</>
            : <button className="exit" disabled={busy} onClick={() => act({ type: 'useShrine', recover: null })}>Heal</button>}
        </>
      ))}

      {object.kind === 'mender' && (
        <>
          <p>You have {coins} coins and {hero.hp} of {hero.maxHp} health. Every purchase raises both prices by {REWARDS.mender.priceStep}.</p>
          <ul className="stock">
            <li>
              <div><strong>Heal {REWARDS.mender.heal}</strong>{full && <span>You are at full health.</span>}</div>
              <button disabled={busy || full || coins < menderPrice(state, 'heal')} onClick={() => act({ type: 'buyHealing' })}>{menderPrice(state, 'heal')} coins</button>
            </li>
          </ul>
          <p>{lost.length ? `Recover a lost card for ${menderPrice(state, 'card')} coins:` : 'You have no lost cards to recover.'}</p>
          {lost.length > 0 && cards((card) => act({ type: 'buyCard', card }), coins < menderPrice(state, 'card'))}
        </>
      )}
      <div className="buttons"><button onClick={onClose}>Close</button></div>
    </Modal>
  );
}

export function ConfirmCard({ id, onYes, onClose }: { id: string; onYes: () => void; onClose: () => void }) {
  const card = CARDS[id];
  return (
    <Modal title={`Play ${card.name}?`} onClose={onClose}>
      <p>
        This card will be sent to your discard pile after use
        {card.attack?.lost || card.move.lost ? ', or lost if you use its “Lost when used” half' : ''}.
      </p>
      <p>The Free Move card moves you without using up a card.</p>
      <div className="buttons">
        <button autoFocus onClick={onClose}>Cancel</button>
        <button className="exit" onClick={onYes}>Play card</button>
      </div>
    </Modal>
  );
}

export interface Settings { confirmPrep: boolean }
const STORE = 'settings';

export function useSettings(): [Settings, (s: Settings) => void] {
  const [settings, set] = useState<Settings>(() => {
    const defaults = { confirmPrep: true };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
    } catch {
      return defaults;
    }
  });
  return [settings, (s) => {
    set(s);
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* Storage is blocked; the setting lasts until the page closes. */ }
  }];
}

export function SettingsDialog({ settings, change, onClose }: { settings: Settings; change: (s: Settings) => void; onClose: () => void }) {
  return (
    <Modal title="Settings" onClose={onClose}>
      <label className="setting">
        <input type="checkbox" checked={settings.confirmPrep} onChange={(e) => change({ ...settings, confirmPrep: e.target.checked })} />
        <span>Confirmation on action selection in prep rooms</span>
      </label>
      <div className="buttons"><button onClick={onClose}>Close</button></div>
    </Modal>
  );
}
