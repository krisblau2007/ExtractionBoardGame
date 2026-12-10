/** Axial hex coordinates, pointy-top. */
export interface Hex { q: number; r: number }

const DIRS: Hex[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export const key = (h: Hex) => `${h.q},${h.r}`;
export const parseKey = (k: string): Hex => {
  const [q, r] = k.split(',').map(Number);
  return { q, r };
};
export const same = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;
export const neighbors = (h: Hex): Hex[] => DIRS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
export const distance = (a: Hex, b: Hex) =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

/** Map files use rows and columns, with odd rows shifted half a hex right. */
export const fromOffset = (col: number, row: number): Hex => ({ q: col - (row - (row & 1)) / 2, r: row });

export function round(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q), rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq + 0, r: rr + 0 };
}

/** Hexes strictly between a and b. `nudge` settles lines that run exactly along an edge. */
export function between(a: Hex, b: Hex, nudge: number): Hex[] {
  const n = distance(a, b);
  const out: Hex[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    out.push(round(a.q + (b.q - a.q) * t + nudge, a.r + (b.r - a.r) * t + nudge * 0.7));
  }
  return out;
}
