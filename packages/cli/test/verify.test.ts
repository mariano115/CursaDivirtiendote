import {
  checkReceiptAgainstCourse,
  decodeReceipt,
  hashSubject,
  resolveSettings,
  type CheckResult,
  type VerifierSpec,
} from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { ExitCode } from '../src/core/errors.js';
import { CLI_VERSION } from '../src/version.js';
import {
  FORGE_SITE_URL,
  FORGE_SUBJECT,
  forgeCourse,
  forgeManifest,
  forgeVerifierSpecs,
} from './fixtures/forge-course.js';
import { ANSI, FIXED_NONCE, run, VERIFY_M02 } from './helpers.js';

interface JsonCheck {
  id: string;
  status: string;
  severity: string;
  skipReason?: string;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
}
interface VerifyJson {
  command: string;
  ok: boolean;
  kind: string;
  settings: Record<string, string>;
  checks: JsonCheck[];
  outcome: { passed: boolean; failedRequired: string[]; blockedRequired: string[] };
  warnings: string[];
  receipt?: string;
  claimUrl?: string;
}

async function verifyJson(args: string[], options: Parameters<typeof run>[1] = {}) {
  const result = await run([...args, '--json'], options);
  return { ...result, json: JSON.parse(result.stdout) as VerifyJson };
}

function check(json: VerifyJson, id: string): JsonCheck {
  const found = json.checks.find((c) => c.id === id);
  if (found === undefined) throw new Error(`check ${id} not in output`);
  return found;
}

