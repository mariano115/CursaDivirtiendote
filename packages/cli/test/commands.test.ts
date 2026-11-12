import { describe, expect, it } from 'vitest';

import { claimUrl } from '../src/cli.js';
import { ExitCode } from '../src/core/errors.js';
import type { RegisteredCourse } from '../src/courses/types.js';
import { CLI_VERSION } from '../src/version.js';
import {
  FORGE_SUBJECT,
  forgeCourse,
  forgeManifest,
  forgeVerifierSpecs,
} from './fixtures/forge-course.js';
import { ANSI, run } from './helpers.js';

const otherCourse: RegisteredCourse = {
  ...forgeCourse(),
  manifest: { ...forgeManifest, id: 'otro' },
};

describe('help and version', () => {
  it('prints the main help with commands and exit codes', async () => {
    for (const argv of [[], ['--help'], ['-h'], ['help']]) {
      const result = await run(argv);
      expect(result.code).toBe(ExitCode.Ok);
      expect(result.stdout).toContain('Comandos:');
      expect(result.stdout).toContain('Códigos de salida:');
      expect(result.stdout).toContain('no tiene telemetría');
    }
  });

  it('prints the help of each command', async () => {
    expect((await run(['verify', '--help'])).stdout).toContain('Uso: aws-quest verify <missionId>');
    expect((await run(['help', 'verify'])).stdout).toContain('--no-network');
    expect((await run(['doctor', '-h'])).stdout).toContain('Uso: aws-quest doctor');
    expect((await run(['list', '--help'])).stdout).toContain('Uso: aws-quest list');
    expect((await run(['help', 'nope'])).stdout).toContain('Comandos:');
  });

  it('prints the version', async () => {
    for (const flag of ['--version', '-v']) {
      const result = await run([flag]);
      expect(result.stdout).toBe(`${CLI_VERSION}\n`);
      expect(result.code).toBe(0);
    }
  });
});

describe('usage errors (exit 2)', () => {
  it.each([
    [['frobnicate'], 'Comando desconocido: "frobnicate"'],
    [['list', '--frob'], 'Opción desconocida: --frob'],
    [['verify', 't0-m02', '--course'], 'La opción --course necesita un valor'],
    [['list', '--teardown'], 'La opción --teardown no se usa con "aws-quest list"'],
    [['doctor', '--no-open'], 'La opción --no-open no se usa con "aws-quest doctor"'],
    [['verify'], 'Falta el id de la misión'],
    [['verify', 'a', 'b'], 'Sobran argumentos: b'],
    [['list', 'extra'], 'Sobran argumentos: extra'],
    [['verify', 't0-m02', '--web-url', 'ftp://x'], '--web-url debe ser una URL http'],
    [['list', '--version'], 'La opción --version no se usa'],
  ])('%j', async (argv, message) => {
    const result = await run(argv);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(message);
  });

  it('reports parse errors as JSON with --json', async () => {
    const result = await run(['list', '--frob', '--json']);
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: false, error: { code: 'usage' } });
  });

  it('explains when no course is registered, several are, or the course is unknown', async () => {
    const none = await run(['list'], { registry: [] });
    expect(none.code).toBe(ExitCode.Usage);
    expect(none.stderr).toContain('No hay ningún curso registrado');
    expect(none.stderr).toContain('registry.ts');

    const several = await run(['list'], { registry: [forgeCourse(), otherCourse] });
    expect(several.stderr).toContain('elegí uno con --course');
    const chosen = await run(['list', '--course', 'otro'], {
      registry: [forgeCourse(), otherCourse],
    });
    expect(chosen.code).toBe(0);

    const unknown = await run(['list', '--course', 'nope']);
    expect(unknown.stderr).toContain('El curso "nope" no está registrado');
  });
});

