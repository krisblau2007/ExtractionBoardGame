import * as THREE from 'three';
import { parseKey, type Hex } from '../engine/hex';
import type { Tile } from '../engine/types';
import { toHex, toWorld } from './world';

/** Camera angle above the table, and its field of view. */
const ELEVATION = (56 * Math.PI) / 180;
const FOV = 30;
const TABLE_TOP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
/** How far the player can zoom: from this close to the table, out to this many times the framed view. */
const NEAREST = 6;
const FARTHEST = 1.6;
/** One step of Q or E: a sixth of a turn, so the hexes line up the same way after it. */
const TURN_STEP = Math.PI / 3;

/** Where the camera is: the point on the table it looks at, how far back it is, and which way it faces. */
interface View { target: THREE.Vector3; dist: number; turn: number }

/**
 * The camera. It looks down at a set angle and eases to frame every revealed hex. The player can zoom with the
 * scroll wheel (toward the pointer), drag the table to move, and turn the view freely or a sixth of a turn at a time. A newly
 * revealed room frames the view again, keeping the turn.
 * It also turns points on the screen into hexes, and points on the table into places on the screen.
 */
export class TableCamera {
  readonly view = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  /** Called when the framed area changes, with its middle and its size from the middle to each side. */
  onFramed: (center: THREE.Vector3, size: number) => void = () => {};
  /** Called when the player's zoom, move or turn changes, with whether the view is still the framed one. */
  onMoved: (framed: boolean) => void = () => {};
  /** The middle of every revealed hex. */
  private points: THREE.Vector3[] = [];
  /** What `framed` was worked out for: the revealed hexes, and the canvas's shape. */
  private rooms = '';
  private aspect = '';
  /** The view that frames everything revealed, for the current turn. */
  private framed: View = { target: new THREE.Vector3(), dist: 20, turn: 0 };
  /** The player's changes to it. */
  private pan = new THREE.Vector3();
  private zoom = 1;
  private turn = 0;
  /** Where the camera is now, easing toward the goal. */
  private now: View | null = null;
  private ray = new THREE.Raycaster();

  /** Sets the hexes to frame: every revealed one. */
  show(tiles: Record<string, Tile>) {
    this.points = Object.entries(tiles).filter(([, t]) => t.revealed).map(([k]) => toWorld(parseKey(k)));
  }

  /** The view the camera eases toward. */
  private goal(): View {
    return { target: this.framed.target.clone().add(this.pan), dist: this.framed.dist * this.zoom, turn: this.turn };
  }

  /** Moves the camera a step toward its goal. It jumps straight there the first time. */
  fit(ms: number) {
    if (!this.points.length) return;
    const rooms = `${this.points.length},${this.points.reduce((n, p) => n + p.x * 3 + p.z, 0).toFixed(2)}`;
    const aspect = this.view.aspect.toFixed(3);
    if (rooms !== this.rooms || aspect !== this.aspect) {
      // A newly revealed room is shown whole: the player's zoom and move start over. A turn, or a resized window, keeps them.
      if (rooms !== this.rooms) { this.pan.set(0, 0, 0); this.zoom = 1; this.onMoved(this.isFramed()); }
      this.rooms = rooms;
      this.aspect = aspect;
      this.reframe();
    }
    const goal = this.goal();
    if (!this.now) this.now = { target: goal.target.clone(), dist: goal.dist, turn: goal.turn };
    const k = 1 - Math.exp(-ms / 120);
    this.now.target.lerp(goal.target, k);
    this.now.dist += (goal.dist - this.now.dist) * k;
    this.now.turn += (goal.turn - this.now.turn) * k;
    place(this.view, this.now);
  }

  /** Zooms in (`steps` below 0) or out, keeping the table under the pointer where it is. */
  zoomAt(steps: number, clientX: number, clientY: number, canvas: HTMLElement) {
    const before = this.tableAt(clientX, clientY, canvas, this.goal());
    const min = NEAREST / this.framed.dist;
    this.zoom = Math.min(FARTHEST, Math.max(min, this.zoom * Math.pow(1.15, steps)));
    const after = this.tableAt(clientX, clientY, canvas, this.goal());
    if (before && after) this.pan.add(before.sub(after)).setY(0);
    this.onMoved(this.isFramed());
  }

  /** Moves the view so the table under one point of the page goes to another, as if dragging the table. */
  drag(fromX: number, fromY: number, toX: number, toY: number, canvas: HTMLElement) {
    const goal = this.goal();
    const a = this.tableAt(fromX, fromY, canvas, goal), b = this.tableAt(toX, toY, canvas, goal);
    if (a && b) this.pan.add(a.sub(b)).setY(0);
    this.onMoved(this.isFramed());
  }

