import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import exposedIcon from '../assets/exposed.png';
import { key, neighbors, parseKey, round, type Hex } from '../engine/hex';
import { GEAR, inSlot, type Profile, type Rarity, type Slot } from '../engine/stash';
import type { Effect, GameEvent, GameState, PrepObject, Tile, Unit } from '../engine/types';

/**
 * Draws the board as a tabletop in 3D: hex tiles, low walls and miniatures, seen from a fixed angled camera.
 * It knows nothing about the rules. Health bars, effect badges and damage numbers are HTML laid over the canvas.
 */

const COLORS = {
  floor: [0x34474d, 0x374b51, 0x31444a], edge: 0x172125, difficult: 0x3d4a3f, rock: 0x6f7f82, rockDark: 0x4d5b5e,
  rubble: 0x5c6a5a, trap: 0xe0653a, trapPlate: 0x2a1f1c, door: 0xa8763e, doorDark: 0x6e4a22, iron: 0x3c2812,
  exit: 0x58d6a9, coin: 0xf0c04e, move: 0x7fc4e8, attack: 0xf06a4a, use: 0xf0c04e, wall: 0x55666a, wallTop: 0x6b7c80,
  table: 0x17120e, hero: 0xe9dfc7, husk: 0xb4583a, arbalist: 0x8b7bb5, ink: 0x10181b, sack: 0xb08d5b, stone: 0x59686c,
};
/** Placeholder look for the rarest gear: the part of the miniature it covers takes the rarity's colour. */
const RARE_TINT: Partial<Record<Rarity, number>> = { epic: 0xb45fe0, legendary: 0xf0c04e };
/** Equipment slots shown on the hero miniature. Rings have no part of their own yet. */
const SHOWN_SLOTS: Slot[] = ['helmet', 'body', 'boots', 'hand-1', 'hand-2', 'amulet'];

export type Highlight = 'move' | 'trap' | 'attack' | 'use';

