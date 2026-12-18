import type { Slot } from '../../../engine/stash';

/**
 * A placeholder miniature, described as data: the paints it uses and the simple shapes it is made of.
 * The builder in miniatures.ts turns one into a figure. Real models (glTF files) will replace these later.
 * Miniatures are modeled about 1 tall, facing +z, standing on y = 0 (the top of the base is at about 0.08).
 */
export interface Model {
  /** Which side's color the rim of the base shows. */
  team: 'hero' | 'enemy';
  /** Every paint the model uses, by name. Parts with the same paint share one material. */
  paints: Record<string, Paint>;
  parts: Part[];
  /** The paints that show each equipment slot, so rare gear can recolor them. */
  slots?: Partial<Record<Slot, string[]>>;
}

export interface Paint {
  color: number;
  /** 0 to 1. Defaults to 0.15. */
  metalness?: number;
  /** 0 to 1. Defaults to 0.6. */
  roughness?: number;
  /** Makes the paint glow in its own color, this strongly. */
  glow?: number;
}

export interface Part {
  shape: Shape;
  /** The name of one of the model's paints. */
  paint: string;
  /** Position: x (right), y (up), z (forward). */
  at: [number, number, number];
  /** Rotation in radians around x, y and z. */
  turn?: [number, number, number];
  scale?: [number, number, number];
}

/** The simple shapes a placeholder is built from. The numbers follow the Three.js geometry of the same name. */
export type Shape =
  | { box: [width: number, height: number, depth: number] }
  | { sphere: [radius: number, widthSegments: number, heightSegments: number] }
  | { cylinder: [radiusTop: number, radiusBottom: number, height: number, segments: number] }
  | { cone: [radius: number, height: number, segments: number] }
  | { torus: [radius: number, tube: number, radialSegments: number, tubularSegments: number, arc?: number] }
  | { capsule: [radius: number, length: number, capSegments: number, radialSegments: number] }
  | { octahedron: number }
  | { dodecahedron: number };
