import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { neighbors } from '../../src/engine/hex';
import { SQ3, toHex, toWorld } from '../../src/tabletop/world';

const around = (n: number) => Array.from({ length: 2 * n + 1 }, (_, i) => i - n);

describe('positions on the table', () => {
  it('maps the middle of every hex back to that hex', () => {
    for (const q of around(6)) for (const r of around(6)) expect(toHex(toWorld({ q, r }))).toEqual({ q, r });
  });

  it('maps points near the edge of a hex to that hex', () => {
    for (const h of [{ q: 0, r: 0 }, { q: 3, r: -2 }, { q: -4, r: 5 }]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        // The flat sides are SQ3 / 2 from the middle, so 0.8 is just inside in every direction.
        const p = toWorld(h).add(new THREE.Vector3(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8));
        expect(toHex(p)).toEqual(h);
      }
    }
  });

  it('puts neighboring hexes SQ3 apart, so walls halfway between sit on the edge', () => {
    const h = { q: 2, r: 1 };
    for (const n of neighbors(h)) expect(toWorld(h).distanceTo(toWorld(n))).toBeCloseTo(SQ3);
  });
});
