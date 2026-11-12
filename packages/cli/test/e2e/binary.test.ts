/**
 * End-to-end: runs the compiled binary in a child process, with an empty working directory and an
 * empty HOME, and checks that nothing is ever written there (no config, no cache, no receipts).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeReceipt } from '@reino/course-sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PACKAGE = fileURLToPath(new URL('../..', import.meta.url));
const REAL_BIN = join(PACKAGE, 'bin', 'aws-quest.js');
const FIXTURE_BIN = join(PACKAGE, 'test', 'e2e', 'fixture-bin.mjs');

let sandbox: string;

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'aws-quest-e2e-'));
});
afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function exec(bin: string, args: string[]) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: sandbox,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      HOME: sandbox,
      USERPROFILE: sandbox,
      XDG_CONFIG_HOME: join(sandbox, '.config'),
      XDG_CACHE_HOME: join(sandbox, '.cache'),
      XDG_DATA_HOME: join(sandbox, '.local'),
      TMPDIR: sandbox,
      NO_COLOR: '1',
    },
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('compiled binary (bin/aws-quest.js, empty registry)', () => {
  it('prints help and version', () => {
    const help = exec(REAL_BIN, ['--help']);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain('aws-quest 0.1.0');
    expect(exec(REAL_BIN, ['--version']).stdout).toBe('0.1.0\n');
  });

  it('explains that no course is registered (exit 2)', () => {
    const list = exec(REAL_BIN, ['list']);
    expect(list.code).toBe(2);
    expect(list.stderr).toContain('No hay ningún curso registrado');
  });
});

describe('compiled CLI with the fixture course (test/e2e/fixture-bin.mjs)', () => {
  it('lists, diagnoses and verifies', () => {
    const list = exec(FIXTURE_BIN, ['list']);
    expect(list.code).toBe(0);
    expect(list.stdout).toContain('t0-m02');

    const doctor = exec(FIXTURE_BIN, ['doctor', '--setting', 'shell=bash']);
    expect(doctor.code).toBe(0);
    expect(doctor.stdout).toContain('••••9012');
    expect(doctor.stdout).not.toContain('smith-123456789012');

    const verify = exec(FIXTURE_BIN, ['verify', 't0-m02', '--setting', 'shell=bash']);
    expect(verify.code).toBe(0);
    expect(verify.stderr).toContain(
      '[e2e] se abriría el navegador en http://localhost:3000/claim#r=',
    );
    const json = exec(FIXTURE_BIN, ['verify', 't0-m02', '--setting', 'shell=bash', '--json']);
    const receipt = (JSON.parse(json.stdout) as { receipt: string }).receipt;
    expect(decodeReceipt(receipt).ok).toBe(true);

    const noOpen = exec(FIXTURE_BIN, ['verify', 't0-m02', '--setting', 'shell=bash', '--no-open']);
    expect(noOpen.stderr).toBe('');

    expect(
      exec(FIXTURE_BIN, ['verify', 't0-m02', '--setting', 'shell=bash', '--profile', 'cold']).code,
    ).toBe(1);
    expect(exec(FIXTURE_BIN, ['verify', 't0-m02']).code).toBe(2);
    expect(
      exec(FIXTURE_BIN, ['verify', 't0-m02', '--setting', 'shell=bash', '--profile', 'broken'])
        .code,
    ).toBe(3);
  });

  it('wrote nothing in the working directory or HOME', () => {
    exec(FIXTURE_BIN, ['verify', 't0-m02', '--teardown', '--setting', 'shell=bash']);
    expect(readdirSync(sandbox)).toEqual([]);
  });
});
