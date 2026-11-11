import {
  parseProgressEvent,
  parseProgressExport,
  PROGRESS_EXPORT_FORMAT,
  type ImportOptions,
  type ImportSummary,
  type ProgressEvent,
  type ProgressStore,
} from '@reino/course-sdk';

import { EngineError } from './errors.js';
import type { Clock } from './time.js';

export interface MemoryProgressStoreOptions {
  /** Provides `exportedAt` for exports. The engine never reads the system clock itself. */
  readonly clock: Clock;
  /** Events the store starts with (validated; repeated ids are ignored). */
  readonly initial?: readonly ProgressEvent[];
}

/** In-memory {@link ProgressStore}: append-only, ignores repeated ids, JSON export and import. */
export class MemoryProgressStore implements ProgressStore {
  readonly #clock: Clock;
  readonly #events: ProgressEvent[] = [];
  readonly #ids = new Set<string>();
  readonly #listeners = new Set<(event: ProgressEvent) => void>();

  constructor(options: MemoryProgressStoreOptions) {
    this.#clock = options.clock;
    for (const event of options.initial ?? []) this.#add(event);
  }

  /** Returns the stored copy, or `undefined` if the id was already there. */
  #add(raw: ProgressEvent): ProgressEvent | undefined {
    const parsed = parseProgressEvent(raw);
    if (!parsed.ok) throw new EngineError('invalid-event', parsed.error);
    if (this.#ids.has(parsed.value.id)) return undefined;
    this.#ids.add(parsed.value.id);
    this.#events.push(parsed.value);
    return parsed.value;
  }

  #notify(event: ProgressEvent): void {
    for (const listener of [...this.#listeners]) listener(event);
  }

  append(event: ProgressEvent): Promise<void> {
    try {
      const added = this.#add(event);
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

  import(json: string, options?: ImportOptions): Promise<ImportSummary> {
    const parsed = parseProgressExport(json);
    if (!parsed.ok) {
      return Promise.reject(new EngineError('invalid-import', parsed.error));
    }
    // The whole file is validated before touching the store, so a bad import changes nothing.
    if (options?.mode === 'replace') {
      this.#events.length = 0;
      this.#ids.clear();
    }
    let added = 0;
    let skippedDuplicates = 0;
    const fresh: ProgressEvent[] = [];
    for (const event of parsed.value.events) {
      const stored = this.#add(event);
      if (stored === undefined) skippedDuplicates += 1;
      else {
        added += 1;
        fresh.push(stored);
      }
    }
    fresh.forEach((event) => {
      this.#notify(event);
    });
    return Promise.resolve({ added, skippedDuplicates });
  }

  subscribe(listener: (event: ProgressEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}
