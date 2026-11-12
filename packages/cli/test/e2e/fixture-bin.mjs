#!/usr/bin/env node
// @ts-check
// Test entry point: the REAL compiled CLI (dist/) with the fixture course "La Forja" injected
// instead of the (empty) course registry. Build first: `corepack pnpm --filter @reino/cli build`
// and `tsc -p tsconfig.e2e.json` (the e2e tests do both).
//
// Two side effects are replaced so that running it never leaves the machine:
// - fetch: serves the fixture site in memory (no DNS, no network);
// - the browser: prints where it would open instead of opening it.
import { processDeps, runCli } from '../../dist/index.js';
import { FORGE_SITE_URL, forgeCourse } from '../../node_modules/.e2e/test/fixtures/forge-course.js';

const deps = processDeps([forgeCourse()]);

process.exitCode = await runCli(process.argv.slice(2), {
  ...deps,
  fetch: (url) =>
    Promise.resolve(
      url === FORGE_SITE_URL
        ? new Response('<h1>La forja del reino</h1>', {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        : new Response('not found', { status: 404 }),
    ),
  openUrl: (url) => {
    process.stderr.write(`[e2e] se abriría el navegador en ${url}\n`);
    return Promise.resolve();
  },
  canOpenBrowser: () => true,
});
