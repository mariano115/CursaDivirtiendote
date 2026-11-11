// Tests the dependency rules exactly as eslint.config.js uses them (same config objects).
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

import { dependencyConfigs, isRestricted } from '../eslint-dependency-rules.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const linter = new Linter({ cwd: root });
const config = [
  {
    files: ['**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    languageOptions: { parser: tseslint.parser, sourceType: 'module', ecmaVersion: 'latest' },
  },
  ...dependencyConfigs,
];

/** Rule ids reported for `code` as if it lived at `file` (relative to the repo root). */
function lint(file, code) {
  return linter
    .verify(code, config, { filename: join(root, file) })
    .map((message) => message.ruleId ?? `fatal: ${message.message}`);
}

const SDK_SRC = 'packages/course-sdk/src/example.ts';
const ENGINE_SRC = 'packages/engine/src/example.ts';

describe('isRestricted (gitignore-style groups)', () => {
  const group = { group: ['@reino/course-*', '!@reino/course-sdk'], message: '' };
  it('matches sub-paths and honours negations', () => {
    expect(isRestricted(group, '@reino/course-aws')).toBe(true);
    expect(isRestricted(group, '@reino/course-aws/runtime')).toBe(true);
    expect(isRestricted(group, '@reino/course-sdk')).toBe(false);
    expect(isRestricted(group, '@reino/course-sdk/package.json')).toBe(false);
    expect(isRestricted(group, '@reino/engine')).toBe(false);
  });
});

describe('browser-safe code (course-sdk/src and engine/src)', () => {
  for (const file of [SDK_SRC, ENGINE_SRC]) {
    it(`${file}: Node modules are rejected, statically and dynamically`, () => {
      expect(lint(file, "import { readFileSync } from 'node:fs';")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "export const m = await import('node:fs');")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "export const m = await import('crypto');")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, 'export const m = await import(`fs/promises`);')).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "export * from 'node:path';")).toEqual(['reino/restricted-imports']);
    });

    it(`${file}: computed dynamic imports are rejected`, () => {
      expect(lint(file, "const n = 'fs'; export const m = await import(n);")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "export const m = await import(`node:${'fs'}`);")).toEqual([
        'reino/restricted-imports',
      ]);
    });

    it(`${file}: Node globals are rejected`, () => {
      expect(lint(file, "export const b = Buffer.from('a');")).toEqual(['no-restricted-globals']);
      expect(lint(file, 'export const e = process.env.HOME;')).toEqual(['no-restricted-globals']);
      expect(lint(file, 'export const d = __dirname + __filename;')).toEqual([
        'no-restricted-globals',
        'no-restricted-globals',
      ]);
      expect(lint(file, "export const r = require('fs');")).toEqual(
        expect.arrayContaining(['no-restricted-globals', 'reino/restricted-imports']),
      );
      expect(lint(file, 'export const p = globalThis.process;')).toEqual([
        'no-restricted-properties',
      ]);
    });

    it(`${file}: React, Next and AWS SDKs are rejected`, () => {
      expect(lint(file, "export const m = await import('@aws-sdk/client-s3');")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "import React from 'react';")).toEqual(['reino/restricted-imports']);
    });
  }

  it('course-sdk/src/cli may use Node and computed imports', () => {
    const file = 'packages/course-sdk/src/cli/example.ts';
    expect(lint(file, "import { readFileSync } from 'node:fs';")).toEqual([]);
    expect(lint(file, 'export const m = (p: string) => import(p);')).toEqual([]);
    expect(lint(file, 'export const e = process.env.HOME;')).toEqual([]);
  });

  it('course-sdk never depends on a workspace package, even dynamically', () => {
    expect(lint(SDK_SRC, "export const m = await import('@reino/engine');")).toEqual([
      'reino/restricted-imports',
    ]);
    expect(lint('packages/course-sdk/test/x.test.ts', "import '@reino/engine';")).toEqual([
      'reino/restricted-imports',
    ]);
  });

  it('engine only depends on course-sdk', () => {
    expect(lint(ENGINE_SRC, "import { validateCourse } from '@reino/course-sdk';")).toEqual([]);
    expect(lint(ENGINE_SRC, "export const m = await import('@reino/course-aws');")).toEqual([
      'reino/restricted-imports',
    ]);
    expect(
      lint(ENGINE_SRC, "export const m = await import('../../course-sdk/src/index.js');"),
    ).toEqual(['reino/no-cross-package-relative']);
  });
});

describe('course packages are only loaded by the registries', () => {
  it('any other package or app cannot import a course, statically or dynamically', () => {
    for (const file of [
      'packages/ui/src/x.ts',
      'packages/cli/src/verify.ts',
      'apps/web/src/app/page.tsx',
    ]) {
      expect(lint(file, "import { manifest } from '@reino/course-aws';")).toEqual([
        'reino/restricted-imports',
      ]);
      expect(lint(file, "export const m = await import('@reino/course-aws');")).toEqual([
        'reino/restricted-imports',
      ]);
    }
  });

  it('the CLI registry may load a course runtime', () => {
    expect(
      lint(
        'packages/cli/src/courses/registry.ts',
        "import * as aws from '@reino/course-aws/runtime';\nexport { aws };",
      ),
    ).toEqual([]);
  });

  it('the web registry loads manifests and specs, never a runtime', () => {
    const file = 'apps/web/src/courses/registry.ts';
    expect(lint(file, "import { manifest } from '@reino/course-aws';")).toEqual([]);
    expect(lint(file, "import { verifiers } from '@reino/course-aws/runtime';")).toEqual([
      'reino/restricted-imports',
    ]);
    expect(lint(file, "export const r = await import('@reino/course-aws/runtime');")).toEqual([
      'reino/restricted-imports',
    ]);
  });

  it('a course never imports another course', () => {
    expect(
      lint('packages/course-aws/src/x.ts', "export const m = await import('@reino/course-demo');"),
    ).toEqual(['reino/restricted-imports']);
    expect(
      lint('packages/course-aws/src/x.ts', "import { defineCourse } from '@reino/course-sdk';"),
    ).toEqual([]);
  });
});
