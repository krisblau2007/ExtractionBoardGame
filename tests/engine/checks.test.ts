import { describe, expect, it } from 'vitest';
import { dataProblems, type DataSet } from '../../src/engine/checks';
import { currentData } from '../helpers';

/** The problems found after breaking a copy of the data. */
const problemsAfter = (edit: (d: DataSet) => void) => {
  const d = currentData();
  edit(d);
  return dataProblems(d);
};

describe('data checks', () => {
  it('find no problems in the data files', () => {
    expect(dataProblems(currentData())).toEqual([]);
  });

  it('report unknown names across files', () => {
    expect(problemsAfter((d) => {
      d.hero.deck[0] = 'no-such-card';
      d.enemies[0].loot = 'no-such-pool';
      d.debug.testItems.push('no-such-item');
      d.gear[0].rarity = 'mythic' as never;
    })).toEqual([
      'Item "starter-deckbox" has an unknown rarity "mythic".',
      'Enemy "husk" uses an unknown loot pool "no-such-pool".',
      'The hero\'s deck has an unknown card "no-such-card".',
      'debug.json has an unknown test item "no-such-item".',
    ]);
  });

  it('report duplicate ids, and cards that only copy the basic actions', () => {
    expect(problemsAfter((d) => {
      d.cards.push({ ...d.cards[0], name: 'Copy' });
      d.cards[1] = { ...d.cards[1], attack: { amount: d.hero.basicAttack, range: 1 }, move: { amount: d.hero.basicMove } };
    })).toEqual([
      'cards.json has two entries with the id "rivet-lance".',
      'Card "arc-crossbow" has an attack that is only the basic attack.',
      'Card "arc-crossbow" has a move that is only the basic move.',
    ]);
  });

  it('report maps with ragged rows, unknown symbols, or a missing exit', () => {
    expect(problemsAfter((d) => {
      const f = d.floors.floor2;
      f.rows = f.rows.map((r) => r.replace('E', '.'));
      f.rows[0] += '?';
    })).toEqual([
      'Floor "floor2" has rows of different lengths. Pad them with spaces (walls).',
      'Floor "floor2" uses the symbol "?", which is not in its legend.',
      'Floor "floor2" is the last floor, so it needs an extraction point.',
    ]);
  });

  it('report loot pool slots that cannot work', () => {
    expect(problemsAfter((d) => {
      d.lootpools.test = { coinsMin: 0, coinsMax: 0, rarityBonus: 0, cards: ['siphon-blade'], slots: [{ name: 'odd', chance: 2, count: 1.5, kinds: { weapon: 0.5, trinket: 0.3, nothing: 0.1 } }] };
    })).toEqual([
      'Pool "test" slot "odd" needs a chance above 0 and at most 1.',
      'Pool "test" slot "odd" needs a count that is a whole number, 1 or more.',
      'Pool "test" slot "odd" lists an item kind "nothing" with nothing in it.',
      'Pool "test" slot "odd" has kind chances adding up to 0.9, not 1.',
      'Pool "test" lists cards but no slot has "card", so they never drop.',
    ]);
  });

  it('report a file shaped so differently that it cannot be checked, without crashing', () => {
    expect(problemsAfter((d) => { d.cards = {} as never; })).toEqual(['cards.json must be a list.']);
    expect(problemsAfter((d) => { d.hero = null as never; })[0]).toMatch(/^The data could not be checked/);
  });
});
