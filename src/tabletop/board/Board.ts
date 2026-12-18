import * as THREE from 'three';
import { parseKey, type Hex } from '../../engine/hex';
import type { GameState } from '../../engine/types';
import { COLORS } from '../render/palette';
import { toWorld } from '../world';
import { drawLoot, drawObject, drawTile, drawWalls } from './terrain';

export type Highlight = 'move' | 'trap' | 'attack' | 'use';

/** A flat hex lying on the table, optionally with a hole in it, for highlights. */
function flatHex(outer: number, inner = 0) {
  const pts = (r: number) => Array.from({ length: 6 }, (_, i) => new THREE.Vector2(r * Math.sin((Math.PI / 3) * i), r * Math.cos((Math.PI / 3) * i)));
  const shape = new THREE.Shape(pts(outer));
  if (inner) shape.holes.push(new THREE.Path(pts(inner).reverse()));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
const HL_FILL = flatHex(0.9);
const HL_RING = flatHex(0.9, 0.8);
const HOVER_RING = flatHex(0.93, 0.86);

/**
 * The map: tiles, walls, doors, prep room objects and loot, with the highlights and hover ring drawn on it.
 * It knows nothing about miniatures; the tabletop tells it where they stand when that matters.
 */
export class Board {
  /** Everything the board draws. The tabletop adds it to the scene. */
  readonly root = new THREE.Group();
  private ground = new THREE.Group();
  private marks = new THREE.Group();
  private hoverRing = new THREE.Mesh(HOVER_RING, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  private beacons: THREE.Mesh[] = [];
  /** Loot sacks and chests, by hex. */
  private loot = new Map<string, THREE.Group>();
  private sig = '';

  constructor() {
    this.hoverRing.position.y = 0.02;
    this.hoverRing.visible = false;
    this.root.add(this.ground, this.marks, this.hoverRing);
  }

  /** Rebuilds the tiles, walls, objects and loot when any of them changed. */
  show(s: GameState) {
    const revealed = Object.entries(s.tiles).filter(([, t]) => t.revealed);
    const sacks = Object.values(s.containers).filter((c) => c.kind !== 'rewardChest');
    const sig = JSON.stringify([revealed, s.objects && Object.entries(s.objects).map(([k, o]) => [k, o.kind, o.used]), sacks.map((c) => [c.at, c.kind])]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.ground.clear();
    this.beacons = [];
    for (const [k, t] of revealed) {
      const h = parseKey(k);
      const tile = new THREE.Group();
      tile.position.copy(toWorld(h));
      this.ground.add(tile);
      drawTile(tile, k, t, s.tiles, this.beacons);
      if (s.objects[k]) drawObject(tile, s.objects[k]);
      drawWalls(tile, h, s.tiles);
    }
    this.loot.clear();
    for (const c of sacks) {
      const sack = drawLoot(c.kind === 'chest');
      this.ground.add(sack);
      this.loot.set(c.at, sack);
    }
  }

  /** Loot sits in the middle of its hex, and moves to the edge while a miniature stands on it. */
  placeLoot(occupied: Set<string>) {
    for (const [at, sack] of this.loot) {
      const p = toWorld(parseKey(at));
      const busy = occupied.has(at);
      sack.position.set(p.x + (busy ? 0.48 : 0), 0, p.z + (busy ? 0.42 : 0));
    }
  }

  highlight(hexes: Map<string, Highlight>) {
    for (const m of this.marks.children) ((m as THREE.Mesh).material as THREE.Material).dispose();
    this.marks.clear();
    for (const [k, kind] of hexes) {
      const p = toWorld(parseKey(k));
      const color = COLORS[kind];
      const fill = new THREE.Mesh(HL_FILL, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }));
      const ring = new THREE.Mesh(HL_RING, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
      fill.position.set(p.x, 0.012, p.z);
      ring.position.set(p.x, 0.014, p.z);
      this.marks.add(fill, ring);
    }
  }

  /** Outlines the hex under the pointer, or nothing. */
  hover(h: Hex | null) {
    this.hoverRing.visible = !!h;
    if (h) this.hoverRing.position.set(toWorld(h).x, 0.02, toWorld(h).z);
  }

  /** The extraction beacon breathes. */
  pulse(now: number) {
    const o = 0.14 + 0.08 * Math.sin(now / 500);
    for (const b of this.beacons) (b.material as THREE.MeshBasicMaterial).opacity = o;
  }
}
