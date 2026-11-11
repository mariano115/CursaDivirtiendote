import { z } from 'zod';

import { isSafeRelativePath } from './primitives.js';
import type { ValidationIssue } from './validate.js';
import type { VerifierSpec } from './verification.js';

/**
 * The `reinoCourse` field of a course package's package.json (docs/adr/0007):
 *
 *   "reinoCourse": {
 *     "manifest": "./dist/manifest.js",        // browser-safe: exports `manifest`
 *     "verifiers": "./dist/verifier-specs.js", // browser-safe: exports `verifierSpecs` and,
 *                                              // if any verifier declares permissions,
 *                                              // `isReadOnlyPermission`
 *     "runtime": "./dist/runtime.js"           // Node only: a `CourseRuntimeModule`
 *   }
 *
 * `verifiers` and `runtime` are required when the course has verified practices. Hosts never read
 * `runtime`: the web imports only the manifest and the specs; the CLI imports the runtime through
 * its course registry.
 */
export const PackageEntryPathSchema = z
  .string()
  .min(1)
  .refine((path) => isSafeRelativePath(path.startsWith('./') ? path.slice(2) : path), {
    message: 'must be a relative path inside the package, like "./dist/manifest.js"',
  });

export const ReinoCourseFieldSchema = z.strictObject({
  manifest: PackageEntryPathSchema,
  verifiers: PackageEntryPathSchema.optional(),
  runtime: PackageEntryPathSchema.optional(),
});
export type ReinoCourseField = z.infer<typeof ReinoCourseFieldSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Structural equality of JSON-like data, ignoring function-valued properties. */
function sameData(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameData(item, b[i]));
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = (record: Record<string, unknown>): string[] =>
      Object.keys(record)
        .filter((key) => typeof record[key] !== 'function' && record[key] !== undefined)
        .sort();
    const ka = keys(a);
    const kb = keys(b);
    return (
      ka.length === kb.length && ka.every((key, i) => key === kb[i] && sameData(a[key], b[key]))
    );
  }
  return Object.is(a, b);
}

/**
 * Checks that a loaded runtime module has the shape of a `CourseRuntimeModule`: a `verifiers`
 * array of objects with a `run` function, a `createServices` function, an optional
 * `describeSubject` function, and one executable verifier per spec whose data equals the spec
 * (same id, same checks...). Pure; never throws.
 */
export function validateCourseRuntime(
  runtime: unknown,
  specs: readonly VerifierSpec[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const report = (path: string, message: string): void => {
    issues.push({ rule: 'invalid-runtime', severity: 'error', path, message });
  };
  if (!isRecord(runtime)) {
    report('runtime', 'The runtime module does not export anything usable.');
    return issues;
  }
  if (typeof runtime.createServices !== 'function')
    report('runtime.createServices', 'The runtime module must export a "createServices" function.');
  if (runtime.describeSubject !== undefined && typeof runtime.describeSubject !== 'function')
    report('runtime.describeSubject', '"describeSubject", when exported, must be a function.');
  const verifiers = runtime.verifiers;
  if (!Array.isArray(verifiers)) {
    report('runtime.verifiers', 'The runtime module must export a "verifiers" array.');
    return issues;
  }
  const specById = new Map(specs.map((spec) => [spec.id, spec]));
  const implemented = new Set<string>();
  verifiers.forEach((candidate: unknown, i) => {
    const path = `runtime.verifiers[${i}]`;
    if (!isRecord(candidate)) {
      report(path, 'Each verifier must be an object.');
      return;
    }
    if (typeof candidate.run !== 'function')
      report(`${path}.run`, 'A verifier must have a "run" function.');
    const id = candidate.id;
    if (typeof id !== 'string') {
      report(`${path}.id`, 'A verifier must have a string "id".');
      return;
    }
    if (implemented.has(id)) {
      report(`${path}.id`, `Verifier "${id}" is implemented twice.`);
      return;
    }
    implemented.add(id);
    const spec = specById.get(id);
    if (spec === undefined) report(`${path}.id`, `Verifier "${id}" has no spec in verifierSpecs.`);
    else if (!sameData(candidate, spec))
      report(path, `The data of verifier "${id}" differs from its spec in verifierSpecs.`);
  });
  for (const spec of specs)
    if (!implemented.has(spec.id))
      report(
        'runtime.verifiers',
        `Verifier "${spec.id}" has a spec but no executable implementation.`,
      );
  return issues;
}
