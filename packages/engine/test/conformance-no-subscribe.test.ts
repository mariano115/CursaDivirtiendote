import type { ProgressEvent, ProgressStore } from '@reino/course-sdk';

import { MemoryProgressStore } from '../src/index.js';
import { runProgressStoreConformance } from '../src/testing.js';

/** A store without the optional `subscribe`, to prove the suite supports those too. */
function withoutSubscribe(): ProgressStore {
  const inner = new MemoryProgressStore({ clock: () => new Date('2026-11-11T08:00:00.000Z') });
  return {
    append: (event: ProgressEvent) => inner.append(event),
    all: () => inner.all(),
    export: () => inner.export(),
    import: (json, options) => inner.import(json, options),
  };
}

runProgressStoreConformance(withoutSubscribe, { name: 'store without subscribe' });
