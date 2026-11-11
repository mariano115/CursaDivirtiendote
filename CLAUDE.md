# CLAUDE.md — Reino de la Nube

Plataforma educativa gamificada (RPG medieval). Primer curso: "AWS para programadores". Monorepo pnpm + Turborepo, TypeScript estricto, ESM. El motor y los contratos son agnósticos del curso: AWS solo vive en `course-aws` y en la CLI.

## Comandos

pnpm no está en el PATH: usá siempre `corepack pnpm`.

```bash
corepack pnpm install
corepack pnpm lint            # reglas de dependencias + ESLint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm validate:content
corepack pnpm format
corepack pnpm --filter @reino/course-sdk test   # un solo paquete
```

Antes de dar una tarea por terminada: `lint`, `typecheck`, `test`, `build` y `validate:content` en verde.

## Paquetes

| Paquete                                                            | Puede depender de                                                            |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `packages/course-sdk` — contratos, zod, validador, recibo, eventos | nada del workspace                                                           |
| `packages/engine` — XP, niveles, insignias, rachas                 | solo `course-sdk`                                                            |
| `packages/ui` — design system                                      | `course-sdk` (tipos), nunca un curso                                         |
| `packages/cli` — `aws-quest`                                       | `course-sdk`; carga cursos por su registro, no por import directo            |
| `packages/course-*` — cursos (`reinoCourse` en su package.json)    | `course-sdk`; nunca otro curso                                               |
| `apps/web` — Next.js                                               | todo lo anterior; un curso **solo** desde `apps/web/src/courses/registry.ts` |

Lo verifican `scripts/check-workspace-deps.mjs` (package.json) y `eslint.config.js` (imports). Además: `course-sdk` y `engine` no importan React, Next ni SDKs de nube; `course-sdk/src` (salvo `src/cli`) no usa módulos de Node; ningún import relativo sale de su paquete.

## Convenciones

- Código, identificadores, comentarios de código y commits en **inglés**. Documentación y contenido del curso en **español**.
- Commits con **Conventional Commits** (`feat(course-sdk): ...`, `fix(engine): ...`, `docs: ...`). Una rama por fase (`phase/fN-...`).
- TypeScript estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Sin `any`.
- Los tipos de datos se infieren de los esquemas zod de `course-sdk`. Cambiar un contrato requiere ADR.
- Ids en kebab-case. Marcadores de contenido `{{NOMBRE}}`. Toda decisión no trivial genera un ADR en `docs/adr/`.

## Reglas duras

1. **Nunca ejecutes comandos contra una cuenta de AWS** ni crees recursos. Los verificadores se prueban con mocks (`aws-sdk-client-mock`). Las misiones reales las ejecuta solo el usuario.
2. **Verificadores de solo lectura**: solo `Get*`, `List*`, `Describe*`, `Head*` y `SimulatePrincipalPolicy`. Cada verificador declara sus permisos en `requiredPermissions`. La CLI no borra ni crea nada.
3. **Cero secretos** en el repo: ni credenciales, ni ids de cuenta reales, ni `.env`.
4. **Sin telemetría**, en el producto y en el tooling (Turborepo corre con la telemetría desactivada vía `scripts/turbo.mjs`).
5. **Contenido de AWS con fuente oficial**: todo dato de servicios, límites o costos lleva link a documentación de AWS. Costos según `docs/free-tier.md`. Nada de la lista negra.
6. No reabras las decisiones de `PROMPT_FABLE.md` ni las aprobadas en los ADRs sin pasar por el orquestador.

## Dónde está cada cosa

| Documento                           | Contenido                                                   |
| ----------------------------------- | ----------------------------------------------------------- |
| `PROMPT_FABLE.md`                   | Requisitos del producto y decisiones tomadas                |
| `docs/plan.md`                      | Fases, tareas, asignación y criterios de aceptación         |
| `docs/status/BOARD.md`              | Tablero vivo                                                |
| `docs/architecture.md`              | Paquetes, dependencias y flujos                             |
| `docs/adr/`                         | Decisiones de arquitectura (índice en `docs/adr/README.md`) |
| `docs/syllabus-aws.md`              | Temario de los 5 niveles                                    |
| `docs/free-tier.md`                 | Capa gratuita vigente con fecha y fuentes                   |
| `docs/agents.md`, `.claude/agents/` | Subagentes y cómo se orquestan                              |
| `docs/design/`                      | Direcciones visuales                                        |
| `packages/course-sdk/README.md`     | Contratos y ejemplo mínimo de curso                         |

## Tablero (`docs/status/BOARD.md`)

- Una fila por tarea del plan: `ID | Tarea | Agente | Estado | Entregable`.
- Estados: `pendiente` · `en curso` · `en revisión` · `terminado` · `bloqueado`.
- Al empezar una tarea, pasala a `en curso`; al entregarla, a `en revisión` con el link al commit, PR o archivo. Solo pasa a `terminado` después de la revisión de `qa-reviewer`.
- Si trabajás en un worktree en paralelo, no edites el tablero: reportá el estado y lo actualiza el orquestador al integrar.
