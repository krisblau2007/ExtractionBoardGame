import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inReach } from '../../src/engine/board';
import { CARDS, HERO } from '../../src/engine/data';
import { apply, newRun } from '../../src/engine/game';
import { key, same } from '../../src/engine/hex';
import { rarityOf } from '../../src/engine/loot';
import { GEAR, itemValue, vendorValue, type Thing } from '../../src/engine/stash';
import type { GameState } from '../../src/engine/types';
import { playRun } from './botrunner';
import { poolTable } from './poolstats';

/**
 * Whole games played by the bots, start to finish.
 * The loot bot grabs everything it can before leaving. `npm run loot-report` plays many runs with it and
 * writes reports/loot-report.md: what it carried at the end of each run, extracted or not, to tune loot by.
 * Normal test runs only play a few, to check it still works.
 */

describe('the exit bot', () => {
  it('replays identically from the same seed', () => {
    const { s, actions } = playRun(newRun(42));
    expect(actions.reduce(apply, newRun(42))).toEqual(s);
  });

  it('stays consistent over 300 bot runs', () => {
    const tally: Record<string, number> = {};
    let rounds = 0, hp = 0, floor2 = 0, hp2 = 0, cards2 = 0;
    for (let seed = 1; seed <= 300; seed++) {
      let floor = 0;
      const { s } = playRun(newRun(seed), (st) => {
        if (st.floor !== floor) { floor = st.floor; hp2 += st.hero.hp; cards2 += st.hand.length + st.discard.length; }
        const cards = [...st.hand, ...st.discard, ...st.lost, ...(st.active ? [st.active] : [])];
        expect(new Set(cards).size).toBe(cards.length);
        expect(cards).toEqual(expect.arrayContaining(HERO.deck));
        const spots = [st.hero, ...st.enemies].map((u) => key(u.at));
        expect(new Set(spots).size).toBe(spots.length);
        for (const u of st.enemies) {
          expect(['obstacle', 'object']).not.toContain(st.tiles[key(u.at)].kind);
          expect(same(u.at, st.hero.at)).toBe(false);
          expect(inReach(st, u.at, u.at, 0)).toBe(true);
        }
      });
      const k = s.failReason ?? 'Extracted';
      tally[k] = (tally[k] ?? 0) + 1;
      rounds += s.round; hp += s.hero.hp;
      if (s.floor === 1) floor2++;
    }
    console.log(tally, 'average rounds', rounds / 300, 'hp', hp / 300, 'reached floor 2', floor2, 'with hp', hp2 / floor2, 'cards', cards2 / floor2);
    // On generated floors the bot extracts in about 79% of runs (Kris's target is about 80% for now). Kris plays better,
    // so a drop here means the bot, the game or the floor generator broke.
    expect(tally.Extracted).toBeGreaterThan(215);
  }, 120_000);
});


/** What the hero holds at the end: everything carried, apart from the starting deckbox and open containers. */
const haul = (s: GameState) => s.inv.things.filter((t) => !GEAR[t.gear].starter && !('grid' in t.at && t.at.grid.startsWith('loot:')));
const worth = (t: Thing) => (t.gear === 'coins' ? t.count ?? 1 : vendorValue(t));
const nameOf = (t: Thing) => (t.card ? `${CARDS[t.card].name} (card)` : GEAR[t.gear].name);

