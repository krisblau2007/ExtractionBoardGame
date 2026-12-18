import { describe, expect, it } from 'vitest';
import { GEAR, newProfile, type Slot } from '../../../src/engine/stash';
import { rareLook } from '../../../src/tabletop/pieces/miniatures';

describe('rare gear on the hero miniature', () => {
  /** A new character wearing these items. */
  function wearing(...items: [string, Slot][]) {
    const p = newProfile();
    for (const [gear, slot] of items) p.things.push({ uid: `x${p.things.length}`, gear, at: { slot } });
    return p;
  }

  it('shows epic and legendary gear on the part it is worn on', () => {
    expect(rareLook(wearing(['bastion-plate', 'body'], ['servo-greaves', 'boots']))).toEqual({ body: 'epic', boots: 'legendary' });
  });

  it('does not show common, uncommon or rare gear', () => {
    expect(rareLook(wearing(['plated-vest', 'body'], ['warmaul', 'hand-1']))).toEqual({});
  });

  it('shows an epic or legendary two-handed item on both arms', () => {
    GEAR['test-greatblade'] = { ...GEAR.warmaul, id: 'test-greatblade', rarity: 'legendary' };
    try {
      expect(rareLook(wearing(['test-greatblade', 'hand-2']))).toEqual({ 'hand-1': 'legendary', 'hand-2': 'legendary' });
    } finally {
      delete GEAR['test-greatblade'];
    }
  });
});
