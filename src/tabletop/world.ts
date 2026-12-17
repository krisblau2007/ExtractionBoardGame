import * as THREE from 'three';
import { round, type Hex } from '../engine/hex';

/**
 * Where things are on the table. Hexes are 1 across from centre to corner; the tops of the tiles are at height 0.
 * x runs east and z runs south, so a row further down the map is nearer the camera.
 */

export const SQ3 = Math.sqrt(3);
/** Miniatures are modelled about 1 tall, then scaled up to suit the hexes. */
export const MINI_SCALE = 1.45;
/** Height of the health bar above a hex. */
export const TAG_HEIGHT = 1.12 * MINI_SCALE + 0.05;

/** The middle of a hex, on the table top. */
export const toWorld = (h: Hex) => new THREE.Vector3(SQ3 * (h.q + h.r / 2), 0, 1.5 * h.r);

/** The hex a point on the table is in. */
export function toHex(p: THREE.Vector3): Hex {
  const r = p.z / 1.5;
  return round(p.x / SQ3 - r / 2, r);
}

/** Adds a mesh to `parent` at x, y, z, optionally scaled. It receives shadows, and casts them unless `shadow` is false. */
export function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, scale?: [number, number, number], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
