# Reino de la Nube

Plataforma web educativa gamificada con temática de RPG medieval. El alumno es un aprendiz que asciende de rango completando misiones: lecciones, quizzes, terminal simulada y prácticas reales que verifica con una CLI de solo lectura. El primer curso es **"AWS para programadores"**.

La plataforma está pensada para integrarse en un sitio más grande con muchos cursos y XP global: el motor de gamificación no sabe nada de AWS y cada curso es un paquete que cumple un contrato.

## Requisitos

- Node 24 (ver `.nvmrc`).
- pnpm 12 a través de Corepack (no hace falta instalarlo globalmente).

## Arranque

```bash
corepack pnpm install
corepack pnpm build
corepack pnpm test
```

| Script                           | Qué hace                                                                  |
| -------------------------------- | ------------------------------------------------------------------------- |
| `corepack pnpm dev`              | Compilación en modo watch de todos los paquetes (y la web, cuando exista) |
| `corepack pnpm build`            | Compila todo con Turborepo                                                |
| `corepack pnpm lint`             | Reglas de dependencias del workspace + ESLint                             |
| `corepack pnpm typecheck`        | TypeScript estricto en todos los paquetes                                 |
| `corepack pnpm test`             | Vitest en todos los paquetes                                              |
| `corepack pnpm validate:content` | Valida todos los cursos contra los contratos                              |
| `corepack pnpm format`           | Prettier                                                                  |

## Mapa de paquetes

| Paquete                                                            | Estado         | Qué es                                                                                 |
| ------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------- |
| [`packages/course-sdk`](packages/course-sdk) (`@reino/course-sdk`) | F1             | Contratos: tipos, esquemas zod, validador, recibo de verificación, eventos de progreso |
| [`packages/engine`](packages/engine) (`@reino/engine`)             | F1 (esqueleto) | Motor de gamificación: XP, niveles, insignias, rachas. TS puro                         |
| `apps/web`                                                         | F2             | Next.js: mapa, lecciones, misiones, perfil, `/claim`                                   |
| `packages/ui`                                                      | F2             | Design system medieval                                                                 |
| `packages/cli`                                                     | F2             | CLI `aws-quest`: `doctor`, `list`, `verify` (solo lectura)                             |
| `packages/course-aws`                                              | F2-F3          | Curso "AWS para programadores"                                                         |
| `packages/course-demo`                                             | F4             | Curso mínimo que prueba el desacople                                                   |

Agregar un paquete es crear su carpeta en `apps/` o `packages/` con su `package.json`.

## Documentación

- [`CLAUDE.md`](CLAUDE.md): reglas operativas del repo (para personas y agentes).
- [`docs/architecture.md`](docs/architecture.md): arquitectura, dependencias y flujos.
- [`docs/adr/`](docs/adr/README.md): decisiones de arquitectura.
- [`docs/syllabus-aws.md`](docs/syllabus-aws.md): temario del curso de AWS.
- [`docs/free-tier.md`](docs/free-tier.md): capa gratuita vigente, con fuentes.
- [`docs/plan.md`](docs/plan.md) y [`docs/status/BOARD.md`](docs/status/BOARD.md): plan y tablero.
