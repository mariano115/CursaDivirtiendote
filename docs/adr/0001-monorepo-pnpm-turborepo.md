# 0001. Monorepo con pnpm workspaces y Turborepo

- **Estado:** Aceptado
- **Fecha:** 2026-11-10
- **Tarea:** F1-01

## Contexto

El stack (pnpm + Turborepo + TypeScript estricto + Next.js) viene fijado por `PROMPT_FABLE.md`. Falta decidir cómo se organiza: qué paquetes hay, cómo se comparten las configuraciones y cómo se hacen cumplir las reglas de dependencia que sostienen el desacople (el motor no sabe de AWS; la web solo ve los cursos a través de un registro).

El entorno de desarrollo usa Node 24 y pnpm 12 a través de Corepack, sin pnpm en el PATH.

## Decisión

- **Workspaces:** `apps/*` y `packages/*` en `pnpm-workspace.yaml`. Agregar un paquete es crear su carpeta. En F1 existen `packages/course-sdk` (contratos) y `packages/engine` (esqueleto).
- **Paquetes internos con build:** cada paquete compila con `tsc` a `dist/` y exporta `dist/*.js` + `.d.ts` mediante `exports`. Turborepo ordena las tareas (`typecheck`, `lint`, `test` y `dev` dependen de `^build`) y cachea.
- **TypeScript:** `tsconfig.base.json` compartido con `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `module`/`moduleResolution` `NodeNext` y ESM (`"type": "module"`). TypeScript 6.0 (la 7 todavía no es compatible con typescript-eslint).
- **Calidad:** ESLint 10 en flat config con `typescript-eslint` (`strictTypeChecked` + `stylisticTypeChecked`), Prettier y Vitest por paquete.
- **Reglas de dependencia verificables:**
  - `scripts/check-workspace-deps.mjs` revisa las dependencias declaradas (`course-sdk` sin dependencias internas; `engine` solo `course-sdk`; nadie salvo `apps/web` depende de un curso; un curso no depende de otro).
  - `eslint.config.js` revisa los imports: `no-restricted-imports` por paquete (incluye prohibir React, Next y SDKs de nube en contratos y motor, y módulos de Node en `course-sdk/src`) y la regla local `reino/no-cross-package-relative`.
  - La única excepción para importar cursos es `apps/web/src/courses/registry.ts`.
- **Sin telemetría:** los scripts llaman a Turborepo a través de `scripts/turbo.mjs`, que fija `TURBO_TELEMETRY_DISABLED=1`.
- **pnpm como devDependency:** Turborepo necesita encontrar el binario `pnpm`; como solo existe vía Corepack, se fija `pnpm@12.18.0` como devDependency (sin scripts de instalación, `allowBuilds: { pnpm: false }`) y `packageManager` en la raíz.

## Alternativas consideradas

- **Exportar el código fuente TS sin build** (paquetes "just-in-time"): menos pasos en desarrollo, pero obliga a que Next, Vitest y la CLI transpilen paquetes ajenos y complica publicar la CLI. Se puede revisar más adelante con una condición de export personalizada.
- **TypeScript project references:** útil en repos grandes; agrega configuración que hoy no paga.
- **eslint-plugin-boundaries / dependency-cruiser:** más potentes para reglas de capas, pero suman dependencias. Las reglas actuales se expresan bien con `no-restricted-imports` y una regla local de 30 líneas.
- **Nx:** más funcionalidades, pero el stack ya está decidido.

## Consecuencias

- Para que un paquete vea los tipos de otro hay que compilarlo antes; Turborepo lo resuelve con `dependsOn: ["^build"]` y cachea.
- Las reglas de dependencia fallan en `pnpm lint`, así que se detectan en cada revisión y en CI.
- Los scripts de la raíz se invocan siempre con `corepack pnpm ...`.
- Cuando se agreguen `apps/web`, `ui`, `cli` y los cursos, la configuración de lint ya los cubre por ruta.
