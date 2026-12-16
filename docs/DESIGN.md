# Game design

- **Decided**: came from Kris.
- **Current state**: what is built, as of 14 December 2026.
- **Open questions**: waiting on Kris.
- **Proposed**: suggestions that still need Kris's approval.
- **Next steps**: what to build, in order.

## Decided

### Concept
- Extraction-style RPG in an original futuristic-medieval setting. No names, art,
  card text or lore from Warhammer 40k, Gloomhaven or Frosthaven.
- Solo first. Co-op is a possible later addition.
- High risk, high reward, similar to Escape From Tarkov.

### Gameplay loop
1. Prepare at the outpost, which has a stash.
2. Enter the dungeon at floor 1.
3. Complete the floor's task. For now, every task is "reach the end".
4. Continue to the next floor.
5. Every few floors, choose to extract and keep everything collected, or go deeper.

Shop and reward floors, as in a roguelike, can recover cards, add cards to the
deck, give items or money, or let the player spend money.

### Floors
- For now, floor 1 has no extraction: the player must go down to floor 2.
- Later floors begin with a small prep room with a door, where the player can rest
  or prepare before starting the floor.

### Prep rooms
- The prep room is where the player is rewarded for completing the last floor. There
  is one reward, and more kinds will be added over time:
  - Shop: spend coins on items.
  - Chest: random loot, which can be an item, a new card or coins.
  - Healing: heal and recover a lost card, for free.
- Every prep room also has a secondary shop that sells healing and lost cards. The
  price goes up with each purchase.
- The player uses these by standing next to one and clicking it on their turn.
- The player has an unlimited, obvious Move 4 card with no attack. Turns pass as
  normal, so buffs and debuffs still run out. Card piles are not refreshed.
- Playing any other card there asks for confirmation and says it will be discarded.
  The setting "Confirmation on action selection in prep rooms" turns this off. It is
  on by default.
- The player chooses how to enter the floor: a normal card gives a full turn, but the
  free move has no attack.
- The door is one-way. Players cannot go back, and monsters never enter the prep
  room.
- As soon as someone steps on the door, the free move is removed from all decks. Once
  all players have left, the prep room disappears from the map.

### Failing to extract
- Everything brought into or found on the run is lost, including equipped gear.
  The exceptions are the starting deckbox, class cards and sleeved cards (see
  below). An upgraded deckbox is lost.
- The player keeps 50% of the experience earned.
- Gear must be easy to acquire again for each run.

### Saving
- Progress saves after every turn, so closing the browser cannot undo a loss.
- The stash and outpost cannot be reached during a run.

### Cards you own
Cards lean into the feel of a real trading card game.
- Each character has a set of permanent starting cards that can never be lost.
- Other cards are looted or bought in the dungeon. They are lost forever on a failed
  run, but can be kept in the stash.
- **Deckbox:** an equippable item, and one of the most valuable in the game. Its
  capacity is very limiting. The cards in it are the player's hand for that run.
- Every player always has the "{Class} Deckbox", which holds 8 cards. Upgraded
  deckboxes hold more.
- At most 7 class cards (the character's own cards) can be brought. The deckbox is
  filled with the class cards already selected. The player can take fewer of them to
  make room for better cards they have found.
- Cards are put into or taken out of the deckbox only in the stash. The exception: a
  card found in the dungeon can go straight into the deckbox.
- On a failed run, an upgraded deckbox is lost. The player gets the starting deckbox
  equipped automatically on returning to the stash. Only class cards and sleeved
  cards remain in it.
- **Edge case, to fix later (not a priority):** a player brings 7 class cards and 2
  sleeved cards in a 9-card deckbox, then fails. The starting deckbox holds only 8,
  so the extra card goes to the stash and the player is told it was saved there. If
  the stash is completely full, there is nowhere to put it. That still needs a rule.
- A card found in the dungeon that is not put in the deckbox goes in the backpack and
  takes up grid space.
- **Sleeves** are lootable. A sleeved card is not destroyed when the player fails to
  extract. Sleeves are kept in the stash and put on cards there, whenever the player
  likes. Each sleeve takes up stash space and they do not stack. Containers will let
  several sleeves fit in less space.

### Levels and class cards
Start with 3 levels.
- A new character is level 1 with a set of starting class cards.
- Each new level offers a choice of 2 cards, a little stronger than level 1 cards.
  The player picks one.
- The number of class cards in the deckbox stays the same, so adding the new card
  means removing one of the others.
- At level 3 the choice is the level 2 card not picked, plus the two new level 3
  cards. Later levels work the same way: every card not yet picked, plus that
  level's new cards.
- Running out of cards is meant to be punishing. Players last longer as they improve
  their character: unlocking a larger hand limit and getting better cards.

### Stash and inventory
Start with the basic functionality. Balance and specifics come after it works.
- Items in the stash are always safe.
- A grid inventory, as in Escape From Tarkov or Dark and Darker. Items take up
  different sizes, for example a shortsword 1x3 and a warmaul 2x5.
- Click and hold an item to pick it up, press R while holding it to rotate it, and
  drop it to move it. This is also how the stash is reorganised.
- An equipment slot for a backpack. Backpacks come in different sizes and hold more
  or fewer items.
- Equipment slots: 2 hands (weapons, shields and other held items), boots, body
  armour, helmet, 2 rings and an amulet, as well as the backpack and deckbox. More
  item types will come.
- Pockets: a very small item storage that is always available, like Escape From
  Tarkov's pockets. What is in them is lost on a failed run. (Kris may add a safe
  container later.)
