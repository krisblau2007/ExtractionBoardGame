import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { key, neighbors, type Hex } from '../../../src/engine/hex';
import type { Tile } from '../../../src/engine/types';
import { drawTile } from '../../../src/tabletop/board/terrain';
import { toWorld } from '../../../src/tabletop/world';

describe('doors', () => {
  /** A door at 0,0 with every neighbor but `missing`. */
  function doorway(missing: Hex[]) {
    const door: Hex = { q: 0, r: 0 };
    const tiles: Record<string, Tile> = { [key(door)]: { kind: 'door', revealed: true } };
    for (const n of neighbors(door)) if (!missing.some((m) => key(m) === key(n))) tiles[key(n)] = { kind: 'floor', revealed: true };
    const g = new THREE.Group();
    drawTile(g, key(door), tiles[key(door)], tiles, []);
    const frame = g.children.find((c) => c instanceof THREE.Group)!;
    return new THREE.Vector3(1, 0, 0).applyQuaternion(frame.quaternion);
  }

  it('run along the wall, through the missing neighbors on each side', () => {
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
