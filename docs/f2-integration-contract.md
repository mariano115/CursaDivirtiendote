# Contrato de integración de la Fase 2

En la Fase 2 trabajan en paralelo, en worktrees separados, tres agentes: la web (`ui-dev`), la CLI (`aws-verifier-dev`) y el contenido del nivel 0 (`aws-content-author`). Este documento fija lo que comparten y que `packages/course-sdk` no define. Si algo de acá resulta inviable, no lo cambies por tu cuenta: reportalo al orquestador.

Los tipos y esquemas de `@reino/course-sdk` mandan. Este documento solo agrega convenciones.

## 1. Paquete de curso

Un curso es un paquete `packages/course-<id>` con nombre `@reino/course-<id>`:

```
packages/course-aws/
├─ package.json            # campo reinoCourse: { manifest, verifiers, runtime }
├─ src/
│  ├─ manifest.ts          # export const manifest: CourseManifest
│  ├─ levels/n0/…          # misiones, quizzes y escenarios de terminal como datos TS
│  ├─ verifiers/specs.ts   # export const verifierSpecs: VerifierSpec[]  (datos, aptos para el navegador)
│  ├─ verifiers/runtime.ts # CourseRuntimeModule: verifiers ejecutables + createServices (solo CLI)
│  └─ index.ts             # reexporta manifest y verifierSpecs; NUNCA el runtime
└─ content/<locale>/<levelId>/<missionId>.mdx
```

- Exports del `package.json`: `.` (manifest y specs), `./runtime` (solo CLI) y `./content/*` (los MDX).
- Los `ContentRef` del manifiesto son rutas relativas a la raíz del paquete, por ejemplo `content/es/n0/n0-m01.mdx`.
- El contenido se escribe en `es`. El manifiesto declara `locales: ['es']`; la estructura queda lista para sumar `en`.

## 2. Contenido MDX

Markdown estándar (GFM) con bloques de código con lenguaje, más estos componentes, que la web provee y el contenido usa sin importarlos:

| Componente      | Props                                                     | Uso                                                                                                      |
| --------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `<ExamTip>`     | `title?`                                                  | Recuadro "📜 Dato de examen"                                                                             |
| `<HorrorStory>` | `title`, `source` (URL), `sourceLabel`                    | Recuadro "💀 Historia de terror" con link a la fuente                                                    |
| `<Callout>`     | `kind`: `note` \| `tip` \| `warning` \| `cost` , `title?` | Avisos; `cost` para todo lo que hable de plata o créditos                                                |
| `<When>`        | `setting`, y `in` o `notIn` (arreglo de valores)          | Muestra su contenido solo si el ajuste del alumno cumple la condición. Para variantes por tipo de cuenta |
| `<Source>`      | `href`, `label?`                                          | Cita a documentación oficial                                                                             |

- Marcadores `{{NOMBRE}}`: la web los reemplaza por el valor del ajuste del alumno con ese `placeholder` (por ejemplo `{{REGION}}`), también dentro de bloques de código.
- Diagramas: bloques de código con lenguaje `mermaid`. La web los dibuja en el cliente; si no puede, los muestra como código.
- Sin imágenes externas, sin HTML crudo, sin `import` ni `export` dentro del MDX.
- Los enunciados de quiz y los textos de pasos de terminal son `I18nText` con Markdown (admiten bloques de código), no MDX.

## 3. Web

- `apps/web`, Next.js App Router, con export estático funcionando (`output: 'export'`). Puerto de desarrollo: `3000`.
- Los cursos se registran en un único archivo: `apps/web/src/courses/registry.ts`. Cada entrada aporta `manifest`, `verifierSpecs` y un cargador de MDX. La web nunca importa `./runtime` de un curso.
- Página de reclamo: **`/claim`**, sin prefijo de idioma, que lee el recibo de `location.hash` con la forma `#r=<recibo en base64url>`. También acepta el recibo pegado a mano en un campo de texto.
- Para cada misión práctica, la web muestra el comando de verificación completo, armado con `buildSettingArgs` y `formatShellCommand` del SDK:
  `npx aws-quest verify <missionId> --course <courseId> --setting clave=valor …`
  y el de limpieza: `npx aws-quest verify <missionId> --teardown …`
- Progreso: implementación de `ProgressStore` sobre almacenamiento del navegador, que pasa `runProgressStoreConformance` de `@reino/engine/testing`.

## 4. CLI

- `packages/cli`, binario `aws-quest`. Los cursos se registran en un único archivo: `packages/cli/src/courses/registry.ts`.
- Comandos: `aws-quest list`, `aws-quest doctor`, `aws-quest verify <missionId>`.
- Opciones comunes: `--course <id>` (por defecto, el único curso registrado), `--setting clave=valor` (repetible), `--profile <nombre>` y `--region <región>` (se pasan como opciones a `createServices` del curso), `--web-url <url>` (por defecto `http://localhost:3000`), `--no-open` (no abrir el navegador), `--no-network` (omite los checks de red), `--json`.
- `verify` imprime los checks con su estado y pista, y si el resultado es aprobado arma el recibo (`encodeReceipt`), lo imprime y abre `<web-url>/claim#r=<recibo>`.
- La CLI es agnóstica del curso: todo lo específico de AWS (clientes del SDK, credenciales, identidad) vive en el `runtime` de `course-aws`.

## 5. Ajustes del alumno del curso de AWS

Los declara `course-aws` en su manifiesto. Claves acordadas:

| Clave          | Tipo     | Valores                                                                       | Marcador     |
| -------------- | -------- | ----------------------------------------------------------------------------- | ------------ |
| `account-kind` | `choice` | `A`, `B-free`, `B-paid`, `C-free`, `C-paid` (ver `docs/syllabus-aws.md` §0.1) | —            |
| `region`       | `text`   | código de región de AWS; por defecto `us-east-2`                              | `{{REGION}}` |

## 6. Dirección visual

**C · Fortaleza Heráldica**: referencia en `docs/design/directions/c.html`. Oscura por defecto, con tema claro; acero y oro; barra lateral con escudo, rango, XP y racha; esquinas cortadas; regiones del mapa como estandartes. Tipografías: Cinzel (títulos), Inter (cuerpo), IBM Plex Mono (código).
