import type { CourseManifest, ProgressEvent } from '@reino/course-sdk';

import {
  deriveCourse,
  activityOf,
  type CourseProgress,
  type EarnedBadge,
} from './course-progress.js';
import {
  DEFAULT_LEVEL_CURVE,
  levelProgress,
  type LevelCurve,
  type LevelProgressInfo,
} from './curve.js';
import type { Inconsistency } from './facts.js';
import { normalizeEvents, type DuplicateConflict, type Orphan } from './normalize.js';
import { computeStreak, type StreakState } from './streak.js';
import { assertTimeZone, toMillis, type Instant } from './time.js';

export interface DeriveOptions {
  /** The current instant; decides which day is "today" for the current streak. */
  readonly now: Instant;
  /** IANA zone that cuts days for streaks. Default `UTC`. */
  readonly timeZone?: string;
  /** Global level curve. Default {@link DEFAULT_LEVEL_CURVE}. */
  readonly curve?: LevelCurve;
}

export interface GlobalProgress {
  /** Sum of the XP of every loaded course. */
  readonly xp: number;
  readonly level: LevelProgressInfo;
  /** Streak over the activity of every course together. */
  readonly streak: StreakState;
  readonly badges: readonly EarnedBadge[];
  readonly badgeCount: number;
  readonly completedMissionCount: number;
}

export interface DerivedProgress {
  /** Progress per course id. A course never sees the events of another one. */
  readonly courses: Readonly<Record<string, CourseProgress>>;
  readonly global: GlobalProgress;
  /**
   * Events left out of the derivation: unknown courses, missions, badges or settings, and events
   * with an invalid `at` (`invalid-time`). They are not counted but stay in the store.
   */
  readonly orphans: readonly Orphan[];
  /**
   * Event ids are unique across all courses. Events that share an id with another one of
   * different content: the first (in the deterministic order) counts, these were discarded.
   * Identical repetitions are ignored silently.
   */
  readonly duplicates: readonly DuplicateConflict[];
  /**
   * Events that disagree with the manifest and were trimmed (`xp-capped`, `bonus-capped`) or
   * ignored (`teardown-not-defined`, `teardown-before-completion`). Not mixed with `orphans`.
   */
  readonly inconsistencies: readonly Inconsistency[];
}

/**
 * Derives the whole progress state from events (docs/adr/0002). Pure, deterministic and
 * idempotent: events are sorted by `at` then `id`, repeated ids count once (a repetition with
 * other content is reported in `duplicates`), and the order of arrival does not matter. Throws
 * `EngineError('invalid-argument')` if `options.now` is not a valid date.
 */
export function deriveProgress(
  courses: readonly CourseManifest[],
  events: readonly ProgressEvent[],
  options: DeriveOptions,
): DerivedProgress {
  const timeZone = options.timeZone ?? 'UTC';
  assertTimeZone(timeZone);
  toMillis(options.now); // fail early, with a typed error, if "now" is invalid
  const streakOptions = { now: options.now, timeZone };
  const { byCourse, orphans, duplicates } = normalizeEvents(courses, events);

  const result: Record<string, CourseProgress> = {};
  const activity: string[] = [];
  const inconsistencies: Inconsistency[] = [];
  for (const course of courses) {
    const { progress, facts } = deriveCourse(course, byCourse.get(course.id) ?? [], streakOptions);
    result[course.id] = progress;
    activity.push(...activityOf(facts));
    inconsistencies.push(...facts.inconsistencies);
  }

  const all = Object.values(result);
  const badges = all.flatMap((course) => course.badges);
  const xp = all.reduce((sum, course) => sum + course.xp, 0);
  return {
    courses: result,
    global: {
      xp,
      level: levelProgress(xp, options.curve ?? DEFAULT_LEVEL_CURVE),
      streak: computeStreak(activity, streakOptions),
      badges,
      badgeCount: badges.length,
      completedMissionCount: all.reduce(
        (sum, course) => sum + course.completedMissionIds.length,
        0,
      ),
    },
    orphans,
    duplicates,
    inconsistencies,
  };
}
