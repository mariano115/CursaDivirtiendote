import { allMissions, type CourseManifest, type ProgressEvent } from '@reino/course-sdk';

import { EngineError } from './errors.js';

export type OrphanReason =
  | 'unknown-course'
  | 'unknown-mission'
  | 'unknown-badge'
  | 'unknown-setting'
  /** The `at` of the event is not a valid date: the event is left out of the derivation. */
  | 'invalid-time';

/** An event that refers to something the loaded manifests no longer have. It is kept in the store. */
export interface Orphan {
  readonly event: ProgressEvent;
  readonly reason: OrphanReason;
}

/** An event that was left out because another one, kept, has the same id but other content. */
export interface DuplicateConflict {
  readonly id: string;
  /** The discarded event (the later one in the deterministic order). */
  readonly event: ProgressEvent;
  /** The event that won: the first one in the deterministic order. */
  readonly kept: ProgressEvent;
}

/** Canonical JSON (sorted keys), so two events with the same content compare equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : 1)),
    );
  });
}

/** Whether two events have exactly the same content (key order does not matter). */
export function sameEventContent(a: ProgressEvent, b: ProgressEvent): boolean {
  return canonical(a) === canonical(b);
}

/**
 * Total order of events: by instant (an invalid date sorts before every valid one, never as
 * epoch 0), then id, then content (so equal ids still sort stably).
 */
export function compareEvents(a: ProgressEvent, b: ProgressEvent): number {
  const [ta, tb] = [Date.parse(a.at), Date.parse(b.at)];
  const [invalidA, invalidB] = [Number.isNaN(ta), Number.isNaN(tb)];
  if (invalidA !== invalidB) return invalidA ? -1 : 1;
  const byInstant = invalidA ? 0 : ta - tb;
  if (byInstant !== 0) return byInstant;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  const [left, right] = [canonical(a), canonical(b)];
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export interface NormalizedEvents {
  /** Valid events per course id, sorted and deduplicated. Every course has an entry. */
  readonly byCourse: ReadonlyMap<string, readonly ProgressEvent[]>;
  readonly orphans: readonly Orphan[];
  /** Same id, different content: the first (in order) was kept, these were discarded. */
  readonly duplicates: readonly DuplicateConflict[];
}

interface CourseIndex {
  readonly missions: ReadonlySet<string>;
  readonly badges: ReadonlySet<string>;
  readonly settings: ReadonlySet<string>;
}

function orphanReason(index: CourseIndex, event: ProgressEvent): OrphanReason | undefined {
  if ('missionId' in event && !index.missions.has(event.missionId)) return 'unknown-mission';
  if (event.type === 'badge.earned' && !index.badges.has(event.badgeId)) return 'unknown-badge';
  if (event.type === 'setting.recorded' && !index.settings.has(event.key)) {
    return 'unknown-setting';
  }
  return undefined;
}

/**
 * Sorts events deterministically, drops repeated ids and splits them per course, separating the
 * orphans. Event ids are unique across ALL courses: of two events with the same id the first one
 * in sorted order wins; if the content is identical the repetition is ignored, otherwise the
 * discarded event is reported in `duplicates`. Events with an invalid `at` are orphans
 * (`invalid-time`). Pure: the order of `events` does not matter.
 */
export function normalizeEvents(
  courses: readonly CourseManifest[],
  events: readonly ProgressEvent[],
): NormalizedEvents {
  const indexes = new Map<string, CourseIndex>();
  const byCourse = new Map<string, ProgressEvent[]>();
  for (const course of courses) {
    if (indexes.has(course.id)) {
      throw new EngineError('duplicate-course', `Course "${course.id}" is loaded twice.`);
    }
    indexes.set(course.id, {
      missions: new Set(allMissions(course).map((mission) => mission.id)),
      badges: new Set(course.badges.map((badge) => badge.id)),
      settings: new Set((course.settings ?? []).map((setting) => setting.key)),
    });
    byCourse.set(course.id, []);
  }
  const orphans: Orphan[] = [];
  const duplicates: DuplicateConflict[] = [];
  const seen = new Map<string, ProgressEvent>();
  for (const event of [...events].sort(compareEvents)) {
    const kept = seen.get(event.id);
    if (kept !== undefined) {
      if (!sameEventContent(kept, event)) duplicates.push({ id: event.id, event, kept });
      continue;
    }
    seen.set(event.id, event);
    if (Number.isNaN(Date.parse(event.at))) {
      orphans.push({ event, reason: 'invalid-time' });
      continue;
    }
    const index = indexes.get(event.courseId);
    const reason = index === undefined ? 'unknown-course' : orphanReason(index, event);
    if (reason !== undefined) orphans.push({ event, reason });
    else byCourse.get(event.courseId)?.push(event);
  }
  return { byCourse, orphans, duplicates };
}
