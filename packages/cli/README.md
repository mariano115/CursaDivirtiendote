# @reino/cli — `aws-quest`

CLI local con la que el alumno comprueba, **en solo lectura** y en su propia máquina, que una misión práctica salió bien. Si aprueba, genera un recibo que la web reclama en `/claim`. Decisiones de diseño: [ADR-0003](../../docs/adr/0003-verificacion-por-cli-y-recibo.md), [ADR-0006](../../docs/adr/0006-recibo-v2-y-conciliacion.md), [ADR-0007](../../docs/adr/0007-carga-de-cursos-en-la-cli.md) y [ADR-0010](../../docs/adr/0010-cli-aws-quest.md).

La CLI es agnóstica del curso: todo lo específico de una plataforma (por ejemplo, los clientes del SDK de AWS, las credenciales y la identidad) vive en el `runtime` de cada curso.

## Instalación

Requiere Node 22 o más nuevo. Dentro del monorepo:

```bash
corepack pnpm install
corepack pnpm --filter @reino/cli build
node packages/cli/bin/aws-quest.js --help
```

La web muestra cada comando como `npx aws-quest …`. La publicación del paquete en un registro todavía no está definida.

## Comandos

| Comando                      | Qué hace                                                                                                                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aws-quest list`             | Niveles y misiones verificables del curso, con su id, título y si tienen limpieza.                                                                                                                        |
| `aws-quest doctor`           | Versión de Node, curso bien armado, ajustes válidos y faltantes, que el curso arma su acceso de solo lectura, el sujeto verificado (enmascarado) y que cada verificador declara solo permisos de lectura. |
| `aws-quest verify <mission>` | Ejecuta el verificador, muestra cada check con su estado y su pista, y si aprueba imprime el recibo y abre `<web-url>/claim#r=<recibo>`.                                                                  |

`aws-quest --help`, `aws-quest <comando> --help` (o `aws-quest help <comando>`) y `aws-quest --version`.

## Opciones

| Opción                  | Comandos           | Descripción                                                                                                     |
| ----------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `--course <id>`         | todos              | Curso. Por defecto, el único registrado.                                                                        |
| `--setting clave=valor` | `doctor`, `verify` | Ajuste del alumno; repetible. La web muestra el comando completo.                                               |
| `--profile <nombre>`    | `doctor`, `verify` | Se pasa al `createServices` del curso como opción `profile`.                                                    |
| `--region <región>`     | `doctor`, `verify` | Se pasa al `createServices` del curso como opción `region`.                                                     |
| `--teardown`            | `verify`           | Verifica la limpieza de la misión.                                                                              |
| `--web-url <url>`       | `verify`           | URL de la web (por defecto `http://localhost:3000`).                                                            |
| `--no-open`             | `verify`           | No abre el navegador.                                                                                           |
| `--no-network`          | `verify`           | Omite los checks de red. Un check de red obligatorio omitido **no** aprueba la misión: sirve para diagnosticar. |
| `--json`                | todos              | Un único documento JSON estable en stdout, sin colores (tampoco abre el navegador).                             |

Colores solo en una terminal; se desactivan con `NO_COLOR` (no vacío) o `TERM=dumb`.

## Códigos de salida

| Código | Significado                                                                                                                 |
| ------ | --------------------------------------------------------------------------------------------------------------------------- |
| 0      | Todo bien: misión aprobada, `doctor` sin errores, `list`, ayuda o versión.                                                  |
| 1      | La verificación no aprobó, o `doctor` encontró errores.                                                                     |
| 2      | Uso incorrecto: argumentos, curso o misión inexistente, misión no verificable, sin limpieza, ajustes inválidos o faltantes. |
| 3      | No se pudo ejecutar: curso mal armado, el curso no pudo armar su acceso de solo lectura, error interno.                     |
| 4      | Verificador rechazado: no se puede comprobar que sea de solo lectura.                                                       |

## Garantías de seguridad

Cada una tiene tests (`test/isolation.test.ts`, `test/safety.test.ts`, `test/e2e/binary.test.ts`):

- **No escribe ni borra nada** fuera de su propia salida: no guarda credenciales, recibos, configuración ni caché. `src/` no importa `node:fs` y el binario compilado, ejecutado con un `HOME` y un directorio de trabajo vacíos, los deja vacíos.
- **No envía nada a ninguna parte** salvo el GET anónimo de los checks de red declarados por el verificador: sin credenciales, sin cookies, sin encabezados propios, sin seguir redirecciones, con tiempo límite. Sin telemetría ni comprobación de actualizaciones. El recibo viaja en el fragmento (`#r=`) de la URL, que el navegador no envía al servidor.
- **Solo ejecuta verificadores de solo lectura:** la spec y el ejecutable dicen `readOnly: true`, coinciden entre sí, y todos sus permisos pasan el predicado `isReadOnlyPermission` del curso. Si no, se niega (código 4) sin llamar a nada del curso.
- **Los identificadores sensibles no aparecen en claro:** el sujeto verificado (por ejemplo, el id de cuenta) se muestra enmascarado y el recibo lleva solo su SHA-256; las salidas enmascaran además toda secuencia de 10 o más dígitos.
- **El recibo es válido para la web:** antes de imprimirlo se concilia con `checkReceiptAgainstCourse` contra el mismo curso.

## Cómo se registra un curso

`src/courses/registry.ts` es el **único** archivo de la CLI que puede importar paquetes de curso (lo hacen cumplir las reglas de dependencias). Para agregar `@reino/course-aws`:

1. En `packages/cli/package.json`: `"@reino/course-aws": "workspace:*"`.
2. En `src/courses/registry.ts`:

```ts
import { isReadOnlyPermission, manifest, verifierSpecs } from '@reino/course-aws';
import * as awsRuntime from '@reino/course-aws/runtime';

export const courseRegistry: CourseRegistry = [
  { manifest, verifierSpecs, isReadOnlyPermission, runtime: awsRuntime },
];
```

Lo que el curso debe cumplir para la CLI (detalle en ADR-0010): exportar `isReadOnlyPermission` si sus verificadores declaran permisos; informar la URL de cada check de red en `details.url` de su resultado; manejar sus errores esperables por check (si `run` lanza, fallan todos los checks planificados); y no poner datos sensibles en `message`, `hint` ni `details`.

## Arquitectura

- `src/cli.ts`: `runCli(argv, deps)`, el núcleo. Recibe registro, flujos de salida, entorno, reloj, nonce, `fetch` y el abridor del navegador; devuelve el código de salida.
- `src/main.ts`: los efectos reales (`process`, Web Crypto, `globalThis.fetch`, abridor del sistema).
- `src/core/`: argumentos (`node:util` `parseArgs`), resolución de curso y misión, seguridad, red, `list`, `doctor`, `verify`.
- `src/output/`: texto con colores y JSON. `src/i18n/`: mensajes (español; otro idioma es otro catálogo con el tipo `Messages`).

## Desarrollo

```bash
corepack pnpm --filter @reino/cli test       # vitest + cobertura (umbral 85 %)
node packages/cli/test/e2e/fixture-bin.mjs list   # CLI compilada + curso de fixtures (después de test)
```

Los tests usan el curso de fixtures `test/fixtures/forge-course.ts` ("La Forja", sin nube). `test/e2e/fixture-bin.mjs` ejecuta el `dist/` real con ese curso, con un `fetch` en memoria y sin abrir el navegador; `--profile` elige el escenario (`good`, `cold`, `denied`, `crash`, `slow`, `broken`).
