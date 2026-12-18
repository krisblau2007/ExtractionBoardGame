import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Tabletop, type Highlight } from '../tabletop/Tabletop';
import { heroReach, heroTargets, hexesInRange } from '../engine/board';
import { CARDS, ENEMIES, FLOORS, FREE_MOVE, HERO } from '../engine/data';
import { canNegate, modified, modLabel, negates } from '../engine/combat';
import { effectTotal } from '../engine/effects';
import { enemyThreat, type Threat } from '../engine/enemies';
import { apply, canDescend, canExtract, keptXp, newRun, turnOrder, undoKind } from '../engine/game';
import { attackHalf, boosted, heroEdge, moveHalf } from '../engine/hero';
import { coins, openable } from '../engine/inventory';
import { itemBonus } from '../engine/items';
import { canRest, longRestHeal, redrawCost, whyNotRedraw } from '../engine/rests';
import { canUse, rewardLeftBehind } from '../engine/rewards';
import { key, same, type Hex } from '../engine/hex';
import { packForRun, returnFromRun, type Profile, type RunOutcome } from '../engine/stash';
import type { Action, AttackHalf, Edge, GameEvent, GameState, ModifierDeck, ObjectKind, PrepObject, Turn, Unit } from '../engine/types';
import { CardFace } from './CardFace';
import { ItemBar } from './Items';
import { InventoryWindow } from './Loot';
import { ModifierPanel, type Shown } from './Modifiers';
import { ConfirmCard, ConfirmLeave, ConfirmRest, OBJECTS, PrepDialog, SettingsDialog, useSettings } from './Prep';
import { loadProfile, saveProfile, StashScreen } from './Stash';

/** Which half of the played card the player is aiming. */
type Mode = { half: 'attack' | 'move'; basic: boolean } | null;
/** A point the Undo button can go back to: the game, what was being aimed, and the targets chosen. */
type Step = { state: GameState; mode: Mode; targets: string[] | null };

const randomSeed = () => Date.now() % 2 ** 31;
/** Adding ?seed=123 to the address replays a particular run. */
const startSeed = () => Number(new URLSearchParams(location.search).get('seed')) || randomSeed();

/** The stash between runs, and the dungeon during one. The stash cannot be reached during a run. */
export function App() {
  const [run, setRun] = useState<{ kit: Profile; seed: number } | null>(null);
  const [notice, setNotice] = useState<string>();
  if (!run) return <StashScreen notice={notice} onEnter={(p) => { setNotice(undefined); setRun({ kit: packForRun(p), seed: startSeed() }); }} />;
  return <Run kit={run.kit} seed={run.seed} onLeave={(n) => { setNotice(n); setRun(null); }} />;
}

/** What the stash screen says on return. */
function returnNotice(won: boolean, o: RunOutcome): string {
  if (won) return 'You made it out. Everything you carried is still in your backpack, pockets and equipment.';
  const parts = [`You did not make it out. Lost: ${o.lost.length ? o.lost.join(', ') : 'nothing'}.`];
  if (o.stashed.length) parts.push(`Your starting deckbox was full, so these sleeved cards went to the stash: ${o.stashed.join(', ')}.`);
  return parts.join(' ');
}

