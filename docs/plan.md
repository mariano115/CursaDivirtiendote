# Plan de trabajo — Reino de la Nube

Fuente de requisitos: [`PROMPT_FABLE.md`](../PROMPT_FABLE.md). Estado vivo: [`status/BOARD.md`](status/BOARD.md).

Orquestador: Fable. Hasta que existan las definiciones en `.claude/agents/` (tarea F1-03), los roles se ejecutan como agentes de propósito general con el modelo indicado.

## Reglas de ejecución

- Contratos primero: nada de F2 arranca hasta que `course-sdk` esté aprobado en el CHECKPOINT 1.
- Cada tarea se delega con un brief autocontenido: objetivo, archivos permitidos y prohibidos, criterios de aceptación, definición de terminado.
- Tareas de código en paralelo: un git worktree por agente. Fable integra.
- Toda tarea pasa por `qa-reviewer` antes de marcarse como terminada.
- Una rama por fase (`phase/f0-plan`, `phase/f1-foundations`, …), merge a `main` al aprobarse el checkpoint.
- Nadie ejecuta comandos contra una cuenta de AWS. Los verificadores se prueban con mocks.

## F0 — Descubrimiento y plan

| ID | Tarea | Rol (modelo) | Depende de | Aceptación |
|---|---|---|---|---|
| F0-01 | Verificar la capa gratuita vigente → `docs/free-tier.md` | investigación (Opus) | — | Cada límite con link oficial y fecha; dudas explícitas |
| F0-02 | Temario de los 5 niveles → `docs/syllabus-aws.md` | `aws-content-author` (Opus) | F0-01 | Cada misión con tipo, XP, servicios, modo, riesgo de costo, verificación y limpieza |
| F0-03 | Plan y tablero → `docs/plan.md`, `docs/status/BOARD.md` | Fable | — | Este documento |
| F0-04 | Revisión cruzada temario vs capa gratuita | Fable | F0-01, F0-02 | Ninguna misión usa algo de la lista negra |

🛑 CHECKPOINT 0: aprobación de plan y temario.

## F1 — Fundaciones

| ID | Tarea | Rol (modelo) | Depende de | Aceptación |
|---|---|---|---|---|
| F1-01 | Monorepo pnpm + Turborepo, TS estricto, ESLint, Prettier, Vitest, scripts raíz | `architect` (Opus) | CP0 | `pnpm i && pnpm lint && pnpm typecheck && pnpm test` en verde |
| F1-02 | `CLAUDE.md`, `docs/architecture.md`, ADR-0001 (monorepo), ADR-0002 (event sourcing del progreso), ADR-0003 (verificación por CLI y recibo) | `architect` (Opus) | F1-01 | Documentos completos y coherentes con el código |
| F1-03 | `.claude/agents/*.md` (7 subagentes) + `docs/agents.md` | `docs-writer` (Sonnet) | F1-01 | Frontmatter válido, herramientas mínimas |
| F1-04 | `packages/course-sdk`: tipos, esquemas zod, validador, `validate:content` | `architect` (Opus) | F1-01 | Tests de esquemas; rechaza ids duplicados, prerrequisitos inexistentes, i18n incompleto |
| F1-05 | `packages/engine`: eventos, reducción a progreso, curva de XP, rangos, insignias, rachas, `ProgressStore` en memoria | `engine-dev` (Sonnet) | F1-04 | Cobertura de tests ≥ 90 %; sin dependencias de React ni AWS; ADR-0005 (curva de XP) |
| F1-06 | 2 o 3 direcciones visuales medievales (paleta, tipografía, componente de ejemplo) | `ui-dev` (Sonnet) | CP0 | Página comparativa visible en el navegador |
| F1-07 | Revisión de F1 | `qa-reviewer` (Opus) | F1-01…05 | Informe sin bloqueantes |

F1-04 corre antes que F1-05. F1-03 y F1-06 corren en paralelo con F1-04.

🛑 CHECKPOINT 1: aprobación de contratos y elección visual.

## F2 — Rebanada vertical (N0 de punta a punta)

