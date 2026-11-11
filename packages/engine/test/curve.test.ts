import { describe, expect, it } from 'vitest';

import {
  DEFAULT_LEVEL_CURVE,
  EngineError,
  levelForXp,
  levelProgress,
  xpForLevel,
} from '../src/index.js';

describe('level curve', () => {
  it('matches the documented table of the default curve', () => {
    const table: [number, number][] = [
      [1, 0],
      [2, 100],
      [3, 250],
      [4, 450],
      [5, 700],
      [10, 2700],
      [20, 10450],
      [21, 11500],
      [30, 23200],
    ];
    for (const [level, xp] of table) {
      expect(xpForLevel(level)).toBe(xp);
      expect(levelForXp(xp)).toBe(level);
    }
  });

  it('puts a full AWS-sized course (about 10.700 XP) at level 20 and two of them at level 28', () => {
    expect(levelForXp(10_700)).toBe(20);
    expect(levelForXp(21_400)).toBe(28);
  });

  it('is the exact inverse of xpForLevel at and around every boundary', () => {
    for (let level = 1; level <= 300; level++) {
      const start = xpForLevel(level);
      expect(levelForXp(start)).toBe(level);
      if (level > 1) expect(levelForXp(start - 1)).toBe(level - 1);
    }
  });

  it('is monotonic', () => {
    let previous = 0;
    for (let xp = 0; xp < 5000; xp += 7) {
      const level = levelForXp(xp);
      expect(level).toBeGreaterThanOrEqual(previous);
      previous = level;
    }
  });

  it('floors fractions of XP', () => {
    expect(levelForXp(99.9)).toBe(1);
    expect(levelForXp(100.5)).toBe(2);
    expect(levelProgress(100.9).xp).toBe(100);
  });

  it('I1: rejects XP that is negative, NaN, infinite or beyond the safe range', () => {
    const bad = [
      -1,
      -0.5,
      Number.NaN,
      Infinity,
      -Infinity,
      1e20,
      1e300,
      Number.MAX_SAFE_INTEGER + 1,
    ];
    for (const xp of bad) {
      for (const run of [() => levelForXp(xp), () => levelProgress(xp)]) {
        expect(run).toThrow(expect.objectContaining({ code: 'invalid-argument' }) as Error);
      }
    }
  });

  it('I1: rejects levels that are not safe positive integers or whose XP is not exact', () => {
    const bad = [0, -3, 1.5, Number.NaN, Infinity, 2 ** 53, 2 ** 40, 1e300];
    for (const level of bad) {
      expect(() => xpForLevel(level)).toThrow(
        expect.objectContaining({ code: 'invalid-argument' }) as Error,
      );
    }
    // Default curve: level 18.000.000 is exact, 19.000.000 would be above MAX_SAFE_INTEGER.
    const n = 18_000_000n;
    expect(BigInt(xpForLevel(18_000_000))).toBe(100n * (n - 1n) + 25n * (n - 1n) * (n - 2n));
    expect(() => xpForLevel(19_000_000)).toThrow(/MAX_SAFE_INTEGER/);
  });

  it('I1: terminates and is exact at the top of the safe range', () => {
    const max = BigInt(Number.MAX_SAFE_INTEGER);
    const cum = (n: bigint, c: { firstLevelCost: number; costIncrement: number }) =>
      n * BigInt(c.firstLevelCost) + (BigInt(c.costIncrement) * n * (n - 1n)) / 2n;
    for (const curve of [
      DEFAULT_LEVEL_CURVE,
      { firstLevelCost: 1, costIncrement: 1 },
      { firstLevelCost: 1000, costIncrement: 0 },
    ]) {
      const level = levelForXp(Number.MAX_SAFE_INTEGER, curve);
      expect(Number.isSafeInteger(level)).toBe(true);
      expect(cum(BigInt(level) - 1n, curve) <= max).toBe(true);
      expect(cum(BigInt(level), curve) > max).toBe(true);
    }
    // With a cap the result is the cap.
    expect(levelForXp(Number.MAX_SAFE_INTEGER, { ...DEFAULT_LEVEL_CURVE, maxLevel: 5 })).toBe(5);
    // Level 2^53 would not be a safe integer: refused rather than approximated.
    expect(() =>
      levelForXp(Number.MAX_SAFE_INTEGER, { firstLevelCost: 1, costIncrement: 0 }),
    ).toThrow(expect.objectContaining({ code: 'invalid-argument' }) as Error);
  });

  it('I1: finds the exact level around many thresholds, large ones included', () => {
    for (const level of [2, 3, 50, 1_000, 123_456, 1_000_000, 10_000_000, 18_000_000]) {
      const start = xpForLevel(level);
      expect(levelForXp(start)).toBe(level);
      expect(levelForXp(start - 1)).toBe(level - 1);
      expect(levelForXp(start + 1)).toBe(level);
    }
  });

  it('I1: levelProgress needs the exact XP of the next level, so it refuses the very top', () => {
    expect(() => levelProgress(Number.MAX_SAFE_INTEGER)).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }) as Error,
    );
    // With a cap there is no next level, so the top of the range is fine.
    const capped = { ...DEFAULT_LEVEL_CURVE, maxLevel: 5 };
    expect(levelProgress(Number.MAX_SAFE_INTEGER, capped).level).toBe(5);
    expect(levelProgress(1_000_000_000_000).level).toBeGreaterThan(1000);
  });

  it('rejects infinite XP and bad levels', () => {
    expect(() => levelForXp(Number.POSITIVE_INFINITY)).toThrow(EngineError);
    expect(() => xpForLevel(0)).toThrow(EngineError);
    expect(() => xpForLevel(1.5)).toThrow(EngineError);
  });

  it('supports a linear curve (costIncrement 0)', () => {
    const curve = { firstLevelCost: 500, costIncrement: 0 };
    expect(xpForLevel(5, curve)).toBe(2000);
    expect(levelForXp(1999, curve)).toBe(4);
    expect(levelForXp(2000, curve)).toBe(5);
  });

  it('supports a level cap', () => {
    const curve = { ...DEFAULT_LEVEL_CURVE, maxLevel: 5 };
    expect(levelForXp(1_000_000, curve)).toBe(5);
    expect(xpForLevel(5, curve)).toBe(700);
    expect(() => xpForLevel(6, curve)).toThrow(EngineError);
    const progress = levelProgress(900, curve);
    expect(progress).toMatchObject({
      level: 5,
      nextLevelXp: undefined,
      xpToNext: undefined,
      fraction: 1,
      xpIntoLevel: 200,
    });
  });

  it('M3: at the cap xpIntoLevel is limited to the cost of the last level', () => {
    const curve = { ...DEFAULT_LEVEL_CURVE, maxLevel: 5 }; // level 5 costs 100 + 50 * 4 = 300
    expect(levelProgress(700, curve).xpIntoLevel).toBe(0);
    expect(levelProgress(850, curve).xpIntoLevel).toBe(150);
    expect(levelProgress(1000, curve).xpIntoLevel).toBe(300);
    expect(levelProgress(999_999, curve)).toMatchObject({ xpIntoLevel: 300, xp: 999_999 });
    expect(levelProgress(5, { firstLevelCost: 10, costIncrement: 0, maxLevel: 1 })).toMatchObject({
      level: 1,
      xpIntoLevel: 5,
    });
  });

  it('validates the curve parameters', () => {
    const bad = [
      { firstLevelCost: 0, costIncrement: 10 },
      { firstLevelCost: 1.5, costIncrement: 10 },
      { firstLevelCost: 100, costIncrement: -1 },
      { firstLevelCost: 100, costIncrement: 0.5 },
      { firstLevelCost: 100, costIncrement: 10, maxLevel: 0 },
      { firstLevelCost: 1e300, costIncrement: 10 },
      { firstLevelCost: 100, costIncrement: 2 ** 60 },
      { firstLevelCost: 100, costIncrement: 10, maxLevel: 1e300 },
    ];
    for (const curve of bad) {
      expect(() => levelForXp(10, curve)).toThrow(/must be/);
    }
    expect(() => levelForXp(10, { firstLevelCost: 0, costIncrement: 1 })).toThrow(
      expect.objectContaining({ code: 'invalid-curve' }) as Error,
    );
  });

  it('reports progress towards the next level', () => {
    expect(levelProgress(0)).toEqual({
      level: 1,
      xp: 0,
      levelStartXp: 0,
      nextLevelXp: 100,
      xpIntoLevel: 0,
      xpToNext: 100,
      fraction: 0,
    });
    const mid = levelProgress(175);
    expect(mid).toMatchObject({ level: 2, xpIntoLevel: 75, xpToNext: 75, nextLevelXp: 250 });
    expect(mid.fraction).toBeCloseTo(0.5);
  });

  it('is exact for very large XP', () => {
    const xp = xpForLevel(100_000);
    expect(levelForXp(xp)).toBe(100_000);
    expect(levelForXp(xp - 1)).toBe(99_999);
  });
});