function Run({ kit, seed, onLeave }: { kit: Profile; seed: number; onLeave: (notice: string) => void }) {
  const [state, setState] = useState<GameState>(() => newRun(seed, kit));
  const [mode, setMode] = useState<Mode>(null);
  /** Enemies chosen for the aimed attack, waiting for the player to confirm it. */
  const [targets, setTargets] = useState<string[] | null>(null);
  /** The attack range of the card half under the pointer, to show on the board. */
  const [hoverRange, setHoverRange] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  /** Cards selected to negate an attack. */
  const [picks, setPicks] = useState<string[]>([]);
  const [tabletop, setTabletop] = useState<Tabletop | null>(null);
  const [hovered, setHovered] = useState<Hex | null>(null);
  /** Turn order while an action is animating, when `state` is still the one before it. */
  const [live, setLive] = useState<{ order: Turn[]; current: string | null } | null>(null);
  /** The hex of the prep room object whose window is open. */
  const [using, setUsing] = useState<string | null>(null);
  /** The card waiting for the player to confirm playing it. */
  const [confirming, setConfirming] = useState<string | null>(null);
  /** The rest waiting for the player to confirm it. */
  const [resting, setResting] = useState<'short' | 'long' | null>(null);
  /** The move waiting for the player to confirm leaving the prep room without its reward. */
  const [leaving, setLeaving] = useState<{ basic: boolean; to: Hex; reward: ObjectKind } | null>(null);
  const [settings, setSettings] = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** The inventory window: null when closed, '' with no container, or the open container's id. */
  const [looking, setLooking] = useState<string | null>(null);
  /** Why the last action was refused. */
  const [problem, setProblem] = useState('');
  /** The latest modifier draw, kept on show until the next one. */
  const [shown, setShown] = useState<Shown | null>(null);
  /** The modifier decks while an action is animating, as they are after each draw. */
  const [liveDecks, setLiveDecks] = useState<{ hero?: ModifierDeck; enemy?: ModifierDeck }>({});
  const [shuffles, setShuffles] = useState({ hero: 0, enemy: 0 });
  /** Undo steps this turn, oldest first. Cleared by anything that cannot be undone. */
  const [history, setHistory] = useState<Step[]>([]);
  const host = useRef<HTMLDivElement>(null);
  const won = state.phase === 'extracted';
  const over = won || state.phase === 'failed';

  /** The run's result is written to the stash as soon as it ends, so closing the browser cannot undo it. */
  const outcome = useMemo(() => (over ? returnFromRun(loadProfile(), state.inv, won) : null), [over]);
  useEffect(() => { if (outcome) saveProfile(outcome.profile); }, [outcome]);

  useEffect(() => {
    let current: Tabletop | null = null;
    let gone = false;
    void Tabletop.create(host.current!).then((b) => {
      if (gone) return b.destroy();
      current = b;
      b.show(state);
      setTabletop(b);
    });
    return () => { gone = true; current?.destroy(); setTabletop(null); };
  }, []);

  async function act(action: Action): Promise<GameState | undefined> {
    if (busy || !tabletop) return;
    let next: GameState;
    try {
      next = apply(state, action);
    } catch (e) {
      setProblem((e as Error).message);
      return;
    }
    setProblem('');
    setBusy(true);
    tabletop.highlight(new Map());
    await tabletop.play(next.events, next, (e) => {
      if (e.t === 'order') setLive({ order: e.order, current: null });
      if (e.t === 'turn') setLive((l) => ({ order: l?.order ?? turnOrder(state), current: e.who }));
      showModifiers(e);
    });
    const kind = undoKind(state, action, next);
    if (kind === 'step') setHistory((h) => [...h, { state, mode, targets }]);
    if (kind === 'lock') setHistory([]);
    setState(next);
    setTargets(null);
    setHoverRange(null);
    setLive(null);
    setLiveDecks({});
    setPicks([]);
    // The camera moves when the map changes, which would leave a tooltip behind.
    if (next.floor !== state.floor || next.events.some((e) => e.t === 'reveal')) setHovered(null);
    // Keep aiming a half-spent move so it can be continued. A free move has nothing else to aim.
    setMode(next.phase === 'act' && (next.moving || (next.active === FREE_MOVE && !next.usedMove)) ? { half: 'move', basic: false } : null);
    setBusy(false);
    return next;
  }

  /**
   * Aiming and choosing targets change nothing in the game, so they share one undo step: undoing goes back to before
   * the first of them since the game last changed, however often the player switched in between.
   */
  function aimStep() {
    setHistory((h) => (h.at(-1)?.state === state ? h : [...h, { state, mode, targets }]));
  }

  /** Aims a half of the played card. Changing what is aimed can be undone. */
  function aim(m: Mode) {
    if (m?.half === mode?.half && m?.basic === mode?.basic) return;
    aimStep();
    setMode(m);
    setTargets(null);
  }

  /**
   * Clicking an enemy while aiming an attack chooses it, and clicking it again attacks. An attack on all enemies in
   * range chooses them all. With the setting off, the first click attacks.
   */
  function chooseTarget(id: string) {
    if (!aiming || aiming.half !== 'attack') return;
    if (!settings.confirmAttack || targets?.includes(id)) return void act({ type: 'attack', basic: aiming.basic, target: id });
    const half = attackHalf(state, aiming.basic);
    aimStep();
    setTargets(half.all ? heroTargets(state, half.range).map((e) => e.id) : [id]);
  }

  /** Goes back one step. Gear moved since then goes back with it. */
  function undo() {
    const step = history.at(-1);
    if (!step || busy || !tabletop) return;
    setHistory(history.slice(0, -1));
    tabletop.show(step.state);
    setState(step.state);
    setMode(step.mode);
    setTargets(step.targets);
    setProblem('');
    setHovered(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  /** Shows modifier draws and shuffles as they are animated. Names come from `state`, where the target is still alive. */
  function showModifiers(e: GameEvent) {
    if (e.t === 'shuffle') {
      setLiveDecks((d) => ({ ...d, [e.side]: e.deck }));
      setShuffles((n) => ({ ...n, [e.side]: n[e.side] + 1 }));
    }
    if (e.t !== 'draw') return;
    setLiveDecks((d) => ({ ...d, [e.draw.side]: e.deck }));
    const names: [string, string] = [unitName(state, e.draw.attacker), unitName(state, e.draw.target)];
    // Choosing a card with advantage settles the draw already on show, so its cards do not flip again.
    setShown((p) => ({ draw: e.draw, names, n: p && p.draw.kept === null && e.draw.kept !== null ? p.n : (p?.n ?? 0) + 1 }));
  }

  function choose(id: string) {
    if (state.prep && id !== FREE_MOVE && settings.confirmPrep) setConfirming(id);
    else void act({ type: 'playCard', card: id });
  }

  /** A chest opens into the loot window; other objects have their own windows. */
  async function use(k: string) {
    if (busy) return;
    const object = state.objects[k];
    // Prep room objects cannot be undone past, even just looking, so nothing bought can be taken back.
    setHistory([]);
    if (object.kind !== 'rewardChest') {
      if (!object.seen) await act({ type: 'lookAt', at: k });
      return setUsing(k);
    }
    const next = object.used ? state : await act({ type: 'openChest' });
    const id = next?.objects[k]?.container;
    if (id) setLooking(id);
  }

  /** Opens a container's window, first ending a move that is partly spent. */
  async function openLoot(id: string) {
    if (state.moving && !(await act({ type: 'openLoot', container: id }))) return;
    // Seeing what is inside cannot be undone.
    setHistory([]);
    setLooking(id);
  }

  const aiming = state.phase === 'act' ? mode : null;

  const marks = useMemo(() => {
    const m = new Map<string, Highlight>();
    if (!aiming || busy) return m;
    if (aiming.half === 'attack') {
      for (const e of heroTargets(state, attackHalf(state, aiming.basic).range)) m.set(key(e.at), targets?.includes(e.id) ? 'target' : 'attack');
    } else {
      const half = moveHalf(state, aiming.basic);
      const { left, jump } = state.moving ?? { left: half.amount, jump: !!half.jump };
      for (const [k, r] of heroReach(state, left, jump)) m.set(k, r.trap ? 'trap' : 'move');
    }
    return m;
  }, [state, aiming, busy, targets]);

  /** Targets the aimed attack would hit with advantage or disadvantage, by unit id. */
  const edges = useMemo(() => {
    const m = new Map<string, Edge>();
    if (aiming?.half !== 'attack' || busy) return m;
    const half = attackHalf(state, aiming.basic);
    for (const e of heroTargets(state, half.range)) {
      const edge = heroEdge(state, half, e);
      if (edge) m.set(e.id, edge);
    }
    return m;
  }, [state, aiming, busy]);

  useEffect(() => { tabletop?.markEdges(edges); }, [tabletop, edges]);

  /** Shading under the clickable highlights: the reach of the attack aimed or hovered, and of a hovered enemy. */
  const underlay = useMemo(() => {
    const out: [string, Highlight][] = [];
    if (busy) return out;
    const range = hoverRange ?? (aiming?.half === 'attack' ? attackHalf(state, aiming.basic).range : null);
    if (range && range > 1) for (const k of hexesInRange(state, state.hero.at, range)) out.push([k, 'range']);
    const foe = hovered && state.enemies.find((e) => same(e.at, hovered));
    if (foe) {
      const t = enemyThreat(state, foe);
      for (const k of t.far) out.push([k, 'threatFar']);
      for (const k of t.near) out.push([k, 'threat']);
      for (const k of t.reach) if (k !== key(foe.at)) out.push([k, 'reach']);
    }
    return out;
  }, [state, aiming, busy, hoverRange, hovered]);

  /** The range of a card's attack as it would be played now, with item bonuses. */
  const cardRange = (id: string) => {
    const a = CARDS[id].attack;
    return a ? boosted(a, itemBonus(state, 'attack')).range : null;
  };

  const usable = useMemo(() => (busy ? [] : Object.keys(state.objects).filter((k) => canUse(state, k))), [state, busy]);

  useEffect(() => {
    tabletop?.highlight([...underlay, ...marks, ...usable.map((k) => [k, 'use'] as const)]);
  }, [tabletop, marks, usable, underlay]);

  if (tabletop) {
    tabletop.onHover = setHovered;
    tabletop.onHex = (h: Hex) => {
      if (usable.includes(key(h))) return void use(key(h));
      if (!aiming || !marks.has(key(h))) return;
      if (aiming.half === 'move') {
        const reward = rewardLeftBehind(state, aiming.basic, h);
        if (reward) setLeaving({ basic: aiming.basic, to: h, reward });
        else void act({ type: 'move', basic: aiming.basic, to: h });
      }
      else {
        const target = state.enemies.find((e) => same(e.at, h));
        if (target) chooseTarget(target.id);
      }
    };
    // For testing in the browser: `load` replaces the game state, to set up a scene.
    if (import.meta.env.DEV) Object.assign(window, { game: { state, tabletop, marks, usable, busy, act, load: (next: GameState) => { tabletop.show(next); setState(next); setHistory([]); setMode(null); setTargets(null); } } });
  }

  const aimedHalf = aiming && !state.moving ? (aiming.half === 'attack' ? attackHalf(state, aiming.basic) : moveHalf(state, aiming.basic)) : null;
  const hasEffect = !!(aimedHalf?.heal || aimedHalf?.shield);
  const { order, current } = live ?? { order: turnOrder(state), current: state.acting };
  const tipUnit = !busy && hovered && [state.hero, ...state.enemies].find((u) => same(u.at, hovered));
  const tipObject = !busy && hovered && state.objects[key(hovered)];
  const tipSack = !busy && !tipUnit && hovered && Object.values(state.containers).find((c) => c.kind !== 'rewardChest' && c.at === key(hovered));
  const sacks = busy ? [] : openable(state).filter((c) => c.kind !== 'rewardChest');
  const undoButton = history.length > 0 && (
    <button disabled={busy} title="Take back your last move or choice (Ctrl+Z). Modifier draws, doors, loot, prep room objects and the end of your turn cannot be undone." onClick={undo}>Undo</button>
  );
  const openButtons = sacks.map((c) => (
    <button key={c.id} className="use" onClick={() => openLoot(c.id)}>Open {c.name}{state.moving ? ' and end movement' : ''}</button>
  ));

  return (
    <div className="game">
      <header>
        <h1>Floor {state.floor + 1}: {FLOORS[state.floor].name}</h1>
        <Stat label="Round" value={state.round} />
        <Stat label="Health" value={`${state.hero.hp}/${state.hero.maxHp}`} />
        <Stat label="Coins" value={coins(state)} />
        <Stat label="XP" value={state.xp} />
        <button onClick={() => setLooking('')}>Inventory</button>
        <button onClick={() => setSettingsOpen(true)}>Settings</button>
      </header>

      <div className="board" ref={host} />

      <aside>
        <TurnOrder order={order} current={current} round={state.round} />
        <Log lines={state.log} />
        <ModifierPanel
          shown={shown}
          hero={liveDecks.hero ?? state.heroMods}
          enemy={liveDecks.enemy ?? state.enemyMods}
          shuffles={shuffles}
          onPick={state.phase === 'pick' && !busy ? (index) => act({ type: 'pickModifier', index }) : undefined}
        />
      </aside>

      <footer>
        {state.phase === 'choose' && (
          <>
            <div className="bar">
              <p>{state.prep ? 'Prep room: move freely and use what you find. Once you step on the door, you cannot come back.' : state.hand.length ? 'Choose a card to play.' : 'Your hand is empty. Rest to recover your discarded cards.'}</p>
              {usable.map((k) => <button key={k} className="use" disabled={busy} onClick={() => use(k)}>{useLabel(state.objects[k])}</button>)}
              {openButtons}
              {undoButton}
              {canRest(state) && (
                  <>
                    <button disabled={busy} title="Recover your discarded cards, but lose one drawn at random. You see it first, and can pay health to redraw. Does not use your turn." onClick={() => setResting('short')}>Short rest</button>
                    <button disabled={busy} title={`Takes your turn at initiative ${HERO.longRestInitiative}. Enemies act first. Then you are cleansed of debuffs, heal ${longRestHeal(state)}, choose a discarded card to lose, and recover the rest.`} onClick={() => setResting('long')}>Long rest</button>
                  </>
                )}
            </div>
            <div className="hand">
              {state.prep && (
                <button className="card free" disabled={busy} onClick={() => choose(FREE_MOVE)}>
                  <CardFace card={CARDS[FREE_MOVE]} state={state} />
                </button>
              )}
              {state.hand.map((id) => (
                <button key={id} className="card" disabled={busy} onClick={() => choose(id)}>
                  <CardFace card={CARDS[id]} state={state} onHover={(h) => setHoverRange(h === 'attack' ? cardRange(id) : null)} />
                </button>
              ))}
              <ItemBar state={state} busy={busy} act={act} aiming={null} />
            </div>
          </>
        )}

        {state.phase === 'shortRest' && state.shortRest && (
          <>
            <div className="bar">
              <p>
                Short rest: <strong>{CARDS[state.shortRest.card].name}</strong> is drawn to be lost. The other discarded cards return to your hand.
                {state.shortRest.redraws > 0 && ` Redraws so far: ${state.shortRest.redraws}.`}
              </p>
              <button className="danger" disabled={busy || !!whyNotRedraw(state)} title={whyNotRedraw(state) ?? `Draw a different card instead. Each redraw costs 1 more health than the last.`} onClick={() => act({ type: 'shortRestRedraw' })}>Redraw (−{redrawCost(state)} health)</button>
              <button className="exit" disabled={busy} onClick={() => act({ type: 'shortRestConfirm' })}>Lose this card</button>
            </div>
            <div className="hand">
              <div className="card picked"><CardFace card={CARDS[state.shortRest.card]} state={state} /></div>
            </div>
          </>
        )}

        {state.phase === 'rest' && (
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
        )}

        {state.phase === 'defend' && state.incoming && (
          <>
            <div className="bar">
              <p>
                <strong className="danger">{ENEMIES[state.enemies.find((e) => e.id === state.incoming!.from)!.type].name} hits you for {state.incoming.damage}{state.incoming.damage >= state.hero.hp ? ', which will kill you' : ''}.</strong>{' '}
                {state.incoming.damage > 0 && canNegate(state) && 'Lose 1 card from your hand or 2 discarded cards to negate it.'}
              </p>
              {state.incoming.damage > 0 && canNegate(state) && <button disabled={busy || !negates(state, picks)} onClick={() => act({ type: 'defend', lose: picks })}>Lose {picks.length > 1 ? 'cards' : 'card'} and negate</button>}
              <button className="danger" disabled={busy} onClick={() => act({ type: 'defend', lose: [] })}>{state.incoming.damage > 0 ? `Take ${state.incoming.damage} damage` : 'Continue'}</button>
            </div>
            <div className="hand">
              {[
                { name: 'Hand: lose 1', ids: state.hand, pick: (id: string) => (picks.includes(id) ? [] : [id]) },
                {
                  name: 'Discarded: lose 2',
                  ids: state.discard.length >= 2 ? state.discard : [],
                  pick: (id: string) => {
                    const kept = picks.filter((c) => state.discard.includes(c));
                    return kept.includes(id) ? kept.filter((c) => c !== id) : [...kept.slice(-1), id];
                  },
                },
              ].filter((g) => g.ids.length).map((g) => (
                <div className="group" role="group" aria-label={g.name} key={g.name}>
                  <h3>{g.name}</h3>
                  {g.ids.map((id) => (
                    <button key={id} className={`card ${picks.includes(id) ? 'picked' : ''}`} aria-pressed={picks.includes(id)} disabled={busy} onClick={() => setPicks(g.pick(id))}>
                      <CardFace card={CARDS[id]} state={state} />
                    </button>
                  ))}
                </div>
              ))}
              <ItemBar state={state} busy={busy} act={act} aiming={null} />
            </div>
          </>
        )}

        {state.phase === 'act' && state.active && (
          <>
            <div className="bar">
              <p>{targets ? 'Click the enemy again or Confirm attack. Click another enemy to change targets.' : hint(state, aiming, marks.size)}{edgeHint(edges)}</p>
              {targets && aiming?.half === 'attack' && (
                <>
                  <ul className="proposed" aria-label="Proposed attacks">
                    {targets.map((id) => <li key={id}>{proposal(state, attackHalf(state, aiming.basic), id)}</li>)}
                  </ul>
                  <button className="danger" disabled={busy} onClick={() => act({ type: 'attack', basic: aiming.basic, target: targets[0] })}>Confirm attack</button>
                </>
              )}
              {usable.map((k) => <button key={k} className="use" disabled={busy} onClick={() => use(k)}>{useLabel(state.objects[k])}</button>)}
              {openButtons}
              {hasEffect && (
                <button disabled={busy} onClick={() => act(aiming!.half === 'attack' ? { type: 'attack', basic: false, target: null } : { type: 'move', basic: false, to: state.hero.at })}>
                  {aimedHalf!.shield ? `Gain Shield ${aimedHalf!.shield}` : `Heal ${aimedHalf!.heal}`} without {aiming!.half === 'attack' ? 'attacking' : 'moving'}
                </button>
              )}
              {state.moving && <button disabled={busy} title="Give up the rest of this move. You can still attack if you have not yet." onClick={() => act({ type: 'stopMoving' })}>End movement early</button>}
              {canDescend(state) && <button className="exit" disabled={busy} onClick={() => act({ type: 'descend' })}>Go down to floor {state.floor + 2}</button>}
              {canExtract(state) && <button className="exit" disabled={busy} onClick={() => act({ type: 'extract' })}>Extract</button>}
              {undoButton}
              <button disabled={busy} onClick={() => act({ type: 'endTurn' })}>End turn</button>
            </div>
            <div className="hand">
              <div className={`card played ${state.active === FREE_MOVE ? 'free' : ''}`}>
                <CardFace
                  card={CARDS[state.active]}
                  state={state}
                  attack={{ on: aiming?.half === 'attack' && !aiming.basic, disabled: busy || state.usedAttack, pick: () => aim({ half: 'attack', basic: false }) }}
                  move={{ on: aiming?.half === 'move' && !aiming.basic, disabled: busy || (state.usedMove && !state.moving), pick: () => aim({ half: 'move', basic: false }) }}
                  onHover={(h) => setHoverRange(h === 'attack' && !state.usedAttack ? attackHalf(state, false).range : null)}
                />
              </div>
              {state.active !== FREE_MOVE && <div className="basics">
                <button className={aiming?.half === 'attack' && aiming.basic ? 'on' : ''} disabled={busy || state.usedAttack} onClick={() => aim({ half: 'attack', basic: true })}>Basic Attack {attackHalf(state, true).amount}</button>
                <button className={aiming?.half === 'move' && aiming.basic ? 'on' : ''} disabled={busy || state.usedMove} onClick={() => aim({ half: 'move', basic: true })}>Basic Move {moveHalf(state, true).amount}</button>
              </div>}
              <ItemBar state={state} busy={busy} act={act} aiming={aiming?.half ?? null} />
            </div>
          </>
        )}
        {state.phase === 'pick' && state.picking && (
          <div className="bar">
            <p>{state.picking.draw.side === 'hero'
              ? <><strong>Advantage:</strong> choose which modifier to use against {unitName(state, state.picking.draw.target)}.</>
              : <><strong>Disadvantage:</strong> {unitName(state, state.picking.draw.attacker)} attacks you. Choose which modifier it uses.</>}</p>
            {state.picking.draw.drawn.map((m, i) => {
              const total = modified(state.picking!.draw.base, m);
              return <button key={i} disabled={busy} onClick={() => act({ type: 'pickModifier', index: i })}>Use {modLabel(m)}: {m === 'miss' ? 'miss' : `Attack ${total}`}</button>;
            })}
          </div>
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}
        <p className="piles">
          <span>Hand: {state.hand.length}</span>
          <span>Discarded: {names(state.discard)}</span>
          <span>Lost: {names(state.lost)}</span>
        </p>
      </footer>

      {tipUnit && tabletop && <Tooltip unit={tipUnit} state={state} order={order} at={tabletop.screenOf(tipUnit.at)} />}

      {tipObject && tabletop && (
        <Tip at={tabletop.screenOf(hovered)}>
          <h3>{OBJECTS[tipObject.kind].name}</h3>
          <p>{tipObject.used ? 'Already used.' : OBJECTS[tipObject.kind].about}</p>
          {!tipObject.used && <p>{usable.includes(key(hovered)) ? 'Click to use.' : 'Move next to it to use it.'}</p>}
        </Tip>
      )}

      {tipSack && tabletop && (
        <Tip at={tabletop.screenOf(hovered)}>
          <h3>{tipSack.name}</h3>
          <p>Stand on it with your move finished, then open it.</p>
        </Tip>
      )}

      {looking !== null && <InventoryWindow state={state} container={looking || null} busy={busy} act={act} onClose={() => {
        // An emptied sack disappears once its window closes.
        if (looking) void act({ type: 'closeLoot', container: looking });
        setLooking(null);
      }} />}
      {using && state.objects[using] && <PrepDialog object={state.objects[using]} state={state} busy={busy} act={act} onClose={() => setUsing(null)} />}
      {leaving && <ConfirmLeave reward={leaving.reward} onClose={() => setLeaving(null)} onYes={() => { setLeaving(null); void act({ type: 'move', basic: leaving.basic, to: leaving.to }); }} />}
      {resting && <ConfirmRest kind={resting} heal={longRestHeal(state)} onClose={() => setResting(null)} onYes={() => { const kind = resting; setResting(null); void act({ type: kind === 'short' ? 'shortRest' : 'longRest' }); }} />}
      {confirming && <ConfirmCard id={confirming} onClose={() => setConfirming(null)} onYes={() => { setConfirming(null); void act({ type: 'playCard', card: confirming }); }} />}
      {settingsOpen && <SettingsDialog settings={settings} change={setSettings} onClose={() => setSettingsOpen(false)} />}

      {over && outcome && (
        <div className="overlay">
          <div className="result" role="dialog" aria-label="Run over">
            <h2>{won ? 'You made it out' : 'You did not make it out'}</h2>
            <p>{won ? 'You keep everything you carried.' : `${state.failReason} Everything you carried is lost, except your starting deckbox, class cards and sleeved cards.`}</p>
            <dl>
              <dt>Coins kept</dt><dd>{won ? coins(state) : `0 of ${coins(state)}`}</dd>
              <dt>Experience kept</dt><dd>{won ? state.xp : `${keptXp(state)} of ${state.xp}`}</dd>
              <dt>Floor reached</dt><dd>{state.floor + 1}</dd>
              <dt>Rounds</dt><dd>{state.round}</dd>
            </dl>
            {!won && outcome.lost.length > 0 && <p className="dim">Lost: {outcome.lost.join(', ')}.</p>}
            <p className="dim">Experience is not kept between runs yet.</p>
            <button className="exit" autoFocus onClick={() => onLeave(returnNotice(won, outcome))}>Return to the stash</button>
          </div>
        </div>
      )}
    </div>
  );
}

const names = (ids: string[]) => (ids.length ? ids.map((id) => CARDS[id].name).join(', ') : 'none');

/** 'You', or the enemy's name. Looks in hidden rooms too, for enemies revealed by this action. */
function unitName(s: GameState, id: string): string {
  if (id === 'hero') return 'You';
  const u = [...s.enemies, ...s.hidden].find((e) => e.id === id);
  return u ? ENEMIES[u.type].name : 'Enemy';
}

/** Explains the labels over targets with advantage or disadvantage. */
function edgeHint(edges: Map<string, Edge>): string {
  const kinds = new Set(edges.values());
  const parts = [];
  if (kinds.has('disadvantage')) parts.push(' Enemies marked Disadvantage are next to you: a ranged attack at them draws two modifiers and uses the worse.');
  if (kinds.has('advantage')) parts.push(' Enemies marked Advantage: two modifiers are drawn and you choose one.');
  return parts.join('');
}

/** Explains the shading under a hovered enemy, naming only what is shown. */
function threatKey(t: Threat): string {
  const parts = [];
  if (t.near.length) parts.push('dark where it can attack without moving');
  if (t.far.length) parts.push(t.near.length ? 'light after moving' : 'where it can attack this round');
  const shaded = parts.length ? `Shaded: ${parts.join(', ')}. ` : t.attack === null ? 'No attack this round. ' : '';
  return `${shaded}${t.reach.length > 1 ? 'Outlined: where it can move.' : ''}`.trim();
}

/** One proposed attack, before its modifier is drawn: "Attack 3: Rust Husk, Disadvantage, has Shield 1". */
function proposal(s: GameState, half: AttackHalf, id: string): string {
  const e = s.enemies.find((u) => u.id === id)!;
  const edge = heroEdge(s, half, e);
  const shield = effectTotal(e, 'shield'), exposed = effectTotal(e, 'exposed');
  return [`Attack ${half.amount}: ${ENEMIES[e.type].name}`, ...(edge ? [edge === 'advantage' ? 'Advantage' : 'Disadvantage'] : []),
    ...(shield ? [`has Shield ${shield}`] : []), ...(exposed ? [`has Exposed ${exposed}`] : [])].join(', ');
}

const useLabel = (o: PrepObject) => (o.kind === 'rewardChest' && o.used ? 'Look in chest' : OBJECTS[o.kind].use);


function hint(s: GameState, mode: Mode, options: number): string {
  if (s.moving && mode?.half === 'move') return `${s.moving.left} movement left. Click a blue hex to keep moving.`;
  if (mode?.half === 'attack') return options ? 'Click an enemy to attack.' : 'No enemy in reach.';
  if (mode?.half === 'move') return options ? 'Click a highlighted hex to move there.' : 'There is nowhere to move.';
  if (s.active === FREE_MOVE && s.usedMove) return 'Use an item, or end your turn.';
  if (s.usedAttack && s.usedMove) return 'Both halves are used.';
  if (s.usedAttack) return 'Choose a move, or end your turn.';
  if (s.usedMove) return 'Choose an attack, or end your turn.';
  if (s.active === FREE_MOVE) return 'Use the move, or end your turn.';
  return 'Use the attack and the move, in either order.';
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong></div>;
}

function TurnOrder({ order, current, round }: { order: Turn[]; current: string | null; round: number }) {
  const at = order.findIndex((t) => t.who === current);
  return (
    <section>
      <h2>Round {round} turn order</h2>
      <ol className="order">
        {order.map((t, i) => (
          <li key={t.who} className={i === at ? 'now' : i < at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>
            <b>{t.initiative ?? '?'}</b>
            <div>
              <strong>{t.who === 'hero' ? 'You' : ENEMIES[t.who].name}</strong>
              <span>{t.action ?? (t.who === 'hero' ? 'Choosing a card' : 'Revealed after you play')}</span>
              {t.move !== undefined && <span>Move {t.move}, {t.attack === null ? 'no attack' : `Attack ${t.attack}`}{t.attack !== null && (t.range ?? 1) > 1 ? `, range ${t.range}` : ''}</span>}
            </div>
            {i === at && <em>Acting</em>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Tip({ at, children }: { at: { x: number; y: number }; children: ReactNode }) {
  const x = Math.max(115, Math.min(innerWidth - 115, at.x));
  const below = at.y < 250;
  return (
    <div className={`tooltip ${below ? 'below' : ''}`} role="tooltip" style={{ left: x, top: at.y + (below ? 46 : -42) }}>
      {children}
    </div>
  );
}

function Tooltip({ unit, state, order, at }: { unit: Unit; state: GameState; order: Turn[]; at: { x: number; y: number } }) {
  const type = unit.type === 'hero' ? null : ENEMIES[unit.type];
  const turn = order.find((t) => t.who === unit.type);
  const threat = type ? enemyThreat(state, unit) : null;
  const shield = effectTotal(unit, 'shield'), exposed = effectTotal(unit, 'exposed');
  return (
    <Tip at={at}>
      <div className="tip-head">
        <h3>{type ? type.name : 'You'}</h3>
        {type && turn?.action && <span title="This round's action and initiative. The numbers below include it.">{turn.action} ({turn.initiative})</span>}
      </div>
      <dl>
        <dt>Health</dt><dd>{unit.hp}/{unit.maxHp}</dd>
        {type && (
          <>
            <dt>Move</dt><dd>{threat!.move}</dd>
            <dt>Attack</dt><dd>{threat!.attack ?? 'None'}</dd>
            <dt>Range</dt><dd>{threat!.range === 1 ? 'Melee' : threat!.range}</dd>
          </>
        )}
      </dl>
      {shield > 0 && <p><b>Shield {shield}:</b> attacks deal {shield} less.</p>}
      {exposed > 0 && <p><b>Exposed {exposed}:</b> attacks that hit deal {exposed} more.</p>}
      {type && !turn?.action && <p className="dim">Base numbers: this round's action is revealed once you play a card.</p>}
      {threat && <p className="dim">{threatKey(threat)}</p>}
    </Tip>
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
