import { describe, expect, it } from 'vitest';
import { formatJson, WIDTH } from '../../editor/format';
import { currentData } from '../helpers';

describe('formatting data files', () => {
  const files = Object.entries({ ...currentData(), ...currentData().floors });

  it('keeps the data exactly as it was, and gives the same text when formatted again', () => {
    for (const [name, data] of files) {
      const text = formatJson(data);
      expect(JSON.parse(text), name).toEqual(data);
      expect(formatJson(JSON.parse(text)), name).toBe(text);
    }
  });

  it('keeps short things on one line, and lines within the width where it can', () => {
    expect(formatJson({ a: [1, 2], b: { c: true } })).toBe('{\n  "a": [1, 2],\n  "b": { "c": true }\n}\n');
    for (const [name, data] of files) {
      for (const line of formatJson(data).split('\n')) if (!line.includes('"text"')) expect(line.length, `${name}: ${line}`).toBeLessThanOrEqual(WIDTH);
    }
  });

  it('puts one record per line, with a blank line between kinds, and map rows one per line', () => {
    expect(formatJson([{ kind: 'ring', id: 'a' }, { kind: 'ring', id: 'b' }, { kind: 'boots', id: 'c' }]))
      .toBe('[\n  { "kind": "ring", "id": "a" },\n  { "kind": "ring", "id": "b" },\n\n  { "kind": "boots", "id": "c" }\n]\n');
    expect(formatJson({ rows: ['..', '..'] })).toBe('{\n  "rows": [\n    "..",\n    ".."\n  ]\n}\n');
  });
});
