/**
 * `reino-validate-content`: finds every course package of the workspace and validates it.
 *
 * A course package is a workspace package whose package.json has a `reinoCourse` field:
 *
 *   "reinoCourse": {
 *     "manifest": "./dist/manifest.js",       // module exporting `manifest` (or default)
 *     "verifiers": "./dist/verifier-specs.js" // optional: module exporting `verifierSpecs`
 *   }                                          // and, optionally, `isReadOnlyPermission`
 *
 * Modules are loaded from their built output, so run the build first (the root
 * `validate:content` script does it).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { VerifierSpec } from '../verification.js';
import { validateCourse, type ValidationIssue } from '../validate.js';

export interface CoursePackage {
  readonly name: string;
  readonly dir: string;
  readonly manifestPath: string;
  readonly verifiersPath?: string;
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

interface PackageJson {
  name?: string;
  reinoCourse?: { manifest?: unknown; verifiers?: unknown };
}

/** Course packages under packages/* and apps/* of the workspace. */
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
      const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as PackageJson;
      const course = pkg.reinoCourse;
      if (course === undefined || typeof course.manifest !== 'string') continue;
      found.push({
        name: pkg.name ?? entry.name,
        dir,
        manifestPath: join(dir, course.manifest),
        ...(typeof course.verifiers === 'string'
          ? { verifiersPath: join(dir, course.verifiers) }
          : {}),
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

async function importModule(path: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(path).href)) as Record<string, unknown>;
}

/** Loads and validates one course package. */
export async function validateCoursePackage(course: CoursePackage): Promise<CourseReport> {
  try {
    const manifestModule = await importModule(course.manifestPath);
    const manifest = manifestModule.manifest ?? manifestModule.default;
    let verifiers: readonly VerifierSpec[] | undefined;
    let isReadOnlyPermission: ((permission: string) => boolean) | undefined;
    if (course.verifiersPath !== undefined) {
      const verifierModule = await importModule(course.verifiersPath);
      const specs = verifierModule.verifierSpecs ?? verifierModule.verifiers;
      if (!Array.isArray(specs))
        throw new Error(`${course.verifiersPath} does not export a "verifierSpecs" array`);
      verifiers = specs as VerifierSpec[];
      const predicate = verifierModule.isReadOnlyPermission;
      if (typeof predicate === 'function')
        isReadOnlyPermission = predicate as (permission: string) => boolean;
    }
    const issues = validateCourse(manifest, {
      ...(verifiers !== undefined ? { verifiers } : {}),
      ...(isReadOnlyPermission !== undefined ? { isReadOnlyPermission } : {}),
    });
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
