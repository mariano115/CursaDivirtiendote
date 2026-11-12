import { runCli } from '../src/cli.js';
import type { CliDeps, Timeouts } from '../src/core/deps.js';
import type { FetchLike } from '../src/core/network.js';
import type { CourseRegistry } from '../src/courses/types.js';
import { forgeCourse } from './fixtures/forge-course.js';

export const FIXED_NOW = new Date('2026-11-11T10:00:00.000Z');
export const FIXED_NONCE = 'nonce-for-tests-0123';

export interface FetchCall {
  readonly url: string;
  readonly init: RequestInit;
}

export interface HarnessOptions {
  readonly registry?: CourseRegistry;
  readonly fetch?: FetchLike;
  readonly openUrl?: (url: string) => Promise<void>;
  readonly canOpenBrowser?: boolean;
  readonly env?: Record<string, string | undefined>;
  readonly isTTY?: boolean;
  readonly nodeVersion?: string;
  readonly timeouts?: Partial<Timeouts>;
}

export interface HarnessResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly opened: readonly string[];
  readonly fetched: readonly FetchCall[];
}

/** A site that satisfies the network check of the forge course. */
export const goodSite: FetchLike = () =>
  Promise.resolve(
    new Response('<h1>La forja del reino</h1>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }),
  );

/** Runs the CLI core with fakes for every side effect. */
export async function run(argv: string[], options: HarnessOptions = {}): Promise<HarnessResult> {
  let stdout = '';
  let stderr = '';
  const opened: string[] = [];
  const fetched: FetchCall[] = [];
  const fetchImpl = options.fetch ?? goodSite;
  const deps: CliDeps = {
    registry: options.registry ?? [forgeCourse()],
    stdout: {
      write: (text) => {
        stdout += text;
      },
      isTTY: options.isTTY ?? false,
    },
    stderr: {
      write: (text) => {
        stderr += text;
      },
      isTTY: options.isTTY ?? false,
    },
    env: options.env ?? {},
    nodeVersion: options.nodeVersion ?? '24.1.0',
    now: () => FIXED_NOW,
    nonce: () => FIXED_NONCE,
    fetch: (url, init) => {
      fetched.push({ url, init });
      return fetchImpl(url, init);
    },
    openUrl:
      options.openUrl ??
      ((url) => {
        opened.push(url);
        return Promise.resolve();
      }),
    canOpenBrowser: () => options.canOpenBrowser ?? true,
    ...(options.timeouts !== undefined ? { timeouts: options.timeouts } : {}),
  };
  const code = await runCli(argv, deps);
  return { code, stdout, stderr, opened, fetched };
}

/** The full verify command of the happy path, as the web would show it. */
export const VERIFY_M02 = ['verify', 't0-m02', '--setting', 'shell=bash'];

/** Start of an ANSI escape sequence (ESC + "["). */
export const ANSI = `${String.fromCharCode(27)}[`;