describe('list', () => {
  it('lists levels and verifiable missions with teardown info', async () => {
    const result = await run(['list']);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Misiones verificables de La Forja (forja 1.2.0)');
    expect(result.stdout).toMatch(/t0-m02\s+Encender la forja\s+\[con limpieza\]/);
    expect(result.stdout).toMatch(/t0-m03\s+Abrir el libro de cuentas\s+\[sin limpieza\]/);
    expect(result.stdout).not.toContain('t0-m01');
    expect(result.stdout).toContain('este nivel no tiene misiones verificables');
  });

  it('prints JSON with --json', async () => {
    const result = await run(['list', '--json'], { isTTY: true });
    expect(result.stdout).not.toContain(ANSI);
    expect(JSON.parse(result.stdout)).toEqual({
      command: 'list',
      ok: true,
      course: { id: 'forja', version: '1.2.0', title: 'La Forja' },
      levels: [
        {
          id: 't0',
          title: 'El taller',
          missions: [
            {
              id: 't0-m02',
              title: 'Encender la forja',
              kind: 'practice',
              verifierId: 'anvil-ready',
              teardown: true,
              teardownVerifierId: 'anvil-gone',
            },
            {
              id: 't0-m03',
              title: 'Abrir el libro de cuentas',
              kind: 'practice',
              verifierId: 'ledger-open',
              teardown: false,
            },
          ],
        },
        { id: 't1', title: 'El examen', missions: [] },
      ],
    });
  });

  it('lists a practice boss', async () => {
    const level = forgeManifest.levels[0]!;
    const practice = level.missions.find((mission) => mission.id === 't0-m03');
    if (practice?.kind !== 'practice') throw new Error('fixture changed');
    const withBoss: RegisteredCourse = {
      ...forgeCourse(),
      manifest: {
        ...forgeManifest,
        levels: [
          {
            ...level,
            boss: {
              ...practice,
              id: 't0-boss',
              kind: 'boss',
              creature: { name: { es: 'Gólem' }, description: { es: 'Grande.' } },
              challenge: { type: 'practice', practice: practice.practice },
            },
          },
        ],
      },
    };
    const result = await run(['list'], { registry: [withBoss] });
    expect(result.stdout).toContain('t0-boss');
  });
});

