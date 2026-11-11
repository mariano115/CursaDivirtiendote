import { allMissions, type CourseManifest, type ProgressEvent } from '@reino/course-sdk';

import { EngineError } from './errors.js';

export type OrphanReason =
  'unknown-course' | 'unknown-mission' | 'unknown-badge' | 'unknown-setting';

/** An event that refers to something the loaded manifests no longer have. It is kept in the store. */
export interface Orphan {
  readonly event: ProgressEvent;
  readonly reason: OrphanReason;
}

/** Total order of events: by instant, then id, then content (so equal ids still sort stably). */
export function compareEvents(a: ProgressEvent, b: ProgressEvent): number {
  const byInstant = (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0);
  if (byInstant !== 0) return byInstant;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  const [left, right] = [JSON.stringify(a), JSON.stringify(b)];
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export interface NormalizedEvents {
  /** Valid events per course id, sorted and deduplicated. Every course has an entry. */
  readonly byCourse: ReadonlyMap<string, readonly ProgressEvent[]>;
  readonly orphans: readonly Orphan[];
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
 * Sorts events deterministically, drops repeated ids (the first in sorted order wins) and splits
 * them per course, separating the orphans. Pure: the order of `events` does not matter.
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
  const seen = new Set<string>();
  for (const event of [...events].sort(compareEvents)) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    const index = indexes.get(event.courseId);
    const reason = index === undefined ? 'unknown-course' : orphanReason(index, event);
    if (reason !== undefined) orphans.push({ event, reason });
    else byCourse.get(event.courseId)?.push(event);
  }
  return { byCourse, orphans };
}
