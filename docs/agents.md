# Orquestación de subagentes

Cómo se reparte y se controla el trabajo en "Reino de la Nube". Las definiciones de los agentes están en [`.claude/agents/`](../.claude/agents/). El plan de tareas está en [`plan.md`](plan.md) y el estado vivo en [`status/BOARD.md`](status/BOARD.md).

El orquestador (Fable) planifica, define contratos, delega, integra y revisa. Los subagentes implementan. Un subagente **no ve la conversación del orquestador**: el brief es todo lo que tiene.

## Subagentes

| Agente | Modelo | Responsabilidad | Rutas que toca |
|---|---|---|---|
| `architect` | opus | Contratos, estructura del monorepo, tooling, ADRs, revisión de diseño | `packages/course-sdk/`, config raíz, `CLAUDE.md`, `docs/architecture.md`, `docs/adr/` |
| `aws-content-author` | opus | Teoría, quizzes, escenarios de terminal, misiones, jefes y temario, verificados contra docs oficiales | `packages/course-aws/` (contenido), `docs/syllabus-aws.md`, `docs/free-tier.md` |
| `aws-verifier-dev` | sonnet | CLI `aws-quest`, verificadores de solo lectura, política IAM mínima, tests con mocks | `packages/cli/`, verificadores y política IAM en `packages/course-aws/` |
| `engine-dev` | sonnet | Motor de gamificación: eventos, XP, rangos, insignias, rachas, `ProgressStore` | `packages/engine/`, ADR de la curva de XP |
| `ui-dev` | sonnet | Design system medieval, páginas web, terminal simulada, accesibilidad | `packages/ui/`, `apps/web/` |
| `qa-reviewer` | opus | Revisión de código y contenido contra criterios de aceptación, e2e, seguridad y costos. Solo lectura | Ninguna (corre comandos y reporta) |
| `docs-writer` | sonnet | READMEs, `course-authoring.md`, plantillas, CHANGELOG, `course-demo` | `README.md`, `docs/course-authoring.md`, `CHANGELOG.md`, `templates/`, `packages/course-demo/` |

Reglas comunes a todos (están en cada prompt): nada contra cuentas de AWS, verificadores de solo lectura, cero secretos y telemetría, no afirmar datos de AWS de memoria, `corepack pnpm`, sin commits ni cambios de rama salvo pedido, código en inglés y docs en español, y decir la verdad cuando algo no se pudo cumplir.

## Procedimiento de orquestación

1. **Contratos primero.** No se paraleliza nada hasta que `packages/course-sdk` esté aprobado (CHECKPOINT 1). Después, cada agente trabaja contra esos contratos.
2. **Un brief completo por tarea** (plantilla más abajo). Antes de enviarlo, comprobá que cada criterio de aceptación se pueda verificar con un comando o una inspección concreta.
3. **Asigná rutas disjuntas.** Dos tareas en paralelo no pueden tener rutas permitidas en común. Si las tienen, se serializan.
4. **Tareas de código en paralelo van en worktrees aislados.** El orquestador integra.
5. **Todo entregable pasa por `qa-reviewer`** antes de darse por terminado. El contenido de AWS se revisa además por precisión técnica y riesgo de costo.
6. **Mantené `docs/status/BOARD.md` al día:** fase, tarea, agente, estado y enlace a rama o commit.
7. **Toda decisión no trivial genera un ADR** corto (contexto, decisión, alternativas, consecuencias) en `docs/adr/`.
8. **Commits y ramas:** Conventional Commits, una rama por fase, merge a `main` al aprobarse el checkpoint. Los agentes no commitean salvo que el brief lo pida.
9. **Sin datos inventados sobre AWS.** Ante la duda, fuente oficial o consulta al usuario.
10. **Nada contra AWS.** Solo el usuario ejecuta misiones reales. Si algo pudiera generar costo, se frena y se pregunta.
11. **Cambio de contrato = escalar.** Si un agente necesita un campo nuevo en `course-sdk`, lo reporta; el orquestador decide con `architect`, actualiza contratos y reenvía briefs afectados.

## Plantilla de brief

Copiá, completá todo y borrá lo que no aplique. Sin criterios verificables, el brief no está listo.

