import { EngineError } from './errors.js';

/** Source of "now". The engine never reads the system clock by itself. */
export type Clock = () => Date;
/** Source of unique event ids (e.g. `() => crypto.randomUUID()` in the host). */
export type IdGenerator = () => string;
/** An instant given as a `Date` or as an ISO 8601 string. */
export type Instant = Date | string;

/**
 * Milliseconds since the epoch of an instant. Throws `EngineError('invalid-argument')` if it is not
 * a valid date, so an invalid "now" never turns into a `RangeError` or a silent epoch 0.
 */
export function toMillis(instant: Instant): number {
  const millis = typeof instant === 'string' ? Date.parse(instant) : instant.getTime();
  if (Number.isNaN(millis)) {
    throw new EngineError('invalid-argument', 'The instant is not a valid date.');
  }
  return millis;
}

/** ISO 8601 string of an instant; throws `invalid-argument` if it is not a valid date. */
export function toIso(instant: Instant): string {
  return new Date(toMillis(instant)).toISOString();
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (formatter === undefined) {
    try {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    } catch {
      throw new EngineError('invalid-time-zone', `Unknown IANA time zone "${timeZone}".`);
    }
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Throws `invalid-time-zone` if the zone is not a valid IANA name. */
export function assertTimeZone(timeZone: string): void {
  formatterFor(timeZone);
}

/**
 * Calendar day (`YYYY-MM-DD`) of an instant in a time zone, as a number of days since the epoch.
 * Calendar arithmetic is done on day numbers, so daylight-saving shifts (23 or 25 hour days)
 * cannot make two consecutive days look equal or two days apart.
 */
export function dayNumber(millis: number, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(new Date(millis));
  const pick = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? Number.NaN);
  return Date.UTC(pick('year'), pick('month') - 1, pick('day')) / 86_400_000;
}

/** `YYYY-MM-DD` of a day number. */
export function dayKey(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}
