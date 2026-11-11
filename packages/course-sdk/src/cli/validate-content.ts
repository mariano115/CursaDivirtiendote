/**
 * `reino-validate-content`: finds every course package of the workspace and validates it.
 *
 * A course package is a workspace package whose package.json has a `reinoCourse` field
 * (see `ReinoCourseFieldSchema` and docs/adr/0007):
 *
 *   "reinoCourse": {
 *     "manifest": "./dist/manifest.js",        // exports `manifest` (or default)
 *     "verifiers": "./dist/verifier-specs.js", // exports `verifierSpecs` and, when verifiers
 *                                              // declare permissions, `isReadOnlyPermission`
 *     "runtime": "./dist/runtime.js"           // a CourseRuntimeModule (`verifiers`,
 *   }                                          // `createServices`, optional `describeSubject`)
 *
 * Modules are loaded from their built output, so run the build first (the root
 * `validate:content` script does it). A malformed `reinoCourse` field is an error, never a skip.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ReinoCourseFieldSchema, validateCourseRuntime } from '../course-package.js';
import { allMissions, CourseManifestSchema } from '../manifest.js';
import { practiceOf } from '../mission.js';
import { validateCourse, type ValidationIssue } from '../validate.js';
import { VerifierSpecSchema, type VerifierSpec } from '../verification.js';

export interface CoursePackage {
  readonly name: string;
  readonly dir: string;
  /** The raw `reinoCourse` value of package.json (validated by `validateCoursePackage`). */
  readonly field: unknown;
}

export interface CourseReport {
  readonly name: string;
  readonly issues: readonly ValidationIssue[];
  readonly loadError?: string;
}

interface Logger {
  log(message: string): void;
  error(message: string): void;
}

const WORKSPACE_DIRS = ['packages', 'apps'];

/** Walks up from `start` to the directory that holds pnpm-workspace.yaml. */
export function findWorkspaceRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, 'pnpm-workspace.yaml'))) return current;
    const parent = dirname(current);
    if (parent === current) return resolve(start);
    current = parent;
  }
}

/** Packages under packages/* and apps/* of the workspace that declare a `reinoCourse` field. */
export function findCoursePackages(root: string): CoursePackage[] {
  const found: CoursePackage[] = [];
  for (const group of WORKSPACE_DIRS) {
    const groupDir = join(root, group);
    if (!existsSync(groupDir)) continue;
    for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(groupDir, entry.name);
      const pkgFile = join(dir, 'package.json');
      if (!existsSync(pkgFile)) continue;
      const pkg: unknown = JSON.parse(readFileSync(pkgFile, 'utf8'));
      if (typeof pkg !== 'object' || pkg === null || !('reinoCourse' in pkg)) continue;
      const name = 'name' in pkg && typeof pkg.name === 'string' ? pkg.name : entry.name;
      found.push({ name, dir, field: pkg.reinoCourse });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

async function importModule(path: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(path).href)) as Record<string, unknown>;
}

function packageIssue(path: string, message: string): ValidationIssue {
  return { rule: 'invalid-course-package', severity: 'error', path, message };
}

