#!/usr/bin/env node
// Runs the Next.js CLI with its anonymous telemetry disabled (project rule: no telemetry).
// Usage from package.json scripts: `node scripts/next.mjs build`.
import { spawnSync } from 'node:child_process';

const result = spawnSync('next', process.argv.slice(2), {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' },
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
