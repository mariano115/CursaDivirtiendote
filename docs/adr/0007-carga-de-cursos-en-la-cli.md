# 0007. Carga de cursos en la CLI

- **Estado:** Aceptado
- **Fecha:** 2026-11-11
- **Tarea:** revisión de fundaciones (hallazgo B1)
- **Modifica:** [0004](0004-contrato-de-curso-y-ajustes-del-alumno.md) (forma del paquete de curso)

## Contexto

Un curso declaraba en su `package.json` dos entradas aptas para el navegador: `manifest` y `verifiers` (las `VerifierSpec`, solo datos). Nada decía cómo la CLI `aws-quest` obtiene los **verificadores ejecutables** (`Verifier` con `run`) ni cómo construye los servicios de solo lectura (`VerifyContext.services`, por ejemplo los clientes del AWS SDK). Además, las reglas de dependencias prohibían a `packages/cli` depender de cualquier curso, así que la CLI no tenía forma legal de cargarlos.

## Decisión

### Tercera entrada del curso: `runtime`

```json
"reinoCourse": {
  "manifest": "./dist/manifest.js",
  "verifiers": "./dist/verifier-specs.js",
  "runtime": "./dist/runtime.js"
}
```

- `ReinoCourseFieldSchema` (en el SDK) define el campo: objeto estricto, rutas relativas dentro del paquete. `verifiers` y `runtime` son obligatorias si el curso tiene prácticas verificadas.
- El módulo `runtime` es un `CourseRuntimeModule<TServices>`:
  - `verifiers: Verifier<TServices>[]`: los ejecutables. Sus datos (todo menos `run`) deben ser **iguales** a las `verifierSpecs`.
  - `createServices({ settings, options, signal? })`: construye los servicios. `options` son opciones de plataforma que la CLI junta (por ejemplo `{ profile: 'aws-quest' }`); el SDK no las interpreta.
  - `describeSubject?(services)`: opcional; devuelve el "sujeto verificado" (por ejemplo el id de cuenta) que la CLI convierte en `subjectHash` (ADR-0006).
- El paquete del curso exporta el runtime en el subpath `./runtime` (`"exports": { "./runtime": "./dist/runtime.js" }`), que es el que importa el registro de la CLI.
- `reino-validate-content` valida la forma: `reinoCourse` mal formado es **error** (antes se ignoraba en silencio), falta de `verifiers`/`runtime` cuando hacen falta, y `validateCourseRuntime` comprueba exportaciones, `run` en cada verificador, un ejecutable por spec y la igualdad de datos con la spec. También exige `isReadOnlyPermission` (exportado por el módulo de specs) cuando algún verificador declara permisos.

### La CLI carga cursos igual que la web: por un único registro

- `packages/cli/src/courses/registry.ts` es el único archivo de la CLI que puede importar paquetes de curso (manifest, specs y `runtime`). Es el par de `apps/web/src/courses/registry.ts`.
- `scripts/check-workspace-deps.mjs` permite que `packages/cli` y `apps/web` declaren dependencias de cursos; ESLint (`scripts/eslint-dependency-rules.mjs`) permite importarlos solo desde esos dos archivos.
- **Separación:** el registro de la web importa solo `manifest` y specs; importar `@reino/course-*/runtime` desde la web es un error de lint. El runtime puede arrastrar el SDK de la plataforma y nunca debe llegar al bundle del navegador.

## Alternativas consideradas

- **Carga dinámica por ruta (leer `reinoCourse.runtime` en tiempo de ejecución e importarlo):** evita el registro, pero las reglas de dependencias no pueden verla (es un `import()` calculado) y la CLI dependería de la estructura de carpetas del monorepo. Se usa solo en `reino-validate-content`, que es una herramienta de desarrollo.
- **Que los verificadores ejecutables vivan en la CLI:** acopla la CLI a cada curso; un curso nuevo obligaría a tocar la CLI.
- **Un solo módulo con specs y ejecutables:** la web arrastraría el SDK de la plataforma o haría falta tree-shaking perfecto; separar en archivos lo garantiza.

## Consecuencias

- `course-aws` (F2) agrega `src/runtime.ts` y el subpath `./runtime`; `course-demo` (sin prácticas) no lo necesita.
- La CLI (F3) registra cada curso en su registro y obtiene de ahí `manifest`, specs y runtime.
- Las specs quedan duplicadas en dos módulos (datos y ejecutables); `validate-content` detecta cualquier desvío, y lo natural es construir los ejecutables a partir de las specs (`{ ...spec, run }`).
