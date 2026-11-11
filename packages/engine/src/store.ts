import {
  parseProgressEvent,
  parseProgressExport,
  PROGRESS_EXPORT_FORMAT,
  type ImportOptions,
  type ImportSummary,
  type ProgressEvent,
  type ProgressEventMigrations,
  type ProgressStore,
} from '@reino/course-sdk';

import { EngineError } from './errors.js';
import { sameEventContent } from './normalize.js';
import type { Clock } from './time.js';

/** An imported event that was skipped because its id is taken by an event with other content. */
export interface ConflictingImport {
  /** Position of the event among the valid events of the document (rejected ones excluded). */
  readonly index: number;
  readonly id: string;
  /** The skipped event of the document. */
  readonly event: ProgressEvent;
}

/** `ImportSummary` of the contract plus the engine's split of the skipped repetitions. */
export interface MemoryImportSummary extends ImportSummary {
  /** `skippedDuplicates` = `identicalDuplicates` + `conflicts.length`. */
  readonly identicalDuplicates: number;
  /** Same id, different content: the stored event was kept and these were skipped. Never silent. */
  readonly conflicts: readonly ConflictingImport[];
}

export interface MemoryProgressStoreOptions {
  /** Provides `exportedAt` for exports. The engine never reads the system clock itself. */
  readonly clock: Clock;
  /** Events the store starts with (validated; identical repeated ids are ignored, a conflicting one throws). */
  readonly initial?: readonly ProgressEvent[];
  /** Event migrations used by `import` (default: the registry of `@reino/course-sdk`). */
  readonly migrations?: ProgressEventMigrations;
}

/**
 * In-memory {@link ProgressStore}: append-only, JSON export and import. Event ids are unique: an
 * `append` of an id that is already stored is a no-op if the content is identical and throws
 * `EngineError('duplicate-event-id')` if it differs. `import` rejects a document that is not a valid export; invalid events inside a valid one are
 * skipped and reported in `ImportSummary.rejected`.
 */
export class MemoryProgressStore implements ProgressStore {
  readonly #clock: Clock;
  readonly #migrations: ProgressEventMigrations | undefined;
  readonly #events: ProgressEvent[] = [];
  readonly #byId = new Map<string, ProgressEvent>();
  readonly #listeners = new Set<(event: ProgressEvent) => void>();

  constructor(options: MemoryProgressStoreOptions) {
    this.#clock = options.clock;
    this.#migrations = options.migrations;
    for (const event of options.initial ?? []) this.#addStrict(event);
  }

  /** Adds the event, or reports that the id was already there (identical or conflicting). */
  #add(
    raw: ProgressEvent,
  ):
    | { kind: 'added' | 'identical'; event: ProgressEvent }
    | { kind: 'conflict'; event: ProgressEvent } {
    const parsed = parseProgressEvent(raw);
    if (!parsed.ok) throw new EngineError('invalid-event', parsed.error);
    const event = parsed.value;
    const existing = this.#byId.get(event.id);
    if (existing !== undefined) {
      return { kind: sameEventContent(existing, event) ? 'identical' : 'conflict', event };
    }
    this.#byId.set(event.id, event);
    this.#events.push(event);
    return { kind: 'added', event };
  }

  #addStrict(raw: ProgressEvent): ProgressEvent | undefined {
    const result = this.#add(raw);
    if (result.kind === 'conflict') {
      throw new EngineError(
        'duplicate-event-id',
        `An event with id "${result.event.id}" already exists with different content.`,
      );
    }
    return result.kind === 'added' ? result.event : undefined;
  }

  #notify(event: ProgressEvent): void {
    for (const listener of [...this.#listeners]) listener(event);
  }

  append(event: ProgressEvent): Promise<void> {
    try {
      const added = this.#addStrict(event);
      if (added !== undefined) this.#notify(added);
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  all(): Promise<readonly ProgressEvent[]> {
    return Promise.resolve([...this.#events]);
  }

  export(): Promise<string> {
    return Promise.resolve(
      JSON.stringify({
        format: PROGRESS_EXPORT_FORMAT,
        version: 1,
        exportedAt: this.#clock().toISOString(),
        events: this.#events,
      }),
    );
  }

  import(json: string, options?: ImportOptions): Promise<MemoryImportSummary> {
    const parsed = parseProgressExport(json, this.#migrations);
    if (!parsed.ok) {
      return Promise.reject(new EngineError('invalid-import', parsed.error));
    }
    // A document that is not a valid export was rejected above and changes nothing. Valid events
    // are imported even if others were rejected (they are listed in the summary).
    if (options?.mode === 'replace') {
      this.#events.length = 0;
      this.#byId.clear();
    }
    let identicalDuplicates = 0;
    const conflicts: ConflictingImport[] = [];
    const fresh: ProgressEvent[] = [];
    parsed.value.events.forEach((event, index) => {
      const result = this.#add(event);
      if (result.kind === 'added') fresh.push(result.event);
      else if (result.kind === 'identical') identicalDuplicates += 1;
      else conflicts.push({ index, id: result.event.id, event: result.event });
    });
    fresh.forEach((event) => {
      this.#notify(event);
    });
    return Promise.resolve({
      added: fresh.length,
      skippedDuplicates: identicalDuplicates + conflicts.length,
      rejected: parsed.rejected,
      identicalDuplicates,
      conflicts,
    });
  }

  subscribe(listener: (event: ProgressEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}