describe('verify: happy path and receipt', () => {
  it('passes, prints every check, the receipt and the claim URL, and opens the browser', async () => {
    const result = await run(VERIFY_M02);
    expect(result.code).toBe(ExitCode.Ok);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('Verificación de «Encender la forja» (t0-m02)');
    expect(result.stdout).toContain('APROBADO');
    expect(result.stdout).toContain('OMITIDO (no aplica a tus ajustes)');
    expect(result.stdout).toContain('Resultado: MISIÓN APROBADA');
    const url = result.opened[0];
    expect(result.opened).toHaveLength(1);
    expect(url).toMatch(/^http:\/\/localhost:3000\/claim#r=[A-Za-z0-9_-]+$/);
    expect(result.stdout).toContain(url);
    expect(result.stdout).toContain('Abrí el navegador');
  });

  it('issues a receipt v2 that decodes and reconciles with the same course (round trip)', async () => {
    const { json, code } = await verifyJson(VERIFY_M02);
    expect(code).toBe(0);
    const decoded = decodeReceipt(json.receipt ?? '');
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const receipt = decoded.receipt;
    expect(receipt).toMatchObject({
      v: 2,
      courseId: 'forja',
      courseVersion: '1.2.0',
      missionId: 't0-m02',
      kind: 'verify',
      settings: { os: 'linux', shell: 'bash' },
      issuedAt: '2026-11-11T10:00:00.000Z',
      cliVersion: CLI_VERSION,
      nonce: FIXED_NONCE,
      subjectHash: await hashSubject(FORGE_SUBJECT),
    });
    expect(receipt.checks).toEqual([
      { id: 'tools-installed', status: 'passed', severity: 'required' },
      { id: 'anvil-hot', status: 'passed', severity: 'required' },
      { id: 'bellows-zsh', status: 'skipped', severity: 'optional', skipReason: 'not-applicable' },
      { id: 'forge-site', status: 'passed', severity: 'required' },
    ]);
    const current = resolveSettings(forgeManifest.settings ?? [], { shell: 'bash' });
    const reconciled = checkReceiptAgainstCourse(
      receipt,
      forgeManifest,
      forgeVerifierSpecs,
      current,
    );
    expect(reconciled.ok).toBe(true);
    expect(json.claimUrl).toBe(`http://localhost:3000/claim#r=${json.receipt ?? ''}`);
  });

  it('never prints the verified subject in clear (text, JSON or receipt)', async () => {
    const text = await run(VERIFY_M02);
    const { stdout, json } = await verifyJson(VERIFY_M02);
    for (const output of [text.stdout, text.stderr, stdout, json.receipt ?? ''])
      expect(output).not.toContain(FORGE_SUBJECT);
    const decoded = decodeReceipt(json.receipt ?? '');
    expect(JSON.stringify(decoded)).not.toContain('123456789012');
  });

  it('uses --web-url for the claim URL', async () => {
    const { json } = await verifyJson([...VERIFY_M02, '--web-url', 'https://reino.example/app/']);
    expect(json.claimUrl).toMatch(/^https:\/\/reino\.example\/app\/claim#r=/);
  });

  it('verifies the teardown with --teardown', async () => {
    const { json, code } = await verifyJson([
      'verify',
      't0-m02',
      '--teardown',
      '--setting',
      'shell=bash',
    ]);
    expect(code).toBe(0);
    expect(json.kind).toBe('teardown');
    const decoded = decodeReceipt(json.receipt ?? '');
    expect(decoded.ok && decoded.receipt.kind).toBe('teardown');
    const text = await run(['verify', 't0-m02', '--teardown', '--setting', 'shell=bash']);
    expect(text.stdout).toContain('LIMPIEZA VERIFICADA');
    expect(text.stdout).toContain('Verificación de limpieza');
  });

  it('omits subjectHash when the course has no verified subject', async () => {
    const { json } = await verifyJson(['verify', 't0-m03'], {
      registry: [forgeCourse({ describeSubject: null })],
    });
    const decoded = decodeReceipt(json.receipt ?? '');
    expect(decoded.ok && decoded.receipt.subjectHash).toBeUndefined();
  });

  it('warns and omits subjectHash when describeSubject fails, redacting its error', async () => {
    const { json, code } = await verifyJson(['verify', 't0-m03'], {
      registry: [
        forgeCourse({
          describeSubject: () => Promise.reject(new Error('who am I? 123456789012')),
        }),
      ],
    });
    expect(code).toBe(0);
    expect(json.warnings[0]).toContain('sin subjectHash');
    expect(json.warnings[0]).not.toContain('123456789012');
    const decoded = decodeReceipt(json.receipt ?? '');
    expect(decoded.ok && decoded.receipt.subjectHash).toBeUndefined();
  });

  it('shows details and keeps informational checks from blocking', async () => {
    const { json } = await verifyJson(['verify', 't0-m03']);
    expect(check(json, 'ledger-pages')).toMatchObject({
      severity: 'informational',
      details: { pages: 12 },
    });
  });
});

describe('verify: browser', () => {
  it('does not open the browser with --no-open', async () => {
    const result = await run([...VERIFY_M02, '--no-open']);
    expect(result.code).toBe(0);
    expect(result.opened).toEqual([]);
    expect(result.stdout).toContain('--no-open');
    expect(result.stdout).toContain('/claim#r=');
  });

  it('does not open the browser without a graphical environment', async () => {
    const result = await run(VERIFY_M02, { canOpenBrowser: false });
    expect(result.opened).toEqual([]);
    expect(result.stdout).toContain('No detecté un entorno gráfico');
  });

  it('does not open the browser with --json', async () => {
    const result = await run([...VERIFY_M02, '--json']);
    expect(result.opened).toEqual([]);
  });

  it('keeps the exit code 0 and explains when the browser cannot be opened', async () => {
    const result = await run(VERIFY_M02, { openUrl: () => Promise.reject(new Error('no opener')) });
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('No pude abrir el navegador');
  });

  it('never opens the browser when the mission did not pass', async () => {
    const result = await run([...VERIFY_M02, '--profile', 'cold']);
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.opened).toEqual([]);
    expect(result.stdout).not.toContain('/claim#r=');
  });
});

describe('verify: mission resolution errors', () => {
  it('rejects an unknown mission (exit 2)', async () => {
    const result = await run(['verify', 'nope']);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stderr).toContain('La misión "nope" no existe');
    expect(result.stderr).toContain('aws-quest list');
  });

  it('rejects a mission without a verified practice (exit 2)', async () => {
    const result = await run(['verify', 't0-m01']);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stderr).toContain('no tiene práctica verificable');
  });

  it('rejects --teardown on a mission without teardown (exit 2)', async () => {
    const result = await run(['verify', 't0-m03', '--teardown']);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stderr).toContain('no tiene limpieza verificable');
    expect(result.stderr).toContain('aws-quest verify t0-m03 --course forja');
  });

  it('reports errors as JSON with a stable code when --json is given', async () => {
    const result = await run(['verify', 'nope', '--json']);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toMatchObject({
      command: 'verify',
      ok: false,
      error: { code: 'unknown-mission' },
    });
  });

  it('reports a broken course (spec or executable missing) with exit 3', async () => {
    const noRuntime = forgeCourse({
      runtimeSpecs: forgeVerifierSpecs.filter((s) => s.id !== 'ledger-open'),
    });
    const missingRuntime = await run(['verify', 't0-m03'], { registry: [noRuntime] });
    expect(missingRuntime.code).toBe(ExitCode.Failure);
    expect(missingRuntime.stderr).toContain(
      'el runtime no implementa el verificador "ledger-open"',
    );

    const noSpec = forgeCourse({ specs: forgeVerifierSpecs.filter((s) => s.id !== 'ledger-open') });
    const missingSpec = await run(['verify', 't0-m03'], { registry: [noSpec] });
    expect(missingSpec.code).toBe(ExitCode.Failure);
    expect(missingSpec.stderr).toContain('no hay spec para el verificador "ledger-open"');

    const wrongPurpose = forgeCourse({
      specs: forgeVerifierSpecs.map((s) =>
        s.id === 'ledger-open' ? { ...s, purpose: 'teardown' as const } : s,
      ),
    });
    const purpose = await run(['verify', 't0-m03'], { registry: [wrongPurpose] });
    expect(purpose.code).toBe(ExitCode.Failure);
    expect(purpose.stderr).toContain('propósito "teardown"');
  });
});

