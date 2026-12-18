/**
 * Writes data files in the compact style they are written in by hand: anything that fits on a line stays on one
 * line, objects wrap like text, and lists of records put one record per line. The editor saves with this, so a
 * change to one card changes only that card's lines.
 */

/** Lines are kept to this many characters where possible. */
export const WIDTH = 150;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isContainer = (v: unknown) => typeof v === 'object' && v !== null;

/** The value on one line, with a space inside braces: { "a": 1, "b": [1, 2] }. */
export function compact(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(compact).join(', ')}]`;
  if (isRecord(v)) {
    const entries = Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${compact(x)}`);
    return entries.length ? `{ ${entries.join(', ')} }` : '{}';
  }
  return JSON.stringify(v);
}

const lastLineLength = (s: string) => s.length - s.lastIndexOf('\n') - 1;

/**
 * `indent` is the indentation of the line the value starts on, `col` the column it starts at. `key` is the key
 * it is stored under, for the few keys with a layout of their own. `trail` is how many characters will follow
 * the value on its last line: a comma, or the closing braces of the objects it ends.
 */
function fmt(v: unknown, indent: number, col: number, trail: number, key?: string): string {
  const pad = (n: number) => ' '.repeat(n);
  const one = compact(v);
  // Map rows always go one per line, so the map can be read as a map.
  const rows = key === 'rows' && Array.isArray(v);
  if (!rows && col + one.length + trail <= WIDTH) return one;

  if (Array.isArray(v)) {
    if (!rows && !v.some(isContainer)) {
      // A list of plain values wraps like text.
      const lines: string[] = [];
      let line = '';
      v.forEach((x, i) => {
        const item = compact(x) + (i < v.length - 1 ? ',' : '');
        if (line && indent + 2 + line.length + 1 + item.length > WIDTH) {
          lines.push(line);
          line = item;
        } else line = line ? `${line} ${item}` : item;
      });
      lines.push(line);
      return `[\n${lines.map((l) => pad(indent + 2) + l).join('\n')}\n${pad(indent)}]`;
    }
    return `[\n${v.map((x) => pad(indent + 2) + fmt(x, indent + 2, indent + 2, 1)).join(',\n')}\n${pad(indent)}]`;
  }

  if (isRecord(v)) {
    const entries = Object.entries(v);
    // A record of records, such as the rarities, puts one record per line.
    if (entries.every(([, x]) => isRecord(x))) {
      return `{\n${entries.map(([k, x]) => `${pad(indent + 2)}${JSON.stringify(k)}: ${fmt(x, indent + 2, indent + 4 + JSON.stringify(k).length, 1, k)}`).join(',\n')}\n${pad(indent)}}`;
    }
    // Otherwise the entries wrap like text, continuing two spaces in.
    const cont = indent + 2;
    let out = '{ ';
    let c = col + 2;
    let breakNext = false;
    entries.forEach(([k, x], i) => {
      const keyText = `${JSON.stringify(k)}: `;
      const last = i === entries.length - 1;
      const tail = last ? ' }' : ',';
      // What follows this entry on its line: a comma, or this object's closing brace and what follows the object.
      const after = last ? tail.length + trail : 1;
      const fits = (at: number) => at + keyText.length + compact(x).length + after <= WIDTH;
      if (i > 0) {
        if (!breakNext && fits(c + 1)) { out += ' '; c += 1; } else { out += `\n${pad(cont)}`; c = cont; }
      }
      const text = keyText + (fits(c) ? compact(x) : fmt(x, cont, c + keyText.length, after, k));
      breakNext = text.includes('\n');
      out += text + tail;
      c = breakNext ? lastLineLength(out) : c + text.length + tail.length;
    });
    return out;
  }
  return one;
}

/**
 * The whole file. Its top level always goes one entry per line. In a top-level list of records, a blank line
 * separates records of different kinds (as gear.json groups its items).
 */
export function formatJson(data: unknown): string {
  if (Array.isArray(data)) {
    const parts = data.map((x, i) => {
      const text = `  ${fmt(x, 2, 2, 1)}`;
      const prev = data[i - 1];
      const newKind = i > 0 && isRecord(x) && isRecord(prev) && 'kind' in x && x.kind !== prev.kind;
      return (newKind ? '\n' : '') + text;
    });
    return `[\n${parts.join(',\n')}\n]\n`;
  }
  if (isRecord(data)) {
    const entries = Object.entries(data).map(([k, x]) => `  ${JSON.stringify(k)}: ${fmt(x, 2, 4 + JSON.stringify(k).length, 1, k)}`);
    return `{\n${entries.join(',\n')}\n}\n`;
  }
  return `${compact(data)}\n`;
}
