import * as THREE from 'three';
import { GEAR, inSlot, type Profile, type Rarity, type Slot } from '../../engine/stash';
import { COLORS, RARE_TINT } from '../render/palette';
import { add, MINI_SCALE } from '../world';

/** Equipment slots shown on the hero miniature. Rings have no part of their own yet. */
const SHOWN_SLOTS: Slot[] = ['helmet', 'body', 'boots', 'hand-1', 'hand-2', 'amulet'];

/** A miniature on its base. Its health bar is separate, in overlay.ts. */
export interface Figure {
  /** Moves from hex to hex. */
  root: THREE.Group;
  /** Turns to face, hops, and tips over on death. */
  body: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  /** The materials of the parts of the hero that show each equipment slot. */
  slots: Partial<Record<Slot, THREE.MeshStandardMaterial[]>>;
}

/** A material for one miniature. Each miniature has its own, so it can flash when hit and fade when it dies. */
function makeMat(mats: THREE.MeshStandardMaterial[], color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, flatShading: true, ...extra });
  // `emissive` is what a hit flash fades back to; `original` is the unpainted look.
  m.userData = { color: m.color.clone(), metalness: m.metalness, roughness: m.roughness, original: m.emissive.clone(), emissive: m.emissive.clone() };
  mats.push(m);
  return m;
}

/** Builds the miniature for a kind of unit. These are placeholder looks, made of simple shapes. */
export function makeFigure(type: string): Figure {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(MINI_SCALE);
  root.add(body);
  const mats: THREE.MeshStandardMaterial[] = [];
  const slots: Figure['slots'] = {};
  const M = (c: number, x?: THREE.MeshStandardMaterialParameters) => makeMat(mats, c, x);

  // The base every miniature stands on, with a rim in its side's colour.
  const team = type === 'hero' ? COLORS.move : COLORS.trap;
  add(body, new THREE.CylinderGeometry(0.4, 0.43, 0.08, 28), M(0x1c2326), 0, 0.04, 0);
  add(body, new THREE.TorusGeometry(0.415, 0.028, 6, 32), M(team, { emissive: team, emissiveIntensity: 0.35 }), 0, 0.07, 0).rotation.x = Math.PI / 2;

  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  if (type === 'hero') {
    // A scavenger-knight in salvaged plate, with a pack of salvage on its back.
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
  } else if (type === 'husk') {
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
  } else if (type === 'arbalist') {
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
  return { root, body, mats, slots };
}

export function disposeFigure(f: Figure) {
  f.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  for (const m of f.mats) m.dispose();
}

/** Puts a figure on a spot, upright, solid and not flashing, as it should be between animations. */
export function stand(f: Figure, at: THREE.Vector3) {
  f.root.position.copy(at);
  f.body.position.set(0, 0, 0);
  f.body.rotation.x = 0;
  for (const m of f.mats) { m.opacity = 1; m.transparent = false; m.emissive.copy(m.userData.emissive); }
}

export function face(f: Figure, to: THREE.Vector3) {
  const dx = to.x - f.root.position.x, dz = to.z - f.root.position.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.01) f.body.rotation.y = Math.atan2(dx, dz);
}

/** The rarity shown on each part of the hero: only epic and legendary gear changes the look. */
export function rareLook(inv: Profile) {
  const look: Partial<Record<Slot, Rarity>> = {};
  for (const slot of SHOWN_SLOTS) {
    const t = inSlot(inv, slot);
    const g = t && GEAR[t.gear];
    if (!g?.rarity || !RARE_TINT[g.rarity]) continue;
    look[slot] = g.rarity;
    if (g.twoHanded) look['hand-1'] = look['hand-2'] = g.rarity;
  }
  return look;
}

/** Epic and legendary gear changes the colour of the part of the hero it is worn on. */
export function dressHero(f: Figure, inv: Profile) {
  const look = rareLook(inv);
  for (const slot of SHOWN_SLOTS) {
    const tint = look[slot] && RARE_TINT[look[slot]!];
    for (const m of f.slots[slot] ?? []) {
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
