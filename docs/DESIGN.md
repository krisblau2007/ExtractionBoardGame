# Game design

- **Decided**: came from Kris.
- **Current state**: what is built, as of 17 December 2026.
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

### Dungeons (17 December 2026)
- There will be several dungeons of different difficulty. Harder dungeons have
  better loot to make up for it.
- The end of the easiest dungeon must be reachable with gear no better than rare
  (blue).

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
- Stepping on the door asks "are you sure?" first, but only if the player never
  interacted with the reward (opened the chest, or opened the shop or shrine).
- Waiting out buffs and debuffs with the free move is fine. Outside the prep room,
  waiting always costs cards.
- Items that boost moves (Servo Greaves) also boost the free move.
- Mender prices keep rising for the whole run. They do not reset each floor.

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
- Ctrl+click is a quick move from one inventory to the other: stash and carried
  items, or a loot container and carried items. It fills the backpack first, then
  the pockets.

### Loot
- Coins are an item. Up to 99 stack in one space. Other items do not stack.
- Loot pools are a separate data file ([lootpools.json](../src/data/lootpools.json)).
  Enemies, chests and shops name the pool they roll from. A pool has: coins min and
  max, number of drops min and max, a rarity improvement, a loot list and a card list.
- The loot list holds item kinds (such as weapon, ring or card), each with a
  likeliness. A drop picks a kind by likeliness, then an item of that kind. For
  "card", it picks from the pool's own card list.
- Items and cards have a rarity, and rarity sets how likely each drop is.
- A dead enemy drops a loot sack holding a roll from its pool. If the spot already
  has a loot container or cannot be reached, the sack goes on the nearest open hex.
- The player opens a sack by standing on it, once their move is finished, and
  clicking "Open {name}". Chests open the same way. The window shows the container,
  named (such as "Rust Husk loot sack" or "Floor 2 reward chest"), beside the
  player's whole inventory: equipment, pockets and backpack. Nothing is taken
  automatically: the player drags what they want, Ctrl+clicks, or uses "Take all".
- What is left in a sack stays there. An empty sack disappears once the player
  closes the window.
- The inventory can also be opened at any time during a run, to compare and equip.
- Gear can be swapped or taken off only before playing a card. Mid-turn, an item can
  only go into an empty slot.
- Armour that raises maximum health raises current health by the same amount.
- Sleeves can be put on cards and taken off during a run, under the same rule as
  swapping gear: only before playing a card.
- Items will have persistent effects, "exhaustion" effects that reset on a long rest,
  and lost effects like those on cards. (Only persistent effects exist so far.)
- A found card put in the deckbox during a run goes straight into the hand, if the
  deckbox has room. Discarded and lost cards can never be taken out of the deckbox.
  (Kris has not worked out the full rules for editing the deckbox in a run.)
- Extracting keeps everything as it was carried. The player puts it away in the
  stash themselves.
- Debug options are listed in [debug.json](../src/data/debug.json): "Add test items"
  at the stash, and "Roll new items" in loot containers.

### Items (16 December 2026)
Still being worked out with Kris; see "Open questions".
- Most items are limited to certain classes, since a futuristic gun makes no sense
  to a medieval barbarian, or with their cards. Rings and amulets work for every
  class.
- Most items have spent (exhausted) or lost abilities, as in Gloomhaven and
  Frosthaven. Only high-tier items have permanent abilities. For example, Servo
  Greaves (+1 move always) should be very rare.
- An item's coin value is the number of grid spaces it takes up times a value for
  its rarity, as in Dark and Darker. This gives every item a value per space,
  which is what matters most with a grid inventory.
- A new "Belt" equipment slot holds consumables usable during a run: healing,
  attack boosts and so on.
- Trinkets: items with no use except being sold for coins. They have the highest
  value per space of any item of their rarity.
- Value per space doubles with rarity. Gear: common 2, uncommon 4, rare 8, epic 16,
  legendary 32. Trinkets: about twice that. (Starting numbers, to tune.)