| ID | Tarea | Rol (modelo) | Depende de | Aceptación |
|---|---|---|---|---|
| F2-01 | `packages/ui`: tokens y componentes base según la dirección elegida | `ui-dev` (Sonnet) | CP1 | Claro/oscuro, foco visible, contraste AA |
| F2-02 | `apps/web`: registro de cursos, mapa, lección MDX, quiz, perfil, exportar/importar, i18n, `ProgressStore` local | `ui-dev` (Sonnet) | F2-01 | Funciona con un curso de fixtures; export estático compila |
| F2-03 | Terminal simulada (motor de fixtures + componente) | `ui-dev` (Sonnet) | F2-01 | Los escenarios se definen como datos en el curso |
| F2-04 | `packages/cli`: `doctor`, `list`, `verify`, recibo | `aws-verifier-dev` (Sonnet) | CP1 | Solo lectura comprobada por test (lista blanca de comandos del SDK); sin telemetría |
| F2-05 | Página `/claim`: validación del recibo y registro del evento | `ui-dev` (Sonnet) | F2-02, F2-04 | Recibo inválido o repetido se rechaza con mensaje claro |
| F2-06 | Contenido N0: pergaminos, quizzes, escenarios de terminal, misiones, jefe | `aws-content-author` (Opus) | CP1 | Pasa `validate:content`; costos según `free-tier.md` |
| F2-07 | Verificadores N0 + política IAM mínima del perfil verificador | `aws-verifier-dev` (Sonnet) | F2-04, F2-06 | Tests con `aws-sdk-client-mock` para caso feliz y cada fallo |
| F2-08 | Integración, e2e mínimo, revisión | Fable + `qa-reviewer` (Opus) | todas | Flujo lección → quiz → misión → claim → subir de nivel |

F2-01/02/03, F2-04 y F2-06 corren en paralelo en worktrees separados.

🛑 CHECKPOINT 2: demo de N0 con pasos para probarlo.

## F3 — Nivel 1 (S3 + CloudFront)

| ID | Tarea | Rol (modelo) | Aceptación |
|---|---|---|---|
| F3-01 | Contenido N1 y jefe "El Dragón del Bucket Público" | `aws-content-author` (Opus) | Pasa `validate:content` |
| F3-02 | Verificadores y limpiezas de N1 | `aws-verifier-dev` (Sonnet) | Tests con mocks |
| F3-03 | Insignias, celebraciones, árbol de habilidades | `engine-dev` + `ui-dev` (Sonnet) | Respeta `prefers-reduced-motion` |
| F3-04 | Revisión técnica y de costos | `qa-reviewer` (Opus) | Informe sin bloqueantes |

🛑 CHECKPOINT 3: demo de N1.

## F4 — Endurecimiento y prueba de desacople

| ID | Tarea | Rol (modelo) | Aceptación |
|---|---|---|---|
| F4-01 | `docs/course-authoring.md` + plantillas | `docs-writer` (Sonnet) | — |
| F4-02 | `course-demo` creado solo con la guía | `docs-writer` (Sonnet), sin otro contexto | `git diff` no toca `engine` ni `apps/web` salvo el registro |
| F4-03 | E2E Playwright del flujo principal | `qa-reviewer` (Opus) | En verde |
| F4-04 | Auditoría de accesibilidad, seguridad de la CLI y costos | `qa-reviewer` (Opus) | Hallazgos corregidos o registrados como deuda |
| F4-05 | READMEs, CHANGELOG, próximos pasos | `docs-writer` (Sonnet) | — |

🛑 CHECKPOINT 4: entrega final.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| La capa gratuita cambia y una misión empieza a costar | `free-tier.md` con fecha; `costRisk` por misión; revisión de costos en F3 y F4 |
| Los verificadores no se pueden probar contra AWS real | Mocks en tests; la prueba real la hace el usuario en los checkpoints 2 y 3 |
| El recibo es falsificable | Aceptado y documentado: todo es local, el objetivo es aprender |
| Contratos mal diseñados obligan a rehacer | Checkpoint 1 dedicado; `course-demo` valida el desacople |
| Agentes en paralelo pisan los mismos archivos | Worktrees y lista de archivos permitidos por brief |
