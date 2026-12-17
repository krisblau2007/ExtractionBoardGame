import * as THREE from 'three';
import type { Hex } from '../../engine/hex';
import type { Clock } from '../clock';
import { GEO, MAT } from '../render/materials';
import { add, toWorld } from '../world';
import { face, type Figure } from './miniatures';

/** How miniatures move. Each animation resolves when it has finished. */

/** Hops from hex to hex along the path, turning to face each step. */
export async function walk(clock: Clock, f: Figure, path: Hex[]) {
  for (const h of path) {
    const from = f.root.position.clone();
    const to = toWorld(h);
    face(f, to);
    await clock.tween(170, (t) => {
      f.root.position.lerpVectors(from, to, t);
      f.body.position.y = Math.sin(t * Math.PI) * 0.18;
    });
  }
}

/** A lunge at a target close by, or a bolt flying at one further away. The bolt is drawn in `fx`. */
export async function strike(clock: Clock, fx: THREE.Group, f: Figure, target: Figure) {
  const from = f.root.position.clone();
  const to = target.root.position.clone();
  face(f, to);
  if (from.distanceTo(to) > 2) {
    const bolt = add(fx, GEO.box, MAT.coin, 0, 0, 0, [0.06, 0.06, 0.35]);
    const a = from.clone().setY(0.6), b = to.clone().setY(0.6);
    bolt.position.copy(a);
    bolt.lookAt(b);
    await clock.tween(200, (t) => bolt.position.lerpVectors(a, b, t));
    fx.remove(bolt);
  } else {
    const dir = to.clone().sub(from).normalize();
    await clock.tween(180, (t) => f.root.position.copy(from).addScaledVector(dir, Math.sin(t * Math.PI) * 0.55));
  }
}

/** A shake and a red flash when hurt. It takes as long when not hurt, so a blocked hit still gets its moment. */
export async function flinch(clock: Clock, f: Figure, hurt: boolean) {
  const x = f.root.position.x;
  const red = new THREE.Color(0xff2a10);
  await clock.tween(280, (t) => {
    if (!hurt) return;
    f.root.position.x = x + Math.sin(t * 25) * 0.07 * (1 - t);
    for (const m of f.mats) m.emissive.copy(m.userData.emissive).lerp(red, 0.7 * (1 - t));
  });
}

/** Tips over and fades away. */
export async function topple(clock: Clock, f: Figure) {
  for (const m of f.mats) m.transparent = true;
  await clock.tween(420, (t) => {
    f.body.rotation.x = -t * Math.PI * 0.45;
    f.body.position.y = -t * 0.05;
    for (const m of f.mats) m.opacity = 1 - t * t;
  });
}