- Shop prices are separate from sell values. A shop price follows how strong the
  item is, at about twice its sell value, as in Gloomhaven. (So a big, weak item is
  not expensive to buy just because it is big.)
- Three ways an ability is used:
  - Spent: used once, then refreshed by a long rest.
  - Lost: used once, then unusable until restored. The item stays in the inventory.
    Consumables, card abilities and prep room purchases can restore lost abilities.
  - Permanent: always on. Epic and legendary only.
  Items may also have a number of uses, as in Frosthaven.
- Consumables are different from lost abilities: a consumable is destroyed when used.
- Using an item is free on the player's turn. Some can also be used when something
  happens to the player: a shield asks whether to spend a use to reduce an attack.
- Rarity is fixed per item for now (a Shortsword is always common). Stronger
  versions are separate items. Rolling rarity per drop, as in Dark and Darker, may
  come later.
- Items of any class can drop, unweighted for now, but only those for the player's
  class can be equipped. Others can be carried out and sold. Most items fit several
  classes (anyone can wear a linen tunic); some fit only one. Loot may be weighted
  toward the player's class later, if their items get too hard to find.
- The belt is an equipment item. Its rarity sets how many consumable slots it has:
  common 1, rising with rarity. Consumables are only usable from the belt.
  Belt slots are 1x1 for now. Later, some consumables may need a 1x2 belt slot.