  /** Turns the view a sixth of a turn, around the middle of the screen: 1 for E, -1 for Q. */
  rotate(by: 1 | -1) {
    if (!this.points.length) return;
    // Zoomed or moved, keep looking at the same spot: the turn changes the framed view's middle, so the move makes up
    // for it. Otherwise the whole floor is framed again from the new side.
    const untouched = this.pan.lengthSq() < 1e-6 && this.zoom === 1;
    const looking = this.goal().target;
    this.turn += by * TURN_STEP;
    this.reframe();
    if (!untouched) this.pan.copy(looking.sub(this.framed.target)).setY(0);
    this.onMoved(this.isFramed());
  }

  /** Turns the view freely by an angle in radians, around the spot in the middle of the screen. */
  turnBy(angle: number) {
    if (!this.points.length || !angle) return;
    // The goal's middle is the framed middle plus the move, so leaving both alone keeps it.
    this.turn += angle;
    this.onMoved(this.isFramed());
  }

  /** Works out the view that frames everything revealed, for the current turn, and lights that area. */
  private reframe() {
    this.framed = frame(this.view, this.points, this.turn);
    const xs = this.points.map((p) => p.x), zs = this.points.map((p) => p.z);
    this.onFramed(this.framed.target, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + 4);
  }

  /** Back to the view that frames everything revealed, facing north as at the start. */
  reset() {
    this.pan.set(0, 0, 0);
    this.zoom = 1;
    this.turn = Math.round(this.turn / (2 * Math.PI)) * 2 * Math.PI;
    if (this.points.length) this.reframe();
    this.onMoved(true);
  }

  private isFramed = () => this.pan.lengthSq() < 1e-6 && this.zoom === 1 && Math.abs(this.turn % (2 * Math.PI)) < 1e-6;

  /** The hex under a point on the page, or one far off the map if the point is above the horizon. */
  hexAt(clientX: number, clientY: number, canvas: HTMLElement): Hex {
    const p = this.tableAt(clientX, clientY, canvas);
    return p ? toHex(p) : { q: 9999, r: 9999 };
  }

  /** The point on the table under a point on the page, seen from the camera as it is or from another view. */
  private tableAt(clientX: number, clientY: number, canvas: HTMLElement, from?: View) {
    const box = canvas.getBoundingClientRect();
    let cam = this.view;
    if (from) {
      cam = this.view.clone();
      place(cam, from);
    }
    this.ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), cam);
    return this.ray.ray.intersectPlane(TABLE_TOP, new THREE.Vector3());
  }

  /** Where a point in the scene is on the canvas, in pixels from its top left corner. */
  toScreen(p: THREE.Vector3, canvas: HTMLElement) {
    const n = p.clone().project(this.view);
    return { x: ((n.x + 1) / 2) * canvas.clientWidth, y: ((1 - n.y) / 2) * canvas.clientHeight };
  }
}

/** The way from the target back to the camera. A turn of 0 looks north, from the south. */
const backward = (turn: number) => new THREE.Vector3(Math.sin(turn) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn) * Math.cos(ELEVATION));

function place(cam: THREE.PerspectiveCamera, v: View) {
  cam.position.copy(v.target).addScaledVector(backward(v.turn), v.dist);
  cam.lookAt(v.target);
  cam.updateMatrixWorld();
}

/** Frames every hex around `points` from the camera angle and turn, as close as it fits. */
function frame(cam: THREE.PerspectiveCamera, points: THREE.Vector3[], turn: number): View {
  // Each hex's corners, at the floor and at miniature height, so nothing is cut off.
  const corners = points.flatMap((p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dz]) => [0, 1].map((y) => new THREE.Vector3(p.x + dx, y, p.z + dz))));
  const xs = points.map((p) => p.x), zs = points.map((p) => p.z);
  const target = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2);
  const test = cam.clone();
  const extent = (dist: number) => {
    place(test, { target, dist, turn });
    let lo = Infinity, hi = -Infinity, most = 0;
    for (const c of corners) {
      const n = c.clone().project(test);
      most = Math.max(most, Math.abs(n.x));
      lo = Math.min(lo, n.y);
      hi = Math.max(hi, n.y);
    }
    return { most: Math.max(most, (hi - lo) / 2), mid: (lo + hi) / 2 };
  };
  // Find the closest distance at which it all fits, then nudge the board's middle to the middle of the screen. Twice,
  // since the nudge changes the fit.
  const away = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
  let dist = 13;
  for (let pass = 0; pass < 2; pass++) {
    let lo = 4, hi = 300;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (extent(mid).most > 0.9) lo = mid;
      else hi = mid;
    }
    dist = Math.max(hi, 13);
    target.addScaledVector(away, -(extent(dist).mid * dist * Math.tan((FOV * Math.PI) / 360)) / Math.sin(ELEVATION));
  }
  return { target, dist, turn };
}
