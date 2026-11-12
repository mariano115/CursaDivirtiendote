import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/**
 * Builds the CLI (dist/) and the fixture course (node_modules/.e2e) once, so the end-to-end tests
 * run the real compiled binary. Turborepo already builds the package before `test`
 * (packages/cli/turbo.json); this keeps `vitest` runnable on its own.
 */
export default function setup(): void {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  const cwd = fileURLToPath(new URL('../..', import.meta.url));
  for (const project of ['tsconfig.build.json', 'tsconfig.e2e.json'])
    execFileSync(process.execPath, [tsc, '-p', project], { cwd, stdio: 'inherit' });
}
