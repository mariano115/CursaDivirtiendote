# Arquitectura — Reino de la Nube

**Estado:** F1 (fundaciones). Existen `course-sdk` y el esqueleto de `engine`; el resto de los paquetes llega en F2-F4.
**Decisiones:** ver [`adr/`](adr/README.md).

## 1. Objetivo de la arquitectura

1. **Desacople:** el motor de gamificación y la web no saben nada de AWS. Un curso es un paquete que cumple el contrato de `@reino/course-sdk`. Sumar un curso es crear su paquete y registrarlo en un único archivo de la web.
2. **Sin backend:** todo el progreso es local, derivado de eventos (ADR-0002). La verificación de prácticas reales la hace una CLI local de solo lectura que entrega un recibo a la web (ADR-0003).
3. **Integrable:** un sitio anfitrión más grande puede usar el motor con muchos cursos y XP global.

## 2. Paquetes y dependencias

```mermaid
flowchart TD
  subgraph contratos["Contratos (sin dependencias del workspace)"]
    SDK["@reino/course-sdk<br/>tipos + zod + validador<br/>recibo + eventos + ProgressStore"]
  end
  ENGINE["@reino/engine<br/>XP, niveles, insignias, rachas<br/>(TS puro)"]
  UI["@reino/ui<br/>design system medieval"]
  CLI["@reino/cli · aws-quest<br/>doctor, list, verify (solo lectura)"]
  AWS["@reino/course-aws<br/>contenido + verificadores AWS"]
  DEMO["@reino/course-demo<br/>curso mínimo"]
  subgraph web["apps/web (Next.js)"]
    REG["src/courses/registry.ts<br/>(único import de cursos)"]
    APP["páginas: mapa, misión, perfil, /claim"]
  end

  ENGINE --> SDK
  UI --> SDK
  CLI --> SDK
  AWS --> SDK
  DEMO --> SDK
  APP --> ENGINE
  APP --> UI
  APP --> SDK
  APP --> REG
  REG --> AWS
  REG --> DEMO
  CLIREG["cli: src/courses/registry.ts<br/>(único import de cursos de la CLI)"]
  CLI --> CLIREG
  CLIREG -. "manifest + specs + runtime" .-> AWS
  REG -. "solo manifest + specs<br/>(nunca runtime)" .-> AWS
```

| Paquete      | Depende de                                                          | Prohibido                                                                                                                                   |
| ------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `course-sdk` | `zod`                                                               | cualquier paquete del workspace; React, Next, SDKs de nube; módulos y globales de Node (`Buffer`, `process`, `require`…) fuera de `src/cli` |
| `engine`     | `course-sdk`                                                        | cursos, `ui`, `web`, React, Next, SDKs de nube; módulos y globales de Node en `src`                                                         |
| `ui`         | `course-sdk` (tipos)                                                | cursos                                                                                                                                      |
| `cli`        | `course-sdk`, cursos (solo desde su registro), AWS SDK v3           | importar un curso fuera de `src/courses/registry.ts`                                                                                        |
| `course-*`   | `course-sdk` (+ su SDK de plataforma, solo en la entrada `runtime`) | otro curso                                                                                                                                  |
| `apps/web`   | `engine`, `ui`, `course-sdk`, cursos (solo desde su registro)       | importar un curso fuera de `src/courses/registry.ts`; importar el `runtime` de un curso                                                     |

Cómo se hace cumplir:

