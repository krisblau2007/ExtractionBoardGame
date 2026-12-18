import { describe, expect, it } from 'vitest';
import { distance, neighbors, round } from '../../src/engine/hex';

describe('hexes', () => {
  it('rounds to the nearest hex', () => {
    expect(round(1.1, -0.1)).toEqual({ q: 1, r: 0 });
    for (const n of neighbors({ q: 2, r: -3 })) expect(distance({ q: 2, r: -3 }, n)).toBe(1);
  });
});