describe('verify: settings', () => {
  it('stops when a setting the mission uses is missing, saying how to pass it', async () => {
    const result = await run(['verify', 't0-m02']);
    expect(result.code).toBe(ExitCode.Usage);
    expect(result.stderr).toContain('shell');
    expect(result.stderr).toContain('--setting shell=<valor>  (valores posibles: bash, zsh)');
  });

  it('does not ask for settings the mission does not use', async () => {
    const result = await run(['verify', 't0-m03']);
    expect(result.code).toBe(0);
  });

  it('rejects an invalid value, an unknown key, a malformed pair and a repeated key', async () => {
    const invalid = await run(['verify', 't0-m02', '--setting', 'shell=fish']);
    expect(invalid.code).toBe(ExitCode.Usage);
    expect(invalid.stderr).toContain('"fish" no es un valor válido de "shell"');

    const unknown = await run(['verify', 't0-m02', '--setting', 'color=red']);
    expect(unknown.stderr).toContain('El ajuste "color" no existe');

    const malformed = await run(['verify', 't0-m02', '--setting', 'shell']);
    expect(malformed.stderr).toContain('no tiene la forma clave=valor');

    const repeated = await run([...VERIFY_M02, '--setting', 'shell=zsh']);
    expect(repeated.stderr).toContain('más de una vez');

    const badText = await run([...VERIFY_M02, '--setting', 'workshop=Mi Taller']);
    expect(badText.stderr).toContain('no tiene el formato');
  });

  it('skips checks that do not apply to the settings (not-applicable) and runs them when they do', async () => {
    const bash = await verifyJson(VERIFY_M02);
    expect(check(bash.json, 'bellows-zsh')).toMatchObject({
      status: 'skipped',
      skipReason: 'not-applicable',
    });
    const zsh = await verifyJson(['verify', 't0-m02', '--setting', 'shell=zsh']);
    expect(check(zsh.json, 'bellows-zsh').status).toBe('passed');
  });

  it('downgrades a required check with optionalWhen, so its failure does not block', async () => {
    const result = await verifyJson([
      'verify',
      't0-m02',
      '--setting',
      'shell=bash',
      '--setting',
      'os=windows',
      '--profile',
      'cold',
    ]);
    expect(check(result.json, 'anvil-hot')).toMatchObject({
      status: 'failed',
      severity: 'optional',
    });
    expect(result.code).toBe(0);
    expect(result.json.ok).toBe(true);
  });
});

