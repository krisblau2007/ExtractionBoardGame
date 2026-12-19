# Game design

- **Decided**: came from Kris.
- **Current state**: what is built, as of 18 December 2026.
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

### Random floors (18 December 2026)
- Floors are generated at random, so no two runs feel the same. Later, each dungeon
  will set its own art, loot and enemy types on top of the same structure.
- The starting point is the random dungeons of Gloomhaven and Frosthaven: rooms made
  from a set of map tile shapes, put together at random, then filled with enemies
  and terrain. The game can go further than a physical board game.
- Room shapes are our own, in the spirit of their tile shapes (the letters; the
  numbers are only cosmetic). Some rooms are rounder, hexagonal or triangular, to
  feel like small round chambers rather than a corridor or a long hall.
- Rooms join in a line for now: room, door, room. Later a room may have several
  doors, for the player to choose between.
- Fixed floor layouts stay possible, and may later be mixed into generation. Hand-made
  encounters too. Both wait: random floors come first.
- What is random: the room shapes, which enemies and how many, and where traps,
  hazardous terrain, difficult terrain, obstacles and chests go.
- The number of rooms is set per floor, as a minimum and a maximum, and can be edited.
- Enemies start at least 2 hexes from the door the hero comes in by (not 3), so the
  player can open a door and attack in the same turn.
- For now: floor 1 has 3 rooms; floor 2 has the prep room and 1 more room.
- Keep it fairly easy for now, while the base game is built: about 80% of exit bot runs
  extract (Kris, 18 December 2026). Easier leaves too little to play against. Later it
  should be hard to get far.
- The prep room keeps a fixed shape, small enough that the free move (Move 4) reaches
  every part of it.
- Hazardous terrain is added (Gloomhaven's rule: it hurts every time it is entered).
- A "Show rooms" button in a run draws every room of the floor at once, to test the
  randomness and feel. The data editor previews generated floors from a seed.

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
- A player who already chose the free move that round keeps it: they take their turn
  with it as normal, even if someone stepped on the door earlier in the round. Only
  choosing it again is gone. (Kris, 17 December 2026. In solo play this means the
  hero can finish the free move after stepping on the door.)
- Stepping on the door asks "are you sure?" first, but only if the player never
  interacted with the reward (opened the chest, or opened the shop or shrine).
- Waiting out buffs and debuffs with the free move is fine. Outside the prep room,
  waiting always costs cards.
- Items that boost moves (Servo Greaves) also boost the free move.
- Using up the free move does not end the turn. The player ends it, so an item can
  still be used after moving. (Kris, 17 December 2026.)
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

**Changed 17 December 2026:**
- Level-up choices are not final. The player can swap them whenever they like, for
  more variety in builds.
- The character's level still limits what goes in the deckbox. Its slots are tiered,
  as the stash shows on empty slots (written "Lvl" to save space):
  - Level 2: one slot "Lvl 2 or less class or found card", the rest "Lvl 1".
  - Level 3: "Lvl 3 or less", then "Lvl 2 or less", the rest "Lvl 1".
  - Each later level adds one tier at the top in the same way. Every slot after the
    "Lvl 2 or less" one says "Lvl 1 class or found card".
  - So at level 3 the player cannot bring two level 3 cards.
- Found cards have no level limit. The player can bring any found card, whatever
  its rarity, and takes the risk of losing it.
- On reaching a level, every card offered at it is unlocked to swap between. (A
  different choice on levelling up will be added later.)
- Swapping happens at the stash, between runs.
- The slots are a limit that the deckbox sorts for the player, not fixed places to
  drop a card.
- The 7 class card limit stays.
- How experience leads to levels is left for later.

### Stash and inventory
Start with the basic functionality. Balance and specifics come after it works.
- Items in the stash are always safe.
- A grid inventory, as in Escape From Tarkov or Dark and Darker. Items take up
  different sizes, for example a shortsword 1x3 and a warmaul 2x5.
- Click and hold an item to pick it up, press R while holding it to rotate it, and
  drop it to move it. This is also how the stash is reorganized.
- An equipment slot for a backpack. Backpacks come in different sizes and hold more
  or fewer items.
- Equipment slots: 2 hands (weapons, shields and other held items), boots, body
  armor, helmet, 2 rings and an amulet, as well as the backpack and deckbox. More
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
  max, a rarity improvement, a list of slots and a card list.
- **Slots (17 December 2026):** every drop is a slot with its own odds, so each kind
  of container can feel different. Coins are one slot. In a chest, one slot is likely
  to be gear and another likely to be a trinket.
- Everything is written as a chance, from 0 to 1. A slot has a chance of holding
  anything, and a table of item kinds (such as weapon, ring or card), each with the
  chance that the slot is that kind. A slot's kind chances add up to 1. The drop then
  picks an item of that kind. For "card", it picks from the pool's own card list.
- Items and cards have a rarity, and rarity sets how likely each drop is.
- Both chests are called chests: the floor's supply chest (kind and pool "chest", was
  "cache") and the prep room's reward chest (kind "rewardChest", pool "reward-chest", was
  "chest" and "prep-chest").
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
- Armor that raises maximum health raises current health by the same amount.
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

