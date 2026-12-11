# Game design

- **Decided**: came from Kris.
- **Current state**: what is built, as of 10 December 2026.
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
- The player keeps 50% of the experience earned.
- Gear must be easy to acquire again for each run.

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

**Not built:** outpost, stash, gear brought from outside, shop floors, saving runs, elements, allies, levelling up,
choosing to extract or go deeper, hosting. Coins and experience are lost when a new
run starts.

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
A simple bot plays 300 runs as part of the tests. It reaches floor 2 in 57% of runs
and extracts in 25%; most failures are from running out of cards. Kris should do
better than the bot. The cause is the turn budget: seven cards give at most 28 turns,
and floor 1 takes about 13. Before prep room
rewards, a two-room floor 2 dropped the bot to 3%, so it was cut to one room.

## Open questions
1. How often should extraction be offered once there are more than two floors?
2. Is the difficulty right? Kris said floor 2 felt good before prep rooms, and has
   not commented on running out of cards.
3. Are the prep room prices and amounts right, and what other rewards should exist?
4. Should one half of a card become stronger based on a player choice, and how?
5. What should the setting, hero, cards, items, enemies and floors be called?
6. Which icon should replace the shocked face for Exposed?
   (Replace `src/assets/exposed.png`.)
7. What do elements do, and what is experience spent on?

## Proposed
- Extraction point every 3 floors, at about 8 turns per floor. (Floor 1 currently
  takes about 13.)
- Running out of cards fails the run. (Built this way.)
- Cards added during a run last only for that run. (Built this way.)
- A free basic loadout is always available.
- Stashed items are always safe.
- Progress saves after every turn, so closing the browser cannot undo a loss.

## Next steps

### 1. Test the prep room
Kris plays it and adjusts prices and rewards. Then floor 2 can get bigger again.

### 2. Outpost and stash
Needs Kris's go-ahead, and approval of the proposed loadout, stash and save rules.
- Outpost screen: where the player starts and where each run ends. Shows banked
  coins, experience and the stash.
- Gear: a few simple items, such as a weapon that adds 1 to attacks or armour that
  adds health. The player chooses what to take in, and loses it if they fail to
  extract.
- Shop: spend coins to replace lost gear.
- Saving: progress stays when the browser is closed.

### Later
More floors with the choice to extract or go deeper, shop and reward floors,
elements, allies, outpost upgrades, hosting on Cloudflare, and possibly co-op.
