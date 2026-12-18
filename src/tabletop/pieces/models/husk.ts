import { COLORS } from '../../render/palette';
import type { Model } from './model';

/** The Rust Husk: a hunched, rusted lump with glowing eyes. */
export const husk: Model = {
  team: 'enemy',
  paints: {
    rust: { color: COLORS.husk },
    dark: { color: 0x7a3a26 },
    eye: { color: COLORS.coin, glow: 1.4 },
  },
  parts: [
    // Hunched torso
    { shape: { sphere: [0.28, 10, 8] }, paint: 'rust', at: [0, 0.48, -0.02], turn: [0.4, 0, 0], scale: [1, 0.95, 0.8] },
    // Rusted lumps on its back
    { shape: { dodecahedron: 0.1 }, paint: 'dark', at: [-0.12, 0.66, -0.16] },
    { shape: { dodecahedron: 0.08 }, paint: 'dark', at: [0.14, 0.6, -0.18] },
    { shape: { dodecahedron: 0.07 }, paint: 'dark', at: [0.02, 0.74, -0.08] },
    // Head and eyes
    { shape: { sphere: [0.13, 10, 8] }, paint: 'rust', at: [0, 0.66, 0.2] },
    { shape: { sphere: [0.025, 6, 5] }, paint: 'eye', at: [-0.05, 0.69, 0.32] },
    { shape: { sphere: [0.025, 6, 5] }, paint: 'eye', at: [0.05, 0.69, 0.32] },
    // Arms, hanging forward
    { shape: { cylinder: [0.05, 0.07, 0.5, 6] }, paint: 'dark', at: [-0.27, 0.36, 0.12], turn: [0.35, 0, -0.2] },
    { shape: { cylinder: [0.05, 0.07, 0.5, 6] }, paint: 'dark', at: [0.27, 0.36, 0.12], turn: [0.35, 0, 0.2] },
    // Legs
    { shape: { cylinder: [0.06, 0.07, 0.22, 6] }, paint: 'dark', at: [-0.11, 0.19, -0.02] },
    { shape: { cylinder: [0.06, 0.07, 0.22, 6] }, paint: 'dark', at: [0.11, 0.19, -0.02] },
  ],
};