describe('doctor', () => {
  it('reports everything in order (exit 0) and masks the subject', async () => {
    const result = await run(['doctor', '--setting', 'shell=bash']);
    expect(result.code).toBe(ExitCode.Ok);
    expect(result.stdout).toContain('Node 24.1.0');
    expect(result.stdout).toContain('Curso cargado: La Forja (forja 1.2.0)');
    expect(result.stdout).toContain('Ajustes efectivos: os=linux, shell=bash');
    expect(result.stdout).toContain('Sujeto verificado: ••••••••••••••9012');
    expect(result.stdout).not.toContain(FORGE_SUBJECT);
    expect(result.stdout).toContain('Verificador anvil-ready: solo lectura (2 permiso(s)');
    expect(result.stdout).toContain('Sin errores, con 1 aviso(s)');
  });

  it('warns about settings without a value and says how to pass them', async () => {
    const result = await run(['doctor']);
    expect(result.code).toBe(ExitCode.Ok);
    expect(result.stdout).toContain(
      'Ajustes sin valor (algunas misiones los usan): shell, workshop',
    );
    expect(result.stdout).toContain('--setting workshop=mi-taller  (formato: [a-z][a-z0-9-]*)');
  });

  it('says "todo en orden" when there is nothing to warn about', async () => {
    const result = await run(['doctor', '--setting', 'shell=bash', '--setting', 'workshop=fragua']);
    expect(result.stdout).toContain('Todo en orden.');
  });

  it('prints JSON without the subject in clear', async () => {
    const result = await run(['doctor', '--json', '--setting', 'shell=zsh']);
    const json = JSON.parse(result.stdout) as {
      ok: boolean;
      diagnostics: { id: string; status: string }[];
      subject: { masked: string; hashPrefix: string };
    };
    expect(json.ok).toBe(true);
    expect(json.diagnostics.map((d) => d.id)).toEqual([
      'node-version',
      'course',
      'settings',
      'settings-missing',
      'services',
      'subject',
      'verifier:anvil-ready',
      'verifier:anvil-gone',
      'verifier:ledger-open',
    ]);
    expect(json.subject.masked).toBe('••••••••••••••9012');
    expect(json.subject.hashPrefix).toMatch(/^[a-f0-9]{12}$/);
    expect(result.stdout).not.toContain(FORGE_SUBJECT);
  });

  it('fails (exit 1) on invalid settings and skips the services check', async () => {
    const result = await run(['doctor', '--setting', 'shell=fish']);
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('"fish" no es un valor válido');
    expect(result.stdout).toContain('No probé el acceso de solo lectura');
    expect(result.stdout).toContain('Hay 1 problema(s)');
  });

  it('fails when the services cannot be built (redacted) or time out', async () => {
    const broken = await run(['doctor', '--profile', 'broken']);
    expect(broken.code).toBe(ExitCode.NotPassed);
    expect(broken.stdout).toContain('No pude preparar el acceso de solo lectura');
    expect(broken.stdout).not.toContain('123456789012');
    expect(broken.stdout).toContain('No comprobé el sujeto');

    const hanging = forgeCourse({ createServices: () => new Promise(() => undefined) });
    const slow = await run(['doctor'], { registry: [hanging], timeouts: { services: 10 } });
    expect(slow.stdout).toContain('tardó más de');
  });

  it('fails when the subject cannot be described, and informs when there is none', async () => {
    const failing = forgeCourse({ describeSubject: () => Promise.reject(new Error('nope')) });
    const result = await run(['doctor'], { registry: [failing] });
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('No pude identificar el sujeto verificado: nope');

    const none = await run(['doctor'], { registry: [forgeCourse({ describeSubject: null })] });
    expect(none.stdout).toContain('no identifica un sujeto verificado');
    const empty = await run(['doctor'], {
      registry: [forgeCourse({ describeSubject: () => Promise.resolve(undefined) })],
    });
    expect(empty.stdout).toContain('no identifica un sujeto verificado');
  });

  it('fails on an old Node', async () => {
    const result = await run(['doctor'], { nodeVersion: 'v20.11.0' });
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('Node 20.11.0 es muy viejo');
  });

  it('fails when a verifier is not read-only or the course is inconsistent', async () => {
    const course = forgeCourse({ isReadOnlyPermission: () => false });
    const result = await run(['doctor'], { registry: [course] });
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('Verificador anvil-ready: el permiso "forge:ListTools"');

    const inconsistent = forgeCourse({ specs: [], runtimeSpecs: forgeVerifierSpecs });
    const broken = await run(['doctor', '--json'], { registry: [inconsistent] });
    const json = JSON.parse(broken.stdout) as {
      diagnostics: { id: string; status: string; details?: string[] }[];
    };
    const courseDiag = json.diagnostics.find((d) => d.id === 'course');
    expect(courseDiag?.status).toBe('error');
    expect(courseDiag?.details?.join('\n')).toContain('has no spec');
    expect(json.diagnostics.find((d) => d.id === 'verifier:anvil-ready')?.status).toBe('error');
  });

  it('reports an invalid manifest or spec', async () => {
    const bad: RegisteredCourse = {
      ...forgeCourse(),
      manifest: { ...forgeManifest, version: 'one' },
      verifierSpecs: [{ ...forgeCourse().verifierSpecs[0]!, checks: [] }],
    };
    const result = await run(['doctor'], { registry: [bad] });
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('El curso no pasa la validación: manifest: version');
  });

  it('uses colors on a terminal', async () => {
    const result = await run(['doctor'], { isTTY: true });
    expect(result.stdout).toContain(ANSI);
  });
});

describe('claimUrl', () => {
  it('builds <web-url>/claim#r=<receipt>', () => {
    expect(claimUrl('http://localhost:3000', 'abc')).toBe('http://localhost:3000/claim#r=abc');
    expect(claimUrl('http://localhost:3000/', 'abc')).toBe('http://localhost:3000/claim#r=abc');
    expect(claimUrl('https://x.test/app?q=1#old', 'abc')).toBe('https://x.test/app/claim#r=abc');
  });
});

describe('internal errors', () => {
  it('reports an unexpected error with exit 3 instead of crashing', async () => {
    const exploding: RegisteredCourse = {
      ...forgeCourse(),
      get manifest(): never {
        throw new Error('kaboom');
      },
    };
    const result = await run(['list'], { registry: [exploding] });
    expect(result.code).toBe(ExitCode.Failure);
    expect(result.stderr).toContain('Error inesperado de aws-quest: kaboom');
  });
});
