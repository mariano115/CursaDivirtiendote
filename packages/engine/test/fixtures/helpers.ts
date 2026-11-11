import type { CourseManifest, ProgressEvent } from '@reino/course-sdk';

import type { BuilderContext } from '../../src/index.js';

export function sequentialIds(prefix = 'ev'): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n).padStart(4, '0')}`;
}

/**
 * A little "host": appends events built with the engine's builders and lets tests move the clock.
 */
export class World {
  events: ProgressEvent[] = [];
  now: string;
  readonly newId: () => string;

  constructor(
    readonly course: CourseManifest,
    start = '2026-11-10T12:00:00.000Z',
    idPrefix = 'ev',
  ) {
    this.now = start;
    this.newId = sequentialIds(idPrefix);
  }

  at(now: string): this {
    this.now = now;
    return this;
  }

  ctx(): BuilderContext {
    return {
      course: this.course,
      events: this.events,
      clock: () => new Date(this.now),
      newId: this.newId,
    };
  }

  add<T extends ProgressEvent>(build: (ctx: BuilderContext) => T): T {
    const event = build(this.ctx());
    this.events.push(event);
    return event;
  }
}
