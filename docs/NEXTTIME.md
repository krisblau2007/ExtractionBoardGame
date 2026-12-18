# Next time

Where we stopped on 18 December 2026. To start the game, run `npm run dev` and open
http://localhost:5173. All 191 tests pass. Nothing from 18 December is committed yet.

## Done on 18 December

- **Data, accounts and saving:** the plan is in DESIGN.md, under "Data, accounts and
  saving". No database yet. The server will be the source of truth, with a real login.
- **Models as data:** each placeholder miniature is a file in
  `src/tabletop/pieces/models/`. Checked mesh by mesh: they look exactly as before.
- **game.ts split** into hero, enemies, combat, effects, rests, items, inventory,
  rewards and shared, with game.ts keeping the flow. Code moved unchanged (checked line
  by line). Imports elsewhere point at the new files directly.
- **Tests mirror the code** under `tests/`, one test file per code file, and the bots
  are in `tests/bots/` (botrunner, exitbot, lootbot). See "Where the code is" in
  DESIGN.md.
- **Data editor, first version:** http://localhost:5173/editor while `npm run dev` runs.
  Only in the dev server, never in the build. All its files are in `editor/`. See "Data editor" in DESIGN.md. All data
  files were saved through it once, so they are now in its layout (data unchanged).
- **Data checks** in `src/engine/checks.ts`, run by the tests and the editor. Floors load
  from every floor<number>.json, in number order.

## Try the editor

The form has been tested by rendering it for every entry, and saving has been tested
against the running dev server, but nobody has clicked through it in a browser yet.
Things to try: edit a card, add an item, change a loot chance (the total shows under
the kinds), break something on purpose to see the problems list, and add a floor.

## Still to do in the reorganization

1. **stash.ts (677 lines):** split the same way: grids and placing items, slots,
   levels and the deckbox, selling, and packing for a run. Its tests would split
   with it.
2. **App.tsx (668 lines):** one file per bottom-row panel, plus the turn order,
   tooltip and log as their own components, and the undo history and board
   highlights as hooks.
3. **Data files:** move the rules still in code (grid sizes, prep room object names,
   item icons) into data files, so the editor can reach them too.
4. **Save interface:** put browser saving behind one small interface, before hosting.

## Still open from before

1. **Editing the deckbox mid-run.** For now, found cards come out only from the hand,
   class cards never, and a deckbox can't be swapped. Rules to add?
2. **A sleeved card with nowhere to go** (starting deckbox and stash both full). For
   now it is lost. Still needs your rule.
3. **Saving during a run** is parked. It ties in with the save interface above.
4. **Area attacks** for enemies: proposed in DESIGN.md, not built.
5. **Real level 2 and 3 class cards.** The four in the game are placeholders.
