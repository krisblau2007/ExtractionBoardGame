import * as THREE from 'three';
import { COLORS } from './palette';

/**
 * Shapes and materials shared by everything on the table. They are made once and never changed, so a mesh can use
 * them without its own copy. Cylinders with 6 sides are pointy-top hexes, like the map.
 */
export const GEO = {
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

export const MAT = {
  floor: COLORS.floor.map((c) => groundMat(c)),
  edge: groundMat(COLORS.edge),
  difficult: groundMat(COLORS.difficult),
  rock: groundMat(COLORS.rock),
  rockDark: groundMat(COLORS.rockDark),
  rubble: groundMat(COLORS.rubble),
  trap: groundMat(COLORS.trap, { metalness: 0.4, roughness: 0.5 }),
  trapPlate: groundMat(COLORS.trapPlate),
  scorch: groundMat(COLORS.scorch),
  ember: groundMat(COLORS.ember, { emissive: COLORS.ember, emissiveIntensity: 0.9, roughness: 0.6 }),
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
