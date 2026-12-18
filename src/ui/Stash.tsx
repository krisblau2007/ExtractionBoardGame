import { useEffect, useState, type CSSProperties } from 'react';
import { CARDS } from '../engine/data';
import {
  addTestItems, applySleeve, capacity, cardLevel, deckboxSlots, gainLevel, MAX_LEVEL, carryGrids, CLASS_CARD_LIMIT, closeSell, DEBUG, deck, findSpace, GEAR, inBox, inGrid, inSlot, move,
  newProfile, openSell, removeSleeve, repair, sell, SELL_GRID, sellTotal, stow, thing, toggleClassCard, whyNot, whyNotChoose, whyNotSell,
  whyNotSleeve, type Profile, type Thing, type Where,
} from '../engine/stash';
import { CardFace } from './CardFace';
import { Carried, Equipment, FoundCard, GridBox, useInventory, type Rules } from './Inventory';

/**
 * Everything on the stash screen is sized from one grid cell, which grows and shrinks with the window.
 * Each column of the layout needs some cells plus some pixels that do not scale (headings, gaps, borders).
 * Retune these when the layout changes: `across` is the widths side by side, `down` the tallest columns.
 */
const FIT = {
  /** Equipment 6 cells, pockets and backpack 5, deckbox at least 3 cards of 2.5, stash 10. */
  across: { cells: 6 + 5 + 7.5 + 10, px: 220 },
  /** Stash 12 cells; equipment 8; pockets, belt, backpack slot and the largest backpack 11; deckbox 3 rows of cards 3.2 cells tall. */
  down: [{ cells: 12, px: 150 }, { cells: 8, px: 260 }, { cells: 11, px: 330 }, { cells: 9.6, px: 330 }],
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
export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Profile | null;
    if (p?.version === 1 && inSlot(p, 'deckbox')) {
      // Anything left in the sell window when the page closed goes back to the stash.
      try { return repair(closeSell(p)); } catch { return repair(p); }
    }
  } catch { /* A damaged save starts a new character. */ }
  return newProfile();
}

export const saveProfile = (p: Profile) => localStorage.setItem(SAVE_KEY, JSON.stringify(p));

