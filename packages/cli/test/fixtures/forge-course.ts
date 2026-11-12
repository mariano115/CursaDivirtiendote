/**
 * Test fixture: a course that is NOT about AWS. "La Forja" verifies a pretend local workshop
 * (tools, an anvil, a website served by the learner). It exercises everything the CLI does:
 * settings with and without defaults, `appliesWhen`, `optionalWhen`, a network check, API checks
 * with read permissions, a teardown verifier, a verified subject, and a quiz-only level.
 *
 * The runtime is driven by `--profile` (an opaque platform option for the CLI), so the e2e binary
 * can show each scenario: `good` (default), `cold`, `denied`, `crash`, `slow`, `broken`.
 */
import {
  defineCourse,
  type CheckResult,
  type CourseRuntimeModule,
  type I18nText,
  type Verifier,
  type VerifierSpec,
  type VerifyContext,
} from '@reino/course-sdk';

import type { RegisteredCourse } from '../../src/courses/types.js';

const t = (es: string): I18nText => ({ es });
const md = (name: string) => ({ format: 'mdx' as const, src: { es: `content/es/${name}.mdx` } });

export const FORGE_SUBJECT = 'smith-123456789012';
export const FORGE_SITE_URL = 'https://forja.example.test/';

export const forgeManifest = defineCourse({
  schemaVersion: 1,
  id: 'forja',
  version: '1.2.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('La Forja'),
  description: t('Un taller local, sin nube.'),
  settings: [
    {
      type: 'choice',
      key: 'os',
      label: t('Sistema'),
      required: true,
      options: [
        { value: 'linux', label: t('Linux') },
        { value: 'mac', label: t('macOS') },
        { value: 'windows', label: t('Windows') },
      ],
      default: 'linux',
    },
    {
      type: 'choice',
      key: 'shell',
      label: t('Shell'),
      required: true,
      options: [
        { value: 'bash', label: t('bash') },
        { value: 'zsh', label: t('zsh') },
      ],
    },
    {
      type: 'text',
      key: 'workshop',
      label: t('Nombre del taller'),
      required: false,
      pattern: '[a-z][a-z0-9-]*',
      examples: ['mi-taller'],
    },
  ],
  skills: [{ id: 'herreria', name: t('Herrería') }],
  badges: [],
  levels: [
    {
      id: 't0',
      title: t('El taller'),
      region: { id: 'taller', name: t('El taller') },
      missions: [
        {
          id: 't0-m01',
          kind: 'lesson',
          title: t('Bienvenida'),
          xp: 10,
          prerequisites: [],
          skills: ['herreria'],
          estimatedMinutes: 5,
          content: md('t0-m01'),
        },
        {
          id: 't0-m02',
          kind: 'practice',
          title: t('Encender la forja'),
          xp: 100,
          prerequisites: ['t0-m01'],
          skills: ['herreria'],
          estimatedMinutes: 15,
          content: md('t0-m02'),
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            verifierId: 'anvil-ready',
            teardown: {
              instructions: md('t0-m02-teardown'),
              verifierId: 'anvil-gone',
              bonusXp: 20,
            },
          },
        },
        {
          id: 't0-m03',
          kind: 'practice',
          title: t('Abrir el libro de cuentas'),
          xp: 50,
          prerequisites: ['t0-m02'],
          skills: ['herreria'],
          estimatedMinutes: 10,
          content: md('t0-m03'),
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            verifierId: 'ledger-open',
          },
        },
      ],
    },
    {
      id: 't1',
      title: t('El examen'),
      region: { id: 'examen', name: t('El examen') },
      missions: [
        {
          id: 't1-m01',
          kind: 'quiz',
          title: t('Preguntas del maestro'),
          xp: 30,
          prerequisites: [],
          skills: ['herreria'],
          estimatedMinutes: 5,
          quiz: {
            passThreshold: 1,
            hintPolicy: { defaultXpCost: 0, xpFloor: 0 },
            questions: [
              {
                type: 'choice',
                id: 'q1',
                prompt: t('¿Qué se calienta?'),
                multiple: false,
                options: [
                  { id: 'a', text: t('El yunque'), correct: false, feedback: t('No.') },
                  { id: 'b', text: t('El hierro'), correct: true, feedback: t('Sí.') },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
});

export const forgeVerifierSpecs: VerifierSpec[] = [
  {
    id: 'anvil-ready',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: ['forge:ListTools', 'forge:GetAnvil'],
    checks: [
      {
        id: 'tools-installed',
        source: 'api',
        severity: 'required',
        title: t('Las herramientas están instaladas'),
        permissions: ['forge:ListTools'],
      },
      {
        id: 'anvil-hot',
        source: 'local',
        severity: 'required',
        title: t('El yunque está caliente'),
        optionalWhen: [{ setting: 'os', in: ['windows'] }],
      },
      {
        id: 'bellows-zsh',
        source: 'local',
        severity: 'optional',
        title: t('El fuelle usa zsh'),
        appliesWhen: [{ setting: 'shell', in: ['zsh'] }],
      },
      {
        id: 'forge-site',
        source: 'network',
        severity: 'required',
        title: t('El sitio de la forja responde'),
        request: {
          method: 'GET',
          target: t('La URL pública del sitio de la forja'),
          expect: {
            status: [200],
            headers: [{ name: 'Content-Type', includes: 'text/html' }],
            bodyIncludes: 'forja',
          },
        },
      },
    ],
  },
  {
    id: 'anvil-gone',
    purpose: 'teardown',
    readOnly: true,
    requiredPermissions: ['forge:GetAnvil'],
    checks: [
      {
        id: 'anvil-removed',
        source: 'api',
        severity: 'required',
        title: t('El yunque ya no está'),
      },
    ],
  },
  {
    id: 'ledger-open',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: ['forge:DescribeLedger'],
    checks: [
      {
        id: 'ledger-exists',
        source: 'api',
        severity: 'required',
        title: t('El libro de cuentas existe'),
      },
      {
        id: 'ledger-pages',
        source: 'api',
        severity: 'informational',
        title: t('Páginas del libro'),
      },
    ],
  },
];

export function isForgeReadOnlyPermission(permission: string): boolean {
  return /^forge:(?:Get|List|Describe)[A-Za-z]+$/.test(permission);
}

/** Services of the forge course: which scenario to play (from `--profile`). */
export interface ForgeServices {
  readonly scenario: string;
}

const ok = (id: string, severity: CheckResult['severity'], message: string): CheckResult => ({
  id,
  status: 'passed',
  severity,
  message: t(message),
});

function waitForAbort(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_, reject) => {
    signal?.addEventListener('abort', () => {
      reject(signal.reason as Error);
    });
  });
}

/** Scenario-driven behaviour shared by every verifier of the fixture. */
async function playScenario(ctx: VerifyContext<ForgeServices>): Promise<CheckResult[]> {
  const { scenario } = ctx.services;
  if (scenario === 'denied')
    throw Object.assign(
      new Error(
        'User: arn:forge::123456789012:user/smith is not authorized to perform: forge:ListTools',
      ),
      { name: 'AccessDeniedException' },
    );
  if (scenario === 'crash') throw new Error('anvil exploded for account 123456789012');
  if (scenario === 'slow') return waitForAbort(ctx.signal);
  return ctx.plan
    .filter((planned) => planned.run)
    .map((planned): CheckResult => {
      if (planned.id === 'forge-site')
        return {
          id: planned.id,
          status: 'passed',
          severity: planned.severity,
          message: t('URL del sitio resuelta.'),
          details: { url: FORGE_SITE_URL },
        };
      if (planned.id === 'anvil-hot' && scenario === 'cold')
        return {
          id: planned.id,
          status: 'failed',
          severity: planned.severity,
          message: t('El yunque está frío.'),
          hint: t('Encendé la forja y esperá cinco minutos.'),
        };
      if (planned.id === 'ledger-pages')
        return {
          ...ok(planned.id, planned.severity, 'El libro tiene 12 páginas.'),
          details: { pages: 12 },
        };
      return ok(planned.id, planned.severity, 'Todo en orden.');
    });
}

export interface ForgeOverrides {
  readonly run?: (ctx: VerifyContext<ForgeServices>) => Promise<CheckResult[]>;
  readonly createServices?: CourseRuntimeModule<ForgeServices>['createServices'];
  readonly describeSubject?: CourseRuntimeModule<ForgeServices>['describeSubject'] | null;
  readonly specs?: VerifierSpec[];
  readonly runtimeSpecs?: VerifierSpec[];
  readonly isReadOnlyPermission?: ((permission: string) => boolean) | null;
}

/** Builds the fixture course, optionally overriding parts of its runtime. */
export function forgeCourse(overrides: ForgeOverrides = {}): RegisteredCourse {
  const specs = overrides.specs ?? forgeVerifierSpecs;
  const run = overrides.run ?? playScenario;
  const verifiers: Verifier<ForgeServices>[] = (overrides.runtimeSpecs ?? specs).map((spec) => ({
    ...spec,
    run,
  }));
  const runtime: CourseRuntimeModule<ForgeServices> = {
    verifiers,
    createServices:
      overrides.createServices ??
      (({ options }) => {
        if (options.profile === 'broken')
          throw new Error('No credentials for profile "broken" (account 123456789012).');
        return { scenario: options.profile ?? 'good' };
      }),
    ...(overrides.describeSubject === null
      ? {}
      : { describeSubject: overrides.describeSubject ?? (() => Promise.resolve(FORGE_SUBJECT)) }),
  };
  const predicate =
    overrides.isReadOnlyPermission === undefined
      ? isForgeReadOnlyPermission
      : overrides.isReadOnlyPermission;
  return {
    manifest: forgeManifest,
    verifierSpecs: specs,
    ...(predicate !== null ? { isReadOnlyPermission: predicate } : {}),
    runtime,
  };
}
