# 0004. Contrato de curso y ajustes del alumno

- **Estado:** Propuesto (se aprueba en el CHECKPOINT 1); modificado por [0006](0006-recibo-v2-y-conciliacion.md) (`freeTier` → `costNotes`, eventos) y [0007](0007-carga-de-cursos-en-la-cli.md) (entrada `runtime`)
- **Fecha:** 2026-11-10
- **Tarea:** F1-04

## Contexto

`PROMPT_FABLE.md` trae un boceto de contratos (`CourseManifest`, `Level`, `Mission`, `Verifier`, `CheckResult`, `ProgressEvent`, `ProgressStore`). El temario (`docs/syllabus-aws.md`) mostró que ese boceto no alcanza para expresar las 64 misiones: hay cinco tipos de cuenta con variantes de misión, checks que no aplican a algunas cuentas, checks de red, misiones prácticas sin recursos que limpiar, prácticas de consola con CLI permitida e insignias con condiciones que dependen de checks concretos. El usuario aprobó las recomendaciones D1 a D15 del temario; D3, D4, D5, D6 y D11 afectan al contrato.

Restricción central: el SDK y el motor **no saben de AWS**. El "tipo de cuenta" es un concepto del curso.

## Decisión

Contrato en `@reino/course-sdk`, con esquemas zod como única fuente de verdad (los tipos se infieren con `z.infer`) y objetos estrictos (una clave desconocida es un error, para atrapar errores de tipeo en el contenido).

### Ajustes del alumno (generalización de D3)

- El curso declara `settings: LearnerSetting[]`: `choice` (opciones cerradas, p. ej. tipo de cuenta `A`, `B-free`, `B-paid`, `C-free`, `C-paid`) o `text` (con `pattern`, p. ej. la región). Cada uno puede tener valor por defecto y un `placeholder` (`{{REGION}}`) que el contenido y la terminal simulada interpolan.
- Una lección los recoge con `declaresSettings: { settings, wizard? }`. El `wizard` opcional es un cuestionario declarativo (preguntas → resultado) para derivar el tipo de cuenta a partir de tres preguntas simples, sin código del curso en la web.
- El progreso registra el genérico `setting.recorded { key, value }`. El motor no interpreta valores.
- Condiciones: lista de `{ setting, in }` / `{ setting, notIn }` que deben cumplirse todas. Se usan en `CheckDefinition.appliesWhen` y `optionalWhen`, `MissionVariant.when` y `SelfCheck.appliesWhen`. La evaluación es pura (`matchesConditions`, `resolveSettings`).

### Misiones

- `Mission` es una unión discriminada por `kind` con el payload propio de cada tipo: `lesson` (`content`, `declaresSettings?`), `quiz` (`quiz`), `terminal-sim` (`terminal`), `practice` (`content`, `practice`) y `boss` (`content`, `creature`, `challenge`).
- `Level.missions` no admite `boss`; el jefe va en `Level.boss`, que es **opcional** para que un curso mínimo (como `course-demo`) no esté obligado a tener uno. El reto del jefe es una práctica verificada o, para cursos sin plataforma, un quiz.
- `Level.region` (mapa) y `Level.grantsRank` (rango narrativo) son datos del curso. El rango inicial va en `theme.startingRank`.
- `MissionVariant` (`when`, `support: full | partial | unsupported`, `notes`, `content?`) expresa las tablas de compatibilidad por tipo de cuenta.

### Quizzes y terminal simulada (como datos)

- Preguntas `choice` (única o múltiple, con feedback por opción), `order` (el orden declarado es el correcto) y `fill-command` (plantilla con huecos `[[id]]`).
- Pistas con costo de XP y piso: `HintPolicy { defaultXpCost, xpFloor }`, costo opcional por pista y `xpAfterHints` puro.
- `TerminalScenario`: pasos con comandos aceptados (`exact` o `regex` anclada, sobre el comando normalizado), salida simulada (`stdout`, `stderr`, `exitCode`), pistas, trampas (errores deliberados con feedback), comandos ambientales y `fixtures` para los marcadores.

### Práctica (D6, D11)

- `PracticeBlock`: `mode` principal (`console | cli | sdk | iac`) + `consoleAllowed`, `costRisk`, `freeTier { services, notes }`, `costEstimate?`, `maxLifetimeMinutes?`, `verifierId`, `teardown?` y `selfChecks?` (autodeclaraciones sin XP, para lo que no se puede leer, como el _spend limit_).
- `teardown` es opcional; `validateCourse` lo exige si `costRisk !== 'none'`.

### Verificación (D4, D5)

Ver ADR-0003. `VerifierSpec` (datos) + `Verifier` (spec + `run`), `CheckResult.status` de tres valores, `CheckDefinition.source: 'api' | 'local' | 'network'`, `readOnly: true` y `requiredPermissions` por verificador, parámetros (`--param`) declarados.

