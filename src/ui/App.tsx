import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, type Highlight } from '../board/Board';
import { heroReach, heroTargets } from '../engine/board';
import { CARDS, ENEMIES, FLOOR, HERO, RULES } from '../engine/data';
import { apply, attackHalf, canExtract, canRest, keptXp, moveHalf, newRun } from '../engine/game';
import { key, same, type Hex } from '../engine/hex';
import type { Action, AttackHalf, Card, GameState, MoveHalf } from '../engine/types';

/** Which half of the played card the player is aiming. */
type Mode = { half: 'attack' | 'move'; basic: boolean } | null;

const randomSeed = () => Date.now() % 2 ** 31;
/** Adding ?seed=123 to the address replays a particular run. */
const startSeed = () => Number(new URLSearchParams(location.search).get('seed')) || randomSeed();

export function App() {
  const [state, setState] = useState<GameState>(() => newRun(startSeed()));
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [restPick, setRestPick] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: Board | null = null;
    let gone = false;
    void Board.create(host.current!).then((b) => {
      if (gone) return b.destroy();
      current = b;
      b.show(state);
      setBoard(b);
    });
    return () => { gone = true; current?.destroy(); };
  }, []);

  async function act(action: Action) {
    if (busy || !board) return;
    const next = apply(state, action);
    setBusy(true);
    setRestPick(false);
    board.highlight(new Map());
    await board.play(next.events, next);
    setState(next);
    // Keep aiming a half-spent move so it can be continued.
    setMode(next.phase === 'act' && next.moving ? { half: 'move', basic: false } : null);
    setBusy(false);
  }

  function restart() {
    const s = newRun(randomSeed());
    setState(s);
    setMode(null);
    board?.show(s);
  }

  const aiming = state.phase === 'act' ? mode : null;

  const marks = useMemo(() => {
    const m = new Map<string, Highlight>();
    if (!aiming || busy) return m;
    if (aiming.half === 'attack') {
      for (const e of heroTargets(state, attackHalf(state, aiming.basic).range)) m.set(key(e.at), 'attack');
    } else {
      const half = moveHalf(state, aiming.basic);
      const { left, jump } = state.moving ?? { left: half.amount, jump: !!half.jump };
      for (const [k, r] of heroReach(state, left, jump)) m.set(k, r.trap ? 'trap' : 'move');
    }
    return m;
  }, [state, aiming, busy]);

  useEffect(() => { board?.highlight(marks); }, [board, marks]);

  if (board) {
    board.onHex = (h: Hex) => {
      if (!aiming || !marks.has(key(h))) return;
      if (aiming.half === 'move') void act({ type: 'move', basic: aiming.basic, to: h });
      else {
        const target = state.enemies.find((e) => same(e.at, h));
        if (target) void act({ type: 'attack', basic: aiming.basic, target: target.id });
      }
    };
    if (import.meta.env.DEV) Object.assign(window, { game: { state, board, marks, busy } });
  }

  const aimedHalf = aiming && !state.moving ? (aiming.half === 'attack' ? attackHalf(state, aiming.basic) : moveHalf(state, aiming.basic)) : null;
  const hasEffect = !!(aimedHalf?.heal || aimedHalf?.shield);
  const won = state.phase === 'extracted';

  return (
    <div className="game">
      <header>
        <h1>{FLOOR.name}</h1>
        <Stat label="Round" value={state.round} />
        <Stat label="Health" value={`${state.hero.hp}/${state.hero.maxHp}`} />
        {state.heroShield > 0 && <Stat label="Shield" value={state.heroShield} />}
        <Stat label="Coins" value={state.coins} />
        <Stat label="XP" value={state.xp} />
      </header>

      <div className="board" ref={host} />

      <aside>
        <Enemies state={state} />
        <Log lines={state.log} />
      </aside>

      <footer>
        {state.phase === 'choose' && (
          <>
            <div className="bar">
              <p>{restPick ? 'Long rest: choose a discarded card to lose.' : state.hand.length ? 'Choose a card to play.' : 'Your hand is empty. Rest to recover your discarded cards.'}</p>
              {restPick
                ? <button onClick={() => setRestPick(false)}>Cancel</button>
                : canRest(state) && (
                  <>
                    <button disabled={busy} title="Recover your discarded cards, but lose one at random. Does not use your turn." onClick={() => act({ type: 'shortRest' })}>Short rest</button>
                    <button disabled={busy} title={`Enemies act, then you heal ${HERO.longRestHeal}, recover your discarded cards, and lose one you choose.`} onClick={() => setRestPick(true)}>Long rest</button>
                  </>
                )}
            </div>
            <div className="hand">
              {(restPick ? state.discard : state.hand).map((id) => (
                <button key={id} className="card" disabled={busy} onClick={() => act(restPick ? { type: 'longRest', lose: id } : { type: 'playCard', card: id })}>
                  <CardFace card={CARDS[id]} />
                </button>
              ))}
            </div>
          </>
        )}

        {state.phase === 'act' && state.active && (
          <>
            <div className="bar">
              <p>{hint(state, aiming, marks.size)}</p>
              {hasEffect && (
                <button disabled={busy} onClick={() => act(aiming!.half === 'attack' ? { type: 'attack', basic: false, target: null } : { type: 'move', basic: false, to: state.hero.at })}>
                  {aiming!.half === 'attack' ? `Gain Shield ${aimedHalf!.shield} without attacking` : `Heal ${aimedHalf!.heal} without moving`}
                </button>
              )}
              {canExtract(state) && <button className="exit" disabled={busy} onClick={() => act({ type: 'extract' })}>Extract</button>}
              <button disabled={busy} onClick={() => act({ type: 'endTurn' })}>End turn</button>
            </div>
            <div className="hand">
              <div className="card played">
                <CardFace
                  card={CARDS[state.active]}
                  attack={{ on: aiming?.half === 'attack' && !aiming.basic, disabled: busy || state.usedAttack, pick: () => setMode({ half: 'attack', basic: false }) }}
                  move={{ on: aiming?.half === 'move' && !aiming.basic, disabled: busy || (state.usedMove && !state.moving), pick: () => setMode({ half: 'move', basic: false }) }}
                />
              </div>
              <div className="basics">
                <button className={aiming?.half === 'attack' && aiming.basic ? 'on' : ''} disabled={busy || state.usedAttack} onClick={() => setMode({ half: 'attack', basic: true })}>Basic Attack {HERO.basicAttack}</button>
                <button className={aiming?.half === 'move' && aiming.basic ? 'on' : ''} disabled={busy || state.usedMove} onClick={() => setMode({ half: 'move', basic: true })}>Basic Move {HERO.basicMove}</button>
              </div>
            </div>
          </>
        )}
        <p className="piles">
          <span>Hand: {state.hand.length}</span>
          <span>Discarded: {names(state.discard)}</span>
          <span>Lost: {names(state.lost)}</span>
        </p>
      </footer>

      {(won || state.phase === 'failed') && (
        <div className="overlay">
          <div className="result" role="dialog" aria-label="Run over">
            <h2>{won ? 'You made it out' : 'You did not make it out'}</h2>
            <p>{won ? 'You keep everything you found.' : `${state.failReason} Everything you carried is lost.`}</p>
            <dl>
              <dt>Coins kept</dt><dd>{won ? state.coins : `0 of ${state.coins}`}</dd>
              <dt>Experience kept</dt><dd>{won ? state.xp : `${keptXp(state)} of ${state.xp}`}</dd>
              <dt>Rounds</dt><dd>{state.round}</dd>
            </dl>
            <button className="exit" autoFocus onClick={restart}>Start a new run</button>
          </div>
        </div>
      )}
    </div>
  );
}

