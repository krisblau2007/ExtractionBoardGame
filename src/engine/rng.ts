/** Seeded randomness (mulberry32). The state lives on the holder so runs can be replayed. */
export function next(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const pick = (holder: { rng: number }, n: number) => Math.floor(next(holder) * n);

export function shuffle<T>(holder: { rng: number }, items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = pick(holder, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