- `scripts/check-workspace-deps.mjs` (parte de `pnpm lint`) revisa las dependencias declaradas en cada `package.json`, resolviendo alias (`npm:`, `workspace:nombre@…`) y rutas (`workspace:../x`, `link:`, `file:`). También prohíbe comentarios `eslint-disable` que apaguen las reglas de dependencias y exige que la devDependency `pnpm` sea igual a `packageManager`.
- `scripts/eslint-dependency-rules.mjs` (usado por `eslint.config.js`) revisa los imports con la regla local `reino/restricted-imports`, que ve también `import()` dinámico, `require()` y `export … from`, y rechaza `import()` con especificador calculado en código apto para el navegador; `no-restricted-globals`/`no-restricted-properties` para los globales de Node, y `reino/no-cross-package-relative` para imports relativos que salen del paquete. Las reglas tienen tests en `scripts/test/`.
- `course-sdk/src` se compila sin tipos de Node (`tsconfig.build.json`, `lib: ES2023 + DOM`); `src/cli` tiene su propio `tsconfig.cli.json`.

### Forma de un paquete de curso (F2 en adelante, ADR-0007)

```
packages/course-aws/
├─ package.json          # "reinoCourse": { "manifest": "./dist/manifest.js",
│                        #   "verifiers": "./dist/verifier-specs.js", "runtime": "./dist/runtime.js" }
│                        # "exports": { ".": …, "./runtime": "./dist/runtime.js" }
├─ src/manifest.ts       # export const manifest = defineCourse({...})            → apto para el navegador
├─ src/verifier-specs.ts # export const verifierSpecs: VerifierSpec[]             → apto para el navegador
│                        # export function isReadOnlyPermission(p) (si hay permisos)
├─ src/runtime.ts        # CourseRuntimeModule<AwsServices>: verifiers, createServices,
│                        #   describeSubject (AWS SDK v3)                          → solo la CLI
└─ content/es/**/*.mdx   # pergaminos por idioma
```

La separación entre `verifier-specs` (datos) y `runtime` (código con el SDK de la plataforma) permite que la web muestre los checks de una misión sin empaquetar el SDK de AWS. `reino-validate-content` exige `verifiers` y `runtime` cuando el curso tiene prácticas, valida la forma del runtime (`validateCourseRuntime`: un ejecutable por spec, mismos datos) y exige `isReadOnlyPermission` cuando algún verificador declara permisos. Un `reinoCourse` mal formado es error.

## 3. Modelo de contenido

```mermaid
classDiagram
  class CourseManifest {
    id, version (semver)
    locales
    settings: LearnerSetting[]
    skills, badges
    levels: Level[]
  }
  class Level {
    region: MapRegion
    grantsRank?: Rank
    missions: LevelMission[]
    boss?: BossMission
  }
  class Mission {
    <<union por kind>>
    lesson | quiz | terminal-sim | practice | boss
    xp, prerequisites, skills, variants
  }
  class PracticeBlock {
    mode + consoleAllowed
    costRisk, costNotes?, costEstimate?, maxLifetimeMinutes?
    verifierId
    teardown?
  }
  class VerifierSpec {
    purpose: verify | teardown
    readOnly: true
    requiredPermissions
    checks: CheckDefinition[]
  }
  CourseManifest --> Level
  Level --> Mission
  Mission --> PracticeBlock
  PracticeBlock ..> VerifierSpec : verifierId
```

Los **ajustes del alumno** (`settings`) son datos genéricos clave/valor que declara el curso (en AWS: tipo de cuenta y región). Las variantes de misión y los checks se condicionan sobre ellos con `appliesWhen` / `optionalWhen` / `when`. El motor solo los guarda (evento `setting.recorded`) y evalúa condiciones. Ver ADR-0004.

- **Variantes:** gana la primera cuyo `when` se cumple (`resolveVariant`); el validador advierte variantes tapadas por una anterior y rechaza condiciones imposibles y ajustes que ninguna lección previa recoge.
- **Grafo de desbloqueo:** sin ciclos ni prerrequisitos duplicados o de niveles posteriores; cada misión del nivel i depende (transitivamente) del jefe del nivel i-1, o de alguna misión de ese nivel si no tiene jefe; el jefe depende de alguna misión de su nivel.
- **Costos:** `costNotes` es opcional solo con `costRisk: 'none'`; `low` y `watch` exigen `costEstimate` y limpieza verificada; `watch` exige `maxLifetimeMinutes`.
- **Marcadores `{{X}}`:** deben ser el `placeholder` de un ajuste (único en el curso) o, dentro de una terminal simulada, un `fixture` del escenario (el fixture gana). `matchesCommand` los interpola tal cual en `exact` y escapados en `regex`.

