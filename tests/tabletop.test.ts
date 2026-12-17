import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { key, neighbors, type Hex } from '../src/engine/hex';
import { GEAR, newProfile, type Slot } from '../src/engine/stash';
import type { Tile } from '../src/engine/types';
import { drawTile } from '../src/tabletop/board/terrain';
import { rareLook } from '../src/tabletop/pieces/miniatures';
import { SQ3, toHex, toWorld } from '../src/tabletop/world';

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

  it('puts neighbouring hexes SQ3 apart, so walls halfway between sit on the edge', () => {
    const h = { q: 2, r: 1 };
    for (const n of neighbors(h)) expect(toWorld(h).distanceTo(toWorld(n))).toBeCloseTo(SQ3);
  });
});

describe('doors', () => {
  /** A door at 0,0 with every neighbour but `missing`. */
  function doorway(missing: Hex[]) {
    const door: Hex = { q: 0, r: 0 };
    const tiles: Record<string, Tile> = { [key(door)]: { kind: 'door', revealed: true } };
    for (const n of neighbors(door)) if (!missing.some((m) => key(m) === key(n))) tiles[key(n)] = { kind: 'floor', revealed: true };
    const g = new THREE.Group();
    drawTile(g, key(door), tiles[key(door)], tiles, []);
    const frame = g.children.find((c) => c instanceof THREE.Group)!;
    return new THREE.Vector3(1, 0, 0).applyQuaternion(frame.quaternion);
  }

  it('run along the wall, through the missing neighbours on each side', () => {
    const dirs = neighbors({ q: 0, r: 0 });
    for (let i = 0; i < 3; i++) {
      const along = doorway([dirs[i], dirs[i + 3]]);
      const wall = toWorld(dirs[i]).normalize();
      expect(Math.abs(along.dot(wall))).toBeCloseTo(1);
    }
  });

  it('face east to west when nothing is missing', () => {
    expect(doorway([]).x).toBeCloseTo(1);
  });
});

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
