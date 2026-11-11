import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../check-workspace-deps.mjs', import.meta.url));
const roots = [];

function write(root, file, content) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
}

/** A minimal valid workspace: root package.json, course-sdk, engine and a course. */
function workspace({ pnpm = '12.18.0' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'reino-deps-'));
  roots.push(root);
  write(root, 'package.json', {
    name: 'root',
    packageManager: 'pnpm@12.18.0',
    devDependencies: { pnpm },
  });
  write(root, 'packages/course-sdk/package.json', { name: '@reino/course-sdk' });
  write(root, 'packages/engine/package.json', {
    name: '@reino/engine',
    dependencies: { '@reino/course-sdk': 'workspace:*' },
  });
  write(root, 'packages/course-aws/package.json', {
    name: '@reino/course-aws',
    dependencies: { '@reino/course-sdk': 'workspace:*' },
  });
  return root;
}

function run(root) {
  const result = spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('check-workspace-deps', () => {
  it('accepts a valid workspace', () => {
    expect(run(workspace())).toMatchObject({ status: 0 });
  });

  it.each([
    ['an npm: alias', { course: 'npm:@reino/course-aws@*' }],
    ['a workspace: alias', { course: 'workspace:@reino/course-aws@*' }],
    ['a workspace: path', { course: 'workspace:../course-aws' }],
    ['a link: path', { course: 'link:../course-aws' }],
    ['a file: path', { course: 'file:../course-aws' }],
  ])('sees through %s (engine -> course)', (_label, dependencies) => {
    const root = workspace();
    write(root, 'packages/engine/package.json', { name: '@reino/engine', dependencies });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.output).toContain('engine may only depend on @reino/course-sdk');
  });

  it('lets the CLI and the web depend on courses, but not other packages', () => {
    const root = workspace();
    write(root, 'packages/cli/package.json', {
      name: '@reino/cli',
      dependencies: { '@reino/course-aws': 'workspace:*' },
    });
    write(root, 'apps/web/package.json', {
      name: '@reino/web',
      dependencies: { '@reino/course-aws': 'workspace:*' },
    });
    expect(run(root).status).toBe(0);
    write(root, 'packages/ui/package.json', {
      name: '@reino/ui',
      devDependencies: { aws: 'link:../course-aws' },
    });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.output).toContain('packages/ui: must not depend on course packages');
  });

  it('requires the pnpm devDependency to equal packageManager', () => {
    const result = run(workspace({ pnpm: '^12.0.0' }));
    expect(result.status).toBe(1);
    expect(result.output).toContain('must equal packageManager');
  });

  it.each([
    ['// eslint-disable-next-line no-restricted-globals\nprocess.exit();'],
    ["/* eslint-disable reino/restricted-imports -- just this once */\nimport 'node:fs';"],
    ["import 'node:fs'; // eslint-disable-line"],
    ['/* eslint-disable */'],
    ['/* eslint no-restricted-globals: off */'],
  ])('forbids inline disabling of the dependency rules: %s', (code) => {
    const root = workspace();
    write(root, 'packages/engine/src/index.ts', code);
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.output).toContain('packages/engine/src/index.ts:');
  });

  it('allows disabling unrelated rules', () => {
    const root = workspace();
    write(
      root,
      'packages/engine/src/index.ts',
      '// eslint-disable-next-line @typescript-eslint/no-unused-vars\nconst _x = 1;',
    );
    expect(run(root).status).toBe(0);
  });
});