```markdown
# Brief: <ID de tarea> — <título>

## Objetivo
<Qué tiene que existir al terminar y para qué, en 2 o 3 frases.>

## Contexto mínimo y qué leer
- Leé primero: `CLAUDE.md`, `PROMPT_FABLE.md` (secciones: <...>), `docs/plan.md` (tarea <ID>).
- Contratos relevantes: `packages/course-sdk/<archivo>`.
- Otros documentos: <rutas, con la sección exacta>.
- Decisiones ya tomadas que no se reabren: <lista corta>.
- Estado de dependencias: <qué ya está integrado y qué no>.

## Rutas
- Permitidas: <rutas>
- Prohibidas: <rutas; incluí siempre `packages/course-sdk/` salvo que sea la tarea>
- Worktree y rama: <ruta del worktree / rama, si aplica>

## Criterios de aceptación (verificables)
1. <Comando y resultado esperado, por ejemplo `corepack pnpm --filter engine test` en verde con cobertura >= 90 %>
2. <Comportamiento observable o archivo concreto>
3. <Restricciones: solo lectura, sin dependencias nuevas, i18n completo, etc.>

## Definición de terminado
- Todos los criterios cumplidos con evidencia.
- `corepack pnpm lint`, `typecheck` y `test` del paquete en verde.
- Nada fuera de las rutas permitidas.
- Sin commit ni cambio de rama (salvo: <...>).
- Informe entregado en el formato de abajo.

## Reglas duras
Nada contra AWS, solo lectura, cero secretos y telemetría, no afirmar datos de AWS de memoria, `corepack pnpm`. Si no podés cumplir algo, decilo.

## Formato de informe
1. Qué hiciste. 2. Archivos tocados. 3. Comandos ejecutados con resultado real. 4. Dudas. 5. Deuda y riesgos.
```

## Worktrees para tareas en paralelo

Cada agente que escribe código trabaja en su propio worktree para no pisar el árbol de otros.

1. Partí de la rama de la fase actualizada: `git worktree add ../wt-<tarea> -b task/<ID>-<slug> phase/<fase>`.
2. El brief indica la ruta del worktree. El agente trabaja ahí y solo en sus rutas permitidas. Antes de lanzar, corré `corepack pnpm install` en el worktree si hace falta.
3. Al terminar, `qa-reviewer` revisa ese mismo worktree.
4. El orquestador integra en la rama de fase (merge o cherry-pick, resolviendo conflictos), corre `lint`, `typecheck`, `test` y `validate:content` sobre el resultado integrado, y recién ahí cierra la tarea.
5. Limpieza: `git worktree remove ../wt-<tarea>` y borrar la rama de tarea integrada.

Las tareas de solo documentación o contenido en rutas sin solapamiento pueden compartir el árbol principal si el orquestador lo decide, pero un worktree propio es lo más seguro.

## Ciclo de una tarea

1. **Brief** y asignación. El orquestador pone la tarea en `BOARD.md` como "en curso".
2. **Implementación** del subagente. Devuelve su informe.
3. **Revisión:** el orquestador lee el informe y lanza `qa-reviewer` con el brief original y la rama. El revisor devuelve veredicto y hallazgos (bloqueante / importante / menor).
4. **Corrección:** los bloqueantes e importantes vuelven al agente con un brief de corrección. Se vuelve a revisar. Los menores se anotan como deuda.
5. **Integración:** el orquestador mergea, corre las verificaciones sobre el resultado integrado y comprueba que se respetaron las rutas.
6. **Tablero:** actualiza `docs/status/BOARD.md` (estado "terminada", enlace a rama o commit, deuda registrada). Si hubo una decisión, deja el ADR.

## Si una tarea falla dos veces

No insistas con el mismo brief.

1. Detené la tarea y marcala "bloqueada" en `BOARD.md`.
2. Diagnosticá con los informes: ¿falta contexto, el criterio de aceptación es ambiguo o imposible, hay un contrato mal diseñado, el modelo es insuficiente para el rol, o hay un problema de entorno?
3. Elegí una acción: reescribir el brief con el contexto que faltaba y criterios más chicos; dividir la tarea; resolver el contrato con `architect`; o hacerla vos si es un arreglo de integración.
4. Si después de ajustar el brief falla una tercera vez, escalá al usuario con: qué se intentó, evidencia (comandos y salidas), diagnóstico y opciones.
5. Registrá la lección (en el ADR, en `CLAUDE.md` o en el brief plantilla) si evita repetir el fallo.
