import type { Clock, IdGenerator } from '@reino/engine';

/**
 * Everything the app reads from the outside world: the clock, the time zone that cuts days for
 * streaks and the generator of event ids. This is the ONLY place where they are created; the rest
 * of the app receives a `Runtime` (so tests can inject fixed ones).
 */
export interface Runtime {
  readonly clock: Clock;
  readonly newId: IdGenerator;
  /** IANA time zone, e.g. `America/Argentina/Buenos_Aires`. */
  readonly timeZone: string;
}

function resolveTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** RFC 4122 version 4 UUID. `crypto.randomUUID` only exists in secure contexts, hence the fallback. */
export function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
}

export function createBrowserRuntime(): Runtime {
  return { clock: () => new Date(), newId: randomUuid, timeZone: resolveTimeZone() };
}
