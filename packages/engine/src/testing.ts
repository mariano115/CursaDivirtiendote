/**
 * Conformance suite for `ProgressStore` implementations (entry point `@reino/engine/testing`).
 * It imports Vitest, so it is a test-only entry: never import it from application code.
 */
import { parseProgressExport, type ProgressEventOf, type ProgressStore } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

function event(id: string, at: string, missionId: string): ProgressEventOf<'mission.completed'> {
  return {
    schemaVersion: 1,
    id,
    courseId: 'conformance',
    courseVersion: '1.0.0',
    at,
    type: 'mission.completed',
    missionId,
    xp: 10,
  };
}

export interface ConformanceOptions {
  /** Name of the suite. Default `ProgressStore`. */
  readonly name?: string;
}

/**
 * Registers the Vitest tests every `ProgressStore` must pass. `createStore` must return a new,
 * empty store on every call (isolated from the previous ones).
 */
export function runProgressStoreConformance(
  createStore: () => ProgressStore | Promise<ProgressStore>,
  options: ConformanceOptions = {},
): void {
  const a = event('e-a', '2026-11-10T10:00:00.000Z', 'intro');
  const b = event('e-b', '2026-11-10T11:00:00.000Z', 'second');
  const c = event('e-c', '2026-11-11T09:00:00.000Z', 'third');

  describe(options.name ?? 'ProgressStore', () => {
    it('starts empty', async () => {
      const store = await createStore();
      expect(await store.all()).toEqual([]);
    });

    it('keeps events in append order', async () => {
      const store = await createStore();
      await store.append(b);
      await store.append(a);
      expect((await store.all()).map((e) => e.id)).toEqual(['e-b', 'e-a']);
    });

    it('ignores an identical event whose id is already stored', async () => {
      const store = await createStore();
      await store.append(a);
      await store.append({ ...a });
      expect(await store.all()).toEqual([a]);
    });

    it('never replaces a stored event with another one that has the same id', async () => {
      const store = await createStore();
      await store.append(a);
      // The store may ignore the conflicting event or reject it (the engine's store rejects it
      // with `duplicate-event-id`), but the stored one must stay as it was.
      await store.append({ ...a, xp: 999 }).catch(() => undefined);
      expect(await store.all()).toEqual([a]);
    });

    it('exports a valid reino-progress document with every event', async () => {
      const store = await createStore();
      await store.append(a);
      await store.append(b);
      const parsed = parseProgressExport(await store.export());
      expect(parsed).toMatchObject({
        ok: true,
        value: { format: 'reino-progress', version: 1, events: [a, b] },
      });
    });

    it('round-trips through export and import into a new store', async () => {
      const source = await createStore();
      await source.append(a);
      await source.append(b);
      const target = await createStore();
      const summary = await target.import(await source.export());
      expect(summary).toMatchObject({ added: 2, skippedDuplicates: 0, rejected: [] });
      expect(await target.all()).toEqual([a, b]);
    });

    it('merges by default and counts skipped duplicates', async () => {
      const source = await createStore();
      await source.append(b);
      await source.append(c);
      const target = await createStore();
      await target.append(a);
      await target.append(b);
      const summary = await target.import(await source.export());
      expect(summary).toMatchObject({ added: 1, skippedDuplicates: 1, rejected: [] });
      expect((await target.all()).map((e) => e.id)).toEqual(['e-a', 'e-b', 'e-c']);
    });

    it('replaces the content in replace mode', async () => {
      const source = await createStore();
      await source.append(c);
      const target = await createStore();
      await target.append(a);
      const summary = await target.import(await source.export(), { mode: 'replace' });
      expect(summary).toMatchObject({ added: 1, skippedDuplicates: 0, rejected: [] });
      expect((await target.all()).map((e) => e.id)).toEqual(['e-c']);
    });

    it('rejects a file that is not JSON, leaving the store untouched', async () => {
      const store = await createStore();
      await store.append(a);
      await expect(store.import('{not json')).rejects.toThrow(/JSON/);
      expect(await store.all()).toEqual([a]);
    });

    it('rejects a document that is not a valid export, leaving the store untouched', async () => {
      const store = await createStore();
      await store.append(a);
      const wrongFormat = JSON.stringify({ format: 'other', version: 1, events: [] });
      await expect(store.import(wrongFormat, { mode: 'replace' })).rejects.toThrow();
      const noEvents = JSON.stringify({
        format: 'reino-progress',
        version: 1,
        exportedAt: '2026-11-11T00:00:00.000Z',
      });
      await expect(store.import(noEvents)).rejects.toThrow();
      expect(await store.all()).toEqual([a]);
    });

    it('imports the valid events of a document and reports the rejected ones', async () => {
      const store = await createStore();
      await store.append(a);
      const partial = JSON.stringify({
        format: 'reino-progress',
        version: 1,
        exportedAt: '2026-11-11T00:00:00.000Z',
        events: [b, { ...c, id: 'e-bad', xp: -5 }, { nonsense: true }, c],
      });
      const summary = await store.import(partial);
      expect(summary.added).toBe(2);
      expect(summary.skippedDuplicates).toBe(0);
      expect(summary.rejected.map((r) => r.index)).toEqual([1, 2]);
      expect(summary.rejected[0]?.id).toBe('e-bad');
      expect(summary.rejected[1]?.id).toBeUndefined();
      expect((await store.all()).map((e) => e.id)).toEqual(['e-a', 'e-b', 'e-c']);
    });

    it('notifies subscribers of new events only, until they unsubscribe', async () => {
      const store = await createStore();
      if (store.subscribe === undefined) return; // `subscribe` is optional in the contract
      const seen: string[] = [];
      const unsubscribe = store.subscribe((e) => seen.push(e.id));
      await store.append(a);
      await store.append(a);
      unsubscribe();
      await store.append(b);
      expect(seen).toEqual(['e-a']);
    });
  });
}
