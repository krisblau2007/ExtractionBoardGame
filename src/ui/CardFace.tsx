import { boosted } from '../engine/hero';
import { itemBonus } from '../engine/items';
import type { AttackHalf, Card, GameState, MoveHalf } from '../engine/types';

interface Half { on: boolean; disabled: boolean; pick: () => void }

/** `state` supplies the bonuses from items, so cards show what they will really do. */
/** `onHover` hears which half the pointer is over, or null when it leaves. */
export function CardFace({ card, state, attack, move, onHover }: { card: Card; state: GameState; attack?: Half; move?: Half; onHover?: (half: 'attack' | 'move' | null) => void }) {
  const half = (cls: string, [main, ...rest]: string[], lost: boolean | undefined, h?: Half) => {
    const body = <><strong>{main}</strong>{rest.map((l) => <span key={l} title={HELP[l.split(' ')[0]]}>{l}</span>)}{lost && <em>Lost when used</em>}</>;
    const hover = onHover && { onMouseEnter: () => onHover(cls as 'attack' | 'move'), onMouseLeave: () => onHover(null) };
    return h
      ? <button className={`half ${cls} ${h.on ? 'on' : ''}`} disabled={h.disabled} onClick={h.pick} {...hover}>{body}</button>
      : <span className={`half ${cls}`} {...hover}>{body}</span>;
  };
  return (
    <>
      {card.attack
        ? half('attack', describeAttack(boosted(card.attack, itemBonus(state, 'attack'))), card.attack.lost, attack)
        : <span className="half unlimited"><strong>∞ Free</strong><span>Never used up</span></span>}
      <span className="title"><span>{card.name}</span><b title="Initiative: lower acts first">{card.initiative}</b></span>
      {half('move', describeMove(boosted(card.move, itemBonus(state, 'move'))), card.move.lost, move)}
    </>
  );
}

/** Explanations shown when hovering over an effect on a card. */
const HELP: Record<string, string> = {
  Shield: 'Attacks on you deal this much less until the end of your next turn.',
  Exposed: 'Attacks that hit you deal this much more until the end of your next turn.',
};

const extras = (h: AttackHalf | MoveHalf) => [...(h.shield ? [`Shield ${h.shield}`] : []), ...(h.exposed ? [`Exposed ${h.exposed}`] : []), ...(h.heal ? [`Heal ${h.heal}`] : [])];
const describeAttack = (h: AttackHalf) => [`Attack ${h.amount}`, ...(h.range > 1 ? [`Range ${h.range}`] : []), ...(h.all ? [h.range > 1 ? 'All enemies in range' : 'All adjacent enemies'] : []), ...extras(h)];
const describeMove = (h: MoveHalf) => [`Move ${h.amount}`, ...(h.jump ? ['Jump'] : []), ...extras(h)];
