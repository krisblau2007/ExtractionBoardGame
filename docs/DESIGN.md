# Game design

Items under "Decided" came from Kris. Items under "Proposed" are suggestions
that still need Kris's approval.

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
- Undecided: making one half stronger based on a player choice.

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

### First playable version
One character, two enemy types, three rooms with doors, one extraction point.
The outpost and stash follow. Keep the current difficulty for now.

### Names
Not chosen yet. All names in the game are placeholders.

## Proposed
- Extraction point every 3 floors, at about 8 turns per floor.
- Cards do not refresh between floors; running out of cards fails the run.
- Cards added during a run last only for that run.
- A free basic loadout is always available.
- Stashed items are always safe.
- Progress saves after every turn, so closing the browser cannot undo a loss.
