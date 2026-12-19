import * as THREE from 'three';
import { key, neighbors, parseKey, type Hex } from '../../engine/hex';
import type { PrepObject, Tile } from '../../engine/types';
import { GEO, MAT } from '../render/materials';
import { COLORS } from '../render/palette';
import { add, SQ3, toWorld } from '../world';

/**
 * How each part of the map is drawn. Every function draws into a group that sits on the middle of its hex, so
 * positions here are relative to that hex.
 */

/** Loot sacks and chests are modeled small, then scaled up so they are easy to spot. */
const LOOT_SCALE = 1.7;
/** A faint gold ring under loot, so it stands out from the floor. */
const LOOT_RING = new THREE.RingGeometry(0.27, 0.32, 28).rotateX(-Math.PI / 2);
const LOOT_RING_MAT = new THREE.MeshBasicMaterial({ color: COLORS.coin, transparent: true, opacity: 0.55, depthWrite: false });

/** A number from 0 to 1 that is always the same for the same text, for small variations between tiles. */
function hash(s: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** A tile and whatever is built on it: rocks, rubble, a trap, hazardous coals, the exit, stairs or a door. Glowing beams go in `beacons`. */
export function drawTile(g: THREE.Group, k: string, t: Tile, tiles: Record<string, Tile>, beacons: THREE.Mesh[]) {
  const pit = t.kind === 'stairs';
  const floor = t.kind === 'difficult' ? MAT.difficult : MAT.floor[Math.floor(hash(k) * 3)];
  add(g, GEO.tileEdge, MAT.edge, 0, pit ? -0.42 : -0.16, 0, undefined, false);
  add(g, GEO.tile, floor, 0, pit ? -0.4 : -0.15, 0, undefined, false);
  if (t.kind === 'obstacle') {
    const r = add(g, GEO.rock, MAT.rock, 0, 0.3, 0, [1.1, 1.3, 1]);
    r.rotation.set(hash(k, 1), hash(k, 2) * 6, hash(k, 3));
    add(g, GEO.rock, MAT.rockDark, 0.35, 0.12, 0.3, [0.5, 0.45, 0.5]).rotation.y = hash(k, 4) * 6;
  } else if (t.kind === 'difficult') {
    for (let i = 0; i < 7; i++) {
      const a = hash(k, i) * Math.PI * 2, d = 0.15 + hash(k, i + 10) * 0.55, s = 0.6 + hash(k, i + 20) * 0.9;
      add(g, GEO.stone, MAT.rubble, Math.cos(a) * d, 0.05 * s, Math.sin(a) * d, [s, s * 0.7, s]).rotation.y = a;
    }
  } else if (t.kind === 'trap') {
    add(g, GEO.plate, MAT.trapPlate, 0, 0.02, 0, undefined, false);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI * 2, d = i === 6 ? 0 : 0.35;
      add(g, GEO.spike, MAT.trap, Math.cos(a) * d, 0.17, Math.sin(a) * d);
    }
  } else if (t.kind === 'hazard') {
    // Smoldering coals on scorched ground. Unlike a trap they stay, so they look like part of the floor.
    add(g, GEO.plate, MAT.scorch, 0, 0.02, 0, [1.4, 1, 1.4], false);
    for (let i = 0; i < 9; i++) {
      const a = hash(k, i) * Math.PI * 2, d = 0.1 + hash(k, i + 10) * 0.6, s = 0.7 + hash(k, i + 20) * 0.8;
      add(g, GEO.stone, MAT.ember, Math.cos(a) * d, 0.04 * s, Math.sin(a) * d, [s, s * 0.5, s]).rotation.y = a;
    }
  } else if (t.kind === 'extraction') {
    const ring = add(g, GEO.ring, MAT.exit, 0, 0.03, 0, undefined, false);
    ring.rotation.x = Math.PI / 2;
    const beam = add(g, GEO.beacon, MAT.beacon, 0, 0.8, 0, undefined, false);
    beam.castShadow = false;
    beacons.push(beam);
    add(g, GEO.box, MAT.exit, 0, 0.12, 0, [0.12, 0.24, 0.12]);
    const head = add(g, GEO.spike, MAT.exit, 0, 0.35, 0, [2.2, 0.8, 2.2]);
    head.rotation.y = Math.PI / 5;
  } else if (t.kind === 'stairs') {
    // Steps down into the next floor, lit along their edges.
    for (let i = 0; i < 4; i++) {
      const top = -0.06 - i * 0.075;
      add(g, GEO.box, MAT.stone, 0, top - 0.2, -0.45 + i * 0.27, [1.25, 0.4, 0.27], false);
      add(g, GEO.box, MAT.stairs, 0, top + 0.005, -0.45 + i * 0.27 + 0.12, [1.2, 0.012, 0.03], false);
    }
  } else if (t.kind === 'door') {
    // Doors sit in a wall, so they run along the line through the missing neighbors.
    const door = new THREE.Group();
    door.rotation.y = -doorAxis(k, tiles);
    g.add(door);
    for (const x of [-0.72, 0.72]) add(door, GEO.post, MAT.doorDark, x, 0.55, 0, [0.9, 1.1, 0.9]);
    add(door, GEO.box, MAT.doorDark, 0, 1.12, 0, [1.6, 0.12, 0.22]);
    if (t.open) {
      const leaf = add(door, GEO.box, MAT.door, -0.62, 0.5, 0.55, [0.1, 0.95, 1.1]);
      leaf.rotation.y = 0.15;
    } else {
      add(door, GEO.box, MAT.door, 0, 0.5, 0, [1.3, 1, 0.12]);
      for (const y of [0.25, 0.75]) add(door, GEO.box, MAT.iron, 0, y, 0, [1.32, 0.07, 0.15]);
      add(door, GEO.coin, MAT.iron, 0.4, 0.5, 0.08, [0.6, 1, 0.6]).rotation.x = Math.PI / 2;
    }
  }
}

