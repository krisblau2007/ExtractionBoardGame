import { describe, expect, it } from 'vitest';
import { attackEdge, autoKeep, modified } from '../../src/engine/combat';
import { CARDS, HERO, MODIFIERS } from '../../src/engine/data';
import { apply } from '../../src/engine/game';
import { reactions } from '../../src/engine/items';
import type { GameEvent, GameState, Modifier } from '../../src/engine/types';
import { arena, equip, foe, HUSK, rig, rigMods, run } from '../helpers';

describe('combat', () => {
  it('has a 20-card modifier deck and applies modifiers', () => {
    expect(MODIFIERS).toHaveLength(20);
    expect([modified(3, 'miss'), modified(3, 'x2'), modified(1, '-2'), modified(3, '+1')]).toEqual([0, 6, 0, 4]);
  });

  it('gives ranged attacks disadvantage against adjacent targets', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; a.heroMods.draw = ['miss', 'x2']; });
    const t = run(s, { type: 'playCard', card: 'arc-crossbow' });
    t.heroMods.draw = ['miss', 'x2'];
    expect(apply(t, { type: 'attack', basic: false, target: 'husk@1,0' }).enemies[0].hp).toBe(50);
  });

  it('reduces damage with shield', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); });
    const t = run(s, { type: 'playCard', card: 'bulwark-surge' }, { type: 'attack', basic: false, target: null }, { type: 'endTurn' });
    expect(t.hero.hp).toBe(HERO.hp - 1);
  });

  it('adds damage while exposed, except to misses', () => {
    const go = (mod: '0' | 'miss') => {
      const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = Array(20).fill(mod); });
      return run(s, { type: 'playCard', card: 'thruster-leap' }, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    };
    expect(go('0').hero.hp).toBe(HERO.hp - 3);
    expect(go('miss').hero.hp).toBe(HERO.hp);
  });
});

describe('negating attacks', () => {
  /** Two husks about to hit, at the moment the first attack lands. */
  const attacked = (edit: (s: GameState) => void = () => {}) => {
    const s = arena((a) => {
      a.enemies = [foe('husk', { q: 1, r: 0 }), foe('husk', { q: -1, r: 0 })];
      a.hand = ['rivet-lance', 'sweeping-glaive'];
      a.discard = ['arc-crossbow', 'bulwark-surge', 'thruster-leap'];
      rig(a, HUSK.shamble); rigMods(a); edit(a);
    });
    const t = apply(s, { type: 'playCard', card: 'rivet-lance' });
    return apply(t, { type: 'endTurn' });
  };

  it('asks before damage is dealt, once per attack, then ends the round', () => {
    let s = attacked();
    expect([s.phase, s.hero.hp, s.incoming!.damage]).toEqual(['defend', HERO.hp, 2]);
    s = apply(s, { type: 'defend', lose: ['sweeping-glaive'] });
    expect([s.phase, s.hero.hp, s.lost]).toEqual(['defend', HERO.hp, ['sweeping-glaive']]);
    s = apply(s, { type: 'defend', lose: ['arc-crossbow', 'rivet-lance'] });
    expect([s.phase, s.hero.hp, s.round]).toEqual(['choose', HERO.hp, 2]);
    expect(s.discard).toEqual(['bulwark-surge', 'thruster-leap']);
    expect(s.lost).toHaveLength(3);
  });

  it('rejects any other payment', () => {
    const s = attacked();
    for (const lose of [['arc-crossbow'], ['arc-crossbow', 'arc-crossbow'], ['sweeping-glaive', 'arc-crossbow'], ['overcharged-maul']]) {
      expect(() => apply(s, { type: 'defend', lose })).toThrow();
    }
    expect(apply(s, { type: 'defend', lose: [] }).hero.hp).toBe(HERO.hp - 2);
  });

  it('offers items that work when attacked, even without cards to negate with', () => {
    let s = attacked((a) => { equip(a, 'buckler', 'hand-2'); a.discard = ['arc-crossbow']; a.hand = ['rivet-lance']; });
    expect([s.phase, reactions(s).length]).toEqual(['defend', 1]);
    const buckler = s.inv.things.find((t) => t.gear === 'buckler')!.uid;
    s = apply(s, { type: 'useItem', uid: buckler, ability: 0 });
    expect(s.incoming!.damage).toBe(1);
    expect(() => apply(s, { type: 'useItem', uid: buckler, ability: 0 })).toThrow('Spent');
    // The second husk's attack is taken in full: the buckler is spent.
    s = run(s, { type: 'defend', lose: [] });
    expect([s.phase, s.hero.hp]).toEqual(['choose', HERO.hp - 1 - 2]);
  });

  it('does not ask about misses, or when there are not enough cards', () => {
    expect(attacked((a) => { a.enemyMods.draw = Array(20).fill('miss'); }).phase).toBe('choose');
    const poor = attacked((a) => { a.hand = ['rivet-lance']; a.discard = []; });
    expect(poor.hero.hp).toBe(HERO.hp - 4);
  });

  it('works for attacks before the hero acts', () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.lurch); rigMods(a); });
    const t = apply(apply(s, { type: 'playCard', card: 'rivet-lance' }), { type: 'defend', lose: ['arc-crossbow'] });
    expect([t.phase, t.active, t.hero.hp]).toEqual(['act', 'rivet-lance', HERO.hp]);
  });
});

