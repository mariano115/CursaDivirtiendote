# Fase 2 — plan atómico

Reemplaza la sección F2 de [`plan.md`](plan.md) desde el 2026-11-16. Motivo: las tareas grandes agotaban el límite de uso y cargaban demasiado contexto en un solo agente.

## Reglas

1. **Una tarea = un commit.** Alcance de un área de un paquete, pensada para terminar en una sola corrida corta.
2. **Brief corto y autocontenido:** objetivo, hasta 6 archivos para leer, archivos que puede tocar, criterio de aceptación comprobable con un comando. Nada de "leé todo el repo".
3. **Informe corto:** hasta 15 líneas (qué hizo, comando y resultado, dudas). El detalle queda en el código y en el commit.
4. **Modelo por dificultad:** Sonnet 5.5 por defecto; Opus 5.5 cuando hay diseño, seguridad, precisión técnica de AWS o integración entre paquetes. Fable solo orquesta: divide, redacta briefs, integra y verifica.
5. **Concurrencia:** como máximo 2 tareas a la vez, y solo si tocan archivos disjuntos. Trabajan directo sobre `phase/f2-vertical-slice`; sin worktrees salvo W-01.
6. **Verificación del orquestador tras cada tarea:** `lint`, `typecheck`, `test`, `build`, `validate:content`, `format:check`. Si falla, la tarea vuelve al mismo agente con el error.
7. **Nadie cambia `course-sdk` fuera de las tareas S.** Si una tarea lo necesita, lo reporta.
8. **Nunca se ejecuta nada contra AWS.**

## Estado de partida

