# Next time

Where we stopped on the night of 10 December 2026. To start the game, run
`npm run dev` and open http://localhost:5173.

## Where we left off

This is Claude's last message before you went to bed.

The prep room is built on floor 2, so refresh the page and start a new run. All 51 tests pass, and I played all three rewards in the browser. I also updated [docs/DESIGN.md](DESIGN.md), including the one-way door rule.

**How it works**
- **Reward:** each run randomly gets one of the three. Stand next to it, then click it or use the gold button.
- **Mender:** the secondary shop. It heals 3 for 3 coins or recovers a lost card for 5, and each purchase raises both prices by 2.
- **Free Move:** a glowing green **∞ Free** card with Move 4 and no attack. The turn ends by itself once you've used all the movement.
- **Confirmation:** playing any other card asks first and says it will be discarded. You can turn this off with the new **Settings** button at the top.
- **Door:** stepping on it removes the Free Move and makes the prep room vanish, so nothing can go back in.

**What I had to make up**
- **Loot:** there were no items or extra cards yet, so I made four of each, with placeholder names. For example, Honed Edge adds 1 to your attacks.
- **Shrine:** it heals 6 and recovers one lost card you choose.
- **Entering with Free Move:** it has initiative 50, so enemies slower than that can act as soon as you open the door.
- **Unclaimed rewards:** you lose them when you leave, with no warning.

Prices and amounts are in [rewards.json](../src/data/rewards.json) and [items.json](../src/data/items.json). With these rewards, the bot extracts in 25% of runs, up from 17%, and floor 2 itself hasn't changed.

## To discuss

### First
1. **Back up the project.** Most of our work has never been committed to git, so it
   exists only on your computer. Should Claude commit it and push it to GitHub?
2. **Play the prep room.** Does the reward feel worth reaching, and are the prices
   right?

### Prep room decisions
3. **Should leaving without your reward ask for confirmation?** One click on the door
   loses it for good. Claude suggests yes.
4. **What if you reach a shop without enough coins?** Items cost 5 to 10, so the shop
   can be worth nothing to a poor player, while the chest and shrine always help.
   Claude suggests giving the shop one cheap or free item.
5. **Should free moves let you wait out debuffs?** Turns pass as you asked, so a
   player can pace the prep room until Exposed wears off, at no cost.
6. **Should Servo Greaves affect Free Move?** The item adds 1 to every move, so
   Free Move currently becomes Move 5.
7. **Should mender prices reset on each floor?** They currently keep rising for the
   whole run. It makes no difference until there is a third floor.

### Bigger decisions
8. **Is the game too hard?** The bot's most common failure is running out of cards.
   If the prep room helps enough, floor 2 can go back to two rooms.
9. **What comes next?** Claude suggests a third floor with the choice to extract or go
   deeper, because that is the heart of an extraction game. The outpost and stash
   would follow, since coins and items are still lost when a run ends.

The other open questions are in [DESIGN.md](DESIGN.md), under "Open questions".
