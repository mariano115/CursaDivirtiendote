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

  it('treats negative and NaN XP as zero and floors fractions', () => {
    expect(levelForXp(-50)).toBe(1);
    expect(levelForXp(Number.NaN)).toBe(1);
    expect(levelForXp(99.9)).toBe(1);
    expect(levelForXp(100.5)).toBe(2);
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
    });
  });

  it('validates the curve parameters', () => {
    const bad = [
      { firstLevelCost: 0, costIncrement: 10 },
      { firstLevelCost: 1.5, costIncrement: 10 },
      { firstLevelCost: 100, costIncrement: -1 },
      { firstLevelCost: 100, costIncrement: 0.5 },
      { firstLevelCost: 100, costIncrement: 10, maxLevel: 0 },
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
