# Next time

Where we stopped on 17 December 2026. To start the game, run `npm run dev` and open
http://localhost:5173. All 180 tests pass. Nothing from 17 December is committed yet.

## Focus for next time

Two topics, both about how the project is organized as it grows. Below are my
findings and suggestions, to discuss before changing anything.

### 1. When to use a database, and what goes where

There are really three kinds of data, and each wants a different home.

**a. Game content: cards, gear, enemies, floors, loot pools, rules.**
These are already data files in `src/data/` (JSON), not code. I'd keep them as files
rather than move them to a database, for now and probably for good:
- They change when we change the game, not while people play. Files in git keep a
  history of every balance change, and can be reviewed and rolled back.
- The tests check them on every run (for example `lootProblems` in loot.ts), and the
  bots play with them.
- A database would add a server just to read numbers that never change mid-game.

What does need fixing, as content grows:
- **Split big files by kind.** For example one file per enemy, per floor, or per card
  set, in folders (`data/enemies/`, `data/floors/`), loaded automatically.
  [data.ts](../src/engine/data.ts) imports `floor1` and `floor2` by name. Every new
  floor means editing code.
- **Check every data file on load,** as loot pools are already checked. Today most
  files are only cast to a type (`as unknown as ...`), so a typo shows up as a bug
  in play, not as a clear error.
- **Rules still in code:**
  - stash, pocket and sell grid sizes (`STASH_SIZE`, `POCKET_SIZE`, `SELL_SIZE` in
    [stash.ts](../src/engine/stash.ts))
  - prep room object names and descriptions (`OBJECTS` in
    [Prep.tsx](../src/ui/Prep.tsx))
  - item icons (in [Items.tsx](../src/ui/Items.tsx))

  These could move to data files too.
- **A question for you:** content will be edited more and more. Would you rather
  edit it in JSON by hand, or eventually have a small in-game or web editor? An
  editor would argue for stricter data formats now.

**b. 3D models.**
This is the "model specifications in code" problem. Today every miniature is built
from simple shapes in code ([miniatures.ts](../src/tabletop/pieces/miniatures.ts)),
with a `type === 'hero'` style switch. That works for placeholders, but will not
scale. Suggestion:
- Real models live as model files (glTF/GLB, the standard for Three.js) in an assets
  folder, made in a modeling tool, not written in code.
- Each model gets a small data entry: file, scale, colors, and which part shows each
  equipment slot (helmet = head and so on). The code only loads and places them.
- Enemies in enemies.json then name their model, as they name their loot pool.
- [MODELDESIGN.md](MODELDESIGN.md) already has notes on free models and licenses.
- Hosting: model files are large. On Cloudflare they would go in R2 (file storage),
  not a database.

**c. Player data: accounts, characters, stash, statistics, saves during a run.**
This is where a database is needed, and the trigger is accounts: the first time the
game is hosted for other people.
- Today the stash and character are saved in the browser (`localStorage`, in
  [Stash.tsx](../src/ui/Stash.tsx)). That is fine for one player on one computer,
  but it is lost with the browser data and **anyone can edit it** (give themselves
  legendary gear).
- That is the biggest design point: in an extraction game, losing gear has to be
  real. Once there are accounts, the server should be the one that rules on a run
  (rolls loot, applies the loss on a failed run), not the browser. The engine is
  already separate from the graphics and uses seeded randomness, so it can run on a
  server as it is. That was a good early choice.
- The design already plans Cloudflare. Its options:
  - **D1**, a SQL database, for accounts, characters, stash and statistics.
  - **Durable Objects** for a run in progress, saved after every turn. This also
    solves "saving during a run" and later co-op.
- **Suggested order:**
  1. Keep `localStorage` while the game is single player and local.
  2. Before hosting, move the stash and character behind a small save interface, so
     swapping `localStorage` for a server later only changes one file.
  3. Add accounts and D1 when hosting.
  4. Move run saving to the server with it.
- **Questions for you:**
  - When do you want other people playing: soon for playtests, or later?
  - Should accounts be anonymous at first (a link or code) or a real login?
  - Which statistics matter to you: runs, deaths, loot value, items found?

### 2. Files that are getting too long

Biggest files, by lines (and size):

| File | Lines | Size | What is in it |
|---|---|---|---|
| [game.ts](../src/engine/game.ts) | 1,246 | 56 KB | the whole rules engine, 9 sections |
| [engine.test.ts](../tests/engine.test.ts) | 1,048 | 57 KB | all engine tests |
| [stash.ts](../src/engine/stash.ts) | 677 | 31 KB | inventory, rules, levels, selling, runs |
| [App.tsx](../src/ui/App.tsx) | 668 | 36 KB | the run screen, nearly all of it |
| [bot.ts](../tests/bot.ts) | 510 | 26 KB | two bot styles |

The 3D board ([src/tabletop/](../src/tabletop/)) is already split well (board,
pieces, render), and is a good model for the rest.

**game.ts** already has clear sections, so it can be split along them with little
risk. Suggested files in `src/engine/`:
- `game.ts`: only `apply` (the list of actions) and `newRun`, re-exporting the
  rest, so nothing else has to change its imports at first.
- `turns.ts`: choosing a card, the turn order, short and long rests.
- `hero.ts`: the hero's turn: moving, attacking, ending a move, traps, doors.
- `enemies.ts`: enemy actions, steps, movement and the hover threat (`enemyThreat`).
- `combat.ts`: modifier draws, damage, negating attacks, defending.
- `effects.ts`: buffs, debuffs and cleansing.
- `items.ts`: item abilities, boosts and "when attacked" items.
- `inventory.ts`: loot containers and moving items during a run.
- `prep.ts`: prep rooms, the shop, mender and shrine.
- `undo.ts`: `undoKind`.

**stash.ts** splits the same way: grids and placing items, the rules for slots,
levels and the deckbox, selling, and packing for a run.

**App.tsx** (the screen during a run) could become:
- one file per bottom-row panel (choosing a card, acting, defending, resting,
  picking a modifier)
- the turn order, tooltip and log as their own components
- the undo history and the board highlights as their own hooks

**Tests** would follow the engine: one test file per engine file, so a change to
enemies runs and reads beside `enemies.test.ts`. bot.ts could split into the
careful bot and the loot bot.

**Suggested approach:** one file at a time, moving code without changing it, with
the full test suite (and the 300 bot runs) after each move. game.ts first, since it
is the largest and its sections are already marked. It is mostly mechanical, so it
is a good time to do it, before more features land.

**Questions for you:**
- Split everything at once, or game.ts first and see how it reads?
- Any file you found hard to find your way around that is not in this list?

## Still open from before

1. **Editing the deckbox mid-run.** For now, found cards come out only from the hand,
   class cards never, and a deckbox can't be swapped. Rules to add?
2. **A sleeved card with nowhere to go** (starting deckbox and stash both full). For
   now it is lost. Still needs your rule.
3. **Saving during a run** is parked. It ties in with the database question above.
4. **Area attacks** for enemies: proposed in DESIGN.md, not built.
5. **Real level 2 and 3 class cards.** The four in the game are placeholders.
