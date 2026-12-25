import { describe, expect, it } from 'vitest';
import { generateRandomSeed, mulberry32 } from '../src/utils/prng';

describe('prng (mulberry32)', () => {
  it('produces identical sequences for the same seed', () => {
    const a = mulberry32(482913);
    const b = mulberry32(482913);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = mulberry32(111111);
    const b = mulberry32(222222);
    expect(a()).not.toBe(b());
  });

  it('outputs numbers strictly within [0, 1)', () => {
    const rng = mulberry32(99999);
    for (let i = 0; i < 100; i += 1) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('generates positive 6-digit random seeds', () => {
    const seed = generateRandomSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(100000);
    expect(seed).toBeLessThan(1000000);
  });
});
