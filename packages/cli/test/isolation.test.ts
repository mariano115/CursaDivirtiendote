/**
 * Security guarantees of the CLI, checked two ways: statically over the sources (what modules and
 * APIs the CLI can reach at all) and dynamically (running commands while watching side effects).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { FORGE_SITE_URL } from './fixtures/forge-course.js';
import { run, VERIFY_M02 } from './helpers.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({
  path: relative(SRC, path).split('\\').join('/'),
  // Comments are stripped: only code counts (the registry documents imports in a comment).
  text: readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<![:'"])\/\/[^\n]*/g, ''),
}));

function importsOf(text: string): string[] {
  return [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');
}

/** Node built-ins each source file may import. Anything else is a test failure. */
const ALLOWED_BUILTINS: Readonly<Record<string, readonly string[]>> = {
  'core/args.ts': ['node:util'],
  'system/browser.ts': ['node:child_process'],
};

describe('static guarantees over src/', () => {
  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('imports no Node module that touches the disk or the network, except the allowed ones', () => {
    const problems: string[] = [];
    for (const file of files)
      for (const specifier of importsOf(file.text)) {
        const builtin =
          specifier.startsWith('node:') ||
          [
            'fs',
            'fs/promises',
            'http',
            'https',
            'http2',
            'net',
            'tls',
            'dgram',
            'child_process',
            'os',
          ].includes(specifier);
        if (builtin && !(ALLOWED_BUILTINS[file.path] ?? []).includes(specifier))
          problems.push(`${file.path} imports ${specifier}`);
      }
    expect(problems).toEqual([]);
  });

  it('imports no package other than the course SDK (no AWS SDK, no telemetry, no updater)', () => {
    const external = files.flatMap((file) =>
      importsOf(file.text)
        .filter((s) => !s.startsWith('.') && !s.startsWith('node:'))
        .filter((s) => s !== '@reino/course-sdk')
        .map((s) => `${file.path}: ${s}`),
    );
    expect(external).toEqual([]);
  });

  it('never calls file-writing or deleting APIs', () => {
    const forbidden =
      /\b(?:writeFile|appendFile|mkdir|rmdir|unlink|rm|createWriteStream|copyFile|rename|chmod|symlink|truncate)(?:Sync)?\s*\(/;
    const hits = files.filter((file) => forbidden.test(file.text)).map((file) => file.path);
    expect(hits).toEqual([]);
  });

  it('uses the global fetch only in main.ts, to inject it', () => {
    const hits = files
      .filter((file) => /globalThis\.fetch|(?<![.\w])fetch\s*\(/.test(file.text))
      .map((file) => file.path);
    expect(hits).toEqual(['main.ts']);
  });

  it('spawns processes only to open the browser', () => {
    const hits = files.filter((file) =>
      /\b(?:spawn|spawnSync|execFile|execFileSync|execSync|fork)\s*\(|child_process/.test(
        file.text,
      ),
    );
    expect(hits.map((file) => file.path)).toEqual(['system/browser.ts']);
  });
});

describe('dynamic guarantees', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it('sends nothing anywhere except the declared anonymous GET', async () => {
    const globalFetch = vi.fn(() => Promise.reject(new Error('global fetch must not be used')));
    globalThis.fetch = globalFetch;
    const result = await run(VERIFY_M02);
    expect(result.code).toBe(0);
    expect(globalFetch).not.toHaveBeenCalled();
    expect(result.fetched.map((call) => call.url)).toEqual([FORGE_SITE_URL]);
    for (const command of [['list'], ['doctor'], ['verify', 't0-m03']]) {
      const other = await run(command);
      expect(other.fetched).toEqual([]);
    }
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it('does not write to the process streams directly (only through the injected ones)', async () => {
    const out = vi.spyOn(process.stdout, 'write');
    const err = vi.spyOn(process.stderr, 'write');
    await run(VERIFY_M02);
    await run(['verify', 'nope']);
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });
});
