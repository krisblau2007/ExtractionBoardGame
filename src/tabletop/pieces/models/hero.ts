import type { Model } from './model';

/** A scavenger-knight in salvaged plate, with a pack of salvage on its back. */
export const hero: Model = {
  team: 'hero',
  paints: {
    boots: { color: 0x5d6a6e },
    torso: { color: 0xd9cfb4 },
    helm: { color: 0xc9bfa4 },
    armRight: { color: 0x8d9a9c },
    armLeft: { color: 0x8d9a9c },
    blade: { color: 0xcfd8dc, metalness: 0.6, roughness: 0.3 },
    gem: { color: 0x58d6a9, glow: 0.4 },
    visor: { color: 0x58d6a9, glow: 1.2 },
    leather: { color: 0x6e4a22 },
    antenna: { color: 0x3c4a4e, metalness: 0.5 },
  },
  parts: [
    // Legs
    { shape: { box: [0.14, 0.33, 0.17] }, paint: 'boots', at: [-0.1, 0.245, 0] },
    { shape: { box: [0.14, 0.33, 0.17] }, paint: 'boots', at: [0.1, 0.245, 0] },
    // Torso
    { shape: { box: [0.4, 0.2, 0.25] }, paint: 'torso', at: [0, 0.5, 0] },
    { shape: { box: [0.46, 0.17, 0.28] }, paint: 'torso', at: [0, 0.67, 0] },
    // Salvage pack and its antenna
    { shape: { box: [0.3, 0.32, 0.15] }, paint: 'leather', at: [0, 0.62, -0.2] },
    { shape: { cylinder: [0.03, 0.03, 0.4, 6] }, paint: 'antenna', at: [0.1, 0.85, -0.22] },
    // Helmet and visor
    { shape: { sphere: [0.14, 12, 9] }, paint: 'helm', at: [0, 0.88, 0.01] },
    { shape: { box: [0.26, 0.06, 0.1] }, paint: 'helm', at: [0, 0.84, 0.06] },
    { shape: { box: [0.18, 0.035, 0.02] }, paint: 'visor', at: [0, 0.88, 0.14] },
    // Arms
    { shape: { box: [0.11, 0.34, 0.13] }, paint: 'armRight', at: [0.29, 0.56, 0.02] },
    { shape: { box: [0.11, 0.34, 0.13] }, paint: 'armLeft', at: [-0.29, 0.56, 0.02] },
    // Amulet
    { shape: { octahedron: 0.045 }, paint: 'gem', at: [0, 0.68, 0.15] },
    // Sword: blade and hilt
    { shape: { box: [0.05, 0.035, 0.55] }, paint: 'blade', at: [0.29, 0.4, 0.33] },
    { shape: { box: [0.18, 0.04, 0.04] }, paint: 'leather', at: [0.29, 0.4, 0.07] },
  ],
  slots: {
    helmet: ['helm'],
    body: ['torso'],
    boots: ['boots'],
    'hand-1': ['armRight', 'blade'],
    'hand-2': ['armLeft'],
    amulet: ['gem'],
  },
};
