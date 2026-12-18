import * as THREE from 'three';
import { GEAR, inSlot, type Profile, type Rarity, type Slot } from '../../engine/stash';
import { COLORS, RARE_TINT } from '../render/palette';
import { add, MINI_SCALE } from '../world';
import { modelFor, type Shape } from './models';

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

/** The Three.js geometry for one of a model's shapes. */
function geometry(shape: Shape): THREE.BufferGeometry {
  if ('box' in shape) return new THREE.BoxGeometry(...shape.box);
  if ('sphere' in shape) return new THREE.SphereGeometry(...shape.sphere);
  if ('cylinder' in shape) return new THREE.CylinderGeometry(...shape.cylinder);
  if ('cone' in shape) return new THREE.ConeGeometry(...shape.cone);
  if ('torus' in shape) return new THREE.TorusGeometry(...shape.torus);
  if ('capsule' in shape) return new THREE.CapsuleGeometry(...shape.capsule);
  if ('octahedron' in shape) return new THREE.OctahedronGeometry(shape.octahedron);
  return new THREE.DodecahedronGeometry(shape.dodecahedron);
}

/** Builds the miniature for a kind of unit, from its model in models/. */
export function makeFigure(type: string): Figure {
  const model = modelFor(type);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(MINI_SCALE);
  root.add(body);
  const mats: THREE.MeshStandardMaterial[] = [];

  // The base every miniature stands on, with a rim in its side's color.
  const team = model.team === 'hero' ? COLORS.move : COLORS.trap;
  add(body, new THREE.CylinderGeometry(0.4, 0.43, 0.08, 28), makeMat(mats, 0x1c2326), 0, 0.04, 0);
  add(body, new THREE.TorusGeometry(0.415, 0.028, 6, 32), makeMat(mats, team, { emissive: team, emissiveIntensity: 0.35 }), 0, 0.07, 0).rotation.x = Math.PI / 2;

  // One material per paint, shared by every part painted with it.
  const paints: Record<string, THREE.MeshStandardMaterial> = {};
  for (const [name, p] of Object.entries(model.paints)) {
    paints[name] = makeMat(mats, p.color, {
      ...(p.metalness !== undefined && { metalness: p.metalness }),
      ...(p.roughness !== undefined && { roughness: p.roughness }),
      ...(p.glow !== undefined && { emissive: p.color, emissiveIntensity: p.glow }),
    });
  }
  for (const part of model.parts) {
    const mat = paints[part.paint];
    if (!mat) throw new Error(`The ${type} model has a part painted "${part.paint}", which is not one of its paints.`);
    const mesh = add(body, geometry(part.shape), mat, ...part.at, part.scale);
    if (part.turn) mesh.rotation.set(...part.turn);
  }

  const slots: Figure['slots'] = {};
  for (const [slot, names] of Object.entries(model.slots ?? {}) as [Slot, string[]][]) slots[slot] = names.map((n) => paints[n]);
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

/** Epic and legendary gear changes the color of the part of the hero it is worn on. */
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
