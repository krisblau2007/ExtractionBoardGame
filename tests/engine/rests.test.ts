import { describe, expect, it } from 'vitest';
import { HERO } from '../../src/engine/data';
import { DEBUFFS } from '../../src/engine/effects';
import { apply, turnOrder } from '../../src/engine/game';
import { redrawCost, whyNotRedraw } from '../../src/engine/rests';
import { arena, foe, HUSK, rig, rigMods, run } from '../helpers';

describe('short rests', () => {
  it('gives 28 turns from 7 cards with short rests and no lost halves', () => {
    let s = arena();
    let turns = 0;
    while (s.phase !== 'failed') {
      if (s.hand.length) { s = run(s, { type: 'playCard', card: s.hand[0] }, { type: 'endTurn' }); turns++; }
      else s = run(s, { type: 'shortRest' }, { type: 'shortRestConfirm' });
    }
    expect(turns).toBe(28);
    expect(s.failReason).toBe('You ran out of cards.');
  });

  it('short rest shows the card drawn, and loses it only once confirmed', () => {
    const s = arena((a) => { a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge']; });
    const t = apply(s, { type: 'shortRest' });
    expect(t.phase).toBe('shortRest');
    expect(t.discard).toContain(t.shortRest!.card);
    expect(t.lost).toEqual([]);
    expect(() => apply(t, { type: 'playCard', card: 'rivet-lance' })).toThrow();
    const u = apply(t, { type: 'shortRestConfirm' });
    expect([u.phase, u.lost, u.hand.length, u.discard, u.shortRest, u.round]).toEqual(['choose', [t.shortRest!.card], 2, [], null, 1]);
  });

  it('short rest redraws cost 1, 2, 3 health and never draw the card shown', () => {
    const s = arena((a) => { a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge']; a.hero.hp = 12; });
    let t = apply(s, { type: 'shortRest' });
    let paid = 0;
    for (const cost of [1, 2, 3]) {
      expect(redrawCost(t)).toBe(cost);
      const shown = t.shortRest!.card;
      t = apply(t, { type: 'shortRestRedraw' });
      paid += cost;
      expect(t.shortRest!.card).not.toBe(shown);
      expect([t.hero.hp, t.shortRest!.redraws]).toEqual([12 - paid, cost]);
    }
    // 6 health left and the next costs 4; then 2 left and a redraw of 5 would kill.
    t = apply(t, { type: 'shortRestRedraw' });
    expect(t.hero.hp).toBe(2);
    expect(whyNotRedraw(t)).toMatch(/would kill you/);
    expect(() => apply(t, { type: 'shortRestRedraw' })).toThrow(/would kill you/);
    expect(apply(t, { type: 'shortRestConfirm' }).lost).toEqual([t.shortRest!.card]);
  });
});

describe('long rests', () => {
  it('long rest heals on its turn, then loses the card chosen there, and takes a round', () => {
    const s = arena((a) => { a.hero.hp = 5; a.discard = ['rivet-lance', 'arc-crossbow']; a.hand = []; });
    const t = apply(s, { type: 'longRest' });
    // No card is chosen when committing: the choice waits for the rest turn.
    expect([t.phase, t.hero.hp, t.discard, t.lost]).toEqual(['rest', 5 + HERO.longRestHeal, ['rivet-lance', 'arc-crossbow'], []]);
    expect(turnOrder(t)[0]).toMatchObject({ who: 'hero', action: 'Long rest' });
    expect(() => apply(t, { type: 'restLose', card: 'bulwark-surge' })).toThrow('Choose a discarded card');
    const u = apply(t, { type: 'restLose', card: 'arc-crossbow' });
    expect([u.phase, u.hand, u.lost, u.round]).toEqual(['choose', ['rivet-lance'], ['arc-crossbow'], 2]);
  });

  it('long rest cleanses debuffs first, keeping buffs', () => {
    const s = arena((a) => {
      a.hero.hp = 5; a.discard = ['rivet-lance', 'arc-crossbow']; a.hand = [];
      a.hero.effects = [{ kind: 'exposed', amount: 1, turns: 2 }, { kind: 'exposed', amount: 1, turns: 1 }, { kind: 'shield', amount: 1, turns: 2 }];
    });
    const t = apply(s, { type: 'longRest' });
    expect(t.hero.effects).toEqual([{ kind: 'shield', amount: 1, turns: 2 }]);
    const lines = t.log.slice(-2);
    expect(lines[0]).toBe('You are cleansed of Exposed.');
    expect(lines[1]).toMatch(/^You heal/);
    expect(DEBUFFS).toEqual(['exposed']);
  });

  it('lets a resting hero spend discards on an attack, and the rest loses from what is left', () => {
    const s = arena((a) => {
      a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a);
      a.hand = []; a.discard = ['rivet-lance', 'arc-crossbow', 'bulwark-surge'];
    });
    const t = apply(s, { type: 'longRest' });
    // Spending two leaves one, which the rest loses, so there is nothing to play.
    expect(apply(t, { type: 'defend', lose: ['rivet-lance', 'arc-crossbow'] }).failReason).toBe('You ran out of cards.');
    const u = run(t, { type: 'defend', lose: [] }, { type: 'restLose', card: 'rivet-lance' });
    expect([u.phase, u.hand, u.hero.hp]).toEqual(['choose', ['bulwark-surge', 'arc-crossbow'], HERO.hp]);
  });
});