/** Loads and validates one course package. Never throws. */
export async function validateCoursePackage(course: CoursePackage): Promise<CourseReport> {
  const field = ReinoCourseFieldSchema.safeParse(course.field);
  if (!field.success)
    return {
      name: course.name,
      issues: field.error.issues.map((issue) =>
        packageIssue(
          ['reinoCourse', ...issue.path.map(String)].join('.'),
          `Malformed "reinoCourse" field in package.json: ${issue.message}`,
        ),
      ),
    };
  const paths = field.data;
  try {
    const issues: ValidationIssue[] = [];
    const manifestModule = await importModule(join(course.dir, paths.manifest));
    const manifest = manifestModule.manifest ?? manifestModule.default;

    let specs: readonly unknown[] | undefined;
    let isReadOnlyPermission: ((permission: string) => boolean) | undefined;
    if (paths.verifiers !== undefined) {
      const verifierModule = await importModule(join(course.dir, paths.verifiers));
      const exported = verifierModule.verifierSpecs;
      if (Array.isArray(exported)) specs = exported as unknown[];
      else
        issues.push(
          packageIssue(
            'reinoCourse.verifiers',
            `${paths.verifiers} must export a "verifierSpecs" array.`,
          ),
        );
      const predicate = verifierModule.isReadOnlyPermission;
      if (typeof predicate === 'function')
        isReadOnlyPermission = (permission) =>
          (predicate as (p: string) => unknown)(permission) === true;
      else if (predicate !== undefined)
        issues.push(
          packageIssue(
            'reinoCourse.verifiers',
            `"isReadOnlyPermission" exported by ${paths.verifiers} must be a function.`,
          ),
        );
    }

    const parsedManifest = CourseManifestSchema.safeParse(manifest);
    const hasPractices =
      parsedManifest.success &&
      allMissions(parsedManifest.data).some((mission) => practiceOf(mission) !== undefined);
    if (hasPractices && paths.verifiers === undefined)
      issues.push(
        packageIssue(
          'reinoCourse.verifiers',
          'The course has verified practices: declare "verifiers" (browser-safe verifier specs).',
        ),
      );
    if ((hasPractices || (specs?.length ?? 0) > 0) && paths.runtime === undefined)
      issues.push(
        packageIssue(
          'reinoCourse.runtime',
          'The course has verifiers: declare "runtime" (the module the CLI loads to run them).',
        ),
      );
    if (paths.runtime !== undefined) {
      const runtimeModule = await importModule(join(course.dir, paths.runtime));
      const validSpecs: VerifierSpec[] = (specs ?? []).flatMap((spec) => {
        if (typeof spec !== 'object' || spec === null) return [];
        const data = Object.fromEntries(Object.entries(spec).filter(([key]) => key !== 'run'));
        const parsed = VerifierSpecSchema.safeParse(data);
        return parsed.success ? [parsed.data] : [];
      });
      issues.push(...validateCourseRuntime(runtimeModule, validSpecs));
    }

    issues.push(
      ...validateCourse(manifest, {
        ...(specs !== undefined ? { verifiers: specs } : {}),
        ...(isReadOnlyPermission !== undefined ? { isReadOnlyPermission } : {}),
        requireReadOnlyPredicate: true,
      }),
    );
    return { name: course.name, issues };
  } catch (error) {
    return {
      name: course.name,
      issues: [],
      loadError: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Entry point. Returns the process exit code. */
export async function main(argv: readonly string[], logger: Logger = console): Promise<number> {
  const rootFlag = argv.indexOf('--root');
  const rootArg = rootFlag >= 0 ? argv[rootFlag + 1] : undefined;
  const root = rootArg !== undefined ? resolve(rootArg) : findWorkspaceRoot(process.cwd());
  const courses = findCoursePackages(root);

  if (courses.length === 0) {
    logger.log(
      `validate-content: no course packages found under ${root} (packages with a "reinoCourse" field). Nothing to validate.`,
    );
    return 0;
  }

  let errors = 0;
  for (const course of courses) {
    const report = await validateCoursePackage(course);
    if (report.loadError !== undefined) {
      errors += 1;
      logger.error(
        `✗ ${report.name}: could not load the course (did you run the build?): ${report.loadError}`,
      );
      continue;
    }
    const courseErrors = report.issues.filter((i) => i.severity === 'error');
    const warnings = report.issues.filter((i) => i.severity === 'warning');
    errors += courseErrors.length;
    const status = courseErrors.length === 0 ? '✓' : '✗';
    logger.log(
      `${status} ${report.name}: ${courseErrors.length} error(s), ${warnings.length} warning(s)`,
    );
    for (const issue of report.issues) {
      const line = `    [${issue.severity}] ${issue.rule} at ${issue.path || '(root)'}: ${issue.message}`;
      if (issue.severity === 'error') logger.error(line);
      else logger.log(line);
    }
  }
  logger.log(`validate-content: ${courses.length} course(s) checked, ${errors} error(s).`);
  return errors === 0 ? 0 : 1;
}
