import { describe, expect, it, vi } from 'vitest';

import { EngineError, MemoryProgressStore } from '../src/index.js';
import { runProgressStoreConformance } from '../src/testing.js';
import { forja } from './fixtures/courses.js';
import { createMissionCompleted, deriveProgress } from '../src/index.js';
import { World } from './fixtures/helpers.js';

const clock = () => new Date('2026-11-11T08:00:00.000Z');

runProgressStoreConformance(() => new MemoryProgressStore({ clock }), {
  name: 'MemoryProgressStore conformance',
});
runProgressStoreConformance(() => new MemoryProgressStore({ clock }));

describe('MemoryProgressStore specifics', () => {
  const w = new World(forja);
  const event = createMissionCompleted({ ...w.ctx(), missionId: 'repaso' });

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
    const state = deriveProgress([forja], await store.all(), { now: clock() });
    expect(state.courses.forja?.xp).toBe(60);
  });
});
