/** Everything on screen for short and long rests. The rules are in engine/rests.ts. */

import { CARDS, HERO } from '../engine/data';
import { longRestHeal, redrawCost, whyNotRedraw } from '../engine/rests';
import type { Action, GameState } from '../engine/types';
import { CardFace } from './CardFace';
import { Modal } from './Modal';

export type RestKind = 'short' | 'long';

/** The two rest buttons, shown while choosing a card when a rest is allowed. */
export function RestButtons({ state, busy, onRest }: { state: GameState; busy: boolean; onRest: (kind: RestKind) => void }) {
  return (
    <>
      <button disabled={busy} title="Recover your discarded cards, but lose one drawn at random. You see it first, and can pay health to redraw. Does not use your turn." onClick={() => onRest('short')}>Short rest</button>
      <button disabled={busy} title={`Takes your turn at initiative ${HERO.longRestInitiative}. Enemies act first. Then you are cleansed of debuffs, heal ${longRestHeal(state)}, choose a discarded card to lose, and recover the rest.`} onClick={() => onRest('long')}>Long rest</button>
    </>
  );
}

/** Asks before a rest starts: a short rest cannot be taken back once its card is drawn, and a long rest takes the round. */
export function ConfirmRest({ kind, heal, onYes, onClose }: { kind: RestKind; heal: number; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title={kind === 'short' ? 'Take a short rest?' : 'Take a long rest?'} onClose={onClose}>
      {kind === 'short' ? (
        <>
          <p>A random discarded card will be drawn to be lost with the rest of your discard pile returning to your hand.</p>
          <p>You may redraw this card, but it will cost health.</p>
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

/** The bottom row during a short rest: the card drawn to be lost, with redraw and confirm. */
export function ShortRestPanel({ state, busy, act }: { state: GameState; busy: boolean; act: (a: Action) => void }) {
  const rest = state.shortRest!;
  return (
    <>
      <div className="bar">
        <p>
          Short rest: <strong>{CARDS[rest.card].name}</strong> is drawn to be lost. The other discarded cards return to your hand.
          {rest.redraws > 0 && ` Redraws so far: ${rest.redraws}.`}
        </p>
        <button className="danger" disabled={busy || !!whyNotRedraw(state)} title={whyNotRedraw(state) ?? `Draw a different card instead. Each redraw costs 1 more health than the last.`} onClick={() => act({ type: 'shortRestRedraw' })}>Redraw (−{redrawCost(state)} health)</button>
        <button className="exit" disabled={busy} onClick={() => act({ type: 'shortRestConfirm' })}>Lose this card</button>
      </div>
      <div className="hand">
        <div className="card picked"><CardFace card={CARDS[rest.card]} state={state} /></div>
      </div>
    </>
  );
}

/** The bottom row on a long rest's turn: choose the discarded card to lose. */
export function LongRestPanel({ state, busy, act }: { state: GameState; busy: boolean; act: (a: Action) => void }) {
  return (
    <>
      <div className="bar">
        <p>Long rest: you are cleansed and healed. Choose a discarded card to lose. The rest return to your hand.</p>
      </div>
      <div className="hand">
        {state.discard.map((id) => (
          <button key={id} className="card" disabled={busy} title="Lose this card." onClick={() => act({ type: 'restLose', card: id })}>
            <CardFace card={CARDS[id]} state={state} />
          </button>
        ))}
      </div>
    </>
  );
}
