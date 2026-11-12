import type { CourseRegistry } from '../courses/types.js';
import type { FetchLike } from './network.js';

/** A writable text stream (stdout or stderr). */
export interface OutputStream {
  write(text: string): void;
  /** Whether the stream is an interactive terminal (enables colors). */
  readonly isTTY?: boolean;
}

/** Time limits, in milliseconds. */
export interface Timeouts {
  /** `createServices` of the course. */
  readonly services: number;
  /** One run of a verifier (all its API/local checks). */
  readonly verifier: number;
  /** One anonymous GET of a network check. */
  readonly network: number;
  /** `describeSubject` of the course. */
  readonly subject: number;
}

export const DEFAULT_TIMEOUTS: Timeouts = {
  services: 30_000,
  verifier: 120_000,
  network: 10_000,
  subject: 15_000,
};

/**
 * Everything the CLI core touches outside itself. The real implementations live in main.ts;
 * tests inject fakes. The core never reads files, writes files, reads the clock, generates
 * randomness or uses the network except through these.
 */
export interface CliDeps {
  readonly registry: CourseRegistry;
  readonly stdout: OutputStream;
  readonly stderr: OutputStream;
  /** Environment variables (only `NO_COLOR` and `TERM` are read). */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Running Node version, e.g. `24.1.0`. */
  readonly nodeVersion: string;
  now(): Date;
  /** Cryptographically random receipt nonce (16-64 base64url characters). */
  nonce(): string;
  /** Used ONLY for the anonymous GETs of network checks. */
  readonly fetch: FetchLike;
  /** Opens a URL in the learner's browser. */
  openUrl(url: string): Promise<void>;
  /** Whether there is a graphical environment where a browser can be opened. */
  canOpenBrowser(): boolean;
  readonly timeouts?: Partial<Timeouts>;
  /** CLI language (default `es`). */
  readonly locale?: string;
}
