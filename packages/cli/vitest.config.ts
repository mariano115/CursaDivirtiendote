import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Compiles the e2e entry point (real CLI + fixture course) once before the tests.
    globalSetup: ['test/e2e/global-setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // index.ts only re-exports; courses/types.ts only declares types.
      exclude: ['src/index.ts', 'src/courses/types.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 85, branches: 85, functions: 85, statements: 85 },
    },
  },
});