/** `notice` is shown once, such as what was lost on the last run. */
export function StashScreen({ onEnter, notice }: { onEnter: (p: Profile) => void; notice?: string }) {
  const [profile, setProfile] = useState(loadProfile);
  const [note, setNote] = useState(notice ?? '');
  const [cell, setCell] = useState(fitCell);
  useEffect(() => {
    const onResize = () => setCell(fitCell());
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  useEffect(() => saveProfile(profile), [profile]);

  const change = (f: () => Profile) => {
    try {
      setProfile(f());
      setNote('');
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  const selling = !!profile.grids?.[SELL_GRID];
  const whyNotPut = (uid: string, where: Where) =>
    ('grid' in where && where.grid === SELL_GRID ? whyNotSell(profile, thing(profile, uid)!) : null) ?? whyNot(profile, uid, where);

  const rules: Rules = {
    whyNot: (uid, target) => ('sleeveOn' in target ? whyNotSleeve(profile, uid, target.sleeveOn) : whyNotPut(uid, target.where)),
    drop: (uid, target) => change(() => ('sleeveOn' in target ? applySleeve(profile, uid, target.sleeveOn) : move(profile, uid, target.where))),
    // A click without dragging moves a card into or out of the deckbox.
    click(uid) {
      const t = thing(profile, uid)!;
      if (GEAR[t.gear].kind !== 'card') return setNote('Click and hold to pick it up. Press R while holding it to turn it. Ctrl+click moves it between the stash and your backpack or pockets.');
      if ('box' in t.at) {
        const spot = findSpace(profile, t.gear, 'stash');
        if (!spot) return setNote('There is no room in the stash.');
        return change(() => move(profile, uid, spot));
      }
      change(() => move(profile, uid, { box: inSlot(profile, 'deckbox')!.uid }));
    },
    // Ctrl+click: from the stash to the backpack and pockets (or to the sell window while it is open), and from anywhere else to the stash.
    quick(uid) {
      const t = thing(profile, uid)!;
      const inStash = 'grid' in t.at && t.at.grid === 'stash';
      if (selling && t.at && !('grid' in t.at && t.at.grid === SELL_GRID)) {
        const why = whyNotSell(profile, t);
        if (why) return setNote(why);
        return change(() => stow(profile, uid, [SELL_GRID]));
      }
      change(() => stow(profile, uid, inStash ? carryGrids(profile) : ['stash']));
    },
    // Shift+click on a sleeved card takes the sleeve off into the stash and picks it up, so it can be dragged onto another card.
    shift(t, e) {
      if (!t.sleeved) return;
      let next: Profile;
      try {
        next = removeSleeve(profile, t.uid);
      } catch (err) {
        return void setNote((err as Error).message);
      }
      const sleeve = next.things[next.things.length - 1];
      setProfile(next);
      setNote('');
      return { uid: sleeve.uid, turned: false, grab: { x: 0, y: 0 }, start: { x: e.clientX, y: e.clientY }, px: e.clientX, py: e.clientY, unsleeved: true };
    },
    hints: (t) => [
      ...(t.card ? ['box' in t.at ? 'Click to put it in the stash, or drag it.' : 'Click to put it in your deckbox, or drag it.'] : []),
      ...(t.sleeved ? ['Shift+click to remove the sleeve, or Shift+drag to move it to another card.'] : []),
      selling && !('grid' in t.at && t.at.grid === SELL_GRID) ? 'Ctrl+click to put it up for sale.'
        : 'grid' in t.at && t.at.grid === 'stash' ? 'Ctrl+click to move it to your backpack or pockets.' : 'Ctrl+click to move it to the stash.',
    ],
  };
  const { view, held, why, overlay } = useInventory(profile, cell, rules);

  const box = inSlot(profile, 'deckbox')!;
  const cards = deck(profile);
  const found = inBox(profile, box.uid);
  const classes = [...profile.chosen].sort((a, b) => cardLevel(b) - cardLevel(a));
  /** Empty slots, highest level first. The first `classRoom` of them can still take a class card. */
  const empty = deckboxSlots(profile).filter((s) => !s.card && !s.found);
  const classRoom = CLASS_CARD_LIMIT - profile.chosen.length;
  const aimedAtBox = view.target && 'where' in view.target && 'box' in view.target.where && view.target.where.box === box.uid;

  return (
    <div className={`stash-screen ${held ? 'holding' : ''}`} style={{ '--cell': `${cell}px` } as CSSProperties}>
      <header>
        <h1>Stash</h1>
        <p className="note" role="status">{held && why ? why : note || 'Click and hold an item to pick it up. Press R to turn it while holding it. Ctrl+click moves it between the stash and your backpack or pockets.'}</p>
        {DEBUG.enabled && <button onClick={() => change(() => addTestItems(profile))} title="Debug: adds the items, cards and coins listed in debug.json.">Add test items</button>}
        {DEBUG.enabled && <button disabled={profile.level >= MAX_LEVEL} onClick={() => change(() => gainLevel(profile))} title="Debug: raises your level and unlocks its class cards, until there is experience.">Gain a level</button>}
        <button onClick={() => confirm('Start again with a new character? Everything in the stash is lost.') && change(newProfile)}>New character</button>
        <button onClick={() => change(() => (selling ? closeSell(profile) : openSell(profile)))}>{selling ? 'Close Sell' : 'Sell'}</button>
        <button className="exit" onClick={() => {
          try { onEnter(selling ? closeSell(profile) : profile); } catch (e) { setNote((e as Error).message); }
        }}>Enter the dungeon</button>
      </header>

      <main>
        <Equipment view={view} />
        <Carried view={view} />

        {selling ? (
          <section className="sell" aria-label="Sell">
            <h2>Sell</h2>
            <p className="dim">Drag items here, or Ctrl+click them, to sell them. Nothing is sold until you confirm.</p>
            <GridBox view={view} grid={SELL_GRID} />
            <p>Total: <b>{sellTotal(profile)} coins</b></p>
            <div className="row">
              <button className="exit" disabled={!inGrid(profile, SELL_GRID).length} onClick={() => {
                try {
                  setProfile(sell(profile));
                  setNote(`Sold for ${sellTotal(profile)} coins. They are in your stash.`);
                } catch (e) {
                  setNote((e as Error).message);
                }
              }}>Sell for {sellTotal(profile)} coins</button>
              <button onClick={() => change(() => closeSell(profile))}>Cancel</button>
            </div>
          </section>
        ) : (
        <section className="deckbox" aria-label="Deckbox">
          <h2>{GEAR[box.gear].name}</h2>
          <p className="dim">
            Level <b>{profile.level}</b>. Your hand for the next run: <b>{cards.length}/{capacity(profile)}</b> cards, including <b>{profile.chosen.length}/{CLASS_CARD_LIMIT}</b> class cards.
            Click a card to take it out.
          </p>
          <div className={`box-cards ${aimedAtBox ? (view.ok ? 'ok' : 'bad') : ''}`} data-drop={`box:${box.uid}`}>
            {classes.map((id) => (
              <button key={id} className="card mini class" onClick={() => change(() => toggleClassCard(profile, id))} title={`Level ${cardLevel(id)} class card. Click to take it out.`}>
                <span className="tag">Class · Lvl {cardLevel(id)}</span>
                <CardFace card={CARDS[id]} state={view.cards} />
              </button>
            ))}
            {found.map((t: Thing) => <FoundCard key={t.uid} view={view} t={t} />)}
            {empty.map((s, i) => (
              i < classRoom
                ? <div key={i} className="card mini empty for-class"><b>{s.tier > 1 ? `Lvl ${s.tier} or less` : 'Lvl 1'} class or found card</b></div>
                : <div key={i} className="card mini empty"><b>Found card only</b><small>Class cards are limited to {CLASS_CARD_LIMIT}</small></div>
            ))}
          </div>

          <h2>Class cards</h2>
          <p className="dim">Never lost. Click one to put it in your deckbox.</p>
          <div className="box-cards pool">
            {/* Cards that can go in first, then those that cannot; each group highest level first. */}
            {profile.classCards.filter((id) => !profile.chosen.includes(id))
              .map((id) => ({ id, why: whyNotChoose(profile, id) }))
              .sort((a, b) => Number(!!a.why) - Number(!!b.why) || cardLevel(b.id) - cardLevel(a.id))
              .map(({ id, why }) => {
              return (
                <button key={id} className="card mini class" disabled={!!why} title={why ?? 'Click to put it in your deckbox.'} onClick={() => change(() => toggleClassCard(profile, id))}>
                  <span className="tag">Lvl {cardLevel(id)}</span>
                  <CardFace card={CARDS[id]} state={view.cards} />
                </button>
              );
            })}
            {profile.classCards.length === profile.chosen.length && <p className="dim">All your class cards are in the deckbox.</p>}
          </div>
        </section>
        )}

        <section className="stash" aria-label="Stash">
          <h2>Stash</h2>
          <GridBox view={view} grid="stash" />
        </section>
      </main>

      {overlay}
    </div>
  );
}