describe('modifier deck', () => {
  /** The events of one kind from an action. */
  const of = <T extends GameEvent['t']>(s: GameState, t: T) => s.events.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);
  /** Cards are drawn from the end of the pile, so the last one listed comes first. */
  const stack = (...mods: Modifier[]) => [...Array<Modifier>(10).fill('0'), ...mods];

  it('shows the draw between the attack and the hit', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = stack('+1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    expect(t.events.map((e) => e.t)).toEqual(['attack', 'draw', 'hit']);
    const [d] = of(t, 'draw');
    expect([d.draw.base, d.draw.drawn, d.draw.kept, d.draw.edge, d.deck.discard]).toEqual([3, ['+1'], 0, null, ['+1']]);
    expect(t.enemies[0].hp).toBe(50 - 4);
  });

  it('gives the hero disadvantage with a ranged attack on an adjacent enemy, keeping the worse card', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'arc-crossbow' });
    s.heroMods.draw = stack('+2', '-1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    const [d] = of(t, 'draw');
    expect([d.draw.drawn, d.draw.kept, d.draw.edge, t.phase]).toEqual([['-1', '+2'], 0, 'disadvantage', 'act']);
    expect(t.enemies[0].hp).toBe(50 - 1);
    expect(t.log.at(-1)).toBe('You hit Rust Husk for 1 (-1, disadvantage: drew -1 and +2).');
  });

  it('draws one card for a ranged attack on an enemy further away', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 3, r: 0 })]; }), { type: 'playCard', card: 'arc-crossbow' });
    s.heroMods.draw = stack('+2', '-1');
    const [d] = of(apply(s, { type: 'attack', basic: false, target: 'husk@3,0' }), 'draw');
    expect([d.draw.drawn, d.draw.edge]).toEqual([['-1'], null]);
  });

  it('lets the player choose the card for an enemy attacking them with disadvantage, either one', () => {
    const s = arena((a) => {
      a.enemies = [foe('arbalist', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = stack('+2', '-1');
      // Walled in, so it cannot step back out of melee before shooting.
      for (const [k, tile] of Object.entries(a.tiles)) if (k !== '0,0' && k !== '1,0') tile.kind = 'obstacle';
    });
    const t = apply(run(s, { type: 'playCard', card: 'rivet-lance' }), { type: 'endTurn' });
    const [d] = of(t, 'draw');
    expect([t.phase, d.draw.side, d.draw.drawn, d.draw.kept, d.draw.edge, t.incoming, t.hero.hp]).toEqual(['pick', 'enemy', ['-1', '+2'], null, 'disadvantage', null, HERO.hp]);
    expect(() => apply(t, { type: 'defend', lose: [] })).toThrow();
    // The worse card for the arbalist: Attack 2 - 1, then the hit can be negated as usual.
    const worse = apply(t, { type: 'pickModifier', index: 0 });
    expect([worse.phase, worse.incoming?.damage, of(worse, 'draw')[0].draw.kept]).toEqual(['defend', 1, 0]);
    // The better card for it is allowed too. Taking the hit ends the round.
    const better = run(t, { type: 'pickModifier', index: 1 });
    expect([better.phase, better.hero.hp, better.round]).toEqual(['choose', HERO.hp - 4, 2]);
  });

  it('lets the hero choose either card with advantage, even the lower one', () => {
    const card = CARDS['rivet-lance'];
    const was = card.attack!;
    card.attack = { ...was, advantage: true };
    try {
      const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
      s.heroMods.draw = stack('-1', '+2');
      const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
      expect([t.phase, t.picking?.draw.drawn, t.picking?.draw.kept, t.enemies[0].hp]).toEqual(['pick', ['+2', '-1'], null, 50]);
      expect(() => apply(t, { type: 'endTurn' })).toThrow();
      expect(() => apply(t, { type: 'pickModifier', index: 2 })).toThrow();
      const u = apply(t, { type: 'pickModifier', index: 1 });
      expect([u.phase, u.picking, u.enemies[0].hp, of(u, 'draw')[0].draw.kept]).toEqual(['act', null, 50 - 2, 1]);
    } finally {
      card.attack = was;
    }
  });

  it('cancels advantage and disadvantage out, and lets the computer keep the better or worse card', () => {
    const at = { q: 0, r: 0 }, next = { q: 1, r: 0 }, far = { q: 3, r: 0 };
    expect([attackEdge(at, next, 3), attackEdge(at, next, 3, true), attackEdge(at, far, 3, true), attackEdge(at, next, 1)]).toEqual(['disadvantage', null, 'advantage', null]);
    expect([autoKeep(2, ['x2', '+1'], 'advantage'), autoKeep(2, ['x2', '+1'], 'disadvantage'), autoKeep(2, ['+1', '+1'], 'disadvantage')]).toEqual([0, 1, 0]);
  });

  for (const mod of ['x2', 'miss'] as const) {
    it(`shuffles the hero's deck at the end of the round after a ${mod === 'miss' ? 'x0' : mod}, not before`, () => {
      const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
      s.heroMods.draw = stack(mod);
      const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
      expect([t.heroMods.reshuffle, t.heroMods.draw.length, t.heroMods.discard]).toEqual([true, 10, [mod]]);
      expect(of(t, 'shuffle')).toEqual([]);
      // run takes the husk's hit, so the round can end.
      const u = run(t, { type: 'endTurn' });
      expect([u.heroMods.reshuffle, u.heroMods.draw.length, u.heroMods.discard, of(u, 'shuffle').map((e) => e.side)]).toEqual([false, 11, [], ['hero']]);
      expect(u.log).toContain('Your modifier deck is shuffled, since a x2 or x0 was drawn.');
    });
  }

  it('does not shuffle after other cards', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = stack('+2');
    const u = run(s, { type: 'attack', basic: false, target: 'husk@1,0' }, { type: 'endTurn' });
    expect([u.heroMods.reshuffle, u.heroMods.draw.length, u.heroMods.discard]).toEqual([false, 10, ['+2']]);
  });

  it("shuffles the enemies' deck at the end of the round after an enemy draws a x2", () => {
    const s = arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; rig(a, HUSK.shamble); rigMods(a); a.enemyMods.draw = stack('x2'); });
    const t = run(s, { type: 'playCard', card: 'rivet-lance' }, { type: 'endTurn' });
    expect([t.round, t.enemyMods.reshuffle, t.enemyMods.draw.length, t.enemyMods.discard]).toEqual([2, false, 11, []]);
  });

  it('shuffles the discards back in at once when the deck runs out', () => {
    const s = run(arena((a) => { a.enemies = [foe('husk', { q: 1, r: 0 })]; }), { type: 'playCard', card: 'rivet-lance' });
    s.heroMods.draw = [];
    s.heroMods.discard = Array(5).fill('+1');
    const t = apply(s, { type: 'attack', basic: false, target: 'husk@1,0' });
    expect(t.events.map((e) => e.t)).toEqual(['attack', 'shuffle', 'draw', 'hit']);
    expect([t.heroMods.draw.length, t.heroMods.discard]).toEqual([4, ['+1']]);
  });
});
