#!/usr/bin/env node
// @ts-check
// Checks the workspace against the dependency rules of docs/architecture.md:
//
// 1. Declared dependencies (package.json) of every workspace package. Values are resolved, so an
//    alias (`"x": "npm:@reino/course-aws@*"`, `"x": "workspace:@reino/course-aws@*"`) or a path
//    (`link:../course-aws`, `file:../course-aws`) counts as a dependency on the package it points to.
// 2. No inline ESLint comment may switch off the dependency rules (`eslint-disable` without a
//    rule list, or naming one of them, or an inline `/* eslint rule: off */` config).
// 3. The `pnpm` devDependency of the root equals the version in `packageManager`.
//
// Import-level rules live in scripts/eslint-dependency-rules.mjs.
// Usage: node scripts/check-workspace-deps.mjs [--root <workspace root>]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PROTECTED_RULES } from './eslint-dependency-rules.mjs';

const rootFlag = process.argv.indexOf('--root');
const root =
  rootFlag >= 0 && process.argv[rootFlag + 1] !== undefined
    ? resolve(String(process.argv[rootFlag + 1]))
    : fileURLToPath(new URL('..', import.meta.url));

/** @type {string[]} */
const problems = [];

/** @param {string} file */
function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** @param {string} group */
function readPackages(group) {
  const abs = join(root, group);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(abs, d.name, 'package.json')))
    .map((d) => ({
      dir: `${group}/${d.name}`,
      abs: join(abs, d.name),
      pkg: readJson(join(abs, d.name, 'package.json')),
    }));
}

const packages = [...readPackages('packages'), ...readPackages('apps')];
const nameByDir = new Map(packages.map((p) => [resolve(p.abs), String(p.pkg.name)]));

/** @param {string} name */
const isCourse = (name) => /^@reino\/course-/.test(name) && name !== '@reino/course-sdk';

/** Package name at the start of `spec` (`@scope/name@range` or `name@range`). @param {string} spec */
function nameBefore(spec) {
  const match = /^(@[^/@]+\/[^/@]+|[^/@]+)(?:@.*)?$/.exec(spec);
  return match?.[1];
}

/**
 * Names a dependency entry refers to: its key and, when the value is an alias or a path, the
 * package the value points to.
 * @param {string} key @param {unknown} value @param {string} pkgDir
 */
function resolveDependency(key, value, pkgDir) {
  const names = new Set([key]);
  if (typeof value !== 'string') return names;
  if (value.startsWith('npm:')) {
    const target = nameBefore(value.slice(4));
    if (target) names.add(target);
  } else if (value.startsWith('workspace:')) {
    const rest = value.slice('workspace:'.length);
    if (rest.startsWith('.') || rest.startsWith('/')) {
      const target = nameByDir.get(resolve(pkgDir, rest));
      if (target) names.add(target);
    } else if (!/^[\^~*<>=\d]/.test(rest) && rest !== '') {
      const target = nameBefore(rest);
      if (target) names.add(target);
    }
  } else if (/^(link|file|portal):/.test(value)) {
    const target = resolve(pkgDir, value.replace(/^(link|file|portal):/, ''));
    const known = nameByDir.get(target);
    if (known) names.add(known);
    else if (existsSync(join(target, 'package.json'))) {
      const name = readJson(join(target, 'package.json')).name;
      if (typeof name === 'string') names.add(name);
    }
  }
  return names;
}

// --- 1. Declared dependencies -------------------------------------------------------------------

for (const { dir, abs, pkg } of packages) {
  /** @type {Set<string>} */
  const deps = new Set();
  for (const field of [
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
  ]) {
    for (const [key, value] of Object.entries(pkg[field] ?? {}))
      for (const name of resolveDependency(key, value, abs))
        if (name.startsWith('@reino/') && name !== pkg.name) deps.add(name);
  }
  const list = [...deps].sort();

  if (pkg.name === '@reino/course-sdk' && list.length > 0)
    problems.push(
      `${dir}: course-sdk must not depend on workspace packages (found ${list.join(', ')})`,
    );
  if (pkg.name === '@reino/engine') {
    const bad = list.filter((d) => d !== '@reino/course-sdk');
    if (bad.length > 0)
      problems.push(
        `${dir}: engine may only depend on @reino/course-sdk (found ${bad.join(', ')})`,
      );
  }
  // Only the web app and the CLI (each through its single registry file) load courses.
  if (!isCourse(pkg.name) && dir !== 'apps/web' && dir !== 'packages/cli') {
    const bad = list.filter(isCourse);
    if (bad.length > 0)
      problems.push(`${dir}: must not depend on course packages (found ${bad.join(', ')})`);
  }
  if (isCourse(pkg.name)) {
    const bad = list.filter(isCourse);
    if (bad.length > 0)
      problems.push(`${dir}: a course must not depend on another course (found ${bad.join(', ')})`);
  }
}

// --- 2. No inline disabling of the dependency rules ----------------------------------------------

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', '.next', '.turbo', 'coverage']);

/** @param {string} dir @returns {string[]} */
function sourceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return SOURCE.test(name) ? [path] : [];
  });
}

/** @param {string} list */
const namesProtected = (list) =>
  list
    .split(',')
    .map((rule) => rule.trim())
    .some((rule) => PROTECTED_RULES.includes(rule) || rule.startsWith('reino/'));

const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
for (const file of [...sourceFiles(join(root, 'packages')), ...sourceFiles(join(root, 'apps'))]) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(COMMENT)) {
    const body = match[0].replace(/^\/\*|\*\/$|^\/\//g, '').trim();
    const where = `${relative(root, file)}:${text.slice(0, match.index).split('\n').length}`;
    const disable = /^eslint-disable(?:-next-line|-line)?(?:\s+([\s\S]*))?$/.exec(body);
    if (disable) {
      const list = (disable[1] ?? '').split('--')[0]?.trim() ?? '';
      if (list === '')
        problems.push(
          `${where}: "eslint-disable" without a rule list would disable the dependency rules`,
        );
      else if (namesProtected(list))
        problems.push(`${where}: dependency rules cannot be disabled inline (${list})`);
      continue;
    }
    const config = /^eslint\s+([\s\S]*)$/.exec(body);
    if (
      config &&
      namesProtected(
        config[1]
          ?.split(',')
          .map((p) => p.split(':')[0])
          .join(',') ?? '',
      )
    )
      problems.push(`${where}: dependency rules cannot be reconfigured inline`);
  }
}

// --- 3. pnpm version ---------------------------------------------------------------------------

const rootPkg = readJson(join(root, 'package.json'));
const managerVersion = /^pnpm@(.+)$/.exec(String(rootPkg.packageManager ?? ''))?.[1];
const devVersion = rootPkg.devDependencies?.pnpm;
if (managerVersion === undefined)
  problems.push('package.json: "packageManager" must be pnpm@<version>');
else if (devVersion !== managerVersion)
  problems.push(
    `package.json: devDependency pnpm (${String(devVersion)}) must equal packageManager (pnpm@${managerVersion})`,
  );

if (problems.length > 0) {
  console.error('Workspace dependency rules violated:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Workspace dependency rules OK (${packages.length} packages checked).`);