## 4. Flujo de datos del progreso

```mermaid
sequenceDiagram
  participant A as Alumno
  participant W as apps/web
  participant E as engine
  participant S as ProgressStore (local)

  A->>W: termina una lección / responde un quiz / usa una pista
  W->>E: acción + CourseManifest
  E->>E: valida contra el manifiesto, calcula XP (pistas, piso)
  E->>S: append(ProgressEvent)
  W->>S: all()
  S-->>W: eventos
  W->>E: derive(eventos, cursos registrados)
  E-->>W: estado: XP por curso y global, nivel, rango, insignias, rachas
  A->>W: exportar progreso
  W->>S: export() → JSON (ProgressExport)
```

- La única fuente de verdad son los **eventos** (`ProgressEvent`, unión discriminada con `schemaVersion`). El estado se deriva siempre; nunca se guarda un total.
- Los eventos llevan `id` (deduplicación al importar), `courseId`, `courseVersion` y `at`.
- `mission.completed` se emite **una sola vez** por misión y es lo único que otorga el XP de la misión; `teardown.verified` otorga el bonus de limpieza una sola vez; `verification.recorded` se emite por **cada** recibo aceptado (re-verificaciones incluidas) y no otorga XP (ADR-0006).
- Las insignias son condiciones declarativas del curso (`BadgeDefinition.condition`) que el motor evalúa sobre los eventos (`checks-passed` y `verifications` sobre `verification.recorded`; `streak` y `xp-total` con `scope: 'course' | 'global'`, por defecto `course`). El motor emite `badge.earned` cuando una se cumple por primera vez.
- Cuando un evento cambie de forma, se sube `PROGRESS_EVENT_SCHEMA_VERSION` y se agrega una migración `N → N+1` al registro `progressEventMigrations`, que `parseProgressEvent` aplica paso a paso. Los eventos viejos nunca se reescriben en el store.
- Importar (`parseProgressExport`) procesa evento por evento: los inválidos se informan en `rejected` con su motivo y no impiden importar el resto.

## 5. Flujo de verificación (CLI → recibo → web)

```mermaid
sequenceDiagram
  participant A as Alumno
  participant C as aws-quest (CLI local)
  participant P as Plataforma (AWS)
  participant N as Internet (HTTP anónimo)
  participant W as apps/web /claim
  participant E as engine

  W-->>A: muestra el comando completo (buildSettingArgs + formatShellCommand)
  A->>C: aws-quest verify n1-boss --setting account-kind=A --setting region=us-east-2<br/>--profile aws-quest --param distribution=E2...
  C->>C: parseSettingArgs() + resolveSettings(): ajustes efectivos
  C->>C: carga manifest + specs + runtime desde su registro de cursos (ADR-0007)
  C->>C: planChecks(): aplica appliesWhen / optionalWhen / --no-network
  C->>P: solo lecturas (Get*, List*, Describe*) con los servicios de createServices()
  C->>N: checks de red: GET anónimo; la CLI decide con matchesNetworkExpectation()
  C->>C: CheckResult[] (passed / failed / skipped + skipReason) + pistas en consola
  C->>C: recibo v2 = {courseId, courseVersion, missionId, kind, settings, checks,<br/>issuedAt, cliVersion, subjectHash?, nonce}
  C-->>A: abre http://localhost:3000/claim#r=<base64url> e imprime el recibo
  A->>W: abre el link o pega el recibo
  W->>W: decodeReceipt(): solo la forma (v2, ids únicos)
  W->>W: checkReceiptAgainstCourse(): curso, misión, kind, versión mayor,<br/>ajustes, plan recalculado. Y nonce no usado (historial)
  W->>E: registrar verification.recorded (siempre) y, la primera vez,<br/>mission.completed o teardown.verified
```

