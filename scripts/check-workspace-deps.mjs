#!/usr/bin/env node
// Checks the declared dependencies (package.json) of every workspace package against the
// dependency rules of docs/architecture.md. Import-level rules live in eslint.config.js.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];

/** @param {string} dir */
function readPackages(dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(abs, d.name, 'package.json')))
    .map((d) => ({
      dir: `${dir}/${d.name}`,
      pkg: JSON.parse(readFileSync(join(abs, d.name, 'package.json'), 'utf8')),
    }));
}

const packages = [...readPackages('packages'), ...readPackages('apps')];
const isCourse = (name) => /^@reino\/course-/.test(name) && name !== '@reino/course-sdk';

for (const { dir, pkg } of packages) {
  const deps = Object.keys({
    ...pkg.dependencies,
    ...pkg.devDependencies,
    ...pkg.peerDependencies,
    ...pkg.optionalDependencies,
  }).filter((d) => d.startsWith('@reino/'));

  if (pkg.name === '@reino/course-sdk' && deps.length > 0) {
    problems.push(
      `${dir}: course-sdk must not depend on workspace packages (found ${deps.join(', ')})`,
    );
  }
  if (pkg.name === '@reino/engine') {
    const bad = deps.filter((d) => d !== '@reino/course-sdk');
    if (bad.length > 0)
      problems.push(
        `${dir}: engine may only depend on @reino/course-sdk (found ${bad.join(', ')})`,
      );
  }
  // Only the web app (through its single registry file) and courses themselves may depend on courses.
  if (!isCourse(pkg.name) && dir !== 'apps/web') {
    const bad = deps.filter(isCourse);
    if (bad.length > 0)
      problems.push(`${dir}: must not depend on course packages (found ${bad.join(', ')})`);
  }
  if (isCourse(pkg.name)) {
    const bad = deps.filter((d) => isCourse(d));
    if (bad.length > 0)
      problems.push(`${dir}: a course must not depend on another course (found ${bad.join(', ')})`);
  }
}

if (problems.length > 0) {
  console.error('Workspace dependency rules violated:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Workspace dependency rules OK (${packages.length} packages checked).`);
