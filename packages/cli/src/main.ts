import { createReceiptNonce } from '@reino/course-sdk';

import { runCli } from './cli.js';
import type { CliDeps } from './core/deps.js';
import { courseRegistry } from './courses/registry.js';
import type { CourseRegistry } from './courses/types.js';
import { hasGraphicalEnvironment, openUrl } from './system/browser.js';

/**
 * Real side effects of the CLI: process streams, the system clock, Web Crypto randomness (through
 * `createReceiptNonce`), the global `fetch` (only for network checks) and the OS browser opener.
 * Nothing here reads or writes files.
 */
export function processDeps(registry: CourseRegistry = courseRegistry): CliDeps {
  return {
    registry,
    stdout: { write: (text) => process.stdout.write(text), isTTY: process.stdout.isTTY },
    stderr: { write: (text) => process.stderr.write(text), isTTY: process.stderr.isTTY },
    env: process.env,
    nodeVersion: process.versions.node,
    now: () => new Date(),
    nonce: createReceiptNonce,
    fetch: (input, init) => globalThis.fetch(input, init),
    openUrl: (url) => openUrl(url),
    canOpenBrowser: () => hasGraphicalEnvironment(process.platform, process.env),
  };
}

/** Entry point of the `aws-quest` binary. Returns the exit code. */
export function main(
  argv: readonly string[],
  registry: CourseRegistry = courseRegistry,
): Promise<number> {
  return runCli(argv, processDeps(registry));
}
