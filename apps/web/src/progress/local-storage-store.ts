import {
  parseProgressEvent,
  parseProgressExport,
  PROGRESS_EXPORT_FORMAT,
  type ImportOptions,
  type ImportSummary,
  type ProgressEvent,
  type ProgressStore,
} from '@reino/course-sdk';
import type { Clock } from '@reino/engine';

/** Default localStorage key of the event log. */
export const PROGRESS_STORAGE_KEY = 'reino:progress:v1';

/** The subset of the Web Storage API the store needs (so tests can pass an in-memory one). */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface StoredConflict {
  /** Position of the event among the valid events of the imported document. */
  readonly index: number;
  readonly id: string;
  readonly event: ProgressEvent;
}

/** `ImportSummary` of the contract plus the split of the skipped repetitions. */
export interface BrowserImportSummary extends ImportSummary {
  /** Same id and same content as a stored event. */
  readonly identicalDuplicates: number;
  /** Same id, different content: the stored event was kept. */
  readonly conflicts: readonly StoredConflict[];
}

/** Error of the store, with a stable `code` the interface can translate. */
export class ProgressStoreError extends Error {
  readonly code: 'invalid-event' | 'duplicate-event-id' | 'invalid-import' | 'storage-failed';

  constructor(code: ProgressStoreError['code'], message: string) {
    super(message);
    this.name = 'ProgressStoreError';
    this.code = code;
  }
}

export interface LocalStorageProgressStoreOptions {
  readonly storage: KeyValueStorage;
  /** Provides `exportedAt` for exports. */
  readonly clock: Clock;
  readonly key?: string;
}

/** Canonical JSON of an event (sorted keys), to compare content regardless of key order. */
function canonical(event: ProgressEvent): string {
  const record = event as unknown as Record<string, unknown>;
  return JSON.stringify(
    Object.keys(record)
      .sort()
      .map((key) => [key, record[key]]),
  );
}

/**
 * `ProgressStore` on top of the Web Storage API (docs/adr/0009). The whole event log is one JSON
 * array under one key. Storage is the source of truth: every operation reads it again, so two tabs
 * of the same browser never overwrite each other's events.
 *
 * Events that are stored but no longer valid (a manual edit, a newer app version) are not loaded
 * and not deleted either: they are moved to `<key>:quarantine` so nothing is lost silently.
 */
export class LocalStorageProgressStore implements ProgressStore {
  readonly #storage: KeyValueStorage;
  readonly #clock: Clock;
  readonly #key: string;
  readonly #listeners = new Set<(event: ProgressEvent) => void>();

  constructor(options: LocalStorageProgressStoreOptions) {
    this.#storage = options.storage;
    this.#clock = options.clock;
    this.#key = options.key ?? PROGRESS_STORAGE_KEY;
  }

  #read(): ProgressEvent[] {
    const raw = this.#storage.getItem(this.#key);
    if (raw === null) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = undefined;
    }
    if (!Array.isArray(parsed)) {
      this.#quarantine([raw]);
      this.#storage.removeItem(this.#key);
      return [];
    }
    const events: ProgressEvent[] = [];
    const seen = new Set<string>();
    const invalid: unknown[] = [];
    for (const item of parsed as unknown[]) {
      const result = parseProgressEvent(item);
      if (result.ok && !seen.has(result.value.id)) {
        seen.add(result.value.id);
        events.push(result.value);
      } else invalid.push(item);
    }
    if (invalid.length > 0) {
      this.#quarantine(invalid);
      this.#write(events);
    }
    return events;
  }

  #quarantine(items: readonly unknown[]): void {
    const key = `${this.#key}:quarantine`;
    try {
      const previous: unknown = JSON.parse(this.#storage.getItem(key) ?? '[]');
      const list = Array.isArray(previous) ? (previous as unknown[]) : [];
      this.#storage.setItem(key, JSON.stringify([...list, ...items]));
    } catch {
      // Quarantine is best effort: failing to keep invalid data must not break the app.
    }
  }

  #write(events: readonly ProgressEvent[]): void {
    try {
      this.#storage.setItem(this.#key, JSON.stringify(events));
    } catch (error) {
      throw new ProgressStoreError(
        'storage-failed',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  #notify(events: readonly ProgressEvent[]): void {
    for (const event of events) for (const listener of [...this.#listeners]) listener(event);
  }

  append(event: ProgressEvent): Promise<void> {
    try {
      const parsed = parseProgressEvent(event);
      if (!parsed.ok) throw new ProgressStoreError('invalid-event', parsed.error);
      const events = this.#read();
      const existing = events.find((stored) => stored.id === parsed.value.id);
      if (existing !== undefined) {
        if (canonical(existing) === canonical(parsed.value)) return Promise.resolve();
        throw new ProgressStoreError(
          'duplicate-event-id',
          `An event with id "${parsed.value.id}" already exists with different content.`,
        );
      }
      this.#write([...events, parsed.value]);
      this.#notify([parsed.value]);
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  all(): Promise<readonly ProgressEvent[]> {
    try {
      return Promise.resolve(this.#read());
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  export(): Promise<string> {
    return this.all().then((events) =>
      JSON.stringify(
        {
          format: PROGRESS_EXPORT_FORMAT,
          version: 1,
          exportedAt: this.#clock().toISOString(),
          events,
        },
        null,
        2,
      ),
    );
  }

  import(json: string, options?: ImportOptions): Promise<BrowserImportSummary> {
    try {
      const parsed = parseProgressExport(json);
      if (!parsed.ok) throw new ProgressStoreError('invalid-import', parsed.error);
      const events = options?.mode === 'replace' ? [] : this.#read();
      const byId = new Map(events.map((event) => [event.id, event]));
      const fresh: ProgressEvent[] = [];
      const conflicts: StoredConflict[] = [];
      let identicalDuplicates = 0;
      parsed.value.events.forEach((event, index) => {
        const existing = byId.get(event.id);
        if (existing === undefined) {
          byId.set(event.id, event);
          fresh.push(event);
        } else if (canonical(existing) === canonical(event)) identicalDuplicates += 1;
        else conflicts.push({ index, id: event.id, event });
      });
      this.#write([...events, ...fresh]);
      this.#notify(fresh);
      return Promise.resolve({
        added: fresh.length,
        skippedDuplicates: identicalDuplicates + conflicts.length,
        rejected: parsed.rejected,
        identicalDuplicates,
        conflicts,
      });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Deletes every event ("reset progress"). Not part of the contract: the log is append-only. */
  clear(): Promise<void> {
    try {
      this.#storage.removeItem(this.#key);
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  subscribe(listener: (event: ProgressEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}

/** In-memory `KeyValueStorage`, for tests and for browsers where storage is blocked. */
export function createMemoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}
