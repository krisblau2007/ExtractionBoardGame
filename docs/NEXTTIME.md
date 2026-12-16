# Next time

Where we stopped on 16 December 2026. To start the game, run `npm run dev` and open
http://localhost:5173.

## What changed this session

All 113 tests pass. None of it is committed yet.

**Loot is in.**
- Enemies drop loot sacks when they die. Stand on one with your move finished and
  click "Open Rust Husk loot sack" (or whichever enemy it was).
- The loot window shows the sack beside your equipment, pockets, backpack and
  deckbox. Drag what you want, Ctrl+click an item, or press "Take all". "Roll new
  items" rerolls the sack, for testing.
- The prep room chest and the supply caches work the same way. The shop rolls its
  stock from a loot pool.
- Coins are items now, stacking to 99. Drop one stack on another to join them.
- An "Inventory" button at the top opens the same window during a run.

**Runs change the stash.** Extracting brings everything back as it was carried.
Failing loses all of it except the starting deckbox, class cards and sleeved cards.

**Data files.** items.json is merged into gear.json. New:
[lootpools.json](../src/data/lootpools.json) (enemies, chests and shops point at
these), [debug.json](../src/data/debug.json) (test items, and a switch for the debug
buttons). Rarity weights and prices are in [rules.json](../src/data/rules.json).

**Smaller things.**
- Leaving the prep room without your reward asks "are you sure?" first.
- Ctrl+click is now the quick move everywhere. Taking a sleeve off a card moved to
  Shift+click.
- Gear only works while equipped. Mid-turn you can fill an empty slot, but swapping
  and taking off must wait until before you play a card.

**Changes after Kris's first look.**
- A loot sack stays open until the window closes, even when emptied.
- Leaving the prep room only warns if the reward was never interacted with.
- Loot pools have one "loot" list of item kinds with a likeliness each. "card"
  is a kind too, picking from the pool's card list.
- Armour raises current health along with maximum health.
- Sleeves can be put on and taken off during a run, before playing a card.

## To discuss

1. **Try the loot.** Do the pools, rarities and prices feel right? All of them are
   first guesses, listed in DESIGN.md under "Choices made while building loot".
2. **Rarity.** Common 100, uncommon 40, rare 15, epic 5, legendary 1. The rarity
   improvement multiplies each step up by (1 + improvement). Does that work for you?
3. **Your last message ended with a blank "8:".** Was something cut off?
4. **Editing the deckbox mid-run.** For now: found cards come out only from the
   hand, class cards never, and a deckbox can't be swapped. Rules to add?
5. **Sleeved card with nowhere to go** (starting deckbox and stash both full). For
   now it is lost. Still needs your rule.
6. **Saving during a run** is parked for later, as Kris asked. Until then, closing
   the browser mid-run cancels the run as if it never happened.
