/**
 * @reino/cli — `aws-quest`, the local read-only verifier CLI of Reino de la Nube.
 * Programmatic entry points (the binary is bin/aws-quest.js).
 */
export { claimUrl, runCli } from './cli.js';
export { main, processDeps } from './main.js';
export { ExitCode, type CliErrorCode } from './core/errors.js';
export type { CliDeps, OutputStream, Timeouts } from './core/deps.js';
export type { FetchLike } from './core/network.js';
export { NETWORK_URL_DETAIL } from './core/network.js';
export type { CourseRegistry, RegisteredCourse } from './courses/types.js';
export { CLI_VERSION } from './version.js';
