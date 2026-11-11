# @reino/course-sdk

Contratos de los cursos de Reino de la Nube. Es el único paquete del que dependen todos los demás y no depende de ninguno del workspace.

Contiene:

- **Esquemas zod y tipos** (los tipos se infieren de zod: una sola fuente de verdad) de `CourseManifest`, `Level`, `Mission` (unión discriminada por `kind`), quizzes, terminal simulada, bloque `practice`, insignias y ajustes del alumno.
- **Contrato de verificación**: `VerifierSpec` (datos, apto para el navegador), `Verifier` (spec + `run`), `VerifyContext<TServices>` (cada curso define sus servicios), `CheckResult` con `status: 'passed' | 'failed' | 'skipped'` y `skipReason`, `NetworkExpectation` (lo hace cumplir la CLI con `matchesNetworkExpectation`) y `CourseRuntimeModule<TServices>` (el módulo `runtime` que carga la CLI, ADR-0007).
- **Recibo de verificación v2** (ADR-0006): `encodeReceipt` / `decodeReceipt` (JSON en base64url, sin `Buffer`; v1 se rechaza), `hashSubject` (SHA-256 con Web Crypto), `receiptOutcome` y la conciliación `checkReceiptAgainstCourse(recibo, manifest, specs, ajustesActuales)`.
- **Canal de ajustes web → CLI**: `buildSettingArgs`, `parseSettingArgs`, `formatShellCommand` (`--setting clave=valor`).
- **Eventos de progreso** versionados (`ProgressEvent`, incluido `verification.recorded`), migraciones (`progressEventMigrations`), importación tolerante (`parseProgressExport` devuelve `rejected`) y la interfaz `ProgressStore`.
- **Validador**: `validateCourse(manifest, { verifiers, isReadOnlyPermission, requireReadOnlyPredicate })`, `validateCourseRuntime`, `ReinoCourseFieldSchema` y el binario `reino-validate-content`.
- Funciones puras compartidas: `planChecks`, `evaluateChecks`, `matchesConditions`, `resolveSettings`, `resolveVariant`, `interpolate`, `placeholderValues`, `terminalPlaceholderValues`, `normalizeCommand`, `matchesCommand`, `xpAfterHints`, `badgeScope`.

Reglas del paquete (las verifica el lint):

- No importa React, Next ni ningún SDK de nube, ni siquiera con `import()` dinámico.
- El código de `src/` (salvo `src/cli/`) no usa módulos ni globales de Node (`Buffer`, `process`, `require`, `__dirname`, `__filename`) ni `import()` calculado: corre en el navegador. Se compila sin tipos de Node (`tsconfig.build.json`); `src/cli` tiene `tsconfig.cli.json`.
- No sabe nada de AWS. Lo específico de un curso entra por datos (ajustes del alumno, permisos, servicios) o por el genérico `TServices` del contexto de verificación.

## Ejemplo mínimo de curso

