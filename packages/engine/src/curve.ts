import { EngineError } from './errors.js';

/**
 * Global level curve (docs/adr/0005). Going from level `n` to `n + 1` costs
 * `firstLevelCost + costIncrement * (n - 1)` XP, so the cumulative XP needed to reach level `n` is
 * `(n - 1) * firstLevelCost + costIncrement * (n - 1) * (n - 2) / 2`. Level 1 needs 0 XP.
 *
 * All the arithmetic is exact (it is done with `bigint` and checked against
 * `Number.MAX_SAFE_INTEGER`): a call whose result would not be an exact safe integer throws
 * `EngineError('invalid-argument')` instead of returning an approximation.
 */
export interface LevelCurve {
  /** XP to go from level 1 to level 2. Positive safe integer. */
  readonly firstLevelCost: number;
  /** Extra XP each following level costs over the previous one. Non-negative safe integer. */
  readonly costIncrement: number;
  /** Optional cap. At the cap, progress to the next level is full. */
  readonly maxLevel?: number | undefined;
}

export const DEFAULT_LEVEL_CURVE: LevelCurve = { firstLevelCost: 100, costIncrement: 50 };

/** Where a total of XP sits on the curve. */
export interface LevelProgressInfo {
  readonly level: number;
  /** Total XP (floored, never negative). */
  readonly xp: number;
  /** Cumulative XP at which this level starts. */
  readonly levelStartXp: number;
  /** Cumulative XP of the next level, or `undefined` at the cap. */
  readonly nextLevelXp: number | undefined;
  /**
   * XP gained inside the current level. With `maxLevel`, at the cap it never exceeds the cost of
   * the last level (`firstLevelCost + costIncrement * (maxLevel - 1)`).
   */
  readonly xpIntoLevel: number;
  /** XP still missing for the next level, or `undefined` at the cap. */
  readonly xpToNext: number | undefined;
  /** Progress inside the level, from 0 (inclusive) to 1 (1 at the cap). */
  readonly fraction: number;
}

function assertCurve(curve: LevelCurve): void {
  const { firstLevelCost, costIncrement, maxLevel } = curve;
  if (!Number.isSafeInteger(firstLevelCost) || firstLevelCost < 1) {
    throw new EngineError('invalid-curve', 'firstLevelCost must be a positive safe integer.');
  }
  if (!Number.isSafeInteger(costIncrement) || costIncrement < 0) {
    throw new EngineError('invalid-curve', 'costIncrement must be a non-negative safe integer.');
  }
  if (maxLevel !== undefined && (!Number.isSafeInteger(maxLevel) || maxLevel < 1)) {
    throw new EngineError('invalid-curve', 'maxLevel must be a positive safe integer.');
  }
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** Cumulative XP of level `steps + 1` (steps = completed level steps), exact. */
function cumulative(steps: bigint, curve: LevelCurve): bigint {
  // steps * (steps - 1) is always even, so the division is exact.
  return (
    steps * BigInt(curve.firstLevelCost) + (BigInt(curve.costIncrement) * steps * (steps - 1n)) / 2n
  );
}

/** Converts an exact result back to a number, refusing anything above the safe range. */
function toSafe(value: bigint, what: string): number {
  if (value > MAX_SAFE) {
    throw new EngineError('invalid-argument', `${what} is beyond Number.MAX_SAFE_INTEGER.`);
  }
  return Number(value);
}

/** Cumulative XP needed to reach `level` (1 → 0). Inverse of {@link levelForXp}. */
export function xpForLevel(level: number, curve: LevelCurve = DEFAULT_LEVEL_CURVE): number {
  assertCurve(curve);
  if (!Number.isSafeInteger(level) || level < 1) {
    throw new EngineError('invalid-argument', 'level must be a positive safe integer.');
  }
  if (curve.maxLevel !== undefined && level > curve.maxLevel) {
    throw new EngineError('invalid-argument', `level ${level} is above maxLevel.`);
  }
  return toSafe(cumulative(BigInt(level - 1), curve), `The XP of level ${level}`);
}

/** XP as a safe, non-negative integer (fractions are rounded down). */
function checkedXp(xp: number): number {
  const total = Math.floor(xp); // NaN and infinities stay as they are and fail below
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EngineError(
      'invalid-argument',
      'xp must be a finite number, not negative and not above Number.MAX_SAFE_INTEGER.',
    );
  }
  return total;
}

/**
 * Global level (starting at 1) for a total of XP. Fractions are rounded down. Throws
 * `invalid-argument` for XP that is negative, `NaN`, infinite or above `Number.MAX_SAFE_INTEGER`,
 * and when the level itself would not be a safe integer.
 */
export function levelForXp(xp: number, curve: LevelCurve = DEFAULT_LEVEL_CURVE): number {
  assertCurve(curve);
  const total = BigInt(checkedXp(xp));
  // Largest `steps` with cumulative(steps) <= total, by binary search. cumulative(steps) >= steps
  // (the first cost is at least 1), so `total` is an upper bound; the loop runs at most 54 times.
  let low = 0n;
  let high = total;
  while (low < high) {
    const middle = (low + high + 1n) / 2n;
    if (cumulative(middle, curve) <= total) low = middle;
    else high = middle - 1n;
  }
  const level = toSafe(low + 1n, 'The level');
  return curve.maxLevel === undefined ? level : Math.min(level, curve.maxLevel);
}

/**
 * Level, XP inside it and progress towards the next one. Same argument rules as
 * {@link levelForXp}; it also throws `invalid-argument` if the XP of the next level would not be
 * an exact safe integer (only possible within a few thousand XP of `Number.MAX_SAFE_INTEGER`).
 * At the cap (`maxLevel`) there is no next level: `nextLevelXp` and `xpToNext` are `undefined`,
 * `fraction` is 1 and `xpIntoLevel` is limited to the cost of the last level.
 */
export function levelProgress(
  xp: number,
  curve: LevelCurve = DEFAULT_LEVEL_CURVE,
): LevelProgressInfo {
  const total = checkedXp(xp);
  const level = levelForXp(total, curve);
  const levelStartXp = xpForLevel(level, curve);
  if (curve.maxLevel !== undefined && level >= curve.maxLevel) {
    const lastLevelCost = curve.firstLevelCost + curve.costIncrement * (curve.maxLevel - 1);
    return {
      level,
      xp: total,
      levelStartXp,
      nextLevelXp: undefined,
      xpIntoLevel: Math.min(total - levelStartXp, lastLevelCost),
      xpToNext: undefined,
      fraction: 1,
    };
  }
  const nextLevelXp = xpForLevel(level + 1, curve);
  return {
    level,
    xp: total,
    levelStartXp,
    nextLevelXp,
    xpIntoLevel: total - levelStartXp,
    xpToNext: nextLevelXp - total,
    fraction: (total - levelStartXp) / (nextLevelXp - levelStartXp),
  };
}