const SQ3 = Math.sqrt(3);
/** Camera angle above the table, and its field of view. */
const ELEVATION = (56 * Math.PI) / 180;
const FOV = 30;
/** Miniatures are modelled about 1 tall, then scaled up to suit the hexes. */
const MINI_SCALE = 1.45;
/** Loot sacks and caches are modelled small, then scaled up so they are easy to spot. */
const LOOT_SCALE = 1.7;
/** Height of the health bar above a hex. */
const TAG_HEIGHT = 1.12 * MINI_SCALE + 0.05;
/** Hexes are 1 across from centre to corner; the tops of the tiles are at height 0. */
const toWorld = (h: Hex) => new THREE.Vector3(SQ3 * (h.q + h.r / 2), 0, 1.5 * h.r);
/** A number from 0 to 1 that is always the same for the same text, for small variations between tiles. */
function hash(s: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

// Shared geometry and materials for the ground. Cylinders with 6 sides are pointy-top hexes, like the map.
const GEO = {
  tile: new THREE.CylinderGeometry(0.95, 0.95, 0.3, 6),
  tileEdge: new THREE.CylinderGeometry(1, 1, 0.28, 6),
  rock: new THREE.DodecahedronGeometry(0.5, 0),
  stone: new THREE.DodecahedronGeometry(0.12, 0),
  spike: new THREE.ConeGeometry(0.07, 0.28, 5),
  plate: new THREE.CylinderGeometry(0.6, 0.62, 0.04, 6),
  box: new THREE.BoxGeometry(1, 1, 1),
  post: new THREE.CylinderGeometry(0.11, 0.13, 1, 8),
  ring: new THREE.TorusGeometry(0.72, 0.05, 6, 6),
  beacon: new THREE.CylinderGeometry(0.62, 0.62, 1.6, 6, 1, true),
  sack: new THREE.SphereGeometry(0.2, 10, 8),
  neck: new THREE.ConeGeometry(0.1, 0.16, 8),
  coin: new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14),
  crystal: new THREE.OctahedronGeometry(0.2, 0),
  flask: new THREE.SphereGeometry(0.26, 14, 10),
};
const groundMat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, flatShading: true, ...extra });
const MAT = {
  floor: COLORS.floor.map((c) => groundMat(c)),
  edge: groundMat(COLORS.edge),
  difficult: groundMat(COLORS.difficult),
  rock: groundMat(COLORS.rock),
  rockDark: groundMat(COLORS.rockDark),
  rubble: groundMat(COLORS.rubble),
  trap: groundMat(COLORS.trap, { metalness: 0.4, roughness: 0.5 }),
  trapPlate: groundMat(COLORS.trapPlate),
  door: groundMat(COLORS.door),
  doorDark: groundMat(COLORS.doorDark),
  iron: groundMat(COLORS.iron, { metalness: 0.5, roughness: 0.5 }),
  wall: groundMat(COLORS.wall),
  wallTop: groundMat(COLORS.wallTop),
  stone: groundMat(COLORS.stone),
  table: groundMat(COLORS.table, { roughness: 0.95 }),
  exit: groundMat(COLORS.exit, { emissive: COLORS.exit, emissiveIntensity: 0.6 }),
  beacon: new THREE.MeshBasicMaterial({ color: COLORS.exit, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  stairs: groundMat(COLORS.move, { emissive: COLORS.move, emissiveIntensity: 0.35 }),
  coin: groundMat(COLORS.coin, { metalness: 0.7, roughness: 0.3, emissive: 0x3a2a00 }),
  sack: groundMat(COLORS.sack),
  sackDark: groundMat(0x8f6f42),
  husk: groundMat(COLORS.husk),
  bone: groundMat(COLORS.hero),
  shrineOn: groundMat(COLORS.exit, { emissive: COLORS.exit, emissiveIntensity: 0.8 }),
  shrineOff: groundMat(COLORS.rock),
  mender: groundMat(0xc9455a, { roughness: 0.4 }),
  white: groundMat(0xffffff),
  ink: groundMat(COLORS.ink),
  chestLid: groundMat(0xc08a4c),
};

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
/** A faint gold ring under loot, so it stands out from the floor. */
const LOOT_RING = new THREE.RingGeometry(0.27, 0.32, 28).rotateX(-Math.PI / 2);
const LOOT_RING_MAT = new THREE.MeshBasicMaterial({ color: COLORS.coin, transparent: true, opacity: 0.55, depthWrite: false });

function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, scale?: [number, number, number], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

interface View {
  root: THREE.Group;
  /** Turns to face, and tips over on death. */
  body: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  /** The materials of the parts of the hero that show each equipment slot. */
  slots: Partial<Record<Slot, THREE.MeshStandardMaterial[]>>;
  tag: HTMLDivElement;
  bar: HTMLElement;
  num: HTMLElement;
  badges: HTMLElement;
  hp: number;
  max: number;
}

interface Float { el: HTMLDivElement; at: THREE.Vector3; rise: number }

export class Board {
  onHex: (h: Hex) => void = () => {};
  /** Called when the pointer reaches a different hex, or with null when it leaves the board. */
  onHover: (h: Hex | null) => void = () => {};
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  private sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  private ground = new THREE.Group();
  private marks = new THREE.Group();
  private hover = new THREE.Mesh(HOVER_RING, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  private fx = new THREE.Group();
  private beacons: THREE.Mesh[] = [];
  /** Loot sacks and caches, by hex. */
  private sacks = new Map<string, THREE.Group>();
  private units = new Map<string, View>();
  private floats = new Set<Float>();
  private overlay = document.createElement('div');
  private host!: HTMLElement;
  private state: GameState | null = null;
  private groundSig = '';
  private fitSig = '';
  private goal = { pos: new THREE.Vector3(0, 20, 14), target: new THREE.Vector3() };
  private looking = new THREE.Vector3();
  private fitted = false;
  private tickers = new Set<(ms: number) => void>();
  private frame = 0;
  private last = 0;
  private resize?: ResizeObserver;
  private alive = true;

  static async create(host: HTMLElement): Promise<Board> {
    const b = new Board();
    b.host = host;
    b.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    b.renderer.setPixelRatio(window.devicePixelRatio);
    b.renderer.shadowMap.enabled = true;
    b.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = b.renderer.domElement;
    host.appendChild(canvas);
    b.overlay.className = 'board-overlay';
    host.appendChild(b.overlay);

    const pmrem = new THREE.PMREMGenerator(b.renderer);
    b.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    b.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    b.scene.add(new THREE.HemisphereLight(0xcfd8e6, 0x2a2018, 0.9));
    b.sun.castShadow = true;
    b.sun.shadow.mapSize.set(2048, 2048);
    b.sun.shadow.bias = -0.0005;
    b.sun.shadow.normalBias = 0.02;
    b.scene.add(b.sun, b.sun.target);
    add(b.scene, new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), MAT.table, 0, -0.3, 0, undefined, false);
    b.hover.position.y = 0.02;
    b.hover.visible = false;
    b.scene.add(b.ground, b.marks, b.hover, b.fx);

    const ray = new THREE.Raycaster();
    const tableTop = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hexAt = (e: PointerEvent): Hex => {
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), b.camera);
      const p = ray.ray.intersectPlane(tableTop, new THREE.Vector3());
      if (!p) return { q: 9999, r: 9999 };
      const r = p.z / 1.5;
      return round(p.x / SQ3 - r / 2, r);
    };
    let over: string | null = null;
    canvas.addEventListener('pointerdown', (e) => b.onHex(hexAt(e)));
    canvas.addEventListener('pointermove', (e) => {
      const at = hexAt(e);
      const h = b.state?.tiles[key(at)]?.revealed ? at : null;
      const k = h && key(h);
      if (k === over) return;
      over = k;
      b.onHover(h);
      b.hover.visible = !!h;
      if (h) b.hover.position.set(toWorld(h).x, 0.02, toWorld(h).z);
    });
    canvas.addEventListener('pointerleave', () => {
      over = null;
      b.onHover(null);
      b.hover.visible = false;
    });

    b.resize = new ResizeObserver(() => b.sizeToHost());
    b.resize.observe(host);
    b.sizeToHost();
    const loop = (now: number) => {
      if (!b.alive) return;
      const ms = b.last ? Math.min(100, now - b.last) : 16;
      b.last = now;
      for (const tick of [...b.tickers]) tick(ms);
      b.fit(ms);
      b.pulse(now);
      b.renderer.render(b.scene, b.camera);
      b.placeOverlay();
      b.frame = requestAnimationFrame(loop);
    };
    b.frame = requestAnimationFrame(loop);
    return b;
  }

  destroy() {
    this.alive = false;
    cancelAnimationFrame(this.frame);
    this.resize?.disconnect();
    for (const v of this.units.values()) disposeView(v);
    this.units.clear();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }

  /** Where a hex is on screen, in page coordinates: the top of a miniature standing on it. */
  screenOf(h: Hex) {
    if (!this.alive) return { x: 0, y: 0 };
    const p = this.toScreen(toWorld(h).setY(TAG_HEIGHT - 0.2));
    const box = this.renderer.domElement.getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }

  highlight(hexes: Map<string, Highlight>) {
    // After a live code reload, React can still hold the old, destroyed board for a moment.
    if (!this.alive) return;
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

  /** Draws a state immediately. */
  show(s: GameState) {
    if (!this.alive) return;
    this.state = s;
    this.buildGround(s);
    const now = [s.hero, ...s.enemies].filter((u) => u.hp > 0);
    for (const [id, v] of this.units) {
      if (now.some((u) => u.id === id)) continue;
      this.scene.remove(v.root);
      disposeView(v);
      this.units.delete(id);
    }
    for (const u of now) {
      let v = this.units.get(u.id);
      if (!v) {
        v = makeView(u);
        this.units.set(u.id, v);
        this.scene.add(v.root);
        this.overlay.appendChild(v.tag);
      }
      v.root.position.copy(toWorld(u.at));
      v.body.position.set(0, 0, 0);
      v.root.position.y = 0;
      v.body.rotation.x = 0;
      for (const m of v.mats) { m.opacity = 1; m.transparent = false; m.emissive.copy(m.userData.emissive); }
      v.tag.style.display = '';
      setHp(v, u.hp, u.maxHp);
      this.drawEffects(v, u.effects);
      // Enemies keep an eye on the hero.
      if (u.type !== 'hero') face(v, toWorld(s.hero.at));
    }
    const hero = this.units.get(s.hero.id);
    if (hero) dressHero(hero, s.inv);
    // Loot sits in the middle of its hex, and moves to the edge while a miniature stands on it.
    for (const [at, sack] of this.sacks) {
      const p = toWorld(parseKey(at));
      const busy = now.some((u) => key(u.at) === at);
      sack.position.set(p.x + (busy ? 0.48 : 0), 0, p.z + (busy ? 0.42 : 0));
    }
  }

  /** Animates from the state on screen to `next`, reporting turn order changes as they come up. */
  async play(events: GameEvent[], next: GameState, onTurn: (e: GameEvent) => void) {
    for (const e of events) {
      if (!this.alive) return;
      if (e.t === 'order' || e.t === 'turn') {
        onTurn(e);
        await this.tween(400, () => {});
        continue;
      }
      if (e.t === 'reveal') {
        this.show(next);
        continue;
      }
      const v = this.units.get(e.id);
      if (!v) continue;
      if (e.t === 'move') {
        for (const h of e.path) {
          const from = v.root.position.clone();
          const to = toWorld(h);
          face(v, to);
          await this.tween(170, (t) => {
            v.root.position.lerpVectors(from, to, t);
            v.body.position.y = Math.sin(t * Math.PI) * 0.18;
          });
        }
      } else if (e.t === 'attack') {
        const target = this.units.get(e.target);
        if (target) await this.strike(v, target);
      } else if (e.t === 'hit') {
        setHp(v, Math.max(0, v.hp - e.amount), v.max);
        const label = e.mod === 'miss' ? 'Miss' : e.amount === 0 ? 'Blocked' : `-${e.amount}`;
        void this.float(v, e.mod === 'x2' ? `${label}!` : label, e.amount ? '#ff9a7a' : '#d5dde0');
        const x = v.root.position.x;
        const red = new THREE.Color(0xff2a10);
        await this.tween(280, (t) => {
          if (!e.amount) return;
          v.root.position.x = x + Math.sin(t * 25) * 0.07 * (1 - t);
          for (const m of v.mats) m.emissive.copy(m.userData.emissive).lerp(red, 0.7 * (1 - t));
        });
      } else if (e.t === 'effects') {
        this.drawEffects(v, e.effects);
      } else if (e.t === 'heal') {
        setHp(v, Math.min(v.max, v.hp + e.amount), v.max);
        void this.float(v, `+${e.amount}`, '#9be8a8');
        await this.tween(260, () => {});
      } else {
        v.tag.style.display = 'none';
        for (const m of v.mats) m.transparent = true;
        await this.tween(420, (t) => {
          v.body.rotation.x = -t * Math.PI * 0.45;
          v.body.position.y = -t * 0.05;
          for (const m of v.mats) m.opacity = 1 - t * t;
        });
      }
    }
    if (this.alive) this.show(next);
  }

  private async strike(v: View, target: View) {
    const from = v.root.position.clone();
    const to = target.root.position.clone();
    face(v, to);
    const d = from.distanceTo(to);
    if (d > 2) {
      const bolt = add(this.fx, GEO.box, MAT.coin, 0, 0, 0, [0.06, 0.06, 0.35]);
      const a = from.clone().setY(0.6), b = to.clone().setY(0.6);
      bolt.position.copy(a);
      bolt.lookAt(b);
      await this.tween(200, (t) => bolt.position.lerpVectors(a, b, t));
      this.fx.remove(bolt);
    } else {
      const dir = to.clone().sub(from).normalize();
      await this.tween(180, (t) => v.root.position.copy(from).addScaledVector(dir, Math.sin(t * Math.PI) * 0.55));
    }
  }

  private tween(ms: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => {
      let spent = 0;
      const tick = (dt: number) => {
        spent += dt;
        const t = Math.min(1, spent / ms);
        step(t);
        if (t < 1) return;
        this.tickers.delete(tick);
        done();
      };
      if (this.alive) this.tickers.add(tick);
    });
  }

  private async float(v: View, text: string, color: string) {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    this.overlay.appendChild(el);
    const f: Float = { el, at: v.root.position.clone().setY(TAG_HEIGHT + 0.1), rise: 0 };
    this.floats.add(f);
    await this.tween(800, (k) => {
      f.rise = 34 * k;
      el.style.opacity = String(k < 0.6 ? 1 : (1 - k) / 0.4);
    });
    this.floats.delete(f);
    el.remove();
  }

  private sizeToHost() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private toScreen(p: THREE.Vector3) {
    const n = p.clone().project(this.camera);
    const box = this.renderer.domElement;
    return { x: ((n.x + 1) / 2) * box.clientWidth, y: ((1 - n.y) / 2) * box.clientHeight };
  }

  /** Keeps health bars and damage numbers over their miniatures. */
  private placeOverlay() {
    const at = new THREE.Vector3();
    for (const v of this.units.values()) {
      const p = this.toScreen(at.copy(v.root.position).setY(TAG_HEIGHT));
      v.tag.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    }
    for (const f of this.floats) {
      const p = this.toScreen(f.at);
      f.el.style.transform = `translate(${p.x}px, ${p.y - f.rise}px) translate(-50%, -100%)`;
    }
  }

  /** The extraction beacon breathes. */
  private pulse(now: number) {
    const o = 0.14 + 0.08 * Math.sin(now / 500);
    for (const b of this.beacons) (b.material as THREE.MeshBasicMaterial).opacity = o;
  }

  /** Eases the camera to frame every revealed hex. */
  private fit(ms: number) {
    if (!this.state) return;
    const pts = Object.entries(this.state.tiles).filter(([, t]) => t.revealed).map(([k]) => toWorld(parseKey(k)));
    if (!pts.length) return;
    const x0 = Math.min(...pts.map((p) => p.x)) - 1, x1 = Math.max(...pts.map((p) => p.x)) + 1;
    const z0 = Math.min(...pts.map((p) => p.z)) - 1, z1 = Math.max(...pts.map((p) => p.z)) + 1;
    const sig = `${x0},${x1},${z0},${z1},${this.camera.aspect.toFixed(3)}`;
    if (sig !== this.fitSig) {
      this.fitSig = sig;
      this.goal = frame(this.camera, x0, x1, z0, z1);
      const c = this.goal.target, size = Math.max(x1 - x0, z1 - z0) / 2 + 3;
      this.sun.position.set(c.x - 8, 18, c.z + 6);
      this.sun.target.position.copy(c);
      Object.assign(this.sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 60 });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    const k = this.fitted ? 1 - Math.exp(-ms / 120) : 1;
    this.fitted = true;
    this.camera.position.lerp(this.goal.pos, k);
    this.looking.lerp(this.goal.target, k);
    this.camera.lookAt(this.looking);
  }

  /** One icon per kind of effect above the health bar, with its total. */
  private drawEffects(v: View, effects: Effect[]) {
    const total = (kind: Effect['kind']) => effects.filter((e) => e.kind === kind).reduce((n, e) => n + e.amount, 0);
    const shield = total('shield'), exposed = total('exposed');
    v.badges.innerHTML = '';
    if (shield) {
      const b = document.createElement('span');
      b.className = 'badge shield';
      b.innerHTML = `<svg viewBox="-16 -19 32 37" width="22" height="25"><path d="M-13-13L0-17L13-13Q14 9 0 16Q-14 9-13-13Z" fill="#2f6fb0" stroke="#fff" stroke-width="2.5"/></svg><b>${shield}x</b>`;
      v.badges.appendChild(b);
    }
    if (exposed) {
      const b = document.createElement('span');
      b.className = 'badge exposed';
      b.innerHTML = `<img src="${exposedIcon}" alt="Exposed" height="24">${exposed > 1 ? `<b>${exposed}x</b>` : ''}`;
      v.badges.appendChild(b);
    }
  }

  /** Rebuilds the tiles, walls and objects when any of them changed. */
  private buildGround(s: GameState) {
    const revealed = Object.entries(s.tiles).filter(([, t]) => t.revealed);
    const sacks = Object.values(s.containers).filter((c) => c.kind !== 'chest');
    const sig = JSON.stringify([revealed, s.objects && Object.entries(s.objects).map(([k, o]) => [k, o.kind, o.used]), sacks.map((c) => [c.at, c.kind])]);
    if (sig === this.groundSig) return;
    this.groundSig = sig;
    this.ground.clear();
    this.beacons = [];
    const g = this.ground;
    for (const [k, t] of revealed) {
      const h = parseKey(k);
      const p = toWorld(h);
      const tile = new THREE.Group();
      tile.position.copy(p);
      g.add(tile);
      drawTile(tile, k, t, s.tiles, this.beacons);
      if (s.objects[k]) drawObject(tile, s.objects[k]);
      // Low walls where the map ends, so rooms read like terrain on a table.
      for (const n of neighbors(h)) {
        if (s.tiles[key(n)]) continue;
        const d = toWorld(n).sub(p).normalize();
        const mid = p.clone().addScaledVector(d, SQ3 / 2);
        const wall = add(g, GEO.box, MAT.wall, mid.x, 0.2, mid.z, [1.04, 0.5, 0.2]);
        wall.rotation.y = Math.atan2(-d.x, -d.z);
        const cap = add(g, GEO.box, MAT.wallTop, mid.x, 0.47, mid.z, [1.04, 0.06, 0.26]);
        cap.rotation.y = wall.rotation.y;
        // A pillar on each corner fills the gaps where walls meet.
        const a = Math.atan2(d.z, d.x);
        for (const side of [-1, 1]) add(g, GEO.post, MAT.wallTop, p.x + Math.cos(a + (side * Math.PI) / 6), 0.25, p.z + Math.sin(a + (side * Math.PI) / 6), [1, 0.56, 1]);
      }
    }
    this.sacks.clear();
    for (const c of sacks) {
      const sack = new THREE.Group();
      sack.scale.setScalar(LOOT_SCALE);
      g.add(sack);
      drawSack(sack, c.kind === 'cache');
      this.sacks.set(c.at, sack);
    }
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

function drawTile(g: THREE.Group, k: string, t: Tile, tiles: Record<string, Tile>, beacons: THREE.Mesh[]) {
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
    // Doors sit in a wall, so they run along the line through the missing neighbours.
    const axis = doorAxis(k, tiles);
    const door = new THREE.Group();
    door.rotation.y = -axis;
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

/** The world angle of the wall line through a door: the average direction of its missing neighbours. */
function doorAxis(k: string, tiles: Record<string, Tile>) {
  const h = parseKey(k), p = toWorld(h);
  let c = 0, s = 0;
  for (const n of neighbors(h)) {
    if (tiles[key(n)]) continue;
    const d = toWorld(n).sub(p);
    const a = Math.atan2(d.z, d.x);
    c += Math.cos(2 * a);
    s += Math.sin(2 * a);
  }
  return c || s ? Math.atan2(s, c) / 2 : 0;
}

function drawObject(g: THREE.Group, o: PrepObject) {
  if (o.kind === 'chest') {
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

/** A loot sack, or a supply cache as a small crate. */
function drawSack(g: THREE.Group, cache: boolean) {
  const glow = new THREE.Mesh(LOOT_RING, LOOT_RING_MAT);
  glow.position.y = 0.012;
  g.add(glow);
  if (cache) {
    add(g, GEO.box, MAT.door, 0, 0.16, 0, [0.4, 0.32, 0.32]);
    add(g, GEO.box, MAT.doorDark, 0, 0.16, 0, [0.42, 0.06, 0.34]);
    add(g, GEO.coin, MAT.coin, 0, 0.33, 0);
    return;
  }
  add(g, GEO.sack, MAT.sack, 0, 0.17, 0, [1, 0.9, 1]);
  add(g, GEO.neck, MAT.sackDark, 0, 0.38, 0);
  add(g, GEO.coin, MAT.coin, 0, 0.2, 0.19).rotation.x = Math.PI / 2;
}

// ---- Miniatures -------------------------------------------------------------------------------

/** A material for one miniature. Each miniature has its own, so it can flash when hit and fade when it dies. */
function makeMat(mats: THREE.MeshStandardMaterial[], color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, flatShading: true, ...extra });
  // `emissive` is what a hit flash fades back to; `original` is the unpainted look.
  m.userData = { color: m.color.clone(), metalness: m.metalness, roughness: m.roughness, original: m.emissive.clone(), emissive: m.emissive.clone() };
  mats.push(m);
  return m;
}

function makeView(u: Unit): View {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(MINI_SCALE);
  root.add(body);
  const mats: THREE.MeshStandardMaterial[] = [];
  const slots: View['slots'] = {};
  const M = (c: number, x?: THREE.MeshStandardMaterialParameters) => makeMat(mats, c, x);

  // The base every miniature stands on, with a rim in its side's colour.
  const team = u.type === 'hero' ? COLORS.move : COLORS.trap;
  add(body, new THREE.CylinderGeometry(0.4, 0.43, 0.08, 28), M(0x1c2326), 0, 0.04, 0);
  add(body, new THREE.TorusGeometry(0.415, 0.028, 6, 32), M(team, { emissive: team, emissiveIntensity: 0.35 }), 0, 0.07, 0).rotation.x = Math.PI / 2;

  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  if (u.type === 'hero') {
    // A scavenger-knight in salvaged plate, with a pack of salvage on its back. A placeholder look.
    const boots = M(0x5d6a6e), torso = M(0xd9cfb4), helm = M(0xc9bfa4), armR = M(0x8d9a9c), armL = M(0x8d9a9c);
    const blade = M(0xcfd8dc, { metalness: 0.6, roughness: 0.3 }), gem = M(0x58d6a9, { emissive: 0x58d6a9, emissiveIntensity: 0.4 });
    for (const x of [-0.1, 0.1]) add(body, box(0.14, 0.33, 0.17), boots, x, 0.245, 0);
    add(body, box(0.4, 0.2, 0.25), torso, 0, 0.5, 0);
    add(body, box(0.46, 0.17, 0.28), torso, 0, 0.67, 0);
    add(body, box(0.3, 0.32, 0.15), M(0x6e4a22), 0, 0.62, -0.2);
    add(body, new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), M(0x3c4a4e, { metalness: 0.5 }), 0.1, 0.85, -0.22);
    add(body, new THREE.SphereGeometry(0.14, 12, 9), helm, 0, 0.88, 0.01);
    add(body, box(0.26, 0.06, 0.1), helm, 0, 0.84, 0.06);
    add(body, box(0.18, 0.035, 0.02), M(0x58d6a9, { emissive: 0x58d6a9, emissiveIntensity: 1.2 }), 0, 0.88, 0.14);
    add(body, box(0.11, 0.34, 0.13), armR, 0.29, 0.56, 0.02);
    add(body, box(0.11, 0.34, 0.13), armL, -0.29, 0.56, 0.02);
    add(body, new THREE.OctahedronGeometry(0.045), gem, 0, 0.68, 0.15);
    add(body, box(0.05, 0.035, 0.55), blade, 0.29, 0.4, 0.33);
    add(body, box(0.18, 0.04, 0.04), M(0x6e4a22), 0.29, 0.4, 0.07);
    Object.assign(slots, { helmet: [helm], body: [torso], boots: [boots], 'hand-1': [armR, blade], 'hand-2': [armL], amulet: [gem] });
  } else if (u.type === 'husk') {
    const rust = M(COLORS.husk), dark = M(0x7a3a26), eye = M(COLORS.coin, { emissive: COLORS.coin, emissiveIntensity: 1.4 });
    const torso = add(body, new THREE.SphereGeometry(0.28, 10, 8), rust, 0, 0.48, -0.02, [1, 0.95, 0.8]);
    torso.rotation.x = 0.4;
    for (const [x, y, z, s] of [[-0.12, 0.66, -0.16, 0.1], [0.14, 0.6, -0.18, 0.08], [0.02, 0.74, -0.08, 0.07]]) add(body, new THREE.DodecahedronGeometry(s), dark, x, y, z);
    add(body, new THREE.SphereGeometry(0.13, 10, 8), rust, 0, 0.66, 0.2);
    for (const x of [-0.05, 0.05]) add(body, new THREE.SphereGeometry(0.025, 6, 5), eye, x, 0.69, 0.32);
    for (const x of [-0.27, 0.27]) {
      const arm = add(body, new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6), dark, x, 0.36, 0.12);
      arm.rotation.x = 0.35;
      arm.rotation.z = x > 0 ? 0.2 : -0.2;
    }
    for (const x of [-0.11, 0.11]) add(body, new THREE.CylinderGeometry(0.06, 0.07, 0.22, 6), dark, x, 0.19, -0.02);
  } else if (u.type === 'arbalist') {
    const robe = M(COLORS.arbalist), wood = M(0x6e4a22), bow = M(COLORS.hero), eye = M(COLORS.trap, { emissive: COLORS.trap, emissiveIntensity: 1.3 });
    add(body, new THREE.ConeGeometry(0.26, 0.62, 10), robe, 0, 0.39, 0);
    add(body, new THREE.SphereGeometry(0.16, 10, 8), robe, 0, 0.68, 0);
    add(body, new THREE.ConeGeometry(0.15, 0.32, 10), robe, 0, 0.92, -0.02);
    add(body, new THREE.SphereGeometry(0.09, 8, 6), M(COLORS.ink), 0, 0.8, 0.06);
    add(body, box(0.1, 0.02, 0.02), eye, 0, 0.81, 0.15);
    add(body, box(0.06, 0.06, 0.45), wood, 0.12, 0.6, 0.25);
    const arc = add(body, new THREE.TorusGeometry(0.2, 0.02, 6, 16, Math.PI), bow, 0.12, 0.6, 0.42);
    arc.rotation.x = Math.PI / 2;
    add(body, box(0.4, 0.01, 0.01), M(0xd5dde0), 0.12, 0.6, 0.42);
  } else {
    add(body, new THREE.CapsuleGeometry(0.2, 0.4, 4, 10), M(0x9aa4a6), 0, 0.42, 0);
  }

  const tag = document.createElement('div');
  tag.className = 'unit-tag';
  tag.innerHTML = '<div class="badges"></div><div class="hp"><i></i><b></b></div>';
  const view: View = {
    root, body, mats, slots, tag, hp: u.hp, max: u.maxHp,
    badges: tag.querySelector('.badges')!, bar: tag.querySelector('.hp i')!, num: tag.querySelector('.hp b')!,
  };
  return view;
}

function disposeView(v: View) {
  v.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  for (const m of v.mats) m.dispose();
  v.tag.remove();
}

function face(v: View, to: THREE.Vector3) {
  const dx = to.x - v.root.position.x, dz = to.z - v.root.position.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.01) v.body.rotation.y = Math.atan2(dx, dz);
}