### Rests (17 December 2026)
- Both rests ask the player to confirm before they start.
- **Cleanse:** removes all debuffs from a unit. Buffs stay.
- **Long rest:** takes the player's turn. On the rest turn, in this order: cleanse,
  heal 2, then the player chooses which discarded card to lose. The choice is made
  on the rest turn, not when committing to the rest, since how the round plays out
  can change it.
- **Short rest:** a random discarded card is drawn and shown. The player either
  confirms losing it, or redraws a different card (never the one shown) for health.
  The first redraw costs 1, the second 2, the third 3 (6 in all), and so on. The
  redraw stays available until the player confirms.

### Undo (17 December 2026)
- An Undo button (and Ctrl+Z) takes back the last action, so a misclick does not
  waste movement or pick the wrong half. It goes back several steps, one at a time.
- Undoable: moving (also onto a trap), ending a move early, using an item, and
  choosing a half of the card or a basic action (aiming). Once the attack is
  carried out and a modifier is drawn, it cannot be undone.
- Aiming and choosing targets change nothing in the game, so however often the
  player switches between halves, one undo goes back to before the first click since
  the game last changed. (Kris, 17 December 2026.)
- Nothing that brings in randomness or new information can be undone: modifier
  draws, the short rest card, opening loot, opening a door, the shop and other prep
  room objects (so no coins can be duplicated), playing a card (which reveals the
  enemies' actions), and anything after the hero's turn.
- Such an action throws away all earlier steps, so the player cannot undo past it.
- Moving gear and sleeves is not a step of its own. Undoing a step from before the
  change puts the gear back as it was at that step.

### Modifier draws (17 December 2026)
- Every attack shows its modifier draw: the attack, the card drawn, and the total.
- A ranged attack at an adjacent target has disadvantage: two modifiers are drawn
  and the worse is used. Advantage draws two and uses the better.
- The game picks the card for monsters and allies. The player picks their own card,
  since a lower one may sometimes suit them better (for a quest, or to favor an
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

### Data, accounts and saving (18 December 2026)
The plan for where each kind of data lives. Update it as the game is built.
- **Game content** (cards, gear, enemies, floors, loot pools, rules) stays in data
  files in git, not in a database. They change when the game changes, not while
  people play, and git keeps a history of every balance change.
- **3D models** will be model files (glTF/GLB) when real models replace the
  placeholders. When hosted, they go in file storage (Cloudflare R2), not a database.
  Until then the placeholder miniatures are described as data, one entry per model,
  rather than built inline in code.
- **Player data** (accounts, characters, stash, statistics, saves during a run) is
  where a database is needed. No database yet: the game is not being opened to
  other players soon.
- **The server is the source of truth.** Once there are accounts, the server rules
  on a run (rolls loot, applies the loss on a failed run), so players cannot edit
  their gear. The browser only shows the game and sends the player's choices.
- **Accounts use a real login,** not anonymous links or codes.
- **Statistics** serve two audiences: the player, and development (balance tuning).
  A first list: runs, deaths, loot value, items found, damage taken and dealt,
  experience gained, and the quality of loot brought in compared with loot obtained.
  More will be added. Which ones the player sees is still to decide.
- **Planned order:**
  1. Keep saving in the browser while the game is single player and local.
  2. Before hosting, put saving behind one small save interface, so moving to a
     server only changes one file.
  3. When hosting: accounts with a real login, and a database (Cloudflare D1) for
     accounts, characters, stash and statistics.
  4. With it, saving during a run moves to the server (Cloudflare Durable Objects,
     which would also suit co-op later).

### Data editor (18 December 2026)
- A page for editing the game's data files (cards, items, enemies, loot pools, floors, rules) with forms,
  instead of by hand in JSON.
- It must never be served publicly when the game is deployed.

### Board in 3D (17 December 2026)
- The board is 3D: a tabletop with hex tiles and miniatures, seen from an angled
  camera. Part of the appeal is seeing the characters, so they should look good up
  close.
- The scroll wheel zooms, and the camera can be turned (Kris, 18 December 2026). Several
  long rooms in a row, especially along a diagonal, made everything tiny when framed
  whole. Dragging with the left button moves the map, and holding the right button
  and moving the mouse turns it.
- Only the rarest gear changes how the hero's miniature looks, for now. Each item
  changes the part of the model it is worn on. A color change is the placeholder.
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
- The setting "Show tutorial tool tips" (on by default) turns off hints a veteran
  player does not need, to cut clutter (Kris, 18 December 2026). For now it covers only
  the enemy tooltip's note "Base numbers: this round's action is revealed once you play
  a card." New hints of that kind go behind it.

### Targets and ranges (17 December 2026)
- Attacks are confirmed before they happen, in case the player misjudged the range.
  Clicking an enemy chooses it, and the bottom row shows the proposed attack (no
  modifier: that is only drawn once the attack is carried out). Clicking the same
  enemy again, or "Confirm attack", carries it out. Choosing a target can be undone.
- Each proposed attack reads "Attack 3: Rust Husk", listed beside the Confirm attack
  button: two deep (the height of the bar), then in another column beside them.
- An attack on several enemies chooses them all, and they are confirmed together.
- The setting "Confirm attack targets" turns this off. It is on by default.
- Hovering the attack half of a ranged card, in the hand or in play, shades the hexes
  in its range. So does aiming a ranged attack.
- Hovering an enemy shades what it can do this round, by its drawn action (moves and
  range changes included): darker where it can attack without moving, lighter where
  it could attack after moving, and an outline on where it can move. Melee enemies
  show the same. Before the player plays a card, the action is hidden, so the base
  numbers are used and the tooltip says so.
- Melee enemies shade everything they can hit this round in the lighter shade, the
  hexes beside them included. Only ranged enemies use the darker shade.
- The tooltip shows the enemy's action and initiative for the round at the top right,
  beside its name, and its numbers centered.
- Enemy actions can have several steps in order (`steps` in enemies.json, such as
  ["attack", "move", "attack"]; "move", then "attack", when left out). Each attack
  step shades what it can hit from every hex the enemy could be on by then, darker
  only from where it stands now (lighter for melee enemies, as above). So "attack,
  then move" shades only what it can hit from where it stands, plus the move outline, and "attack, move, attack" dark for the first
  attack and light for the second. No enemy uses steps yet.
- Enemies walk into traps (and hazardous terrain, once it exists) only if that is
  the only way they can attack this turn, as in the Gloomhaven rules. They then take
  the route through the fewest of them, and the shortest of those, even if the trap
  kills them: luring them is a tactic. Otherwise they still come as close as they
  can, stopping short of the trap. (Kris, 17 December 2026.)
- An enemy killed by a trap gives no experience, and shields do not reduce trap
  damage. The hover shading counts routes through traps. (Kris, 17 December 2026.)
- Enemy actions can change range (`range` on an action in enemies.json, added to the
  enemy's own).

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
that moment (Kris's rule). Items that work "when attacked" (shields, armor, Iron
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
- `render/` is what both are drawn with: the renderer, lights, colors and materials.

`Tabletop.ts` sits above them. It is what the interface talks to, and it passes each
part what it needs. Tiles are raised hexes on a dark table. The map's edges have low walls,
doors stand in their wall, and the stairs are steps down into the floor. The
extraction hex has a glowing beacon. Units are placeholder miniatures made of simple
shapes, on round bases with a blue (hero) or red (enemy) rim: the hero is a
scavenger-knight with a salvage pack, the Rust Husk a hunched rusted lump, the
Arbalist a hooded crossbow figure. They hop from hex to hex, lunge to attack, flash red
when hit and topple when they die. Health bars, effect icons and damage numbers are
HTML over the board, so they stay sharp.
Each placeholder miniature is described as data in
[pieces/models/](../src/tabletop/pieces/models/), one file per model: its paints, its
shapes, and which paints show each equipment slot. miniatures.ts builds a figure from
it. A new enemy needs a model file and an entry in models/index.ts. Without one it is
a gray capsule.

**Data editor (first version):** http://localhost:5173/editor while `npm run dev` runs
([editor/](../editor/), kept apart from the game in its own top-level folder). Each file has a form built from its data, so new fields work
without changing the editor. Fields that name something in another file (a card, a loot pool,
a rarity) are dropdowns, and each group suggests the fields it can have. It can add, copy,
delete and reorder entries, rename loot pools, add and delete fixed floors (with a hex preview of the
map), draw room shapes (with the same preview), preview a generated floor of any dungeon from a seed
(unsaved changes included), and edit any entry as raw JSON. Every change is checked at once
([checks.ts](../src/engine/checks.ts), the same checks the tests run), each problem links to
what it is about, and Save (or Ctrl+S) writes nothing while there are problems. Saving writes
all changed files together, in the hand-written layout ([format.ts](../editor/format.ts)).
How it stays private:
- Its page (editor/index.html) is not part of the build: the build only includes the game's index.html.
- Its save and load requests come from a Vite plugin
  ([editor/server.ts](../editor/server.ts)) that only exists in the dev server.
- Even then it only answers this computer and the editor page itself, never another website.
- The server checks the data again before writing, and only writes `.json` files in
  `src/data` (and only deletes floor files).
Everything the editor needs is in editor/, its tests in tests/editor/. The game never imports
from it. The one part they share is checks.ts in the engine, since the game's own tests run
the same checks.

**Random floors (first version):** the game plays the first dungeon in
[dungeons.json](../src/data/dungeons.json). Each of its floors says how it is generated:
the number of rooms, the exit, a prep room if any, the room shapes it may use, the enemy
types and their chances, and per room an enemy budget and amounts of obstacles, difficult
terrain, traps, hazards and chests. A floor can name a fixed floor file (`"layout": "floor1"`)
instead. A second dungeon, "The Old Gatehouse (fixed floors)", plays floor1.json and
floor2.json that way, and the tests that need to know where things are use it.
The room shapes are in [rooms.json](../src/data/rooms.json): small round chamber, round
chamber, three-sided chamber, three-sided hall, corridor, hall, long hall, great hall, bend,
and the prep room. [generate.ts](../src/engine/generate.ts) builds the floor and hands the
game the same rows and legend as a fixed floor file, so the game loads both the same way.
Each floor's seed comes from the run's seed, so `?seed=` replays a whole run, floors
included. "Show rooms" (a debug button in the top bar) draws every room and the enemies in
them, and gives the floor seed and room shapes. Only the drawing changes.
Hazardous terrain is drawn as glowing coals. It deals 1 damage (`hazardDamage` in
rules.json) each time it is entered, and stays. Enemies avoid it as they avoid traps.

**Where the code is (18 December 2026):** the rules engine
([src/engine/](../src/engine/)) is split by part of the game, following the usual
practice for turn-based rules engines: game.ts holds the flow (starting a run, the
list of actions, the turn order, the end of a round, floors, undo), and the rules
for each part are beside it:
- hero.ts: the hero's turn (the card's halves, attacking, moving, doors, traps)
- enemies.ts: enemy actions, reach, movement and death
- combat.ts: modifier draws, damage, negating attacks and defending
- effects.ts: buffs and debuffs
- rests.ts: short and long rests
- items.ts: item abilities and boosts
- inventory.ts: coins, loot containers, moving items and sleeves during a run
- rewards.ts: prep room rewards (chest, shop, shrine, mender), where new kinds go
- shared.ts: the log, failing the run, and the check that an action is allowed
- generate.ts: generated floors, from room shapes and a floor's plan
- checks.ts: the checks on the data files, used by the tests and the data editor

Tests mirror the code: the tests for a file are in a file of the same name ending in
`.test.ts`, in the same folders under [tests/](../tests/) (so `src/engine/hero.ts` is
tested in `tests/engine/hero.test.ts`). Setup shared by the engine tests is in
`tests/helpers.ts`. The bots are in `tests/bots/`: `botrunner.ts` plays a whole run
with a bot, `exitbot.ts` and `lootbot.ts` are the two bots, and `botrunner.test.ts`
plays the 300 exit bot runs and the loot report.

**Levels (first part):** the character has a level, saved with the stash. Each
level unlocks its class cards, and the deckbox takes them by the tiered slots above.
The deckbox section shows the level, a "Class · Lvl N" tag on each class card, and on
each empty slot what can still go in. A debug "Gain a level" button stands in for
experience. Rules are in [src/engine/stash.ts](../src/engine/stash.ts) (`slotTiers`,
`tiersFit`, `deckboxSlots`, `gainLevel`), and the cards each level unlocks are in
[hero.json](../src/data/hero.json).

**Not built:** saving during a run (closing the browser mid-run cancels the run, as
if it never happened), outpost, sleeve containers, shop floors, buying at the
outpost, elements, allies, gaining levels from experience, keeping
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
- The player chooses whenever the choice is in their favor: their own attack with
  advantage, and a monster's attack on them with disadvantage. Their own attack with
  disadvantage always uses the worse card, since choosing would cancel it. A monster's
  attack with advantage uses the better card for it.
- The choice comes before the hit, so the player sees the damage first, then decides
  whether to negate it as usual. Either card can be picked, also the one that hurts more.
- Advantage and disadvantage together cancel out, as in Frosthaven.
- Nothing gives advantage yet. An attack gets it with `"advantage": true` in
  [cards.json](../src/data/cards.json).
- While aiming an attack, targets are labeled "▼ Disadvantage" or "▲ Advantage" above
  their health bar, and the hint says why.
- Both cards drawn count: a x2 or x0 that was drawn but not used still shuffles the deck.
- An empty deck is shuffled at once.
- The miss card is shown as x0.

### Choices made while building the 3D board
Kris has not ruled on these, so they can change.
- "Rarest" means epic and legendary. Epic gear turns its part purple and legendary
  gold, metallic, matching the rarity edge colors on item tiles.
- Parts: helmet the head, body armor the torso, boots the legs, the first hand the
  right arm and blade, the second hand the left arm, the amulet a gem on the chest.
  A two-handed item covers both arms. Rings have no part yet.
- The camera looks down at 56 degrees from the south and frames every revealed hex,
  as the 2D board did.
- The scroll wheel zooms toward the pointer, from 6 units above the table out to 1.6
  times the framed view. The middle button moves the view too.
- A left click on a hex happens when the button is let go, and only if the pointer moved
  6 pixels or less. Further than that, it is a drag and clicks nothing. Cards, items and
  buttons are outside the board, so dragging never affects them.
- Right-drag turns the view around the middle of the screen: a full turn for about 1050
  pixels of mouse movement (turned down from 630 at Kris's request). Q and E turn it a sixth of a turn, so the hexes line up the
  same way after it. They keep the spot in the middle of the screen once the view is
  zoomed or moved, and otherwise frame the whole floor again from the new side.
- Opening a door shows every revealed room whole again, keeping the turn.
- "Reset view" (bottom right of the board, shown once the view is changed) frames
  everything again, facing north. The line "Drag to move · Scroll to zoom · Right-drag
  (or Q and E) to turn" (bottom left) is a tutorial tool tip.
- Enemies turn to face the hero. The hero faces the way it last moved or attacked.
- Loot sacks and supply chests are drawn large, with a faint gold ring, in the middle of their
  hex. They move to the edge of the hex while a miniature stands there, so it does
  not hide them. (Kris found them too small and hard to see at the edge.)
- Notes on free models, licenses and how to fit them are in
  [MODELDESIGN.md](MODELDESIGN.md).

### Floors
Generated (dungeons.json, "The Sunken Reaches"):

| Floor | Rooms | Enemies per room | Exit |
|---|---|---|---|
| 1 | 3 | 1 to 3 | Stairs to floor 2 |
| 2 | Prep room, then 1 | 2 or 3 | Extraction |

The fixed floors (floor1.json and floor2.json) are the same layout as before: three rooms
with 6 enemies, then the prep room and one room with 3.

### Choices made while building random floors
Kris has not ruled on these, so they can change.
- Rooms always keep a wall between them, so the door is the only way through. The door is
  in line with a hex on each side, so it stands straight in its wall.
- A room's door out is placed at least 60% as far from where the hero came in as the
  farthest spot possible, so every room is crossed.
- Rooms are turned and flipped at random. The same shape never comes twice in a row,
  when there is a choice. The prep room is never turned.
- The start is in the quarter of the first room farthest from its door, and the exit in
  the quarter of the last room farthest from the door in.
- Each room's contents are placed one at a time: obstacles, difficult terrain (patches of
  1 to 3), hazards (patches of 1 or 2), traps, chests, then enemies. Anything that breaks
  a rule is taken back:
  - Nothing goes beside a door, the start or the exit.
  - Obstacles never cut a room in two.
  - There is always a way through each room that avoids traps and hazards.
  - Enemies start at least 2 hexes from where the hero comes in, when the room is big
    enough (Kris's rule, see Decided), and never on a chest, trap or hazard.
- Enemies are picked by their chances until the room's budget is spent. Each type has a
  `cost` in enemies.json. Both are 1 for now.
- Amounts are per room, the same for a small room as a large one.
- Hazardous terrain: 1 damage each time it is entered, not when jumped over. Shields do
  not reduce it, and an enemy killed by it gives no experience, as with traps.
- Floor 1 has 1 to 3 enemies a room and floor 2 has 2 or 3, which brings the exit bot to
  79%, close to Kris's 80%. 1 or 2 on floor 1 gave 95%.
- The prep room is the one from floor2.json, with its door moved level with the start. The
  shape's rows now start one row higher, which put the old door 5 moves away. The data
  checks caught it: they check that the free move reaches every hex and the door.
- The data checks also try three seeds of every generated floor, so a plan that can never
  be built shows up in the editor at once.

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

### Choices made while building rests
Kris has not ruled on these, so they can change.
- Exposed is the only debuff so far, so it is all a cleanse removes. New effects
  join the list of debuffs (`DEBUFFS` in effects.ts) to be cleansed.
- The long rest also refreshes spent items on the rest turn, after the heal, as it
  did before.
- While resting, discards can still be spent to negate attacks, since no card is set
  aside any more. If that leaves one discard by the rest turn, it is lost without
  asking. If it leaves none, nothing is lost or recovered.
- A short rest cannot be cancelled once its card is drawn. Otherwise the player could
  look, cancel and rest again for a free redraw.
- A redraw that would bring health to 0 is not offered: its button is grayed out and
  says why.
- The redraw cost is health lost directly, not an attack, so shields do not reduce it.
- In the dev build, `window.game.act` plays an action, and `window.game.load` replaces
  the game state to set up a scene, for testing in the browser.

### Choices made while building targets and ranges
Kris has not ruled on these, so they can change.
- The proposed attack names each target with its attack, advantage or disadvantage,
  and any Shield or Exposed on it. Clicking another enemy changes the target.
- Hexes are shaded whether or not a unit stands there, but never obstacles or walls.
- An enemy's reach follows its real movement rules: it never enters closed doors or
  the hero's hex, and cannot stop on another enemy. The outline and shading include
  routes through traps, since it takes them when that is its only way to attack.
- A trap deals an enemy the same 3 damage as the hero, and an enemy killed by one
  still drops its loot.
- After an attack step, the enemy waits for the player to respond (negate, items or
  choosing a modifier), then carries on with its next step.
- Colors: the hero's range a faint red, an enemy's attack area a deeper red (darker
  without moving), and its moves an orange outline. Checked in screenshots of every
  step order, then made stronger so the two reds stand apart.

### Choices made while building undo
Kris has not ruled on these, so they can change.
- Undo steps last for the hero's turn only. The end of the turn clears them.
- Leaving the prep room by its door cannot be undone, since the door is one-way.
- Just opening a prep room object's window, or a loot window, clears the steps.
  Looking at a sack already opened clears them too.
- An attack used only for its shield or heal, with no target, draws nothing, so it
  can be undone.
- The rule is `undoKind` in [game.ts](../src/engine/game.ts): any action that moves the
  random number generator or draws a modifier is locked automatically, so new random
  effects are covered without listing them.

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
- The belt slot sits between the hands, below the body armor, and a ring slot is
  on each side of the boots (Kris's layout). That took the deckbox's place beside the
  boots, so the deckbox slot moved to the top right, beside the helmet.
- The backpack slot sits with the pockets: pockets, then the belt's slots, then the
  backpack slot, then the backpack's space (Kris's layout).
- Coin drops were not raised, so most shop items cost more than a run brings in.

### Choices made while building levels
Kris has not ruled on these, so they can change.
- The highest level is 3 for now (`maxLevel` in hero.json).
- Four placeholder class cards, two per level. Their names and numbers are first
  guesses:
  - Level 2: Grapple Hook (Attack 3 range 2; Move 3, Shield 1) and Scrap Bulwark
    (Attack 1, Shield 2; Move 3, Heal 2).
  - Level 3: Arc Discharge (Attack 3 on all enemies in range 2, lost; Move 4) and
    Reforged Aegis (Attack 4, Shield 2; Move 3, Heal 3, lost).
- A lower card may use a higher slot. At level 3, two level 2 cards fit: one in the
  "Lvl 3 or less" slot, one in the "Lvl 2 or less".
- Sorting: class cards take the lowest slot that fits them, highest level first.
  Found cards then take the lowest slots left. The empty slots that remain are shown,
  highest first. Once 7 class cards are in, they read "Found card only".
- The class card list below the deckbox is sorted highest level first. Cards that
  cannot go in right now are grayed out and moved to the end (Kris's rule).
- A found card can fill a higher slot when the lower ones are full. Taking a class
  card out frees that slot again.
- A card that cannot go in says why when hovered, such as "Your deckbox has no slot
  left for a level 3 card. Take out a class card of level 3 or higher first."
- Saves from before levels start at level 1.
- With 11 class cards, the class card list is two rows tall, so on a short window
  the stash screen scrolls.

### Choices made while building loot
Kris has not ruled on these, so they can change.
- No separate item kind file: a kind's items are every item in gear.json with that
  kind, except the starting deckbox. A new item joins every pool that lists its kind.
- Within the kind picked, rarity decides.
- The tests check every slot: a chance above 0 and at most 1, kinds that have items,
  and kind chances that add up to exactly 1. A mistake names the pool and slot.
- A slot has a `name` to read the file by (such as "gear" or "trinket"). It has no
  effect on the game.
- A slot can have a `count` (Kris, 17 December 2026): the number of times it is tried,
  1 if left out. Each try rolls the chance again, so a slot at 0.5 with a count of 4
  gives 0 to 4 drops, 2 on average. The tests check that a count is a whole number,
  1 or more.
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
- The supply chests on floors ($ on the maps) are loot containers too. They are stood
  on to open, and disappear once empty. The reward chest is opened from beside it, and
  stays.
- Chests are meant to feel special next to enemy sacks (Kris's request, 17 December
  2026). Each step up holds about four times the value of the one below, and always
  has at least one item. Measured over 20,000 rolls of each pool:

  | Container | Coins | Items | Gear | Trinkets | No item | Value | Rare or better | Epic or better |
  |---|---|---|---|---|---|---|---|---|
  | Enemy sack | 1.5 to 2.5 | 0.5 | 0.3 | 0.06 | 50% | 6 to 7 | 3% | under 1% |
  | Supply chest | 6 | 1.5 | 1.05 | 0.35 | 0% | 31 | 31% | 5% |
  | Reward chest | 9 | 2.5 | 1.3 | 0.75 | 0% | 60 | 68% | 21% |

  ("Gear" is what is worn or held. Not consumables, trinkets, cards or sleeves.)
- Supply chest: 4 to 8 coins, rarity improvement 0.35.
  - Gear slot: always holds something. 90% gear (weapons and body armor 0.15 each;
    helmets, boots, held items, belts and backpacks 0.12; amulets and rings 0.05).
  - Trinket slot: holds something half the time. Trinket 0.7, consumable 0.1, and
    card, sleeve, ring and amulet 0.05 each.
- Reward chest: 6 to 12 coins, rarity improvement 0.75.
  - Gear slot: always, all gear, deckboxes included.
  - Trinket slot: always. Trinket 0.7, and consumable, card and sleeve 0.1 each.
  - A third slot of anything, about evenly: half the time.
- Enemy sacks are one slot at 0.5. The prep room shop is one slot at 1 with a count of
  3, 0.1 for each of its ten kinds, and never offers the same item twice.
- Trinkets are worth the most per space, so the trinket slot raised the chests' value
  by about 10 to 15% over the version without slots.
- An earlier version (same day) had a pool-wide loot list of relative weights
  ("likeliness") that slots could "favor". Each slot now has its own table instead
  (Kris's choice), and the numbers are true odds.
- The loot report has a "Loot pools" table with these numbers, including gear and
  trinkets per roll, worked out again from lootpools.json each time it runs.
- Sacks and supply chests hold 5x5 and reward chests 6x6, so everything rolled
  fits. (Supply chests were 4x4, which a warmaul did not fit in.)
- A sack can also be opened before playing a card, if the hero is already on it.
- The prep room chest is opened from the hex beside it, like the other prep room
  objects, and does not interrupt a move. (Kris's rule.)
- Partway through a move, a sack's or supply chest's button reads "Open {name} and end
  movement". It ends the move and opens the window in one click.
- Only one copy of a card can be in a deckbox.
- Taking armor off lowers health by the same amount it added, but never below 1.
  So taking it off and on again never heals.
- The deckbox cannot be swapped during a run, and class cards cannot be taken out.
- An empty sack also disappears when the turn ends.
- Item tiles have a colored edge by rarity: green uncommon, blue rare, purple epic,
  orange legendary. The tooltip names the rarity.

### Difficulty
A bot plays 300 runs as part of the tests. It follows Kris's tips: focus one enemy
at a time, keep out of enemy reach, hold back after opening a door, and head for the
exit instead of clearing every room. It looks at the enemy actions revealed each
round, but never at hidden rooms or upcoming modifier draws.

On generated floors (18 December 2026) it extracts in 79% of runs, 17% run out of
cards and 4% are killed. It reaches floor 2 with about 7 health and 4 to 5 cards left,
and a run lasts about 15 rounds. On the fixed floors it extracted in 86% (25% before these tips), with 11%
running out of cards and 3% killed, reaching floor 2 with about 6 health and 4 to 5 cards. It takes loot from sacks but never equips it, so the drop from 89%
came from chests no longer giving an item automatically.
Kris wants it quick and easy for now, to keep testing fast.

### Loot bot
A second bot style, for tuning loot. It opens every door, empties every sack, chest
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
After the better chests (17 December 2026, 200 runs): 63% extracted, 37%
ran out of cards. It ended with about 131 coins' worth of loot, 23 of it coins. Of
the items held: 943 common, 617 uncommon, 258 rare, 43 epic, 5 legendary.
With loot slots (17 December 2026, 200 runs): 62% extracted, 38% ran out of cards.
It ended with about 126 coins' worth, 22 of it coins. Of the items held: 961 common,
559 uncommon, 244 rare, 25 epic, 8 legendary. Chests roll more gear now, which the
bot equips or drops for better finds.
With a table per slot (17 December 2026, 200 runs): 65% extracted, 34% ran out of
cards, about 135 coins' worth carried. Of the items held: 958 common, 529 uncommon,
286 rare, 30 epic, 6 legendary. (Within normal variation of the run before.)
On generated floors, tuned to about 80% for the exit bot (18 December 2026, 200 runs):
56% extracted, 43% ran out of cards, 2% killed, about 114 coins' worth carried (132 when
it extracted), 20 of it coins. Of the items held: 830 common, 511 uncommon, 231 rare,
25 epic, 10 legendary.
The bot never fills a hand while the other holds a two-handed item. Two warmauls in
one chest had it swapping them forever.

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
11. What are the real level 2 and level 3 class cards? The four in the game are
    placeholders (see "Choices made while building levels").
12. How long should a dungeon take at most? A player can stop early, as in any
    extraction game, but there should be a cap. Longer dungeons may need better prep
    room rewards.

## Proposed
- Area attacks (hex shapes, as in Gloomhaven and Frosthaven). The hover would shade
  every hex the shape could cover, in any turn of the shape, from every hex the
  enemy could be on at that step.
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
- Scale a room's enemy budget and amounts by its size, so a great hall is not as empty as a
  small chamber with the same numbers.
- Check the "rare gear is enough" rule with the bot: let it play the easiest dungeon
  with gear capped at rare, and aim for a set extraction rate.
- The easiest dungeon should still be worth playing for experienced players, since it
  is where they rebuild gear after losing it.

## Next steps

### 1. Test random floors
Kris plays generated floors, looks at many with "Show rooms" and the editor's preview, and
adjusts the room shapes and each floor's amounts.

### 2. Test loot
Kris plays it and adjusts the pools, rarities and prices.

### 3. Test items
Kris plays with the new items, belts, consumables and the Sell window, and tunes
values and abilities.

### 4. Look of the game
Kris plays on the 3D board. Then choose an art style (for example low-poly, or a
painted-miniature look) and an original look for the setting and the hero, before
real models replace the placeholders.

### 5. Levels and outpost
- Levels 1 to 3, with a choice of class cards at each new level. Done: the tiered
  deckbox, unlocking, and swapping at the stash. Still to come: experience leading
  to levels, the choice made on levelling up, and the real level 2 and 3 cards.
- The outpost: not planned yet.

### Later
Class card selection may move to its own window at the stash, once the list grows
(Kris, 17 December 2026). For now it scrolls.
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
