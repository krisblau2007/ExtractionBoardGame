# Next time

Where we stopped on 16 December 2026. To start the game, run `npm run dev` and open
http://localhost:5173. All 126 tests pass.

## Focus for tomorrow

1. **Run the loot report and tune loot.** `npm run loot-report` plays 200 greedy
   runs and writes `reports/loot-report.md`. The first one: 54% extracted, about 60
   coins' worth of loot at the end (17 of it coins), and only 76 rare, 9 epic and
   1 legendary item across 200 runs. Things to tune:
   - **Coins against shop prices.** A run brings in about 17 coins, but shop prices
     are twice the sell value (a rare sword costs 48). Raise coin drops in
     [lootpools.json](../src/data/lootpools.json), or lower `shopMarkup` in
     [rules.json](../src/data/rules.json).
   - **Rare and better items are scarce.** Rarity weights are in rules.json
     (common 100, uncommon 40, rare 15, epic 5, legendary 1).
   - **Backpacks.** Most runs never find one bigger than the satchel, so pockets
     limit how much the bot carries.
2. **Play the items yourself.** The Items section beside the cards, "when attacked"
   items, the belt, the Sell window and the "Item effects" summary in the
   inventory window. Item abilities and rarities in [gear.json](../src/data/gear.json)
   are first guesses.
3. **Check my choices.** DESIGN.md, "Choices made while building items", lists the
   rules I picked without you, such as unused boosts ending with the turn.
4. **Then, next step from DESIGN.md:** levels 1 to 3, with a choice of class cards
   at each new level.

## What changed today

**Items (first pass).**
- Every item does something. Spent abilities come back after a long rest, lost ones
  only when restored, and consumables are used up. Servo Greaves (+1 move) and
  Bastion Plate (+3 health) are permanent and show on the cards.
- The Items section in the bottom row, beside the cards, shows only what can be used
  at that moment: move boosts while moving, shields when attacked, and so on.
  Restore and recover abilities open a window to choose from.
- The inventory window greys out spent and lost items, shows uses left, and has an
  "Item effects" summary of what each item gives.
- New belt slot. Consumables only work from the belt.
- Items can be limited to classes. Tooltips say "Class: Reclaimer".
- Values are size times rarity (2, 4, 8, 16, 32 per space, trinkets twice that).
  Shop prices are twice the sell value. Part-used consumables sell for their share
  of uses left.

**Stash.** A Sell button opens a sell window: drag or Ctrl+click items in, then
"Sell for N coins". Cancel puts them back.

**Layout.** Rings sit either side of the boots, the belt between the hands, and the
deckbox slot top right. The backpack slot (now 2x2) sits with the pockets, below
the belt's slots.

**Testing.** A second bot style, the loot bot, and `npm run loot-report` (see
"Loot bot" in DESIGN.md). The debug item list is down to 20 items.

## Still open

1. **Editing the deckbox mid-run.** For now: found cards come out only from the
   hand, class cards never, and a deckbox can't be swapped. Rules to add?
2. **A sleeved card with nowhere to go** (starting deckbox and stash both full). For
   now it is lost. Still needs your rule.
3. **Saving during a run** is parked for later. Until then, closing the browser
   mid-run cancels the run as if it never happened.
4. **Mender prices** were left as they were, as you asked.
