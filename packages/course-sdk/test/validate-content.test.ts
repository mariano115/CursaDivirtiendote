import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { findCoursePackages, main } from '../src/cli/validate-content.js';
import { validateCourseRuntime } from '../src/index.js';
import { awsSampleCourse, awsSampleVerifiers } from './fixtures/aws-sample.js';
import { demoCourse } from './fixtures/demo-course.js';
import {
  localToolCourse,
  localToolRuntime,
  localToolVerifiers,
} from './fixtures/local-tool-course.js';

const roots: string[] = [];

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), 'reino-validate-'));
  roots.push(root);
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - "packages/*"\n');
  mkdirSync(join(root, 'packages', 'course-sdk'), { recursive: true });
  writeFileSync(
    join(root, 'packages', 'course-sdk', 'package.json'),
    JSON.stringify({ name: '@reino/course-sdk' }),
  );
  return root;
}

const FULL_FIELD = {
  manifest: './dist/manifest.js',
  verifiers: './dist/verifier-specs.js',
  runtime: './dist/runtime.js',
};

/** JS source of a runtime module whose verifiers are the given specs plus a `run`. */
function runtimeSource(
  specs: unknown,
  extra = 'export function createServices() { return {}; }',
): string {
  return `const specs = ${JSON.stringify(specs)};
export const verifiers = specs.map((spec) => ({ ...spec, run: async () => [] }));
${extra}
`;
}

function addCourse(
  root: string,
  name: string,
  files: {
    readonly field?: unknown;
    readonly manifest: unknown;
    readonly specs?: string;
    readonly runtime?: string;
  },
): void {
  const dir = join(root, 'packages', name);
  mkdirSync(join(dir, 'dist'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: `@reino/${name}`,
      type: 'module',
      reinoCourse: files.field ?? FULL_FIELD,
    }),
  );
  writeFileSync(
    join(dir, 'dist', 'manifest.js'),
    `export const manifest = ${JSON.stringify(files.manifest)};\n`,
  );
  writeFileSync(
    join(dir, 'dist', 'verifier-specs.js'),
    files.specs ?? 'export const verifierSpecs = [];\n',
  );
  writeFileSync(join(dir, 'dist', 'runtime.js'), files.runtime ?? runtimeSource([]));
}

function capture() {
  const lines: string[] = [];
  return {
    lines,
    output: () => lines.join('\n'),
    logger: { log: (m: string) => lines.push(m), error: (m: string) => lines.push(m) },
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('validate-content', () => {
  it('finishes OK and says so when there are no courses', async () => {
    const root = workspace();
    const { output, logger } = capture();
    expect(findCoursePackages(root)).toEqual([]);
    await expect(main(['--root', root], logger)).resolves.toBe(0);
    expect(output()).toContain('no course packages found');
  });

  it('validates a valid course package without practices', async () => {
    const root = workspace();
    addCourse(root, 'course-demo', {
      field: { manifest: './dist/manifest.js' },
      manifest: demoCourse,
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(0);
    expect(output()).toContain('✓ @reino/course-demo: 0 error(s)');
  });

  it('validates a course without account nor cloud, with its runtime', async () => {
    const root = workspace();
    addCourse(root, 'course-shell', {
      manifest: localToolCourse,
      specs: `export const verifierSpecs = ${JSON.stringify(localToolVerifiers)};\n`,
      runtime: runtimeSource(localToolVerifiers),
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(0);
    expect(output()).toContain('✓ @reino/course-shell: 0 error(s), 0 warning(s)');
  });

  it('fails with readable issues for an invalid course package', async () => {
    const root = workspace();
    addCourse(root, 'course-broken', {
      field: { manifest: './dist/manifest.js' },
      manifest: { ...demoCourse, version: 'one' },
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(output()).toContain('schema at version');
  });

  it('a malformed reinoCourse field is an error, not a silent skip', async () => {
    for (const field of [
      './dist/manifest.js',
      {},
      { manifest: '../other/manifest.js' },
      { manifest: './x.js', extra: 1 },
    ]) {
      const root = workspace();
      addCourse(root, 'course-typo', { field, manifest: demoCourse });
      const { output, logger } = capture();
      await expect(main(['--root', root], logger)).resolves.toBe(1);
      expect(output()).toContain('invalid-course-package');
      expect(output()).toContain('Malformed "reinoCourse"');
    }
  });

  it('requires runtime when the course has verified practices', async () => {
    const root = workspace();
    addCourse(root, 'course-shell', {
      field: { manifest: './dist/manifest.js', verifiers: './dist/verifier-specs.js' },
      manifest: localToolCourse,
      specs: `export const verifierSpecs = ${JSON.stringify(localToolVerifiers)};\n`,
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(output()).toContain('invalid-course-package at reinoCourse.runtime');
  });

  it('checks the shape of the runtime module against the specs', async () => {
    const root = workspace();
    const drifted = structuredClone(localToolVerifiers);
    drifted[0]!.checks.pop();
    addCourse(root, 'course-shell', {
      manifest: localToolCourse,
      specs: `export const verifierSpecs = ${JSON.stringify(localToolVerifiers)};\n`,
      runtime: runtimeSource(drifted, ''),
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(output()).toContain('invalid-runtime at runtime.createServices');
    expect(output()).toContain('differs from its spec');
  });

  it('reports a null verifier spec instead of crashing', async () => {
    const root = workspace();
    addCourse(root, 'course-shell', {
      manifest: localToolCourse,
      specs: `export const verifierSpecs = [null, ...${JSON.stringify(localToolVerifiers)}];\n`,
      runtime: runtimeSource(localToolVerifiers),
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(output()).toContain('invalid-verifier at verifiers[0]');
    expect(output()).not.toContain('could not load');
  });

  it('requires isReadOnlyPermission when verifiers declare permissions', async () => {
    const root = workspace();
    addCourse(root, 'course-aws', {
      manifest: awsSampleCourse,
      specs: `export const verifierSpecs = ${JSON.stringify(awsSampleVerifiers)};\n`,
      runtime: runtimeSource(awsSampleVerifiers),
    });
    const { output, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(output()).toContain('read-only-predicate-missing');

    const fixed = workspace();
    addCourse(fixed, 'course-aws', {
      manifest: awsSampleCourse,
      specs: `export const verifierSpecs = ${JSON.stringify(awsSampleVerifiers)};
export function isReadOnlyPermission(p) { return /^[a-z0-9-]+:(Get|List|Describe|Head|View|SimulatePrincipalPolicy)/.test(p); }
`,
      runtime: runtimeSource(awsSampleVerifiers),
    });
    await expect(main(['--root', fixed], capture().logger)).resolves.toBe(0);
  });
});

describe('validateCourseRuntime', () => {
  it('accepts a CourseRuntimeModule whose verifiers match the specs', () => {
    expect(validateCourseRuntime(localToolRuntime, localToolVerifiers)).toEqual([]);
  });

  it('reports missing exports, verifiers without run and missing implementations', () => {
    const issues = validateCourseRuntime({ verifiers: [{ ...localToolVerifiers[0] }, null] }, [
      ...localToolVerifiers,
      { ...localToolVerifiers[0]!, id: 'other' },
    ]);
    expect(issues.map((i) => i.path)).toEqual([
      'runtime.createServices',
      'runtime.verifiers[0].run',
      'runtime.verifiers[1]',
      'runtime.verifiers',
    ]);
    expect(validateCourseRuntime(undefined, [])).toHaveLength(1);
    expect(validateCourseRuntime({ createServices: () => ({}) }, [])).toEqual([
      expect.objectContaining({ path: 'runtime.verifiers' }),
    ]);
  });
});
