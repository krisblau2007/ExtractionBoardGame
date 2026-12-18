import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CARDS, HERO, REWARDS } from '../engine/data';
import { coins as coinsOf } from '../engine/inventory';
import { menderPrice } from '../engine/rewards';
import { dropName, priceOf } from '../engine/loot';
import { GEAR } from '../engine/stash';
import type { Action, GameState, ObjectKind, PrepObject } from '../engine/types';
import { CardFace } from './CardFace';

export const OBJECTS: Record<ObjectKind, { name: string; use: string; about: string }> = {
  rewardChest: { name: 'Reward chest', use: 'Open chest', about: 'Holds random loot: items, cards and coins.' },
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

/** The window for a prep room object. A chest opens into the loot window instead. */
export function PrepDialog({ object, state, busy, act, onClose }: {
  object: PrepObject; state: GameState; busy: boolean; act: (a: Action) => void; onClose: () => void;
}) {
  const { hero, lost } = state;
  const coins = coinsOf(state);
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
      {object.kind === 'shop' && (
        <>
          <p>You have {coins} coins. What you buy goes in your backpack, or your pockets.</p>
          <ul className="stock">
            {object.stock!.map(({ drop, sold }, index) => (
              <li key={index}>
                <div><strong>{dropName(drop)}</strong><span>{drop.card ? 'A card to find a place for in your deckbox.' : GEAR[drop.gear].text}</span></div>
                <button disabled={busy || sold || coins < priceOf(drop)} onClick={() => act({ type: 'buyItem', index })}>{sold ? 'Bought' : `${priceOf(drop)} coins`}</button>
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

export function ConfirmLeave({ reward, onYes, onClose }: { reward: ObjectKind; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title="Leave without your reward?" onClose={onClose}>
      <p>You have not taken the reward from the {OBJECTS[reward].name.toLowerCase()} yet. Once you step on the door, the prep room and its reward are gone.</p>
      <div className="buttons">
        <button autoFocus onClick={onClose}>Stay</button>
        <button className="exit" onClick={onYes}>Leave anyway</button>
      </div>
    </Modal>
  );
}

/** Asks before a rest starts: a short rest cannot be taken back once its card is drawn, and a long rest takes the round. */
export function ConfirmRest({ kind, heal, onYes, onClose }: { kind: 'short' | 'long'; heal: number; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title={kind === 'short' ? 'Take a short rest?' : 'Take a long rest?'} onClose={onClose}>
      {kind === 'short' ? (
        <>
          <p>A random discarded card is drawn to be lost, and the others return to your hand. It does not use your turn.</p>
          <p>You see the card before it is lost. You may redraw for 1 health, then 2, then 3, and so on, but once the card is drawn the rest cannot be cancelled.</p>
        </>
      ) : (
        <>
          <p>This uses your turn, at initiative {HERO.longRestInitiative}: the enemies act first.</p>
          <p>On your turn you are cleansed of debuffs, heal {heal}, and refresh spent items. Then you choose a discarded card to lose, and the others return to your hand.</p>
        </>
      )}
      <div className="buttons">
        <button autoFocus onClick={onClose}>Cancel</button>
        <button className="exit" onClick={onYes}>{kind === 'short' ? 'Short rest' : 'Long rest'}</button>
      </div>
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

export interface Settings { confirmPrep: boolean; confirmAttack: boolean }
const STORE = 'settings';

export function useSettings(): [Settings, (s: Settings) => void] {
  const [settings, set] = useState<Settings>(() => {
    const defaults = { confirmPrep: true, confirmAttack: true };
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
      <label className="setting">
        <input type="checkbox" checked={settings.confirmAttack} onChange={(e) => change({ ...settings, confirmAttack: e.target.checked })} />
        <span>Confirm attack targets (click the enemy again, or Confirm attack)</span>
      </label>
      <div className="buttons"><button onClick={onClose}>Close</button></div>
    </Modal>
  );
}
