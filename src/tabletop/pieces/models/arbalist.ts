import { COLORS } from '../../render/palette';
import type { Model } from './model';

/** The Arbalist: a hooded figure with a crossbow. */
export const arbalist: Model = {
  team: 'enemy',
  paints: {
    robe: { color: COLORS.arbalist },
    face: { color: COLORS.ink },
    eye: { color: COLORS.trap, glow: 1.3 },
    wood: { color: 0x6e4a22 },
    bow: { color: COLORS.hero },
    string: { color: 0xd5dde0 },
  },
  parts: [
    // Robe, shoulders and hood
    { shape: { cone: [0.26, 0.62, 10] }, paint: 'robe', at: [0, 0.39, 0] },
    { shape: { sphere: [0.16, 10, 8] }, paint: 'robe', at: [0, 0.68, 0] },
    { shape: { cone: [0.15, 0.32, 10] }, paint: 'robe', at: [0, 0.92, -0.02] },
    // Face in the shadow of the hood, and its eyes
    { shape: { sphere: [0.09, 8, 6] }, paint: 'face', at: [0, 0.8, 0.06] },
    { shape: { box: [0.1, 0.02, 0.02] }, paint: 'eye', at: [0, 0.81, 0.15] },
    // Crossbow: stock, bow and string
    { shape: { box: [0.06, 0.06, 0.45] }, paint: 'wood', at: [0.12, 0.6, 0.25] },
    { shape: { torus: [0.2, 0.02, 6, 16, Math.PI] }, paint: 'bow', at: [0.12, 0.6, 0.42], turn: [Math.PI / 2, 0, 0] },
    { shape: { box: [0.4, 0.01, 0.01] }, paint: 'string', at: [0.12, 0.6, 0.42] },
  ],
};
