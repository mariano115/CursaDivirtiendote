import { describe, expect, it, vi } from 'vitest';

import { EngineError, MemoryProgressStore } from '../src/index.js';
import { runProgressStoreConformance } from '../src/testing.js';
import { demo } from './fixtures/courses.js';
import { createMissionCompleted, deriveProgress } from '../src/index.js';
import { World } from './fixtures/helpers.js';

const clock = () => new Date('2026-11-11T08:00:00.000Z');

runProgressStoreConformance(() => new MemoryProgressStore({ clock }), {
  name: 'MemoryProgressStore conformance',
});
runProgressStoreConformance(() => new MemoryProgressStore({ clock }));

describe('MemoryProgressStore specifics', () => {
  const document = (events: unknown[]) =>
    JSON.stringify({
      format: 'reino-progress',
      version: 1,
      exportedAt: '2026-11-11T00:00:00.000Z',
      events,
    });
  const w = new World(demo);
  const event = createMissionCompleted({ ...w.ctx(), missionId: 'intro' });

  it('stamps exports with the injected clock', async () => {
    const store = new MemoryProgressStore({ clock });
    const exported = JSON.parse(await store.export()) as { exportedAt: string; version: number };
    expect(exported).toMatchObject({ exportedAt: '2026-11-11T08:00:00.000Z', version: 1 });
  });

  it('starts from initial events, ignoring repeated ids', async () => {
    const store = new MemoryProgressStore({ clock, initial: [event, event] });
    expect(await store.all()).toEqual([event]);
  });

  it('rejects an invalid event and keeps working', async () => {
    const store = new MemoryProgressStore({ clock });
    const broken = { ...event, xp: -1 };
    await expect(store.append(broken)).rejects.toBeInstanceOf(EngineError);
    await expect(store.append(broken)).rejects.toThrow(/xp/);
    expect(() => new MemoryProgressStore({ clock, initial: [broken] })).toThrow(EngineError);
    expect(await store.all()).toEqual([]);
  });

  it('does not let callers mutate the stored events or the returned list', async () => {
    const store = new MemoryProgressStore({ clock });
    const mutable = { ...event };
    await store.append(mutable);
    mutable.xp = 9999;
    const all = (await store.all()) as unknown[];
    all.length = 0;
    expect(await store.all()).toEqual([event]);
  });

  it('import errors are typed', async () => {
    const store = new MemoryProgressStore({ clock });
    await expect(store.import('nope')).rejects.toMatchObject({ code: 'invalid-import' });
  });

  it('notifies on import, and a listener that unsubscribes does not break others', async () => {
    const store = new MemoryProgressStore({ clock });
    const a = vi.fn();
    const b = vi.fn();
    const stop = store.subscribe(a);
    store.subscribe(b);
    stop();
    const source = new MemoryProgressStore({ clock, initial: [event] });
    await store.import(await source.export());
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('feeds deriveProgress end to end', async () => {
    const store = new MemoryProgressStore({ clock });
    await store.append(event);
    const state = deriveProgress([demo], await store.all(), { now: clock() });
    expect(state.courses.demo?.xp).toBe(50);
  });

  it('a partial import keeps what is valid, reports the rest and, in replace mode, still replaces', async () => {
    const store = new MemoryProgressStore({ clock, initial: [{ ...event, id: 'old' }] });
    const next = { ...event, id: 'next' };
    const summary = await store.import(
      document([next, { ...event, id: 'bad', xp: -1 }, 42, { ...next }]),
      { mode: 'replace' },
    );
    expect(summary).toMatchObject({ added: 1, skippedDuplicates: 1 });
    expect(summary.rejected).toHaveLength(2);
    expect(summary.rejected[0]).toMatchObject({ index: 1, id: 'bad' });
    expect(summary.rejected[0]?.error).toMatch(/xp/);
    expect((await store.all()).map((e) => e.id)).toEqual(['next']);
  });

  it('a document with only invalid events imports nothing but is not an error', async () => {
    const store = new MemoryProgressStore({ clock });
    const summary = await store.import(document([{ type: 'nope' }]));
    expect(summary).toMatchObject({ added: 0, skippedDuplicates: 0 });
    expect(summary.rejected).toHaveLength(1);
  });

  it('migrates old events on import when given migrations', async () => {
    const old = { ...event, id: 'legacy', schemaVersion: 0 };
    const bare = new MemoryProgressStore({ clock });
    expect((await bare.import(document([old]))).rejected).toHaveLength(1);
    const store = new MemoryProgressStore({
      clock,
      migrations: { 0: (raw) => ({ ...raw, schemaVersion: 1 }) },
    });
    const summary = await store.import(document([old]));
    expect(summary).toMatchObject({ added: 1, rejected: [] });
    expect((await store.all())[0]?.schemaVersion).toBe(1);
  });
});