function setHp(v: View, hp: number, max: number) {
  v.hp = hp;
  v.max = max;
  v.bar.style.width = `${Math.max(0, hp / max) * 100}%`;
  v.bar.classList.toggle('low', hp / max <= 0.35);
  v.num.textContent = String(hp);
}

/** Epic and legendary gear changes the colour of the part of the hero it is worn on. */
function dressHero(v: View, inv: Profile) {
  const look: Partial<Record<Slot, Rarity>> = {};
  for (const slot of SHOWN_SLOTS) {
    const t = inSlot(inv, slot);
    const g = t && GEAR[t.gear];
    if (!g?.rarity || !RARE_TINT[g.rarity]) continue;
    look[slot] = g.rarity;
    if (g.twoHanded) look['hand-1'] = look['hand-2'] = g.rarity;
  }
  for (const slot of SHOWN_SLOTS) {
    const tint = look[slot] && RARE_TINT[look[slot]!];
    for (const m of v.slots[slot] ?? []) {
      const base = m.userData;
      if (tint) {
        m.color.set(tint);
        m.metalness = 0.85;
        m.roughness = 0.28;
        m.emissive.set(tint).multiplyScalar(0.12);
      } else {
        m.color.copy(base.color);
        m.metalness = base.metalness;
        m.roughness = base.roughness;
        m.emissive.copy(base.original);
      }
      base.emissive = m.emissive.clone();
    }
  }
}
