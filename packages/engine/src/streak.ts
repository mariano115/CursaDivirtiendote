import { EngineError } from './errors.js';
import { dayKey, dayNumber, toMillis, type Instant } from './time.js';

export interface StreakOptions {
  /** The current instant; decides which day is "today". */
  readonly now: Instant;
  /** IANA time zone used to cut days. Default `UTC`. */
  readonly timeZone?: string;
}

export interface StreakState {
  /** Consecutive active days ending today or yesterday (0 if the last one is older). Days after "today" never count. */
  readonly current: number;
  /** Longest run of consecutive active days up to "today". */
  readonly longest: number;
  /** Last active day (not after "today") as `YYYY-MM-DD` in the zone, if any. */
  readonly lastActiveDay: string | undefined;
  /** Whether there is activity on the day of `now`. */
  readonly activeToday: boolean;
}

/**
 * Streak of consecutive calendar days with at least one activity. `activity` are the instants
 * (ISO 8601) of the activities that count (see docs/adr/0005: first completion of a mission).
 * A streak stays alive until the end of the day after the last activity. Activity on days after
 * the day of `now` (clock skew, imported data) counts for neither the current nor the longest
 * streak. Throws `invalid-argument` if `now` or an activity instant is not a valid date.
 */
export function computeStreak(activity: readonly string[], options: StreakOptions): StreakState {
  const timeZone = options.timeZone ?? 'UTC';
  const today = dayNumber(toMillis(options.now), timeZone);
  const days = [
    ...new Set(
      activity.map((at) => {
        const millis = Date.parse(at);
        if (Number.isNaN(millis)) {
          throw new EngineError(
            'invalid-argument',
            `Activity instant "${at}" is not a valid date.`,
          );
        }
        return dayNumber(millis, timeZone);
      }),
    ),
  ]
    .filter((day) => day <= today)
    .sort((a, b) => a - b);
  const last = days.at(-1);
  if (last === undefined) {
    return { current: 0, longest: 0, lastActiveDay: undefined, activeToday: false };
  }
  let longest = 0;
  let run = 0;
  let previous = Number.NEGATIVE_INFINITY;
  for (const day of days) {
    run = day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  // `run` now is the length of the run that ends at the last active day.
  return {
    current: last >= today - 1 ? run : 0,
    longest,
    lastActiveDay: dayKey(last),
    activeToday: days.includes(today),
  };
}