describe('verify: failures and skipped checks', () => {
  it('fails with exit 1, the hint and the blocking checks, and issues no receipt', async () => {
    const result = await run([...VERIFY_M02, '--profile', 'cold']);
    expect(result.code).toBe(ExitCode.NotPassed);
    expect(result.stdout).toContain('FALLADO');
    expect(result.stdout).toContain('Pista: Encendé la forja');
    expect(result.stdout).toContain('Bloquean la aprobación: anvil-hot');
    expect(result.stdout).toContain('No se generó recibo');
    const json = await verifyJson([...VERIFY_M02, '--profile', 'cold']);
    expect(json.json.receipt).toBeUndefined();
    expect(json.json.outcome.failedRequired).toEqual(['anvil-hot']);
  });

  it('skips network checks with --no-network, which blocks a required one, and never fetches', async () => {
    const result = await verifyJson([...VERIFY_M02, '--no-network']);
    expect(result.fetched).toEqual([]);
    expect(check(result.json, 'forge-site')).toMatchObject({
      status: 'skipped',
      skipReason: 'network-disabled',
    });
    expect(check(result.json, 'forge-site').hint).toContain('sin --no-network');
    expect(result.json.outcome.blockedRequired).toEqual(['forge-site']);
    expect(result.code).toBe(ExitCode.NotPassed);
    const text = await run([...VERIFY_M02, '--no-network']);
    expect(text.stdout).toContain('OMITIDO (checks de red desactivados con --no-network)');
  });

  it('maps an access-denied error to skipped access-denied with the missing permission, redacted', async () => {
    const result = await verifyJson([...VERIFY_M02, '--profile', 'denied']);
    expect(result.code).toBe(ExitCode.NotPassed);
    const tools = check(result.json, 'tools-installed');
    expect(tools).toMatchObject({ status: 'skipped', skipReason: 'access-denied' });
    expect(tools.hint).toContain('le falta el permiso de lectura forge:ListTools.');
    const anvil = check(result.json, 'anvil-hot');
    expect(anvil.hint).toContain(
      'alguno de estos permisos de lectura: forge:ListTools, forge:GetAnvil',
    );
    expect(result.stdout).not.toContain('123456789012');
    expect(result.json.outcome.blockedRequired).toContain('tools-installed');
  });

  it('adds the permission hint when a verifier reports access-denied without one', async () => {
    const run403: (ctx: {
      plan: readonly { id: string; severity: CheckResult['severity'] }[];
    }) => Promise<CheckResult[]> = (ctx) =>
      Promise.resolve(
        ctx.plan.map((p) => ({
          id: p.id,
          status: 'skipped' as const,
          skipReason: 'access-denied' as const,
          severity: p.severity,
          message: { es: 'Denegado.' },
        })),
      );
    const result = await verifyJson(['verify', 't0-m03'], {
      registry: [forgeCourse({ run: run403 })],
    });
    expect(check(result.json, 'ledger-exists').hint).toContain('forge:DescribeLedger');
    expect(result.code).toBe(ExitCode.NotPassed);
  });

  it('turns an unexpected verifier error into failed checks with a useful, redacted message', async () => {
    const result = await verifyJson([...VERIFY_M02, '--profile', 'crash']);
    expect(result.code).toBe(ExitCode.NotPassed);
    const tools = check(result.json, 'tools-installed');
    expect(tools.status).toBe('failed');
    expect(tools.message).toContain('anvil exploded');
    expect(tools.message).not.toContain('123456789012');
    expect(tools.message).toContain('••••••••9012');
    // Checks the host decided not to run keep their own status.
    expect(check(result.json, 'bellows-zsh').skipReason).toBe('not-applicable');
  });

  it('fails only the check a verifier did not report, and the ones it reported invalid', async () => {
    const partial = forgeCourse({
      run: (ctx) =>
        Promise.resolve<CheckResult[]>([
          { id: 'ledger-exists', status: 'passed', severity: 'required', message: { es: 'Sí.' } },
          {
            id: 'ledger-pages',
            status: 'maybe',
            severity: 'informational',
          } as unknown as CheckResult,
        ]).then((results) => (ctx.plan.length > 0 ? results : [])),
    });
    const result = await verifyJson(['verify', 't0-m03'], { registry: [partial] });
    expect(check(result.json, 'ledger-exists').status).toBe('passed');
    expect(check(result.json, 'ledger-pages').status).toBe('failed');
    expect(check(result.json, 'ledger-pages').message).toContain('resultado inválido');
    expect(result.code).toBe(0);

    const missing = forgeCourse({
      run: () =>
        Promise.resolve([
          {
            id: 'ledger-pages',
            status: 'passed',
            severity: 'informational',
            message: { es: 'Sí.' },
          },
        ]),
    });
    const omitted = await verifyJson(['verify', 't0-m03'], { registry: [missing] });
    expect(check(omitted.json, 'ledger-exists')).toMatchObject({ status: 'failed' });
    expect(check(omitted.json, 'ledger-exists').message).toContain('no informó');
    expect(omitted.code).toBe(ExitCode.NotPassed);
  });

  it('treats a non-array result as no results', async () => {
    const weird = forgeCourse({ run: () => Promise.resolve('nope' as unknown as CheckResult[]) });
    const result = await verifyJson(['verify', 't0-m03'], { registry: [weird] });
    expect(result.json.checks.every((c) => c.status === 'failed')).toBe(true);
  });

  it('lets the plan decide the severity and drops a skipReason on a non-skipped result', async () => {
    const liar = forgeCourse({
      run: (ctx) =>
        Promise.resolve(
          ctx.plan.map((p) => ({
            id: p.id,
            status: 'passed' as const,
            severity: 'informational' as const,
            skipReason: 'unavailable' as const,
            message: { es: 'OK' },
          })),
        ),
    });
    const result = await verifyJson(['verify', 't0-m03'], { registry: [liar] });
    expect(check(result.json, 'ledger-exists')).toEqual(
      expect.objectContaining({ severity: 'required', status: 'passed' }),
    );
    expect(check(result.json, 'ledger-exists').skipReason).toBeUndefined();
  });

  it('keeps a skip reported by the verifier (it blocks a required check)', async () => {
    const unavailable = forgeCourse({
      run: (ctx) =>
        Promise.resolve(
          ctx.plan.map((p) => ({
            id: p.id,
            status: 'skipped' as const,
            skipReason: 'unavailable' as const,
            severity: p.severity,
            message: { es: 'Todavía no hay datos.' },
            hint: { es: 'Esperá unas horas.' },
          })),
        ),
    });
    const result = await verifyJson(['verify', 't0-m03'], { registry: [unavailable] });
    expect(check(result.json, 'ledger-exists')).toMatchObject({
      status: 'skipped',
      skipReason: 'unavailable',
      hint: 'Esperá unas horas.',
    });
    expect(result.code).toBe(ExitCode.NotPassed);
    const text = await run(['verify', 't0-m03'], { registry: [unavailable] });
    expect(text.stdout).toContain('dato no disponible todavía');
  });

  it('does not pass when nothing passed, even if nothing blocks', async () => {
    const nothing = forgeCourse({
      run: (ctx) =>
        Promise.resolve(
          ctx.plan.map((p) => ({
            id: p.id,
            status: 'skipped' as const,
            skipReason: 'not-applicable' as const,
            severity: p.severity,
            message: { es: 'No aplica.' },
          })),
        ),
    });
    const text = await run(['verify', 't0-m03'], { registry: [nothing] });
    expect(text.code).toBe(ExitCode.NotPassed);
    expect(text.stdout).toContain('Ningún check aprobó');
  });

  it('labels every skip reason in the text output', async () => {
    const reasons = ['precondition-failed', 'access-denied', undefined] as const;
    for (const skipReason of reasons) {
      const course = forgeCourse({
        run: (ctx) =>
          Promise.resolve(
            ctx.plan.map((p) => ({
              id: p.id,
              status: 'skipped' as const,
              ...(skipReason !== undefined ? { skipReason } : {}),
              severity: p.severity,
              message: { es: 'x' },
            })),
          ),
      });
      const text = await run(['verify', 't0-m03'], { registry: [course] });
      expect(text.stdout).toMatch(
        skipReason === 'precondition-failed'
          ? /no pasó un check previo/
          : skipReason === 'access-denied'
            ? /acceso denegado/
            : /sin motivo/,
      );
    }
  });

  it('fails the checks of a verifier that exceeds its time limit and aborts its signal', async () => {
    let aborted = false;
    const slow = forgeCourse({
      run: (ctx) =>
        new Promise((_, reject) => {
          ctx.signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('aborted'));
          });
        }),
    });
    const result = await verifyJson(['verify', 't0-m03'], {
      registry: [slow],
      timeouts: { verifier: 20 },
    });
    expect(aborted).toBe(true);
    expect(check(result.json, 'ledger-exists')).toMatchObject({ status: 'failed' });
    expect(check(result.json, 'ledger-exists').message).toContain('no terminó en 0 s');
    expect(result.code).toBe(ExitCode.NotPassed);
  });

  it('does not wait for a verifier that ignores its abort signal', async () => {
    const stuck = forgeCourse({ run: () => new Promise(() => undefined) });
    const result = await verifyJson(['verify', 't0-m03'], {
      registry: [stuck],
      timeouts: { verifier: 20 },
    });
    expect(check(result.json, 'ledger-exists').hint).toContain('reintentá');
    const slow = await verifyJson([...VERIFY_M02, '--profile', 'slow'], {
      timeouts: { verifier: 20 },
    });
    expect(check(slow.json, 'tools-installed').status).toBe('failed');
  });

  it('stops with exit 3 when the course cannot build its services (redacted)', async () => {
    const result = await run([...VERIFY_M02, '--profile', 'broken']);
    expect(result.code).toBe(ExitCode.Failure);
    expect(result.stderr).toContain('No pude preparar el acceso de solo lectura');
    expect(result.stderr).not.toContain('123456789012');
    expect(result.stderr).toContain('--profile');
  });

  it('stops with exit 3 when building the services times out', async () => {
    const hanging = forgeCourse({ createServices: () => new Promise(() => undefined) });
    const result = await run(['verify', 't0-m03'], {
      registry: [hanging],
      timeouts: { services: 10 },
    });
    expect(result.code).toBe(ExitCode.Failure);
    expect(result.stderr).toContain('tardó más de');
  });

  it('passes --profile and --region to createServices as platform options', async () => {
    const seen: Record<string, string>[] = [];
    const spy = forgeCourse({
      createServices: ({ options }) => {
        seen.push({ ...options });
        return { scenario: 'good' };
      },
    });
    await run(['verify', 't0-m03', '--profile', 'aws-quest', '--region', 'xx-test-1'], {
      registry: [spy],
    });
    expect(seen).toEqual([{ profile: 'aws-quest', region: 'xx-test-1' }]);
  });

  it('does not run the verifier when every check is skipped by the plan', async () => {
    let ran = false;
    const onlyNetwork: VerifierSpec[] = forgeVerifierSpecs.map((spec) =>
      spec.id === 'anvil-ready'
        ? { ...spec, checks: spec.checks.filter((c) => c.source === 'network') }
        : spec,
    );
    const course = forgeCourse({
      specs: onlyNetwork,
      run: () => {
        ran = true;
        return Promise.resolve([]);
      },
    });
    const result = await verifyJson([...VERIFY_M02, '--no-network'], { registry: [course] });
    expect(ran).toBe(false);
    expect(result.code).toBe(ExitCode.NotPassed);
  });
});

