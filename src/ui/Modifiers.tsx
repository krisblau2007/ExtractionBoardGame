import type { CSSProperties } from 'react';
import { modified, modLabel } from '../engine/combat';
import type { Draw, Modifier, ModifierDeck } from '../engine/types';

/** The last draw shown, with the names of who attacked whom. `n` changes for each new draw, so its cards flip in. */
export interface Shown { draw: Draw; names: [string, string]; n: number }

/** Seconds between the first and second card flipping. */
const STAGGER = 0.25;

/**
 * The modifier draw for the latest attack: the attack, the card or cards drawn, and the total. Below it, both decks
 * with what is left in them and whether they will be shuffled at the end of the round.
 */
export function ModifierPanel({ shown, hero, enemy, shuffles, onPick }: {
  shown: Shown | null;
  hero: ModifierDeck;
  enemy: ModifierDeck;
  /** How many times each deck has been shuffled, so a new shuffle can be shown. */
  shuffles: { hero: number; enemy: number };
  /** Given while the hero is choosing a modifier with advantage. */
  onPick?: (index: number) => void;
}) {
  return (
    <section className="mods" aria-label="Modifier deck">
      <h2>Modifier draw</h2>
      {shown ? <DrawView key={shown.n} shown={shown} onPick={onPick} /> : <p className="empty">Each attack draws a modifier card, shown here.</p>}
      <div className="decks">
        <Deck name="Your deck" deck={hero} shuffled={shuffles.hero} />
        <Deck name="Enemy deck" deck={enemy} shuffled={shuffles.enemy} />
      </div>
      <p className="due">{shuffleNote(hero.reshuffle, enemy.reshuffle)}</p>
    </section>
  );
}

/** Which decks will be shuffled at the end of the round, since a x2 or x0 was drawn from them. */
function shuffleNote(hero: boolean, enemy: boolean): string {
  if (hero && enemy) return '↻ Both decks shuffle at end of round';
  if (hero) return '↻ Your deck shuffles at end of round';
  if (enemy) return '↻ Enemy deck shuffles at end of round';
  return '';
}

function DrawView({ shown: { draw, names }, onPick }: { shown: Shown; onPick?: (index: number) => void }) {
  const { kept, base, drawn, edge } = draw;
  const used = kept === null ? null : drawn[kept];
  const choosing = kept === null && !!onPick;
  return (
    <div className="draw">
      <p className="who">{names[0]} <span>attack{names[0] === 'You' ? '' : 's'}</span> {names[1]}</p>
      <div className="row">
        <div className="base"><b>{base}</b><span>Attack</span></div>
        <div className="cards">
          {drawn.map((m, i) => (
            <ModCard key={i} mod={m} delay={i * STAGGER} look={kept === null ? 'choice' : kept === i ? 'kept' : 'dropped'} onClick={choosing ? () => onPick!(i) : undefined} />
          ))}
        </div>
        <div className="total" style={{ '--delay': `${0.45 + (drawn.length - 1) * STAGGER}s` } as CSSProperties}>
          <b>{used === null ? '?' : modified(base, used)}</b>
          <span>{used === 'miss' ? 'Miss' : 'Total'}</span>
        </div>
      </div>
      {edge && <p className={`edge ${edge}`}>{edgeText(draw, choosing)}</p>}
    </div>
  );
}

/** The player chooses for their own attack with advantage, and for an enemy's attack on them with disadvantage. */
function edgeText({ edge, side, kept }: Draw, choosing: boolean): string {
  const name = edge === 'advantage' ? 'Advantage' : 'Disadvantage';
  const playerPicks = edge === (side === 'hero' ? 'advantage' : 'disadvantage');
  if (!playerPicks) return `${name}: two cards drawn, the ${edge === 'advantage' ? 'better' : 'worse'} is used.`;
  if (choosing) return `${name}: click the card ${side === 'hero' ? 'to use' : 'it uses'}.`;
  if (kept === null) return `${name}: choosing a card.`;
  return `${name}: you chose the card ${side === 'hero' ? 'to use' : 'it uses'}.`;
}

const tone = (m: Modifier) => (m === 'x2' ? 'crit' : m === 'miss' ? 'miss' : m.startsWith('+') ? 'plus' : m.startsWith('-') ? 'minus' : 'zero');

/** A modifier card that flips face up. */
function ModCard({ mod, delay, look, onClick }: { mod: Modifier; delay: number; look: 'choice' | 'kept' | 'dropped'; onClick?: () => void }) {
  const style = { '--delay': `${delay}s` } as CSSProperties;
  const inner = (
    <>
      <span className="back" />
      <span className="face">
        <b>{modLabel(mod)}</b>
        {mod === 'miss' && <small>Miss</small>}
        {mod === 'x2' && <small>Double</small>}
      </span>
    </>
  );
  const className = `mod-card ${tone(mod)} ${look}`;
  return onClick
    ? <button className={className} style={style} onClick={onClick} aria-label={`Use ${modLabel(mod)}`}>{inner}</button>
    : <div className={className} style={style} aria-label={`Modifier ${modLabel(mod)}`}>{inner}</div>;
}

function Deck({ name, deck, shuffled }: { name: string; deck: ModifierDeck; shuffled: number }) {
  return (
    <div className="deck">
      <span key={shuffled} className={`pile ${shuffled ? 'shuffled' : ''} ${deck.reshuffle ? 'due' : ''}`} title={`${deck.draw.length} cards left to draw`}><b>{deck.draw.length}</b></span>
      <div>
        <strong>{name}</strong>
        <span>{deck.discard.length} discarded</span>
      </div>
    </div>
  );
}
