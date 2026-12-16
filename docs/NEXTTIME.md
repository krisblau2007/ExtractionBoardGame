# Next time

Where we stopped on 14 December 2026. To start the game, run `npm run dev` and open
http://localhost:5173. The game now opens on the stash.

## What changed this session

All 79 tests pass. Nothing is committed to git yet.

**The bot plays better.** It follows your tips: it focuses one enemy, stays out of
reach, holds back after opening a door, and heads for the exit. It now extracts in
89% of runs, up from 25%. 9% run out of cards and 2% are killed, so the game can be
made harder.

**The stash is built (first part).** Details are in [DESIGN.md](DESIGN.md) under
"Stash (first part)" and "Choices made while building the stash". In short:
- A 10x12 grid, two 1x2 pockets, a backpack with its own grid, and slots for helmet,
  amulet, two hands, body armour, two rings, boots, backpack and deckbox.
- Click and hold to pick up, R to turn, drop to place. A green or red outline shows
  whether it fits, and a red message explains why not.
- Dropping on a full slot swaps the items. Two-handed items take both hands.
- The deckbox shows which empty slots take class cards and which take found cards only.
- Sleeves go on found cards. Ctrl+click takes a sleeve off, and Ctrl+drag moves it to
  another card.
- The screen scales with the window. Long names are cut short with "…", and hovering
  over any item shows its name, type, details and vendor value (1 coin for now).
- "Add test items" fills the stash with things to try, until loot exists.

## To discuss

### First
1. **Back up the project.** None of the work since the first two commits is in git.
   Should Claude commit it and push it to GitHub?
2. **Try the stash.** Do the sizes, colours and controls feel right?

### Stash decisions
3. **Two-hander onto a full hand.** Dropping the warmaul on a hand while the other hand
   holds something is refused. Should that item go to the stash automatically instead?
4. **Item sizes and slot rules.** The choices listed in DESIGN.md were Claude's. Any to
   change?

### Bigger decisions
5. **Make the game harder?** The bot extracts 89% of the time.
6. **What comes next?** The planned order is:
   - **Connect the stash to runs.** Loot goes into the backpack or pockets, or a card
     into the deckbox. Extracting keeps everything; failing loses all but class cards,
     sleeved cards and the starting deckbox. Save after every turn.
   - **Equipped items do something** in the dungeon.
   - **Levels 1 to 3**, with a choice of class cards at each new level.
   - **The outpost**, which still needs planning.

### Still open from 10 December
These prep room questions were never answered:
- Should leaving without your reward ask for confirmation? Claude suggests yes.
- The shop's items cost 5 to 10 coins, so it can be worthless to a poor player. Give
  it one cheap or free item?
- Free moves let you wait out debuffs like Exposed at no cost. Is that fine?
- Should Servo Greaves (+1 move) also boost the Free Move?
- Should mender prices reset each floor? They currently rise for the whole run.

The other open questions are in [DESIGN.md](DESIGN.md), under "Open questions".
