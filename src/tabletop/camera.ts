import * as THREE from 'three';
import { parseKey, type Hex } from '../engine/hex';
import type { Tile } from '../engine/types';
import { toHex, toWorld } from './world';

/** Camera angle above the table, and its field of view. */
const ELEVATION = (56 * Math.PI) / 180;
const FOV = 30;
const TABLE_TOP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * The fixed camera. It looks down from the south at a set angle, and eases to frame every revealed hex.
 * It also turns points on the screen into hexes, and points on the table into places on the screen.
 */
export class TableCamera {
  readonly view = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  /** Called when the framed area changes, with its middle and its size from the middle to each side. */
  onFramed: (center: THREE.Vector3, size: number) => void = () => {};
  /** The revealed part of the table: x0, x1, z0, z1. */
  private bounds: [number, number, number, number] | null = null;
  private sig = '';
  private goal = { pos: new THREE.Vector3(0, 20, 14), target: new THREE.Vector3() };
  private looking = new THREE.Vector3();
  private fitted = false;
  private ray = new THREE.Raycaster();

  /** Sets the hexes to frame: every revealed one. */
  show(tiles: Record<string, Tile>) {
    const pts = Object.entries(tiles).filter(([, t]) => t.revealed).map(([k]) => toWorld(parseKey(k)));
    this.bounds = pts.length
      ? [Math.min(...pts.map((p) => p.x)) - 1, Math.max(...pts.map((p) => p.x)) + 1, Math.min(...pts.map((p) => p.z)) - 1, Math.max(...pts.map((p) => p.z)) + 1]
      : null;
  }

  /** Moves the camera a step toward framing the revealed hexes. It jumps straight there the first time. */
  fit(ms: number) {
    if (!this.bounds) return;
    const [x0, x1, z0, z1] = this.bounds;
    const sig = `${x0},${x1},${z0},${z1},${this.view.aspect.toFixed(3)}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.goal = frame(this.view, x0, x1, z0, z1);
      this.onFramed(this.goal.target, Math.max(x1 - x0, z1 - z0) / 2 + 3);
    }
    const k = this.fitted ? 1 - Math.exp(-ms / 120) : 1;
    this.fitted = true;
    this.view.position.lerp(this.goal.pos, k);
    this.looking.lerp(this.goal.target, k);
    this.view.lookAt(this.looking);
  }

  /** The hex under a point on the page, or one far off the map if the point is above the horizon. */
  hexAt(clientX: number, clientY: number, canvas: HTMLElement): Hex {
    const box = canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), this.view);
    const p = this.ray.ray.intersectPlane(TABLE_TOP, new THREE.Vector3());
    return p ? toHex(p) : { q: 9999, r: 9999 };
  }

  /** Where a point in the scene is on the canvas, in pixels from its top left corner. */
  toScreen(p: THREE.Vector3, canvas: HTMLElement) {
    const n = p.clone().project(this.view);
    return { x: ((n.x + 1) / 2) * canvas.clientWidth, y: ((1 - n.y) / 2) * canvas.clientHeight };
  }
}

/** Frames the box from x0..x1, z0..z1 from the fixed camera angle, as close as it fits. */
function frame(cam: THREE.PerspectiveCamera, x0: number, x1: number, z0: number, z1: number) {
  const target = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const dir = new THREE.Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION));
  const corners = [x0, x1].flatMap((x) => [z0, z1].flatMap((z) => [0, 1].map((y) => new THREE.Vector3(x, y, z))));
  const test = cam.clone();
  const extent = (d: number) => {
    test.position.copy(target).addScaledVector(dir, d);
    test.lookAt(target);
    test.updateMatrixWorld();
    let ys = [Infinity, -Infinity], most = 0;
    for (const c of corners) {
      const n = c.clone().project(test);
      most = Math.max(most, Math.abs(n.x));
      ys = [Math.min(ys[0], n.y), Math.max(ys[1], n.y)];
    }
    return { most: Math.max(most, (ys[1] - ys[0]) / 2), mid: (ys[0] + ys[1]) / 2 };
  };
  // Find the closest distance at which it all fits, then nudge the board's middle to the middle of the screen. Twice, since the nudge changes the fit.
  let d = 13;
  for (let pass = 0; pass < 2; pass++) {
    let lo = 4, hi = 300;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (extent(mid).most > 0.9) lo = mid;
      else hi = mid;
    }
    d = Math.max(hi, 13);
    target.z -= (extent(d).mid * d * Math.tan((FOV * Math.PI) / 360)) / Math.sin(ELEVATION);
  }
  return { pos: target.clone().addScaledVector(dir, d), target };
}
