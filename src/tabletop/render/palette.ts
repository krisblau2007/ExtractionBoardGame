import type { Rarity } from '../../engine/stash';

/**
 * Colors shared across the tabletop: the ground, highlights, team rims and glows.
 * The colors that belong to one miniature only stay with that miniature, in pieces/miniatures.ts.
 */
export const COLORS = {
  floor: [0x34474d, 0x374b51, 0x31444a], edge: 0x172125, difficult: 0x3d4a3f, rock: 0x6f7f82, rockDark: 0x4d5b5e,
  rubble: 0x5c6a5a, trap: 0xe0653a, trapPlate: 0x2a1f1c, scorch: 0x1c1311, ember: 0xff8a1f, door: 0xa8763e, doorDark: 0x6e4a22, iron: 0x3c2812,
  exit: 0x58d6a9, coin: 0xf0c04e, move: 0x7fc4e8, attack: 0xf06a4a, use: 0xf0c04e, threat: 0xd8344f, reach: 0xf0a04e, wall: 0x55666a, wallTop: 0x6b7c80,
  table: 0x17120e, hero: 0xe9dfc7, husk: 0xb4583a, arbalist: 0x8b7bb5, ink: 0x10181b, sack: 0xb08d5b, stone: 0x59686c,
};

/** Placeholder look for the rarest gear: the part of the miniature it covers takes the rarity's color. */
export const RARE_TINT: Partial<Record<Rarity, number>> = { epic: 0xb45fe0, legendary: 0xf0c04e };