const names = (ids: string[]) => (ids.length ? ids.map((id) => CARDS[id].name).join(', ') : 'none');

function hint(s: GameState, mode: Mode, options: number): string {
  if (s.moving && mode?.half === 'move') return `${s.moving.left} movement left. Click a blue hex to keep moving.`;
  if (mode?.half === 'attack') return options ? 'Click an enemy to attack.' : 'No enemy in reach.';
  if (mode?.half === 'move') return options ? 'Click a highlighted hex to move there.' : 'There is nowhere to move.';
  if (s.usedAttack && s.usedMove) return 'Both halves are used.';
  if (s.usedAttack) return 'Choose a move, or end your turn.';
  if (s.usedMove) return 'Choose an attack, or end your turn.';
  return 'Use the attack and the move, in either order.';
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong></div>;
}

interface Half { on: boolean; disabled: boolean; pick: () => void }

function CardFace({ card, attack, move }: { card: Card; attack?: Half; move?: Half }) {
  const half = (cls: string, [main, ...rest]: string[], lost: boolean | undefined, h?: Half) => {
    const body = <><strong>{main}</strong>{rest.map((l) => <span key={l}>{l}</span>)}{lost && <em>Lost when used</em>}</>;
    return h
      ? <button className={`half ${cls} ${h.on ? 'on' : ''}`} disabled={h.disabled} onClick={h.pick}>{body}</button>
      : <span className={`half ${cls}`}>{body}</span>;
  };
  return (
    <>
      {half('attack', describeAttack(card.attack), card.attack.lost, attack)}
      <span className="title"><span>{card.name}</span><b title="Initiative: lower acts first">{card.initiative}</b></span>
      {half('move', describeMove(card.move), card.move.lost, move)}
    </>
  );
}

