import { EngineError } from './errors.js';

/**
 * Global level curve (docs/adr/0005). Going from level `n` to `n + 1` costs
 * `firstLevelCost + costIncrement * (n - 1)` XP, so the cumulative XP needed to reach level `n` is
 * `(n - 1) * firstLevelCost + costIncrement * (n - 1) * (n - 2) / 2`. Level 1 needs 0 XP.
 */
export interface LevelCurve {
  /** XP to go from level 1 to level 2. Positive integer. */
  readonly firstLevelCost: number;
  /** Extra XP each following level costs over the previous one. Non-negative integer. */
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
  readonly xpIntoLevel: number;
  /** XP still missing for the next level, or `undefined` at the cap. */
  readonly xpToNext: number | undefined;
  /** Progress inside the level, from 0 (inclusive) to 1 (1 at the cap). */
  readonly fraction: number;
}

function assertCurve(curve: LevelCurve): void {
  const { firstLevelCost, costIncrement, maxLevel } = curve;
  if (!Number.isInteger(firstLevelCost) || firstLevelCost < 1) {
    throw new EngineError('invalid-curve', 'firstLevelCost must be a positive integer.');
  }
  if (!Number.isInteger(costIncrement) || costIncrement < 0) {
    throw new EngineError('invalid-curve', 'costIncrement must be a non-negative integer.');
  }
  if (maxLevel !== undefined && (!Number.isInteger(maxLevel) || maxLevel < 1)) {
    throw new EngineError('invalid-curve', 'maxLevel must be a positive integer.');
  }
}

/** Cumulative XP of level `m + 1` (m = completed level steps). Exact: m(m-1) is always even. */
function cumulative(steps: number, curve: LevelCurve): number {
  return steps * curve.firstLevelCost + (curve.costIncrement * steps * (steps - 1)) / 2;
}

/** Cumulative XP needed to reach `level` (1 → 0). Inverse of {@link levelForXp}. */
export function xpForLevel(level: number, curve: LevelCurve = DEFAULT_LEVEL_CURVE): number {
  assertCurve(curve);
  if (!Number.isInteger(level) || level < 1) {
    throw new EngineError('invalid-argument', 'level must be a positive integer.');
  }
  if (curve.maxLevel !== undefined && level > curve.maxLevel) {
    throw new EngineError('invalid-argument', `level ${level} is above maxLevel.`);
  }
  return cumulative(level - 1, curve);
}

function floorXp(xp: number): number {
  if (Number.isNaN(xp)) return 0;
  if (!Number.isFinite(xp)) throw new EngineError('invalid-argument', 'xp must be finite.');
  return Math.max(0, Math.floor(xp));
}

/** Global level (starting at 1) for a total of XP. Negative XP counts as 0. */
export function levelForXp(xp: number, curve: LevelCurve = DEFAULT_LEVEL_CURVE): number {
  assertCurve(curve);
  const total = floorXp(xp);
  const { firstLevelCost: first, costIncrement: inc } = curve;
  // Largest `steps` with cumulative(steps) <= total. Closed form, then exact integer fix-up.
  let steps: number;
  if (inc === 0) {
    steps = Math.floor(total / first);
  } else {
    const b = first - inc / 2;
    steps = Math.max(0, Math.floor((-b + Math.sqrt(b * b + 2 * inc * total)) / inc));
  }
  while (cumulative(steps + 1, curve) <= total) steps += 1;
  while (steps > 0 && cumulative(steps, curve) > total) steps -= 1;
  const level = steps + 1;
  return curve.maxLevel === undefined ? level : Math.min(level, curve.maxLevel);
}

/** Level, XP inside it and progress towards the next one. */
export function levelProgress(
  xp: number,
  curve: LevelCurve = DEFAULT_LEVEL_CURVE,
): LevelProgressInfo {
  const total = floorXp(xp);
  const level = levelForXp(total, curve);
  const levelStartXp = xpForLevel(level, curve);
  const atCap = curve.maxLevel !== undefined && level >= curve.maxLevel;
  const nextLevelXp = atCap ? undefined : xpForLevel(level + 1, curve);
  return {
    level,
    xp: total,
    levelStartXp,
    nextLevelXp,
    xpIntoLevel: total - levelStartXp,
    xpToNext: nextLevelXp === undefined ? undefined : nextLevelXp - total,
    fraction: nextLevelXp === undefined ? 1 : (total - levelStartXp) / (nextLevelXp - levelStartXp),
  };
}
