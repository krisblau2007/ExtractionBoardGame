import { describe, expect, it } from 'vitest';
import { CARDS, HERO } from '../../src/engine/data';

describe('cards', () => {
  it('never repeats a basic attack or move', () => {
    for (const c of Object.values(CARDS)) {
      expect(c.attack, c.name).not.toEqual({ amount: HERO.basicAttack, range: 1 });
      expect(c.move, c.name).not.toEqual({ amount: HERO.basicMove });
    }
  });
});
