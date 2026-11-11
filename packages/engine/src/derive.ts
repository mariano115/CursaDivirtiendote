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
import { normalizeEvents, type Orphan } from './normalize.js';
import { computeStreak, type StreakState } from './streak.js';
import { assertTimeZone, type Instant } from './time.js';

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
  /** Events of unknown courses or missions: not counted, still in the store. */
  readonly orphans: readonly Orphan[];
}

/**
 * Derives the whole progress state from events (docs/adr/0002). Pure, deterministic and
 * idempotent: events are sorted by `at` then `id`, repeated ids count once, and the order of
 * arrival does not matter.
 */
export function deriveProgress(
  courses: readonly CourseManifest[],
  events: readonly ProgressEvent[],
  options: DeriveOptions,
): DerivedProgress {
  const timeZone = options.timeZone ?? 'UTC';
  assertTimeZone(timeZone);
  const streakOptions = { now: options.now, timeZone };
  const { byCourse, orphans } = normalizeEvents(courses, events);

  const result: Record<string, CourseProgress> = {};
  const activity: string[] = [];
  for (const course of courses) {
    const { progress, facts } = deriveCourse(course, byCourse.get(course.id) ?? [], streakOptions);
    result[course.id] = progress;
    activity.push(...activityOf(facts));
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
  };
}