### Insignias

`BadgeDefinition.condition`: un átomo o una combinación `all` / `any` de un nivel. Átomos: misión o nivel completados, limpieza verificada (de una misión o de todo un nivel), checks concretos aprobados en un recibo, cantidad de verificaciones, quizzes perfectos de un nivel, completados sin pistas, racha, ajuste registrado y XP total. Cubren las insignias de la sección 9 del temario.

### Validador

`validateCourse(manifest, { verifiers, isReadOnlyPermission })` devuelve problemas con `rule`, `severity`, `path` y `message`. Las reglas incluyen todas las del pedido (ids únicos en todo el curso, prerrequisitos existentes y sin ciclos, misiones alcanzables, verificadores implementados, `teardown` según `costRisk`, i18n completo, habilidades e insignias existentes, ajustes existentes, XP positivo) y otras de consistencia (valores de ajustes válidos, propósito del verificador, checks referenciados por insignias, piso de pistas, respuestas de quiz, huecos de comandos, regex que compilan, permisos de solo lectura según el predicado del curso).

## Cambios respecto del boceto de `PROMPT_FABLE.md`

| Boceto                                       | Contrato                                                                                                   | Por qué                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `CheckResult.passed: boolean`                | `status: 'passed' \| 'failed' \| 'skipped'` + `severity` + `skipReason`                                    | D4: "no aplica" no es "falló"                                                           |
| Sin noción de situación del alumno           | `settings` del curso + `setting.recorded` + condiciones                                                    | D3 generalizado sin que el motor sepa de AWS                                            |
| `Mission` con `practice?` opcional           | Unión discriminada por `kind` con payload por tipo                                                         | Cada tipo tiene datos distintos; el compilador obliga a manejarlos                      |
| `Level.boss: Mission`                        | `Level.boss?: BossMission` con `creature` y `challenge`                                                    | Jefe tipado; cursos mínimos sin jefe                                                    |
| `mode: 'console' \| 'cli' \| 'sdk' \| 'cdk'` | `mode: 'console' \| 'cli' \| 'sdk' \| 'iac'` + `consoleAllowed`                                            | D11; `cdk` es de AWS y el SDK es agnóstico (CDK es la herramienta de IaC del curso AWS) |
| `freeTier.costRisk`                          | `costRisk` al nivel de `practice`, más `costEstimate` y `maxLifetimeMinutes`                               | El riesgo gobierna reglas del validador; el costo estimado lo pide el temario           |
| `teardown` obligatorio                       | `teardown?`, exigido por el validador si `costRisk !== 'none'`                                             | D6                                                                                      |
| `Verifier` con `run`                         | `VerifierSpec` (datos) + `Verifier` (spec + `run`), `readOnly: true`, checks declarados con `source`       | La web muestra checks sin el SDK de AWS; D5 (checks de red)                             |
| `VerifyContext` sin definir                  | `VerifyContext<TServices>` genérico: ajustes, parámetros, plan de checks, red anónima, servicios del curso | El SDK no importa ningún SDK de nube                                                    |
| `ProgressEvent` en `engine`                  | En `course-sdk`, con `schemaVersion`, `id`, `courseVersion` y 8 tipos                                      | Lo comparten motor, web y anfitriones (ADR-0002)                                        |
| `ContentRef` sin definir                     | `{ format: 'mdx' \| 'md', src: I18nText }` (ruta por idioma)                                               | El validador comprueba i18n también en las rutas                                        |
| —                                            | `locales` declarados por el curso, `schemaVersion` del manifiesto                                          | i18n completo verificable; versionado del formato                                       |

## Alternativas consideradas

- **`MissionKind` `onboarding`** para la declaración de linaje: amplía el contrato por un único caso (descartado en D3).
- **Tipo de cuenta como enum en el SDK:** acopla el SDK a AWS.
- **Condiciones recursivas (árbol `and`/`or`/`not`):** más expresivas, pero sin caso de uso en el temario; las listas conjuntivas con `in`/`notIn` alcanzan y los tipos se infieren sin anotaciones manuales.
- **`modes: Mode[]`** (D11 opción b): más complejo para la UI sin beneficio real.

## Consecuencias

- Los cursos se escriben en TypeScript con `defineCourse` y se validan en `pnpm validate:content`.
- Un paquete de curso se declara con el campo `reinoCourse` en su `package.json` y exporta `manifest` y `verifierSpecs` desde entradas aptas para el navegador.
- Las rutas de contenido se validan como texto por idioma, pero la existencia de los archivos MDX todavía no se comprueba (pendiente para F2, cuando exista el primer curso).
- Cualquier cambio de este contrato después del CHECKPOINT 1 requiere un ADR nuevo.