describe('verify: output format', () => {
  it('--json writes one stable JSON document without colors', async () => {
    const result = await run([...VERIFY_M02, '--json'], { isTTY: true });
    expect(result.stdout).not.toContain(ANSI);
    expect(result.stderr).toBe('');
    const json = JSON.parse(result.stdout) as VerifyJson;
    expect(Object.keys(json)).toEqual([
      'command',
      'ok',
      'course',
      'missionId',
      'kind',
      'verifierId',
      'settings',
      'network',
      'checks',
      'outcome',
      'warnings',
      'receipt',
      'claimUrl',
    ]);
  });

  it('uses colors on a terminal and respects NO_COLOR and TERM=dumb', async () => {
    const colored = await run(VERIFY_M02, { isTTY: true });
    expect(colored.stdout).toContain(ANSI);
    const noColor = await run(VERIFY_M02, { isTTY: true, env: { NO_COLOR: '1' } });
    expect(noColor.stdout).not.toContain(ANSI);
    const dumb = await run(VERIFY_M02, { isTTY: true, env: { TERM: 'dumb' } });
    expect(dumb.stdout).not.toContain(ANSI);
    const emptyNoColor = await run(VERIFY_M02, { isTTY: true, env: { NO_COLOR: '' } });
    expect(emptyNoColor.stdout).toContain(ANSI);
    const pipe = await run(VERIFY_M02, { isTTY: false });
    expect(pipe.stdout).not.toContain(ANSI);
    const error = await run(['verify', 'nope'], { isTTY: true, env: { NO_COLOR: 'yes' } });
    expect(error.stderr).not.toContain(ANSI);
  });

  it('prints the network URL the CLI checked', async () => {
    const result = await run(VERIFY_M02);
    expect(result.stdout).toContain(`GET ${FORGE_SITE_URL} respondió 200`);
  });
});
