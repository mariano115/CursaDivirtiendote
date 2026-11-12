# Decisiones de arquitectura (ADR)

Cada decisión no trivial queda registrada en un ADR corto con **contexto, decisión, alternativas y consecuencias**. Los ADR no se editan una vez aceptados: si una decisión cambia, se escribe uno nuevo que reemplaza al anterior y se actualiza el estado de ambos.

Nombre de archivo: `NNNN-titulo-en-kebab-case.md`, numeración correlativa.

| #                                                      | Título                                               | Estado                                              | Fecha      |
| ------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------- | ---------- |
| [0001](0001-monorepo-pnpm-turborepo.md)                | Monorepo con pnpm workspaces y Turborepo             | Aceptado                                            | 2026-11-10 |
| [0002](0002-progreso-por-eventos.md)                   | Progreso derivado de eventos                         | Aceptado                                            | 2026-11-10 |
| [0003](0003-verificacion-por-cli-y-recibo.md)          | Verificación por CLI local y recibo                  | Aceptado; recibo y aceptación reemplazados por 0006 | 2026-11-10 |
| [0004](0004-contrato-de-curso-y-ajustes-del-alumno.md) | Contrato de curso y ajustes del alumno               | Aceptado (CHECKPOINT 1); modificado por 0006, 0007  | 2026-11-10 |
| [0005](0005-curva-de-xp-y-nivel-global.md)             | Curva de XP y nivel global                           | Aceptado (CHECKPOINT 1)                             | 2026-11-11 |
| [0006](0006-recibo-v2-y-conciliacion.md)               | Recibo v2, canal de ajustes y conciliación con curso | Aceptado                                            | 2026-11-11 |
| [0007](0007-carga-de-cursos-en-la-cli.md)              | Carga de cursos en la CLI                            | Aceptado                                            | 2026-11-11 |
| [0010](0010-cli-aws-quest.md)                          | CLI `aws-quest`: salida, errores, red y navegador    | Propuesto                                           | 2026-11-11 |

> Nota: `docs/plan.md` reservaba el número 0004 para la curva de XP del motor (F1-05). Ese ADR pasa a ser el **0005**.

## Plantilla

```markdown
# NNNN. Título

- **Estado:** Propuesto | Aceptado | Reemplazado por NNNN
- **Fecha:** AAAA-MM-DD
- **Tarea:** F?-??

## Contexto

## Decisión

## Alternativas consideradas

## Consecuencias
```
