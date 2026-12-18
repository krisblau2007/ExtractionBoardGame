import { arbalist } from './arbalist';
import { hero } from './hero';
import { husk } from './husk';
import type { Model } from './model';

export type { Model, Paint, Part, Shape } from './model';

/** Every placeholder model, by unit type (the hero, or an enemy's key in enemies.json). */
export const MODELS: Record<string, Model> = { hero, husk, arbalist };

/** A plain gray capsule, for a unit type that has no model yet. */
export const UNKNOWN: Model = {
  team: 'enemy',
  paints: { gray: { color: 0x9aa4a6 } },
  parts: [{ shape: { capsule: [0.2, 0.4, 4, 10] }, paint: 'gray', at: [0, 0.42, 0] }],
};

export const modelFor = (type: string): Model => MODELS[type] ?? UNKNOWN;
