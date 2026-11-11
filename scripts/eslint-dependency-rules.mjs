// @ts-check
// Dependency rules between workspace packages, enforced on imports (docs/architecture.md).
// Declared dependencies (package.json) are checked by scripts/check-workspace-deps.mjs, which
// also forbids `eslint-disable` comments that would switch these rules off.
//
// - course-sdk depends on nothing from the workspace; engine only on course-sdk.
// - course-sdk/src (except src/cli) and engine/src are browser-safe: no Node built-ins, no Node
//   globals (Buffer, process, require, __dirname, __filename), no computed dynamic imports.
// - Nothing imports a course package except the single registry file of the web app and the
//   single registry file of the CLI. The web registry never imports a course runtime.
// - A relative import never leaves its package.
import { existsSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, relative, resolve } from 'node:path';

export const WEB_REGISTRY_FILE = 'apps/web/src/courses/registry.ts';
export const CLI_REGISTRY_FILE = 'packages/cli/src/courses/registry.ts';

const CODE = '{ts,tsx,mts,cts,js,mjs,cjs}';

/**
 * Converts a gitignore-style pattern (`*` = one path segment, `**` = anything) to a RegExp that
 * also matches sub-paths (`react` matches `react/jsx-runtime`), like no-restricted-imports.
 * @param {string} glob
 */
