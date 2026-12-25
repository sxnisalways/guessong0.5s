/**
 * Deterministic 32-bit PRNG (Mulberry32).
 * Given the same integer seed, produces the exact same sequence in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a positive 6-digit random seed suitable for shareable URLs.
 */
export function generateRandomSeed(): number {
  return Math.floor(100000 + Math.random() * 900000);
}
