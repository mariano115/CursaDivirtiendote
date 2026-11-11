import { describe, expect, it } from 'vitest';

import * as engine from '../src/index.js';

describe('@reino/engine skeleton', () => {
  it('loads the module', () => {
    expect(engine).toBeTypeOf('object');
  });
});