- New players start with nothing but their starting deck. Later they unlock basic
  gear that they can always take into the dungeon.

### Cards and turns
- Start with a hand of 7 cards.
- Play one card per turn, not two.
- Turn order uses initiative: each card has a number, enemies reveal theirs after
  the player commits to a card, and the lowest acts first.
- Every card has an attack (top) and a move (bottom). Both halves are used, in
  either order.
- The attack can be replaced by a basic Attack 2, and the move by a basic Move 2.
- A card's attack or move is never just a copy of the basic one. Instead it is
  either weaker (1) with a buff, or stronger with a debuff.
- Buffs and debuffs last until the end of the affected unit's next turn. Several of
  the same kind add together.
- To negate the damage from a single attack, the player can lose one card from
  their hand or two from their discards.

### Kept from Gloomhaven/Frosthaven
Damage modifier deck; limited action deck; discarded vs lost cards; long and
short rests; similar health and damage numbers; elements; hex grid; doors that
hide what is behind them; hex types such as traps, obstacles and restrictive
hexes; an upgradable outpost; equipment loadouts; enemies, allies and players.

### Technology
TypeScript, PixiJS (board), React (menus and cards), Vite (build), Vitest (tests),
Cloudflare (hosting).

The rules engine stays separate from the graphics, uses seeded randomness, and
loads cards, enemies and maps from data files.

### Interface
- Show the initiative order, with the card or action each side has chosen.
- Icons by a unit's health bar show its buffs and debuffs: a shield with a number,
  and a shocked face for Exposed (temporary; Kris will choose another icon).
- Hovering over an enemy shows its stats in a tooltip.

### Names
Not chosen yet. All names in the game are placeholders.

## Current state

The first playable version is done: one hero, seven cards, two enemy types and two
floors. [README.md](../README.md) explains how to run it.

**Working:** everything under "Cards and turns", "Floors", "Prep rooms" and
"Interface"; four items and four extra cards to find; modifier
decks; short and long rests; doors, traps, obstacles and rubble; coins and
experience; extracting and failing.

