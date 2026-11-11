import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { findCoursePackages, main } from '../src/cli/validate-content.js';
import { demoCourse } from './fixtures/demo-course.js';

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

function addCourse(root: string, name: string, manifest: unknown): void {
  const dir = join(root, 'packages', name);
  mkdirSync(join(dir, 'dist'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: `@reino/${name}`,
      type: 'module',
      reinoCourse: { manifest: './dist/manifest.js', verifiers: './dist/verifiers.js' },
    }),
  );
  writeFileSync(
    join(dir, 'dist', 'manifest.js'),
    `export const manifest = ${JSON.stringify(manifest)};\n`,
  );
  writeFileSync(join(dir, 'dist', 'verifiers.js'), 'export const verifierSpecs = [];\n');
}

function capture() {
  const lines: string[] = [];
  return {
    lines,
    logger: { log: (m: string) => lines.push(m), error: (m: string) => lines.push(m) },
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('validate-content', () => {
  it('finishes OK and says so when there are no courses', async () => {
    const root = workspace();
    const { lines, logger } = capture();
    expect(findCoursePackages(root)).toEqual([]);
    await expect(main(['--root', root], logger)).resolves.toBe(0);
    expect(lines.join('\n')).toContain('no course packages found');
  });

  it('validates a valid course package', async () => {
    const root = workspace();
    addCourse(root, 'course-demo', demoCourse);
    const { lines, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(0);
    expect(lines.join('\n')).toContain('✓ @reino/course-demo: 0 error(s)');
  });

  it('fails with readable issues for an invalid course package', async () => {
    const root = workspace();
    addCourse(root, 'course-broken', { ...demoCourse, version: 'one' });
    const { lines, logger } = capture();
    await expect(main(['--root', root], logger)).resolves.toBe(1);
    expect(lines.join('\n')).toContain('schema at version');
  });
});