/** The world angle of the wall line through a door: the average direction of its missing neighbors. */
export function doorAxis(k: string, tiles: Record<string, Tile>) {
  const h = parseKey(k), p = toWorld(h);
  let c = 0, s = 0;
  for (const n of neighbors(h)) {
    if (tiles[key(n)]) continue;
    const d = toWorld(n).sub(p);
    const a = Math.atan2(d.z, d.x);
    // Doubling the angle makes opposite directions agree, since a wall line has no front or back.
    c += Math.cos(2 * a);
    s += Math.sin(2 * a);
  }
  return c || s ? Math.atan2(s, c) / 2 : 0;
}

/** Low walls on each side of the hex where the map ends, so rooms read like terrain on a table. */
export function drawWalls(g: THREE.Group, h: Hex, tiles: Record<string, Tile>) {
  const p = toWorld(h);
  for (const n of neighbors(h)) {
    if (tiles[key(n)]) continue;
    const d = toWorld(n).sub(p).normalize();
    const mid = d.clone().multiplyScalar(SQ3 / 2);
    const wall = add(g, GEO.box, MAT.wall, mid.x, 0.2, mid.z, [1.04, 0.5, 0.2]);
    wall.rotation.y = Math.atan2(-d.x, -d.z);
    const cap = add(g, GEO.box, MAT.wallTop, mid.x, 0.47, mid.z, [1.04, 0.06, 0.26]);
    cap.rotation.y = wall.rotation.y;
    // A pillar on each corner fills the gaps where walls meet.
    const a = Math.atan2(d.z, d.x);
    for (const side of [-1, 1]) add(g, GEO.post, MAT.wallTop, Math.cos(a + (side * Math.PI) / 6), 0.25, Math.sin(a + (side * Math.PI) / 6), [1, 0.56, 1]);
  }
}

