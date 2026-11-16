'use client';

import type { ImportOptions, ProgressEvent, ProgressStore } from '@reino/course-sdk';
import type { DerivedProgress } from '@reino/engine';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { courses as registeredCourses } from '@/courses/registry';
import type { CourseEntry } from '@/courses/types';
import { createBrowserRuntime, type Runtime } from '@/platform/runtime';

import type { Celebration } from './celebrations';
import { commitEvents, derive, type CommitContext, type CommitOutcome, type CommitPlan } from './commit';
import {
  createMemoryStorage,
  LocalStorageProgressStore,
  PROGRESS_STORAGE_KEY,
  type BrowserImportSummary,
  type KeyValueStorage,
} from './local-storage-store';

/** The store the app needs: the contract plus "reset" and the detailed import summary. */
export interface AppProgressStore extends ProgressStore {
  import(json: string, options?: ImportOptions): Promise<BrowserImportSummary>;
  clear(): Promise<void>;
}

export interface ProgressContextValue {
  /** False until the stored events were read (always false while the page is prerendered). */
  readonly ready: boolean;
  /** `memory` when the browser blocks local storage: progress will not survive a reload. */
  readonly storageMode: 'local' | 'memory';
  readonly entries: readonly CourseEntry[];
  readonly events: readonly ProgressEvent[];
  /** Derived from ALL the registered courses and ALL the events. */
  readonly progress: DerivedProgress;
  readonly runtime: Runtime;
  /** Appends events built by `build`; rejects with whatever `build` or the store throws. */
  commit<T>(build: (context: CommitContext) => CommitPlan<T>): Promise<CommitOutcome<T>>;
  exportProgress(): Promise<string>;
  importProgress(json: string, mode: 'merge' | 'replace'): Promise<BrowserImportSummary>;
  resetProgress(): Promise<void>;
  readonly celebrations: readonly Celebration[];
  dismissCelebrations(): void;
}

const ProgressContext = createContext<ProgressContextValue | undefined>(undefined);

function browserStorage(): { storage: KeyValueStorage; mode: 'local' | 'memory' } {
  try {
    const storage = window.localStorage;
    const probe = 'reino:probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return { storage, mode: 'local' };
  } catch {
    return { storage: createMemoryStorage(), mode: 'memory' };
  }
}

export interface ProgressProviderProps {
  /** Injected in tests; default: every course of the registry. */
  readonly entries?: readonly CourseEntry[];
  /** Injected in tests; default: the browser clock, time zone and UUIDs. */
  readonly runtime?: Runtime;
  /** Injected in tests; default: a store over `localStorage`. */
  readonly store?: AppProgressStore;
  readonly children: ReactNode;
}

/** Owns the progress store and exposes the state derived from it. */
export function ProgressProvider({
  entries = registeredCourses,
  runtime: injectedRuntime,
  store: injectedStore,
  children,
}: ProgressProviderProps) {
  const [runtime] = useState(() => injectedRuntime ?? createBrowserRuntime());
  const manifests = useMemo(() => entries.map((entry) => entry.manifest), [entries]);
  const [events, setEvents] = useState<readonly ProgressEvent[]>([]);
  const [ready, setReady] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'memory'>('local');
  const [celebrations, setCelebrations] = useState<readonly Celebration[]>([]);
  const storeRef = useRef<AppProgressStore | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    let store = injectedStore;
    if (store === undefined) {
      const { storage, mode } = browserStorage();
      store = new LocalStorageProgressStore({ storage, clock: runtime.clock });
      // Local storage can only be probed in the browser, after hydration.
      setStorageMode(mode);
    }
    storeRef.current = store;
    const current = store;
    const refresh = (): void => {
      void current.all().then(
        (all) => {
          if (cancelled) return;
          setEvents(all);
          setReady(true);
        },
        () => {
          if (!cancelled) setReady(true);
        },
      );
    };
    refresh();
    // Another tab of the same browser changed the log.
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === PROGRESS_STORAGE_KEY) refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
    };
  }, [injectedStore, runtime]);

  /** Runs store operations one after another, so two quick actions never interleave. */
  const enqueue = useCallback(<T,>(task: (store: AppProgressStore) => Promise<T>): Promise<T> => {
    const run = queue.current.then(() => {
      const store = storeRef.current;
      if (store === undefined) throw new Error('The progress store is not ready yet.');
      return task(store);
    });
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  const commit = useCallback(
    <T,>(build: (context: CommitContext) => CommitPlan<T>): Promise<CommitOutcome<T>> =>
      enqueue(async (store) => {
        const outcome = await commitEvents({ store, manifests, runtime }, build);
        setEvents(outcome.events);
        if (outcome.celebrations.length > 0)
          setCelebrations((pending) => [...pending, ...outcome.celebrations]);
        return outcome;
      }),
    [enqueue, manifests, runtime],
  );

  const exportProgress = useCallback(() => enqueue((store) => store.export()), [enqueue]);

  const importProgress = useCallback(
    (json: string, mode: 'merge' | 'replace') =>
      enqueue(async (store) => {
        const summary = await store.import(json, { mode });
        setEvents(await store.all());
        return summary;
      }),
    [enqueue],
  );

  const resetProgress = useCallback(
    () =>
      enqueue(async (store) => {
        await store.clear();
        setEvents(await store.all());
        setCelebrations([]);
      }),
    [enqueue],
  );

  const dismissCelebrations = useCallback(() => {
    setCelebrations([]);
  }, []);

  const progress = useMemo(() => derive(manifests, events, runtime), [manifests, events, runtime]);

  const value = useMemo<ProgressContextValue>(
    () => ({
      ready,
      storageMode,
      entries,
      events,
      progress,
      runtime,
      commit,
      exportProgress,
      importProgress,
      resetProgress,
      celebrations,
      dismissCelebrations,
    }),
    [
      ready,
      storageMode,
      entries,
      events,
      progress,
      runtime,
      commit,
      exportProgress,
      importProgress,
      resetProgress,
      celebrations,
      dismissCelebrations,
    ],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const value = useContext(ProgressContext);
  if (value === undefined) throw new Error('useProgress must be used inside a ProgressProvider.');
  return value;
}