```ts
import { defineCourse, type VerifierSpec } from '@reino/course-sdk';

export const manifest = defineCourse({
  schemaVersion: 1,
  id: 'git',
  version: '0.1.0',
  locales: { default: 'es', supported: ['es'] },
  title: { es: 'Git para el reino' },
  description: { es: 'Versioná tus pergaminos.' },
  settings: [
    {
      type: 'choice',
      key: 'os',
      label: { es: 'Sistema operativo' },
      required: true,
      options: [
        { value: 'linux', label: { es: 'Linux' } },
        { value: 'windows', label: { es: 'Windows' } },
      ],
      default: 'linux',
    },
  ],
  skills: [{ id: 'commits', name: { es: 'Commits' } }],
  badges: [
    {
      id: 'primer-commit',
      name: { es: 'Primer commit' },
      description: { es: 'Verificaste tu primer repositorio.' },
      condition: { type: 'mission-completed', missionId: 'g0-m02' },
    },
  ],
  levels: [
    {
      id: 'g0',
      title: { es: 'La Aldea' },
      region: { id: 'region-aldea', name: { es: 'La Aldea' } },
      missions: [
        {
          id: 'g0-m01',
          kind: 'lesson',
          title: { es: '¿Qué es un commit?' },
          xp: 50,
          prerequisites: [],
          skills: ['commits'],
          estimatedMinutes: 10,
          content: { format: 'mdx', src: { es: 'content/es/g0-m01.mdx' } },
          declaresSettings: { settings: ['os'] },
        },
        {
          id: 'g0-m02',
          kind: 'practice',
          title: { es: 'Tu primer repositorio' },
          xp: 200,
          prerequisites: ['g0-m01'],
          skills: ['commits'],
          estimatedMinutes: 15,
          content: { format: 'mdx', src: { es: 'content/es/g0-m02.mdx' } },
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            costNotes: { services: ['git'], notes: { es: 'Todo es local.' } },
            verifierId: 'g0-m02',
          },
        },
      ],
    },
  ],
});

// Parte declarativa del verificador (se puede importar desde la web).
export const verifierSpecs: VerifierSpec[] = [
  {
    id: 'g0-m02',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'repo-exists',
        source: 'local',
        severity: 'required',
        title: { es: 'Existe el repositorio' },
      },
      {
        id: 'crlf-config',
        source: 'local',
        severity: 'optional',
        title: { es: 'core.autocrlf configurado' },
        appliesWhen: [{ setting: 'os', in: ['windows'] }],
      },
    ],
  },
];
```

El paquete del curso se declara en su `package.json` para que `validate:content` lo encuentre (ADR-0007):

```json
{
  "name": "@reino/course-git",
  "exports": {
    ".": "./dist/manifest.js",
    "./verifier-specs": "./dist/verifier-specs.js",
    "./runtime": "./dist/runtime.js"
  },
  "reinoCourse": {
    "manifest": "./dist/manifest.js",
    "verifiers": "./dist/verifier-specs.js",
    "runtime": "./dist/runtime.js"
  }
}
```

- `manifest` exporta `manifest`. Apto para el navegador.
- `verifiers` exporta `verifierSpecs` y, si algún verificador declara permisos, `isReadOnlyPermission(permission)` (obligatorio en ese caso). Apto para el navegador.
- `runtime` exporta un `CourseRuntimeModule`: `verifiers` (los ejecutables; sus datos deben ser iguales a las specs), `createServices({ settings, options })` y, opcional, `describeSubject(services)` para el `subjectHash` del recibo. Solo lo importa la CLI desde `packages/cli/src/courses/registry.ts`; la web nunca.

`verifiers` y `runtime` son obligatorios si el curso tiene prácticas verificadas. Un `reinoCourse` mal formado es un error.

```ts
// src/runtime.ts del curso de ejemplo (Node: puede usar el SDK de su plataforma)
import type { CourseRuntimeModule } from '@reino/course-sdk';
import { verifierSpecs } from './verifier-specs.js';

interface GitServices {
  readGitConfig(key: string): Promise<string | undefined>;
}

export const { verifiers, createServices }: CourseRuntimeModule<GitServices> = {
  verifiers: verifierSpecs.map((spec) => ({ ...spec, run: async (ctx) => [/* CheckResult[] */] })),
  createServices: () => ({ readGitConfig: async () => undefined }),
};
```

## Recibo y aceptación (ADR-0006)

1. La web muestra el comando con `formatShellCommand(['aws-quest', 'verify', id, ...buildSettingArgs(defs, ajustes)])`.
2. La CLI parsea las banderas con `parseSettingArgs`, planifica con `planChecks`, ejecuta y emite el recibo v2 (`settings`, `checks[].skipReason`, `subjectHash?`).
3. La web acepta el recibo si `decodeReceipt` lo valida, `checkReceiptAgainstCourse` da `ok: true` y el `nonce` no se usó. Entonces registra `verification.recorded` y, la primera vez, `mission.completed` o `teardown.verified`.

Aprobación (`evaluateChecks`): un check obligatorio `failed` o `skipped` por un motivo distinto de `not-applicable` bloquea; hace falta al menos un check aprobado.

## Validar

