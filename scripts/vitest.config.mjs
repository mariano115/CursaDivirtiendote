// Tests of the root tooling (dependency rules, workspace checks). Run by the root `test` script.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['test/**/*.test.mjs'],
    environment: 'node',
  },
});