describe('the loot bot', () => {
  it('plays whole runs without breaking', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { s } = playRun(newRun(seed), () => {}, 'loot');
      expect(['extracted', 'failed']).toContain(s.phase);
    }
  });

  const runs = Number(process.env.LOOT_RUNS ?? 0);
  it.runIf(runs > 0)('writes a loot report', () => {
    const rows: { seed: number; result: string; floor: number; rounds: number; coins: number; value: number; items: Thing[] }[] = [];
    for (let seed = 1; seed <= runs; seed++) {
      const { s } = playRun(newRun(seed), () => {}, 'loot');
      const items = haul(s);
      rows.push({
        seed, result: s.phase === 'extracted' ? 'Extracted' : (s.failReason ?? 'Failed').replace(/\.$/, ''), floor: s.floor + 1, rounds: s.round,
        coins: items.filter((t) => t.gear === 'coins').reduce((n, t) => n + (t.count ?? 1), 0),
        value: items.reduce((n, t) => n + worth(t), 0), items: items.filter((t) => t.gear !== 'coins'),
      });
    }

    const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '-');
    const out = rows.filter((r) => r.result === 'Extracted');
    const results: Record<string, number> = {};
    for (const r of rows) results[r.result] = (results[r.result] ?? 0) + 1;
    const counts = new Map<string, { n: number; rarity: string; value: number }>();
    const rarities: Record<string, number> = {};
    for (const r of rows) for (const t of r.items) {
      const rarity = rarityOf({ gear: t.gear, card: t.card });
      const c = counts.get(nameOf(t)) ?? { n: 0, rarity, value: itemValue(t.gear, t.card) };
      c.n++;
      counts.set(nameOf(t), c);
      rarities[rarity] = (rarities[rarity] ?? 0) + 1;
    }

    const lines = [
      `# Loot report`,
      ``,
      `${runs} runs by the loot bot (seeds 1 to ${runs}), with the loot rules as of ${new Date().toISOString().slice(0, 10)}.`,
      `It explores every room, empties every sack, supply chest and reward chest it can, equips what it finds,`,
      `swaps cheap loot for better, and buys the most valuable item it can afford.`,
      `"Value" is what the stash vendor pays, with coins at face value.`,
      ``,
      `## Results`,
      ``,
      ...Object.entries(results).map(([k, n]) => `- ${k}: ${n} (${Math.round((n / runs) * 100)}%)`),
      ``,
      `| | Extracted | All runs |`,
      `|---|---|---|`,
      `| Average value carried | ${avg(out.map((r) => r.value))} | ${avg(rows.map((r) => r.value))} |`,
      `| Average coins | ${avg(out.map((r) => r.coins))} | ${avg(rows.map((r) => r.coins))} |`,
      `| Average items | ${avg(out.map((r) => r.items.length))} | ${avg(rows.map((r) => r.items.length))} |`,
      `| Average rounds | ${avg(out.map((r) => r.rounds))} | ${avg(rows.map((r) => r.rounds))} |`,
      ``,
      `## Loot pools`,
      ``,
      `Each pool in lootpools.json rolled 20,000 times. Values are what the stash vendor pays, coins at face value.`,
      ``,
      ...poolTable(),
      ``,
      `## Items by rarity (all runs)`,
      ``,
      ...['common', 'uncommon', 'rare', 'epic', 'legendary'].map((r) => `- ${r}: ${rarities[r] ?? 0}`),
      ``,
      `## How often each item was held at the end`,
      ``,
      `| Item | Rarity | Full value | Times |`,
      `|---|---|---|---|`,
      ...[...counts].sort((a, b) => b[1].n - a[1].n).map(([name, c]) => `| ${name} | ${c.rarity} | ${c.value} | ${c.n} |`),
      ``,
      `## Every run`,
      ``,
      `| Seed | Result | Floor | Rounds | Coins | Value | Items |`,
      `|---|---|---|---|---|---|---|`,
      ...rows.map((r) => `| ${r.seed} | ${r.result} | ${r.floor} | ${r.rounds} | ${r.coins} | ${r.value} | ${r.items.map(nameOf).join(', ') || '-'} |`),
      ``,
    ];
    mkdirSync('reports', { recursive: true });
    writeFileSync('reports/loot-report.md', lines.join('\n'));
    console.log(lines.slice(0, 26).join('\n'), '\nFull report: reports/loot-report.md');
  }, 30 * 60_000);
});