```bash
corepack pnpm validate:content     # desde la raíz: compila y valida todos los cursos
```

```ts
import { validateCourse, validationErrors } from '@reino/course-sdk';

const issues = validateCourse(manifest, { verifiers: verifierSpecs });
// [{ rule: 'unknown-prerequisite', severity: 'error', path: 'levels[0].missions[1].prerequisites[0]', message: '...' }]
```

Reglas de `validateCourse` (error salvo que se indique):

| Grupo         | Reglas                                                                                                                                                                                                                                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forma         | `schema` (incluye XP positivo, textos i18n no vacíos ni solo espacios, locales como `es-AR` o `zh-Hant`, rutas de contenido relativas sin `..`)                                                                                                                                                                   |
| Ids           | `duplicate-id` (únicos en todo el curso), `duplicate-nested-id`                                                                                                                                                                                                                                                   |
| Desbloqueo    | `unknown-prerequisite`, `duplicate-prerequisite`, `prerequisite-cycle`, `unreachable-mission`, `prerequisite-in-later-level`, `level-gating` (cada misión del nivel i depende del jefe del nivel i-1, o de una misión de ese nivel si no tiene jefe), `boss-gating`                                               |
| Verificadores | `verifiers-not-provided` (advertencia), `invalid-verifier` (también entradas `null`), `unknown-verifier`, `unused-verifier` (advertencia), `verifier-purpose-mismatch`, `unknown-check`, `optional-when-not-required`, `permission-not-read-only`, `read-only-predicate-missing` (con `requireReadOnlyPredicate`) |
| Costos        | `teardown-required`, `cost-notes-required`, `cost-estimate-required` (`low`/`watch`), `cost-lifetime-required` (`watch`)                                                                                                                                                                                          |
| i18n          | `missing-translation` (locales faltantes; advertencia por locales no declarados), `locale-default-unsupported`                                                                                                                                                                                                    |
| Referencias   | `unknown-skill`, `skill-cycle`, `unknown-badge`, `unknown-reference`, `unreachable-badge` (advertencia: quizzes perfectos sin quizzes, limpiezas sin limpiezas, `minCount` imposible, verificaciones sin prácticas)                                                                                               |
| Ajustes       | `unknown-setting`, `invalid-setting-value`, `impossible-condition`, `setting-not-collected` (ninguna lección previa lo declara), `shadowed-variant` (advertencia), `duplicate-placeholder`, `unknown-placeholder`                                                                                                 |
| Contenido     | `hint-floor`, `quiz-answer`, `fill-command-blanks`, `invalid-pattern` (regex compiladas tras interpolar valores de muestra)                                                                                                                                                                                       |

`reino-validate-content` agrega `invalid-course-package` (campo `reinoCourse` mal formado o entradas faltantes) e `invalid-runtime` (forma del módulo `runtime`), y siempre exige el predicado de solo lectura.

## Convenciones de datos

- Ids en kebab-case minúscula (`n0-m01`). Los valores de los ajustes admiten mayúsculas (`B-free`).
- Marcadores `{{NOMBRE}}` (por ejemplo `{{REGION}}`): el `placeholder` de un ajuste (único en el curso) o, dentro de una terminal simulada, un `fixture` del escenario. Si coinciden, gana el fixture. `matchesCommand(matcher, entrada, valores)` los interpola tal cual en `exact` y escapados en `regex`.
- Variantes de misión: gana la primera cuyo `when` se cumple (`resolveVariant`).
- Enunciados de quiz: Markdown, con bloques de código. `caseSensitive` de un hueco vale `true` por defecto.
- Checks de red: `expect` admite `status` (alguno de la lista), `headers` (presente y, opcional, que contenga un texto) y `bodyIncludes` (texto contenido). Lo hace cumplir la CLI, no el verificador.
- Huecos de "completar el comando": `[[id-del-hueco]]`.
- Condiciones sobre ajustes: lista de `{ setting, in }` o `{ setting, notIn }` que deben cumplirse todas.
- `costNotes` (antes `freeTier`) es opcional con `costRisk: 'none'`.
