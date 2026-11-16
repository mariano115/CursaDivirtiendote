import type { CourseManifest, ProgressEvent, ProgressStore } from '@reino/course-sdk';
import { deriveProgress, evaluateBadges, type Clock, type DerivedProgress, type IdGenerator } from '@reino/engine';

import type { Runtime } from '@/platform/runtime';

import { diffCelebrations, type Celebration } from './celebrations';

/** What an event builder needs besides the course: the whole store, the clock and the id source. */
export interface CommitContext {
  readonly events: readonly ProgressEvent[];
  readonly clock: Clock;
  readonly newId: IdGenerator;
}

export interface CommitPlan<T> {
  /** New events to append (built with the engine's constructors). */
  readonly events: readonly ProgressEvent[];
  readonly result: T;
}

export interface CommitOutcome<T> {
  readonly result: T;
  /** Every event of the store after the commit. */
  readonly events: readonly ProgressEvent[];
  readonly progress: DerivedProgress;
  readonly celebrations: readonly Celebration[];
}

/** Derived state of ALL the courses of the host, from all the events. */
export function derive(
  manifests: readonly CourseManifest[],
  events: readonly ProgressEvent[],
  runtime: Runtime,
): DerivedProgress {
  return deriveProgress(manifests, events, { now: runtime.clock(), timeZone: runtime.timeZone });
}

/**
 * The single write path of the app: reads the store, lets `build` create events with the engine
 * constructors, appends them, appends the badges the engine grants for the new state, and reports
 * what there is to celebrate. `build` may throw (for example an `EngineError`): nothing is written.
 */
export async function commitEvents<T>(
  deps: {
    readonly store: ProgressStore;
    readonly manifests: readonly CourseManifest[];
    readonly runtime: Runtime;
  },
  build: (context: CommitContext) => CommitPlan<T>,
): Promise<CommitOutcome<T>> {
  const { store, manifests, runtime } = deps;
  const before = await store.all();
  const plan = build({ events: before, clock: runtime.clock, newId: runtime.newId });
  for (const event of plan.events) await store.append(event);
  if (plan.events.length > 0) {
    const badges = evaluateBadges([...manifests], [...(await store.all())], {
      clock: runtime.clock,
      newId: runtime.newId,
      timeZone: runtime.timeZone,
    });
    for (const badge of badges.events) await store.append(badge);
  }
  const events = await store.all();
  const progress = derive(manifests, events, runtime);
  return {
    result: plan.result,
    events,
    progress,
    celebrations: diffCelebrations(derive(manifests, before, runtime), progress, manifests),
  };
}
