# @reino/course-sdk

Contratos de los cursos de Reino de la Nube. Es el único paquete del que dependen todos los demás y no depende de ninguno del workspace.

Contiene:

- **Esquemas zod y tipos** (los tipos se infieren de zod: una sola fuente de verdad) de `CourseManifest`, `Level`, `Mission` (unión discriminada por `kind`), quizzes, terminal simulada, bloque `practice`, insignias y ajustes del alumno.
- **Contrato de verificación**: `VerifierSpec` (datos, apto para el navegador), `Verifier` (spec + `run`), `VerifyContext<TServices>` (cada curso define sus servicios), `CheckResult` con `status: 'passed' | 'failed' | 'skipped'`.
- **Recibo de verificación**: `encodeReceipt` / `decodeReceipt` (JSON en base64url, sin `Buffer`), `hashAccountId` (SHA-256 con Web Crypto).
- **Eventos de progreso** versionados (`ProgressEvent`) y la interfaz `ProgressStore`.
- **Validador**: `validateCourse(manifest, { verifiers, isReadOnlyPermission })` y el binario `reino-validate-content`.
- Funciones puras compartidas: `planChecks`, `evaluateChecks`, `matchesConditions`, `resolveSettings`, `interpolate`, `matchesCommand`, `xpAfterHints`.

Reglas del paquete (las verifica el lint):

- No importa React, Next ni ningún SDK de nube.
- El código de `src/` (salvo `src/cli/`) no usa módulos de Node: corre en el navegador.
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
            freeTier: { services: ['git'], notes: { es: 'Todo es local.' } },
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

El paquete del curso se declara en su `package.json` para que `validate:content` lo encuentre:

```json
{
  "name": "@reino/course-git",
  "reinoCourse": {
    "manifest": "./dist/manifest.js",
    "verifiers": "./dist/verifier-specs.js"
  }
}
```

El módulo de `verifiers` exporta `verifierSpecs` y, opcionalmente, `isReadOnlyPermission(permission)`, que el validador aplica a cada permiso declarado.

## Validar

```bash
corepack pnpm validate:content     # desde la raíz: compila y valida todos los cursos
```

```ts
import { validateCourse, validationErrors } from '@reino/course-sdk';

const issues = validateCourse(manifest, { verifiers: verifierSpecs });
// [{ rule: 'unknown-prerequisite', severity: 'error', path: 'levels[0].missions[1].prerequisites[0]', message: '...' }]
```

Reglas: `schema`, `duplicate-id` (ids únicos en todo el curso), `duplicate-nested-id`, `unknown-prerequisite`, `prerequisite-cycle`, `unreachable-mission`, `unknown-verifier`, `verifier-purpose-mismatch`, `invalid-verifier`, `unknown-check`, `permission-not-read-only`, `teardown-required` (si `costRisk` no es `none`), `missing-translation`, `locale-default-unsupported`, `unknown-skill`, `skill-cycle`, `unknown-badge`, `unknown-reference`, `unknown-setting`, `invalid-setting-value`, `hint-floor`, `quiz-answer`, `fill-command-blanks`, `invalid-pattern`. El XP positivo lo exige el esquema.

## Convenciones de datos

- Ids en kebab-case minúscula (`n0-m01`). Los valores de los ajustes admiten mayúsculas (`B-free`).
- Marcadores en contenido y terminal simulada: `{{NOMBRE}}` (por ejemplo `{{REGION}}`), ligados a un ajuste con `placeholder`.
- Huecos de "completar el comando": `[[id-del-hueco]]`.
- Condiciones sobre ajustes: lista de `{ setting, in }` o `{ setting, notIn }` que deben cumplirse todas.