/** A prep room object: the reward chest, the shop, the shrine or the mender. */
export function drawObject(g: THREE.Group, o: PrepObject) {
  if (o.kind === 'rewardChest') {
    add(g, GEO.box, MAT.door, 0, 0.18, 0, [0.75, 0.36, 0.48]);
    for (const x of [-0.3, 0.3]) add(g, GEO.box, MAT.iron, x, 0.19, 0, [0.06, 0.38, 0.5]);
    if (o.used) {
      const lid = add(g, GEO.box, MAT.doorDark, 0, 0.5, -0.3, [0.77, 0.4, 0.08]);
      lid.rotation.x = -0.35;
      add(g, GEO.box, MAT.ink, 0, 0.37, 0, [0.68, 0.02, 0.4], false);
    } else {
      add(g, GEO.box, MAT.chestLid, 0, 0.44, 0, [0.78, 0.16, 0.5]);
      add(g, GEO.box, MAT.coin, 0, 0.32, 0.25, [0.12, 0.14, 0.04]);
    }
  } else if (o.kind === 'shop') {
    for (const x of [-0.5, 0.5]) add(g, GEO.post, MAT.doorDark, x, 0.5, -0.15, [0.4, 1, 0.4]);
    add(g, GEO.box, MAT.door, 0, 0.22, 0.05, [1.1, 0.44, 0.4]);
    for (let i = 0; i < 4; i++) {
      const stripe = add(g, GEO.box, i % 2 ? MAT.bone : MAT.husk, -0.42 + i * 0.28, 1.0, 0.0, [0.28, 0.05, 0.55]);
      stripe.rotation.x = 0.35;
    }
    for (const [x, z] of [[-0.25, 0.1], [0.05, 0.05], [0.3, 0.12]]) add(g, GEO.coin, MAT.coin, x, 0.46, z);
  } else if (o.kind === 'shrine') {
    add(g, GEO.box, MAT.rockDark, 0, 0.2, 0, [0.6, 0.4, 0.6]);
    add(g, GEO.box, MAT.rock, 0, 0.45, 0, [0.42, 0.1, 0.42]);
    const crystal = add(g, GEO.crystal, o.used ? MAT.shrineOff : MAT.shrineOn, 0, 0.82, 0, [1, 1.6, 1]);
    crystal.rotation.y = Math.PI / 4;
  } else {
    add(g, GEO.flask, MAT.mender, 0, 0.3, 0);
    add(g, GEO.post, MAT.mender, 0, 0.62, 0, [0.8, 0.3, 0.8]);
    add(g, GEO.box, MAT.door, 0, 0.8, 0, [0.22, 0.1, 0.22]);
    add(g, GEO.box, MAT.white, 0, 0.32, 0.26, [0.08, 0.24, 0.02]);
    add(g, GEO.box, MAT.white, 0, 0.32, 0.26, [0.24, 0.08, 0.02]);
  }
}

/** A loot sack, or a supply chest as a small crate, on a faint gold ring. Placed by the board, since it can move aside. */
export function drawLoot(chest: boolean) {
  const g = new THREE.Group();
  g.scale.setScalar(LOOT_SCALE);
  const glow = new THREE.Mesh(LOOT_RING, LOOT_RING_MAT);
  glow.position.y = 0.012;
  g.add(glow);
  if (chest) {
    add(g, GEO.box, MAT.door, 0, 0.16, 0, [0.4, 0.32, 0.32]);
    add(g, GEO.box, MAT.doorDark, 0, 0.16, 0, [0.42, 0.06, 0.34]);
    add(g, GEO.coin, MAT.coin, 0, 0.33, 0);
    return g;
  }
  add(g, GEO.sack, MAT.sack, 0, 0.17, 0, [1, 0.9, 1]);
  add(g, GEO.neck, MAT.sackDark, 0, 0.38, 0);
  add(g, GEO.coin, MAT.coin, 0, 0.2, 0.19).rotation.x = Math.PI / 2;
  return g;
}