- El recibo viaja en el **fragmento** de la URL (`#r=`), que el navegador no envía a ningún servidor.
- **Aprobación (`evaluateChecks`):** un check obligatorio `failed` bloquea; uno `skipped` también bloquea salvo que el motivo sea `not-applicable` (así `--no-network` o un `AccessDenied` no aprueban); hace falta al menos un check aprobado.
- **Conciliación (`checkReceiptAgainstCourse`):** rechaza con un motivo enumerado (`course-mismatch`, `unknown-mission`, `mission-not-verifiable`, `kind-mismatch`, `unknown-verifier`, `major-version-mismatch`, `settings-mismatch`, `required-check-missing`, `required-check-not-passed`, `nothing-passed`); advierte (`version-differs`, `unknown-check-ignored`, `severity-differs`). La severidad la decide el plan recalculado, no el recibo.
- La CLI nunca envía credenciales a ningún lado y nunca muta recursos; la limpieza la ejecuta el alumno y la CLI solo comprueba que los recursos ya no existen (`kind: 'teardown'`).
- **El recibo no es antitrampa**: no está firmado y todo es local. Ver ADR-0003 y ADR-0006.

## 6. Integración en un sitio anfitrión con varios cursos

El motor y los contratos están pensados para que un sitio más grande (cursos de Docker, Terraform, etc.) los reutilice:

```mermaid
flowchart LR
  subgraph host["Sitio anfitrión"]
    HREG["registro de cursos<br/>[course-aws, course-docker, ...]"]
    HSTORE["ProgressStore propio<br/>(local, o backend del anfitrión)"]
    HUI["UI propia o @reino/ui"]
  end
  ENGINE["@reino/engine"]
  HREG --> ENGINE
  HSTORE --> ENGINE
  ENGINE --> HUI
```

1. **Registro:** el anfitrión arma la lista de `CourseManifest` que ofrece (cada curso validado con `validateCourse` en su CI).
2. **Store:** implementa `ProgressStore` sobre lo que tenga (localStorage, IndexedDB, una API propia). El contrato es asíncrono justamente para permitir un backend.
3. **Un solo flujo de eventos para todos los cursos:** cada evento lleva `courseId`, así que el mismo store guarda todo.
4. **XP global = suma de XP de todos los cursos.** El motor calcula XP y nivel por curso y, con su curva (ADR del motor), un nivel global. Los rangos narrativos (`Level.grantsRank`) son por curso.
5. **Insignias globales del anfitrión:** puede definir las suyas con las mismas condiciones declarativas, en un "curso" contenedor propio, o calcularlas sobre el estado derivado.
6. **Verificación:** si un curso del anfitrión tiene prácticas verificables, su CLI emite recibos con el mismo esquema y el anfitrión los valida con `decodeReceipt` + `checkReceiptAgainstCourse` + su propio control de nonce.

## 7. Versionado

| Qué                     | Cómo se versiona                                                      |
| ----------------------- | --------------------------------------------------------------------- |
| Formato del manifiesto  | `CourseManifest.schemaVersion` (hoy `1`)                              |
| Contenido de un curso   | `CourseManifest.version` (semver). Va en cada evento y recibo         |
| Eventos de progreso     | `ProgressEvent.schemaVersion` (hoy `1`) con `progressEventMigrations` |
| Recibo                  | `VerificationReceipt.v` (hoy `2`; v1 se rechaza, ADR-0006)            |
| Exportación de progreso | `ProgressExport.format = 'reino-progress'`, `version: 1`              |

Regla para cambios de contenido: renombrar o borrar el id de una misión ya publicada es un cambio mayor del curso y requiere una tabla de alias (pendiente de diseñar, ADR futuro) para que los eventos viejos sigan apuntando a algo.