**Stash (first part):** the game opens on the stash screen, which is saved in the
browser. It has a 10x12 grid, two 1x2 pockets, all the equipment slots (the
backpack's own grid appears below them) and a deckbox slot. Items are picked up by click and hold,
turned with R and dropped to place them; a green or red outline shows whether they
fit. Dropping an item on a full slot swaps the two. Sleeves are dropped on found
cards. Class cards are clicked in or out of the deckbox, and found cards are
clicked or dragged. "Enter the dungeon" starts a run with the deckbox's cards as the
hand. Rules and sizes are in [src/engine/stash.ts](../src/engine/stash.ts) and
[src/data/gear.json](../src/data/gear.json).

**Not built:** runs do not change the stash yet (nothing found is kept, nothing is
lost), and items cannot be found in the dungeon, so "Add test items" stands in for
loot. Also outpost, equipped items doing anything, sleeve containers, shop
floors, saving runs, elements, allies, levelling up, choosing to extract or go
deeper, hosting. Coins and experience are lost when a new run starts.

### Choices made while building the stash
Kris has not ruled on these, so they can change.
- Found cards and sleeves are 1x1. Deckboxes are 1x2. Satchel 2x2 holding 3x3,
  rucksack 3x3 holding 4x5, buckler 2x2.
- A backpack cannot go inside another backpack.
- Each deckbox keeps its own found cards. Class cards follow whichever deckbox is
  equipped.
- The deckbox slot can never be empty: drop another deckbox on it to swap.
- Sleeves cannot go on class cards, since those are never lost.
- Ctrl+click on a sleeved card takes the sleeve off into free stash space. Holding
  the click picks the sleeve up instead, so it can be dragged onto another card.
- Escape drops a held item back where it was.
- A two-handed item (the warmaul) can go in either hand slot, but only while the
  other hand is empty. The other hand then shows as taken.
- Dropping an item on a full slot swaps them. The item coming out goes where the new
  one was, or to free stash space if it does not fit there. Dropping a one-handed
  item on either hand while a two-handed item is equipped sends the two-handed item
  to the stash the same way.
- Hovering over any item shows a tooltip: its full name, its type (such as "Two-handed
  weapon" or "Sleeved card"), what it does, its size and its vendor value. Cards also
  show their face full size. Every item is worth 1 coin until vendors are built.
- The whole screen scales with the window, from one grid cell size of 28 to 72 pixels.
  Below 28 the page scrolls instead. Names too long for their tile are cut short with
  "…" word by word, and the tooltip gives the full name. The sizes each column needs
  are in `FIT` at the top of [src/ui/Stash.tsx](../src/ui/Stash.tsx), to retune when
  the layout changes.

### Floors
| Floor | Layout | Enemies | Exit |
|---|---|---|---|
| 1 | Three rooms | 6 | Stairs to floor 2 |
| 2 | Prep room, then one room | 3 | Extraction |

### Choices made while building
Kris has not ruled on these, so they can change.
- The hero has 12 health.
- Exposed is a debuff: attacks that hit the unit deal 1 more.
- Only attacks can be negated, not traps. The player sees the damage first.
- Taking the stairs ends the turn at once, so slower enemies do not act.
- Health, cards, coins and items carry over between floors.
- The free move has initiative 50. Prep room objects also work before playing a card.
- A prep room's reward is picked at random, with equal chances. Leaving forfeits it.
- The shrine heals 6. The mender (secondary shop) heals 3 for 3 coins or recovers a
  card for 5. Each purchase raises both prices by 2 for the rest of the run.
- Recovered and new cards go to the hand. Items are passive and last for the run.
- The player cannot run out of cards while in a prep room, only after leaving it.
- The player can extract as soon as they reach the exit, without killing everything.

### Difficulty
A bot plays 300 runs as part of the tests. It follows Kris's tips: focus one enemy
at a time, keep out of enemy reach, hold back after opening a door, and head for the
exit instead of clearing every room. It looks at the enemy actions revealed each
round, but never at hidden rooms or upcoming modifier draws.

It extracts in 89% of runs (25% before these tips). 9% run out of cards and 2% are
killed. It reaches floor 2 with about 6 health and 4 to 5 cards left, and a run lasts
about 14 rounds.
Since Kris never fails either, the game can now be made harder.

## Open questions
1. How often should extraction be offered once there are more than two floors?
2. Is the difficulty right? Kris never fails, so the bot is being improved first and
   the game made harder after.
3. Are the prep room prices and amounts right, and what other rewards should exist?
4. Should one half of a card become stronger based on a player choice, and how?
5. What should the setting, hero, cards, items, enemies and floors be called?
6. Which icon should replace the shocked face for Exposed?
   (Replace `src/assets/exposed.png`.)
7. What do elements do, and how much experience does each level need?
8. Where does a sleeved card go when it does not fit in the starting deckbox and
   the stash is full? (See the edge case under "Cards you own".)

## Proposed
- Extraction point every 3 floors, at about 8 turns per floor. (Floor 1 currently
  takes about 13.)
- Running out of cards fails the run. (Built this way.)

## Next steps

### 1. Test the prep room
Kris plays it and adjusts prices and rewards. Then floor 2 can get bigger again.

### 2. Connect the stash to runs
- Loot found in the dungeon goes into the backpack or pockets, or a card into the
  deckbox.
- Extracting keeps everything carried. Failing loses it, except class cards,
  sleeved cards and the starting deckbox (see the edge case under "Cards you own").
- Saving after every turn.

### 3. Levels and outpost
- Levels 1 to 3, with a choice of class cards at each new level.
- The outpost: not planned yet.

### Later
More floors with the choice to extract or go deeper, shop and reward floors,
elements, allies, outpost upgrades, hosting on Cloudflare, and possibly co-op.