| Pieza                         | Estado                                                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/cli` (`aws-quest`)  | Terminada e integrada. 138 tests. Sin cursos registrados                                                                                                                                                                  |
| `packages/course-aws` nivel 0 | Contenido terminado e integrado: 12 misiones, 4 specs de verificadores, política IAM, 99 tests. El `runtime` es un stub que nunca aprueba                                                                                 |
| `packages/ui`                 | Design system de la dirección C, commiteado en la rama `worktree-agent-aac2af172ced18031`. Sin integrar                                                                                                                   |
| `apps/web`                    | A medias en esa misma rama (commit WIP `30fb21b`): hay infraestructura (carga de MDX, store local, i18n, curso de fixtures, lógica de quiz, terminal y reclamo, carcasa) pero no hay ninguna página, ni tests, ni compila |
| Revisión de calidad           | Pendiente para CLI, contenido y web                                                                                                                                                                                       |

## Tareas

Estados: ⬜ pendiente · 🔄 en curso · ✅ terminada. `Dep.` = tareas que deben estar terminadas antes.

### W — Web

| ID   | Tarea                                                                                                                                                                                                                             | Modelo | Dep.       | Aceptación                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- | --------------------------------------------------------------------- |
| W-01 | Estabilizar lo existente: `app/layout` + página de inicio mínima con la carcasa; que `packages/ui` y `apps/web` pasen lint, tipos y build con export estático. Sin funciones nuevas. En el worktree de la web; después se integra | Sonnet | —          | Los 6 comandos en verde; `dev` muestra la carcasa en `localhost:3000` |
| W-02 | Tests de la lógica ya escrita: `quiz-logic`, `terminal-logic`, `claim.ts`, y `local-storage-store` con la suite de conformidad del motor                                                                                          | Sonnet | W-01       | Tests en verde; cada motivo de rechazo de `claim.ts` cubierto         |
| W-03 | Tests del pipeline de contenido: componentes MDX, `<When>`, marcadores, plugin remark                                                                                                                                             | Sonnet | W-01       | Tests en verde                                                        |
| W-04 | Página de inicio: mapa del reino con estandartes por nivel, estados y siguiente misión                                                                                                                                            | Sonnet | W-01       | Se ve con el curso de fixtures; test de render                        |
| W-05 | Página de nivel: lista de misiones con tipo, XP, estado y prerrequisitos faltantes                                                                                                                                                | Sonnet | W-01       | Ídem                                                                  |
| W-06 | Página de lección: render del MDX del curso con export estático, marcar como leída, evento de progreso. ADR 0008                                                                                                                  | Opus   | W-03       | Una lección del fixture se lee y se completa; build estático en verde |
| W-07 | Asistente de ajustes del alumno dentro de la lección (`declaresSettings` / `wizard`)                                                                                                                                              | Sonnet | W-06       | Registrar un ajuste cambia lo que muestra `<When>`                    |
| W-08 | Interfaz de quiz sobre `quiz-logic`: tres tipos de pregunta, feedback, pistas, puntaje                                                                                                                                            | Sonnet | W-02       | Quiz del fixture se aprueba y da XP una vez                           |
| W-09 | Terminal simulada: componente sobre `terminal-logic`, historial, teclado, `aria-live`                                                                                                                                             | Sonnet | W-02       | Escenario del fixture se completa                                     |
| W-10 | Página de práctica y jefe: pasos, bloque de costo, variantes, checks, comando de verificación y de limpieza, autodeclaraciones                                                                                                    | Sonnet | W-06       | El comando mostrado coincide con `formatShellCommand`                 |
| W-11 | Página `/claim`: conecta `claim.ts` con los constructores del motor; mensaje por cada rechazo; advertencias                                                                                                                       | Opus   | W-02, W-10 | Recibo válido completa la misión una vez; repetido se rechaza         |
| W-12 | Perfil: rango, nivel, XP, racha, insignias, habilidades, ajustes editables                                                                                                                                                        | Sonnet | W-04       | Test de render con progreso de ejemplo                                |
| W-13 | Perfil: exportar, importar (con rechazados y conflictos) y reiniciar. ADR 0009                                                                                                                                                    | Sonnet | W-12       | Exportar → reiniciar → importar restaura el estado                    |
| W-14 | Celebraciones y conmutador de tema persistente; `prefers-reduced-motion`                                                                                                                                                          | Sonnet | W-11       | Test de que no anima con movimiento reducido                          |
| W-15 | Registrar `@reino/course-aws` en la web y cargar sus MDX                                                                                                                                                                          | Sonnet | W-06, W-10 | Las 12 misiones de N0 abren sin error; build en verde                 |
| W-16 | E2E con Playwright del flujo principal sobre el fixture                                                                                                                                                                           | Opus   | W-04…W-14  | E2E en verde, o escrito y declarado si no hay navegadores             |
| W-17 | Pasada de accesibilidad y responsive con capturas en 1280 y 360 px, ambos temas                                                                                                                                                   | Sonnet | W-15       | Sin scroll horizontal; axe sin errores graves                         |
| W-18 | README de la web: cómo levantarla y cómo registrar un curso                                                                                                                                                                       | Sonnet | W-15       | —                                                                     |

### S — Contratos (pedidos de la CLI y del contenido)

| ID   | Tarea                                                                                                                                 | Modelo | Dep. | Aceptación                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | ------------------------------------------- |
| S-01 | Checks de red: URL tipada en el resultado y `followRedirects` opcional. ADR 0011                                                      | Opus   | —    | Tests del SDK; sin romper cursos existentes |
| S-02 | Ganchos opcionales del runtime del curso: `classifyError`, `diagnose` y `describeSubject` con etiqueta y marca de sensible. Mismo ADR | Opus   | S-01 | Ídem                                        |
| S-03 | La CLI adopta S-01 y S-02 (reemplaza la convención `details.url` y la heurística de acceso denegado cuando el curso clasifica)        | Sonnet | S-02 | Tests de la CLI en verde                    |

Se posterga, por no ser necesario para el MVP: códigos de error estables en `parseSettingArgs`, y niveles sin misiones en el manifiesto.

### V — Verificadores reales del nivel 0 (`packages/course-aws/src/verifiers`)

| ID   | Tarea                                                                                                                                                                                                                                | Modelo | Dep.             | Aceptación                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ---------------- | --------------------------------------------------------------- |
| V-01 | Base del runtime: `createServices` con clientes de AWS SDK v3 según perfil y región, `describeSubject` (STS), `classifyError`, arnés de tests con `aws-sdk-client-mock`, y test que falla si se usa un comando que no sea de lectura | Opus   | S-02             | Tests en verde; ningún comando de escritura importado           |
| V-02 | Verificador de `n0-m07` (identidad verificadora) con tests de caso feliz y de cada fallo                                                                                                                                             | Sonnet | V-01             | Cada check de la spec tiene test de aprobado y de fallado       |
| V-03 | Verificador de `n0-m08` (root, MFA, access keys)                                                                                                                                                                                     | Sonnet | V-01             | Ídem                                                            |
| V-04 | Verificador de `n0-m10` (presupuesto bruto y alarma de facturación)                                                                                                                                                                  | Sonnet | V-01             | Ídem                                                            |
| V-05 | Verificador de `n0-boss`                                                                                                                                                                                                             | Sonnet | V-02, V-03, V-04 | Ídem                                                            |
| V-06 | Registrar `course-aws` en la CLI, `diagnose` para `doctor`, y prueba del binario con mocks                                                                                                                                           | Sonnet | V-05, S-03       | `aws-quest list` muestra las 4 misiones verificables            |
| V-07 | Contrastar cada comando `aws-quest` que aparece en el contenido con las opciones reales de la CLI y corregir el contenido                                                                                                            | Sonnet | V-06             | Test que extrae los comandos de los MDX y los parsea con la CLI |

### Q — Revisión y cierre

| ID       | Tarea                                                                                         | Modelo        | Dep.  | Aceptación                             |
| -------- | --------------------------------------------------------------------------------------------- | ------------- | ----- | -------------------------------------- |
| Q-01     | Revisión técnica y de costos de las 5 lecciones y 2 quizzes de N0                             | Opus          | —     | Hallazgos clasificados, con fuente     |
| Q-02     | Revisión técnica y de costos de las 3 prácticas, el jefe, las specs y la política IAM         | Opus          | —     | Ídem, con foco en la variante `B-free` |
| Q-03     | Revisión de la CLI (seguridad y comportamiento)                                               | Sonnet        | S-03  | Hallazgos clasificados                 |
| Q-04     | Revisión de los verificadores: solo lectura, mapeo de errores, falsos aprobados               | Opus          | V-05  | Ídem                                   |
| Q-05     | Revisión de la web contra el contrato de integración                                          | Sonnet        | W-15  | Ídem                                   |
| Q-0x-fix | Una tarea de corrección por cada grupo de hallazgos                                           | según el caso | —     | Tests que fallan sin el arreglo        |
| D-01     | Guía de prueba del CHECKPOINT 2: pasos exactos para jugar N0 en local con una cuenta `B-free` | Sonnet        | todas | Un tercero puede seguirla sin contexto |

## Orden de ejecución

Tres carriles que no se pisan (web, contratos y verificadores, revisión de contenido), con dos tareas a la vez como máximo:

1. W-01 ‖ Q-01
2. W-02 ‖ S-01
3. W-03 ‖ S-02
4. W-04 ‖ Q-02
5. W-05 ‖ S-03
6. W-06 ‖ V-01
7. W-07 ‖ V-02
8. W-08 ‖ V-03
9. W-09 ‖ V-04
10. W-10 ‖ V-05
11. W-11 ‖ V-06
12. W-12 ‖ V-07
13. W-13 ‖ Q-03
14. W-14 ‖ Q-04
15. W-15, después W-16 ‖ W-18, después W-17 ‖ Q-05
16. Correcciones de las revisiones, D-01 y 🛑 CHECKPOINT 2

Las correcciones de Q-01 y Q-02 se intercalan en el carril de contenido apenas estén los hallazgos.
