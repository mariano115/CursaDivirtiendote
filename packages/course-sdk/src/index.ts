/**
 * @reino/course-sdk — contracts shared by every package of Reino de la Nube.
 *
 * Browser-safe and platform-agnostic: no React, no Next, no cloud SDK, no Node built-ins.
 * Data types are inferred from the zod schemas (single source of truth).
 */
export * from './primitives.js';
export * from './settings.js';
export * from './hints.js';
export * from './quiz.js';
export * from './terminal.js';
export * from './verification.js';
export * from './mission.js';
export * from './badge.js';
export * from './manifest.js';
export * from './receipt.js';
export * from './reconcile.js';
export * from './progress.js';
export * from './validate.js';
export * from './course-package.js';
export { bytesToBase64Url, base64UrlToBytes, sha256Hex } from './encoding.js';
