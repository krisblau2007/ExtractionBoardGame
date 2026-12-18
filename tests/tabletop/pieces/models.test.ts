import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../../src/engine/data';
import { MODELS } from '../../../src/tabletop/pieces/models';

describe('models', () => {
  it('exist for the hero and every enemy', () => {
    for (const type of ['hero', ...Object.keys(ENEMIES)]) expect(MODELS[type], type).toBeDefined();
  });

  it('paint every part and slot with one of their own paints, and use every paint', () => {
    for (const [type, m] of Object.entries(MODELS)) {
      const paints = Object.keys(m.paints);
      for (const p of m.parts) expect(paints, `${type} part`).toContain(p.paint);
      for (const names of Object.values(m.slots ?? {})) for (const n of names) expect(paints, `${type} slot`).toContain(n);
      for (const p of paints) expect(m.parts.some((part) => part.paint === p), `${type} paint ${p}`).toBe(true);
    }
  });
});