const extras = (h: AttackHalf | MoveHalf) => [...(h.shield ? [`Shield ${h.shield}`] : []), ...(h.heal ? [`Heal ${h.heal}`] : [])];
const describeAttack = (h: AttackHalf) => [`Attack ${h.amount}`, ...(h.range > 1 ? [`Range ${h.range}`] : []), ...(h.all ? ['All adjacent enemies'] : []), ...extras(h)];
const describeMove = (h: MoveHalf) => [`Move ${h.amount}`, ...(h.jump ? ['Jump'] : []), ...extras(h)];

function Enemies({ state }: { state: GameState }) {
  const types = Object.values(ENEMIES).filter((t) => state.enemies.some((e) => e.type === t.id));
  return (
    <section>
      <h2>Enemies</h2>
      {!types.length && <p>None in sight.</p>}
      {types.map((t) => {
        const drawn = state.enemyActions[t.id];
        const a = drawn === undefined ? null : t.actions[drawn];
        return (
          <div className="enemy" key={t.id}>
            <h3>{t.name} <span>× {state.enemies.filter((e) => e.type === t.id).length}</span></h3>
            <p>Health {t.hp}, Move {t.move}, Attack {t.attack}{t.range > 1 ? `, Range ${t.range}` : ''}</p>
            {a && (
              <p className="drawn">
                <b title="Initiative: lower acts first">{a.initiative}</b> {a.name}: Move {Math.max(0, t.move + a.move)}, {a.attack === null ? 'no attack' : `Attack ${t.attack + a.attack}`}
              </p>
            )}
          </div>
        );
      })}
      {state.enemies.length > 0 && state.phase === 'choose' && <p className="note">Enemies reveal their action after you play a card.</p>}
      <p className="note">Traps deal {RULES.trapDamage}. Rubble costs {RULES.difficultCost} movement.</p>
    </section>
  );
}

function Log({ lines }: { lines: string[] }) {
  return (
    <section className="log">
      <h2>Log</h2>
      <ol>{[...lines].reverse().map((l, i) => <li key={lines.length - i}>{l}</li>)}</ol>
    </section>
  );
}