- Consumables do not stack. Rarer consumables may have several uses instead (like
  Tarkov's Esmarch against the CALOK-B, or Ibuprofen against Analgin).
- Coins stay at 99 per stack while the stash is small. If the stash grows, the stack
  limit can drop, as in Dark and Darker, with coin containers to hold more.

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

### Modifier draws (17 December 2026)
- Every attack shows its modifier draw: the attack, the card drawn, and the total.
- A ranged attack at an adjacent target has disadvantage: two modifiers are drawn
  and the worse is used. Advantage draws two and uses the better.
- The game picks the card for monsters and allies. The player picks their own card,
  since a lower one may sometimes suit them better (for a quest, or to favour an
  effect over damage).
- When a monster attacks the player with disadvantage, the player picks which card
  it uses.
- Whether an attack has advantage or disadvantage shows while choosing a target.
- Drawing a x2 or a x0 shuffles that deck at the end of the round, as in Gloomhaven.

### Kept from Gloomhaven/Frosthaven
Damage modifier deck; limited action deck; discarded vs lost cards; long and
short rests; similar health and damage numbers; elements; hex grid; doors that
hide what is behind them; hex types such as traps, obstacles and restrictive
hexes; an upgradable outpost; equipment loadouts; enemies, allies and players.

### Technology
TypeScript, Three.js (3D board), React (menus and cards), Vite (build), Vitest (tests),
Cloudflare (hosting).

The rules engine stays separate from the graphics, uses seeded randomness, and
loads cards, enemies and maps from data files.

### Board in 3D (17 December 2026)
- The board is 3D: a tabletop with hex tiles and miniatures, seen from a fixed angled
  camera. Part of the appeal is seeing the characters, so they should look good up
  close.
- Only the rarest gear changes how the hero's miniature looks, for now. Each item
  changes the part of the model it is worn on. A colour change is the placeholder.
- Every character and model must be an original design. Check each new design
  against existing IP (especially Warhammer 40k): if someone who knows the original
  would say "that's a [thing]", it is too close. Same genre is fine; the same look
  is not.

### Interface
- Show the initiative order, with the card or action each side has chosen.
- Icons by a unit's health bar show its buffs and debuffs: a shield with a number,
  and a shocked face for Exposed (temporary; Kris will choose another icon).
- Hovering over an enemy shows its stats in a tooltip.
- The hand is sorted by initiative, lowest on the left.

### Names
Not chosen yet. All names in the game are placeholders.

## Current state

The first playable version is done: one hero, seven cards, two enemy types and two
floors. [README.md](../README.md) explains how to run it.

**Working:** everything under "Cards and turns", "Floors", "Prep rooms",
"Interface" and "Loot"; modifier decks; short and long rests; doors, traps,
obstacles and rubble; coins and experience; extracting and failing.

**Stash (first part):** the game opens on the stash screen, which is saved in the
browser. It has a 10x12 grid, two 1x2 pockets, all the equipment slots (the
backpack's own grid appears below them) and a deckbox slot. Items are picked up by click and hold,
turned with R and dropped to place them; a green or red outline shows whether they
fit. Dropping an item on a full slot swaps the two. Sleeves are dropped on found
cards. Class cards are clicked in or out of the deckbox, and found cards are
clicked or dragged. "Enter the dungeon" starts a run with the deckbox's cards as the
hand. Rules and sizes are in [src/engine/stash.ts](../src/engine/stash.ts) and
[src/data/gear.json](../src/data/gear.json).

**Runs and the stash (connected):** a run takes what is equipped, in the pockets,
backpack and deckbox. Extracting brings all of it back where it was. Failing loses
it, except the starting deckbox (equipped again), class cards and sleeved cards. The
result is saved the moment the run ends.

**Items (first pass):** every item in [gear.json](../src/data/gear.json) does
something. Abilities are spent (back after a long rest), lost (back only when
restored) or used up (consumables). Servo Greaves (+1 move) and Bastion Plate
(+3 health) are permanent, and show on the cards. Abilities are used from an Items
section in the bottom row, beside the cards, which shows only what can be used at
that moment (Kris's rule). Items that work "when attacked" (shields, armour, Iron
Cap, Bulwark Charge) appear there when an attack is about to hit. The inventory
window shows what is spent, lost or partly used, on the item tiles and in an "Item
effects" summary. Consumables work only from the belt, a new
equipment slot. Items can be limited to classes. Values are size times rarity, and
a Sell button at the stash turns items into coins.

**3D board:** [src/tabletop/](../src/tabletop/) draws the board with Three.js
in place of the 2D PixiJS board, behind the same interface, so the rules and menus
did not change. It has three parts that never talk to each other directly:
- `board/` is the map: tiles, walls, doors, objects, loot and highlights.
- `pieces/` is the miniatures: figures, animations, health bars and effects.
- `render/` is what both are drawn with: the renderer, lights, colours and materials.

`Tabletop.ts` sits above them. It is what the interface talks to, and it passes each
part what it needs. Tiles are raised hexes on a dark table. The map's edges have low walls,
doors stand in their wall, and the stairs are steps down into the floor. The
extraction hex has a glowing beacon. Units are placeholder miniatures made of simple
shapes, on round bases with a blue (hero) or red (enemy) rim: the hero is a
scavenger-knight with a salvage pack, the Rust Husk a hunched rusted lump, the
Arbalist a hooded crossbow figure. They hop from hex to hex, lunge to attack, flash red
when hit and topple when they die. Health bars, effect icons and damage numbers are
HTML over the board, so they stay sharp.

**Not built:** saving during a run (closing the browser mid-run cancels the run, as
if it never happened), outpost, sleeve containers, shop floors, buying at the
outpost, elements, allies, levelling up, keeping
experience, choosing to extract or go deeper, hosting.

### Choices made while building the stash
Kris has not ruled on these, so they can change.
- Found cards and sleeves are 1x1. Deckboxes are 1x2. Satchel 2x2 holding 3x3,
  rucksack 3x3 holding 4x5, buckler 2x2.
- A backpack cannot go inside another backpack.
- Each deckbox keeps its own found cards. Class cards follow whichever deckbox is
  equipped.
- The deckbox slot can never be empty: drop another deckbox on it to swap.
- Sleeves cannot go on class cards, since those are never lost.
- Shift+click on a sleeved card takes the sleeve off into free stash space. Holding
  the click picks the sleeve up instead, so it can be dragged onto another card.
  (This was Ctrl+click, which is now the quick move.)
- Escape drops a held item back where it was.
- A two-handed item (the warmaul) can go in either hand slot, but only while the
  other hand is empty. The other hand then shows as taken.
- Dropping an item on a full slot swaps them. The item coming out goes where the new
  one was, or to free stash space if it does not fit there. Dropping a one-handed
  item on either hand while a two-handed item is equipped sends the two-handed item
  to the stash the same way.
- Hovering over any item shows a tooltip: its full name, its type (such as "Two-handed
  weapon" or "Sleeved card"), what it does, its size and its vendor value. Cards also
  show their face full size.
- The whole screen scales with the window, from one grid cell size of 28 to 72 pixels.
  Below 28 the page scrolls instead. Names too long for their tile are cut short with
  "…" word by word, and the tooltip gives the full name. The sizes each column needs
  are in `FIT` at the top of [src/ui/Stash.tsx](../src/ui/Stash.tsx), to retune when
  the layout changes.

### Choices made while building the modifier draw
Kris has not ruled on these, so they can change.
- The draw is shown at the bottom of the side panel, under the log, in a space of
  fixed height. The log scrolls above it. The cards flip over one after the other,
  then the total appears. The last draw stays on show until the next one.
- Below the draw are both decks: cards left, cards discarded, and a note when a deck
  will be shuffled at the end of the round.
- The player chooses whenever the choice is in their favour: their own attack with
  advantage, and a monster's attack on them with disadvantage. Their own attack with
  disadvantage always uses the worse card, since choosing would cancel it. A monster's
  attack with advantage uses the better card for it.
- The choice comes before the hit, so the player sees the damage first, then decides
  whether to negate it as usual. Either card can be picked, also the one that hurts more.
- Advantage and disadvantage together cancel out, as in Frosthaven.
- Nothing gives advantage yet. An attack gets it with `"advantage": true` in
  [cards.json](../src/data/cards.json).
- While aiming an attack, targets are labelled "▼ Disadvantage" or "▲ Advantage" above
  their health bar, and the hint says why.
- Both cards drawn count: a x2 or x0 that was drawn but not used still shuffles the deck.
- An empty deck is shuffled at once.
- The miss card is shown as x0.

### Choices made while building the 3D board
Kris has not ruled on these, so they can change.
- "Rarest" means epic and legendary. Epic gear turns its part purple and legendary
  gold, metallic, matching the rarity edge colours on item tiles.
- Parts: helmet the head, body armour the torso, boots the legs, the first hand the
  right arm and blade, the second hand the left arm, the amulet a gem on the chest.
  A two-handed item covers both arms. Rings have no part yet.
- The camera looks down at 56 degrees from the south and frames every revealed hex,
  as the 2D board did. It cannot be turned or zoomed.
- Enemies turn to face the hero. The hero faces the way it last moved or attacked.
- Loot sacks and caches are drawn large, with a faint gold ring, in the middle of their
  hex. They move to the edge of the hex while a miniature stands there, so it does
  not hide them. (Kris found them too small and hard to see at the edge.)
- Notes on free models, licences and how to fit them are in
  [MODELDESIGN.md](MODELDESIGN.md).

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
- Health, cards and everything carried go with the hero between floors. Loot left
  in sacks on a floor is gone once the hero leaves it.
- The free move has initiative 50. Prep room objects also work before playing a card.
- A prep room's reward is picked at random, with equal chances. Leaving forfeits it.
- The shrine heals 6. The mender (secondary shop) heals 3 for 3 coins or recovers a
  card for 5. Each purchase raises both prices by 2 for the rest of the run.
- Recovered cards go to the hand.
- The player cannot run out of cards while in a prep room, only after leaving it.
- The player can extract as soon as they reach the exit, without killing everything.
- "End movement early" gives up the rest of a move that is partly spent. The attack
  can still be used. It also finishes the move, so a loot sack underfoot can then be
  opened. It never ends the turn, not even with the free move in a prep room.

### Choices made while building items
Kris has not ruled on these, so they can change.
- An attack, range or move boost from an item applies to the hero's next attack or
  move this turn, and is gone at the end of the turn if not used. A move boost used
  partway through a move adds to it at once.
- Items are used before or after playing a card, as long as it is the hero's turn.
  Boosts need a card played first.
- When an attack is about to hit, the player is asked if they could negate it with
  cards, or if they have an item that works when attacked. Shields from items
  stack with the hero's own shield. Iron Cap turns an x2 modifier into +0.
- "Restore" picks (Focus Draught, Bone Ring, Restoration Salve, Tinker's Oil) open a
  list to choose from.
- A consumable with several uses keeps the uses it has left, also after extracting.
  It sells for its share of uses left: 1 of 3 uses is a third of the value (Kris's
  rule), rounded.
- While a move is aimed or under way, the Items section shows only move boosts.
  While an attack is aimed, only attack boosts. A range boost shows only when the
  played card has a ranged attack.
- The Sell window is a 6x6 grid beside the stash. Items go in by dragging or
  Ctrl+click. "Sell" adds the coins to the stash, topping up stacks first. Closing
  it, entering the dungeon or reloading the page puts unsold items back. The
  starting deckbox, coins, and backpacks, belts or deckboxes with something in them
  cannot be sold.
- The belt slot sits between the hands, below the body armour, and a ring slot is
  on each side of the boots (Kris's layout). That took the deckbox's place beside the
  boots, so the deckbox slot moved to the top right, beside the helmet.
- The backpack slot sits with the pockets: pockets, then the belt's slots, then the
  backpack slot, then the backpack's space (Kris's layout).
- Coin drops were not raised, so most shop items cost more than a run brings in.

### Choices made while building loot
Kris has not ruled on these, so they can change.
- No separate item kind file: a kind's items are every item in gear.json with that
  kind, except the starting deckbox. A new item joins every pool that lists its kind.
- Within the kind picked, rarity decides. Likeliness is relative: an entry with 2
  comes up twice as often as one with 1. Every entry starts at 1.
- During a run, a sleeve taken off goes to the backpack, then the pockets (Shift+click,
  as at the stash). With no room, it stays on.
- Rarities and their weights are in [rules.json](../src/data/rules.json): common 100,
  uncommon 40, rare 15, epic 5, legendary 1. So a common entry is about 7 times as
  likely as a rare one. The rarity improvement multiplies each step up in rarity by
  (1 + improvement): at 1, a rare entry is 4 times likelier than normal.
- The pools and every item's rarity are first guesses. Cards found in the dungeon
  have rarities too, in [cards.json](../src/data/cards.json).
- Shop prices are twice the sell value (`shopMarkup` in rules.json). The shop rolls 3 different
  things from its own pool. What is bought goes in the backpack or pockets, and
  cannot be bought without room.
- The prep room chest uses a pool with a rarity improvement of 1.
- The supply caches on floors ($ on the maps) are loot containers too, with their
  own pool.
- Sacks hold 5x5, caches 4x4 and chests 6x6, so everything rolled fits.
- A sack can also be opened before playing a card, if the hero is already on it.
- The prep room chest is opened from the hex beside it, like the other prep room
  objects, and does not interrupt a move. (Kris's rule.)
- Partway through a move, a sack's or cache's button reads "Open {name} and end
  movement". It ends the move and opens the window in one click.
- Only one copy of a card can be in a deckbox.
- Taking armour off lowers health by the same amount it added, but never below 1.
  So taking it off and on again never heals.
- The deckbox cannot be swapped during a run, and class cards cannot be taken out.
- An empty sack also disappears when the turn ends.
- Item tiles have a coloured edge by rarity: green uncommon, blue rare, purple epic,
  orange legendary. The tooltip names the rarity.

### Difficulty
A bot plays 300 runs as part of the tests. It follows Kris's tips: focus one enemy
at a time, keep out of enemy reach, hold back after opening a door, and head for the
exit instead of clearing every room. It looks at the enemy actions revealed each
round, but never at hidden rooms or upcoming modifier draws.

It extracts in 86% of runs (25% before these tips). 11% run out of cards and 3% are
killed. It reaches floor 2 with about 6 health and 4 to 5 cards left, and a run lasts
about 14 rounds. It takes loot from sacks but never equips it, so the drop from 89%
came from chests no longer giving an item automatically.
Kris wants it quick and easy for now, to keep testing fast.

### Loot bot
A second bot style, for tuning loot. It opens every door, empties every sack, cache
and chest it can reach, equips anything that fits an empty slot, puts consumables
on its belt, drops its cheapest loot for anything worth more, uses heals and
shields, and buys the most valuable thing it can afford. It heads for the exit only
when nothing is left, even if that means failing.
`npm run loot-report` plays it 200 times (`npm run loot-report -- 500` for more) and
writes `reports/loot-report.md`: results, average value and coins carried at the
end, items by rarity, how often each item was held, and every run. The reports
folder is not saved in git.
First report (16 December 2026, 200 runs): 54% extracted, 46% ran out of cards. It
ended with about 60 coins' worth of loot, 17 of it coins. Of the items held: 642
common, 450 uncommon, 76 rare, 9 epic, 1 legendary.

## Open questions
1. How often should extraction be offered once there are more than two floors?
2. Are the prep room prices and amounts right, and what other rewards should exist?
3. Should one half of a card become stronger based on a player choice, and how?
4. What should the setting, hero, cards, items, enemies and floors be called?
5. Which icon should replace the shocked face for Exposed?
   (Replace `src/assets/exposed.png`.)
6. What do elements do, and how much experience does each level need?
7. Where does a sleeved card go when it does not fit in the starting deckbox and
   the stash is full? (See the edge case under "Cards you own".)
   For now it is lost, and the stash screen says so.
8. How should the deckbox be edited during a run, beyond "discarded and lost cards
   stay in"? For now, found cards can come out only from the hand, and class cards
   never.
9. Are harder dungeons open to everyone from the start, or unlocked (by level, or by
   extracting from the end of the dungeon before)?
10. How many floors per dungeon, and how many rooms per floor? (See "Proposed".)

## Proposed
- Extraction point every 3 floors, at about 8 turns per floor. (Floor 1 currently
  takes about 13.)
- Running out of cards fails the run. (Built this way.)
- More floors with fewer rooms: 1 or 2 rooms a floor, about 6 to 8 rounds each. The
  prep room between floors is where the player recovers and decides whether to go on,
  so more floors means more of the extraction game's key decision. A 3-room floor 1
  already leaves the bot with 4 to 5 of its 7 cards. To keep recovery from becoming too
  easy, not every prep room needs a reward, and mender prices already rise.
- Dungeon tiers set by data: each dungeon names its floors, enemy strength and loot
  pools. The pools' rarity improvement already gives harder dungeons better loot.
- Check the "rare gear is enough" rule with the bot: let it play the easiest dungeon
  with gear capped at rare, and aim for a set extraction rate.
- The easiest dungeon should still be worth playing for experienced players, since it
  is where they rebuild gear after losing it.

## Next steps

### 1. Test loot
Kris plays it and adjusts the pools, rarities and prices.

### 2. Test items
Kris plays with the new items, belts, consumables and the Sell window, and tunes
values and abilities.

### 3. Look of the game
Kris plays on the 3D board. Then choose an art style (for example low-poly, or a
painted-miniature look) and an original look for the setting and the hero, before
real models replace the placeholders.

### 4. Levels and outpost
- Levels 1 to 3, with a choice of class cards at each new level.
- The outpost: not planned yet.

### Later
Class summaries: for each class, a little lore, a description of its gameplay
theme, and the kinds of items it prefers. Items will then be matched to classes.
Deckboxes (idea, not decided): any class can use any deckbox. A deckbox holds X + Y
cards, where X is the class's number of starting cards and Y grows with rarity
(the Reclaimer Deckbox is 7 + 1, the Reinforced 7 + 2, and so on). Each class
might also have its own themed deckbox with a bonus. Waits until there are
several classes.
Saving during a run: after every turn, so closing the browser cannot undo a loss.
Kris wants to come back to this later. More floors with the choice to extract or go deeper, shop and reward floors,
elements, allies, outpost upgrades, hosting on Cloudflare, and possibly co-op.
