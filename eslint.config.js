// @ts-check
import { existsSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Dependency rules between workspace packages (see docs/architecture.md):
 * - course-sdk depends on nothing from the workspace.
 * - engine depends only on course-sdk.
 * - Nothing that is not a course imports a course package (`@reino/course-*` other than
 *   `@reino/course-sdk`), except the single course registry file of the web app.
 */
const COURSE_PACKAGES = {
  group: ['@reino/course-*', '!@reino/course-sdk', '!@reino/course-sdk/**'],
  message:
    'Course packages are only consumed through the course registry (apps/web/src/courses/registry.ts).',
};

/** Directory of the nearest package.json above a file. */
function packageRoot(file) {
  let dir = dirname(file);
  while (!existsSync(resolve(dir, 'package.json'))) {
    const parent = dirname(dir);
    if (parent === dir) return dir;
    dir = parent;
  }
  return dir;
}

/**
 * Local rule: a relative import must stay inside the package of the importing file. Other
 * workspace packages are imported by name, so the dependency rules above can see them.
 */
const reinoPlugin = {
  rules: {
    'no-cross-package-relative': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow relative imports that leave the current package' },
        schema: [],
        messages: {
          escape: 'Relative import "{{source}}" leaves this package; import the package by name.',
        },
      },
      create(context) {
        const root = packageRoot(context.filename);
        /** @param {{ source?: { value: unknown } | null }} node */
        const check = (node) => {
          const source = node.source?.value;
          if (typeof source !== 'string' || !source.startsWith('.')) return;
          const target = resolve(dirname(context.filename), source);
          if (relative(root, target).startsWith('..')) {
            context.report({ node, messageId: 'escape', data: { source } });
          }
        };
        return {
          ImportDeclaration: check,
          ExportAllDeclaration: check,
          ExportNamedDeclaration: check,
          ImportExpression: check,
        };
      },
    },
  },
};
const UI_AND_CLOUD = {
  group: [
    'react',
    'react/**',
    'react-dom',
    'react-dom/**',
    'next',
    'next/**',
    '@aws-sdk/**',
    'aws-sdk',
  ],
  message: 'Contracts and engine must stay free of React, Next and AWS SDKs.',
};
const REGISTRY_FILE = 'apps/web/src/courses/registry.ts';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '.claude/**',
      '.atl/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.mts'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: { globals: { ...globals.node } },
  },
  // --- Dependency rules -------------------------------------------------------------
  {
    files: ['packages/course-sdk/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@reino/*', '@reino/**'],
              message: 'course-sdk must not depend on any workspace package.',
            },
            UI_AND_CLOUD,
          ],
        },
      ],
    },
  },
  {
    // Runtime code of the SDK must run in the browser: no Node built-ins outside src/cli.
    files: ['packages/course-sdk/src/**/*.ts'],
    ignores: ['packages/course-sdk/src/cli/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@reino/*', '@reino/**'],
              message: 'course-sdk must not depend on any workspace package.',
            },
            UI_AND_CLOUD,
            {
              group: ['node:*', 'fs', 'path', 'crypto', 'buffer', 'url', 'os'],
              message: 'course-sdk runtime code must be browser-safe (only src/cli may use Node).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@reino/*', '@reino/**', '!@reino/course-sdk', '!@reino/course-sdk/**'],
              message: 'engine may only depend on @reino/course-sdk.',
            },
            UI_AND_CLOUD,
          ],
        },
      ],
    },
  },
  {
    // Every non-course package and app (course-sdk and engine have stricter rules above).
    files: ['packages/**/*.{ts,tsx}', 'apps/**/*.{ts,tsx}'],
    ignores: [
      'packages/course-sdk/**',
      'packages/engine/**',
      'packages/course-*/**',
      REGISTRY_FILE,
    ],
    rules: {
      'no-restricted-imports': ['error', { patterns: [COURSE_PACKAGES] }],
    },
  },
  {
    // Course packages may import the SDK and their own code, but never another course.
    files: ['packages/course-*/**/*.{ts,tsx}'],
    ignores: ['packages/course-sdk/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@reino/course-*', '!@reino/course-sdk', '!@reino/course-sdk/**'],
              message: 'A course must not import another course.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/**/*.{ts,tsx,js,mjs}', 'apps/**/*.{ts,tsx,js,mjs}'],
    plugins: { reino: reinoPlugin },
    rules: { 'reino/no-cross-package-relative': 'error' },
  },
  {
    files: ['**/*.test.ts', '**/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  prettier,
);