function globToRegExp(glob) {
  let source = '';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob.charAt(i);
    if (char === '*' && glob.charAt(i + 1) === '*') {
      source += '.*';
      i += 1;
    } else if (char === '*') source += '[^/]*';
    else source += char.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}(?:/.*)?$`);
}

/**
 * @typedef {{ group: string[]; message: string }} RestrictedGroup
 * @typedef {{ groups: RestrictedGroup[]; allowComputedDynamicImport?: boolean }} RestrictedOptions
 */

/**
 * Whether a module specifier is restricted by a group: the last matching pattern wins and a
 * pattern starting with `!` re-allows (gitignore semantics).
 * @param {RestrictedGroup} group
 * @param {string} specifier
 */
export function isRestricted(group, specifier) {
  let restricted = false;
  for (const pattern of group.group) {
    const negated = pattern.startsWith('!');
    if (globToRegExp(negated ? pattern.slice(1) : pattern).test(specifier)) restricted = !negated;
  }
  return restricted;
}

/** Directory of the nearest package.json above a file. @param {string} file */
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
 * Static value of a module specifier node: a string literal or a template literal without
 * expressions. `undefined` when it is computed.
 * @param {any} node
 * @returns {string | undefined}
 */
function staticSpecifier(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0)
    return node.quasis.map((/** @type {any} */ q) => q.value.cooked).join('');
  return undefined;
}

export const reinoPlugin = {
  rules: {
    /**
     * Like no-restricted-imports, but it also sees `import()`, `require()`, `import x =
     * require()` and `export ... from`, and can forbid computed dynamic imports.
     */
    'restricted-imports': {
      meta: {
        type: /** @type {const} */ ('problem'),
        docs: { description: 'Disallow importing restricted modules, statically or dynamically' },
        schema: [
          {
            type: 'object',
            properties: {
              groups: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    group: { type: 'array', items: { type: 'string' } },
                    message: { type: 'string' },
                  },
                  required: ['group', 'message'],
                  additionalProperties: false,
                },
              },
              allowComputedDynamicImport: { type: 'boolean' },
            },
            required: ['groups'],
            additionalProperties: false,
          },
        ],
        messages: {
          restricted: '"{{source}}" is not allowed here: {{message}}',
          computed:
            'Dynamic import with a computed specifier is not allowed here (dependency rules cannot check it).',
        },
      },
      /** @param {any} context */
      create(context) {
        /** @type {RestrictedOptions} */
        const options = context.options[0] ?? { groups: [] };
        /** @param {any} node @param {any} sourceNode @param {boolean} dynamic */
        const check = (node, sourceNode, dynamic) => {
          const source = staticSpecifier(sourceNode);
          if (source === undefined) {
            if (dynamic && options.allowComputedDynamicImport !== true)
              context.report({ node, messageId: 'computed' });
            return;
          }
          const group = options.groups.find((g) => isRestricted(g, source));
          if (group)
            context.report({
              node,
              messageId: 'restricted',
              data: { source, message: group.message },
            });
        };
        return {
          /** @param {any} node */
          ImportDeclaration: (node) => check(node, node.source, false),
          /** @param {any} node */
          ExportAllDeclaration: (node) => check(node, node.source, false),
          /** @param {any} node */
          ExportNamedDeclaration: (node) => {
            if (node.source) check(node, node.source, false);
          },
          /** @param {any} node */
          ImportExpression: (node) => check(node, node.source, true),
          /** @param {any} node */
          TSImportEqualsDeclaration: (node) => {
            if (node.moduleReference?.type === 'TSExternalModuleReference')
              check(node, node.moduleReference.expression, false);
          },
          /** @param {any} node */
          CallExpression: (node) => {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require')
              check(node, node.arguments[0], true);
          },
        };
      },
    },
    /**
     * A relative import must stay inside the package of the importing file. Other workspace
     * packages are imported by name, so the dependency rules can see them.
     */
    'no-cross-package-relative': {
      meta: {
        type: /** @type {const} */ ('problem'),
        docs: { description: 'Disallow relative imports that leave the current package' },
        schema: [],
        messages: {
          escape: 'Relative import "{{source}}" leaves this package; import the package by name.',
        },
      },
      /** @param {any} context */
      create(context) {
        const root = packageRoot(context.filename);
        /** @param {any} node @param {any} sourceNode */
        const check = (node, sourceNode) => {
          const source = staticSpecifier(sourceNode);
          if (source === undefined || !source.startsWith('.')) return;
          const target = resolve(dirname(context.filename), source);
          if (relative(root, target).startsWith('..'))
            context.report({ node, messageId: 'escape', data: { source } });
        };
        return {
          /** @param {any} node */
          ImportDeclaration: (node) => check(node, node.source),
          /** @param {any} node */
          ExportAllDeclaration: (node) => check(node, node.source),
          /** @param {any} node */
          ExportNamedDeclaration: (node) => {
            if (node.source) check(node, node.source);
          },
          /** @param {any} node */
          ImportExpression: (node) => check(node, node.source),
          /** @param {any} node */
          CallExpression: (node) => {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require')
              check(node, node.arguments[0]);
          },
        };
      },
    },
  },
};

// --- Restricted groups ----------------------------------------------------------------------

/** @type {RestrictedGroup} */
const UI_AND_CLOUD = {
  group: ['react', 'react-dom', 'next', '@aws-sdk/**', 'aws-sdk'],
  message: 'contracts and engine must stay free of React, Next and AWS SDKs.',
};

/** @type {RestrictedGroup} */
const NODE_BUILTINS = {
  group: ['node:*', ...builtinModules.filter((name) => !name.startsWith('_'))],
  message: 'this code must be browser-safe: no Node built-in modules.',
};

/** @type {RestrictedGroup} */
const SDK_WORKSPACE = {
  group: ['@reino/*'],
  message: 'course-sdk must not depend on any workspace package.',
};

/** @type {RestrictedGroup} */
const ENGINE_WORKSPACE = {
  group: ['@reino/*', '!@reino/course-sdk'],
  message: 'engine may only depend on @reino/course-sdk.',
};

/** @type {RestrictedGroup} */
const COURSE_PACKAGES = {
  group: ['@reino/course-*', '!@reino/course-sdk'],
  message: `course packages are only consumed through a course registry (${WEB_REGISTRY_FILE} or ${CLI_REGISTRY_FILE}).`,
};

/** @type {RestrictedGroup} */
const OTHER_COURSES = {
  group: ['@reino/course-*', '!@reino/course-sdk'],
  message: 'a course must not import another course.',
};

/** @type {RestrictedGroup} */
const COURSE_RUNTIME = {
  group: ['@reino/course-*/runtime', '!@reino/course-sdk'],
  message:
    'the web imports only the manifest and the verifier specs of a course, never its runtime.',
};

const NODE_GLOBALS = ['Buffer', 'process', 'require', '__dirname', '__filename', 'global'].map(
  (name) => ({ name, message: 'this code must be browser-safe: no Node globals.' }),
);
const NODE_GLOBAL_PROPERTIES = ['Buffer', 'process', 'require'].map((property) => ({
  object: 'globalThis',
  property,
  message: 'this code must be browser-safe: no Node globals.',
}));

/** @param {RestrictedGroup[]} groups @param {boolean} [allowComputedDynamicImport] */
const restricted = (groups, allowComputedDynamicImport = true) => [
  'error',
  { groups, allowComputedDynamicImport },
];

/** Browser-safe rules: Node modules and globals are forbidden, as are computed imports. */
const browserSafe = {
  'no-restricted-globals': ['error', ...NODE_GLOBALS],
  'no-restricted-properties': ['error', ...NODE_GLOBAL_PROPERTIES],
};

/** Rule names that inline `eslint-disable` comments may never switch off. */
export const PROTECTED_RULES = [
  'reino/restricted-imports',
  'reino/no-cross-package-relative',
  'no-restricted-imports',
  'no-restricted-globals',
  'no-restricted-properties',
];

/** Flat config objects with every dependency rule. */
export const dependencyConfigs = [
  {
    files: [`packages/**/*.${CODE}`, `apps/**/*.${CODE}`],
    plugins: { reino: reinoPlugin },
    rules: {
      'reino/no-cross-package-relative': 'error',
      // Every non-course package and app: no course package (registries are re-allowed below).
      'reino/restricted-imports': restricted([COURSE_PACKAGES]),
    },
  },
  {
    files: [`packages/course-sdk/**/*.${CODE}`],
    rules: { 'reino/restricted-imports': restricted([SDK_WORKSPACE, UI_AND_CLOUD]) },
  },
  {
    files: [`packages/course-sdk/src/**/*.${CODE}`],
    ignores: ['packages/course-sdk/src/cli/**'],
    rules: {
      'reino/restricted-imports': restricted([SDK_WORKSPACE, UI_AND_CLOUD, NODE_BUILTINS], false),
      ...browserSafe,
    },
  },
  {
    files: [`packages/engine/**/*.${CODE}`],
    rules: { 'reino/restricted-imports': restricted([ENGINE_WORKSPACE, UI_AND_CLOUD]) },
  },
  {
    files: [`packages/engine/src/**/*.${CODE}`],
    rules: {
      'reino/restricted-imports': restricted(
        [ENGINE_WORKSPACE, UI_AND_CLOUD, NODE_BUILTINS],
        false,
      ),
      ...browserSafe,
    },
  },
  {
    // Course packages may import the SDK and their own code, but never another course.
    files: [`packages/course-*/**/*.${CODE}`],
    ignores: ['packages/course-sdk/**'],
    rules: { 'reino/restricted-imports': restricted([OTHER_COURSES]) },
  },
  {
    // The single course registry of the web: manifests and specs only, never a runtime.
    files: [WEB_REGISTRY_FILE],
    rules: { 'reino/restricted-imports': restricted([COURSE_RUNTIME]) },
  },
  {
    // The single course registry of the CLI: it loads manifests, specs and runtimes.
    files: [CLI_REGISTRY_FILE],
    rules: { 'reino/restricted-imports': 'off' },
  },
];
