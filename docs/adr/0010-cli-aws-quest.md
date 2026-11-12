# 0010. CLI `aws-quest`: códigos de salida, errores, checks de red y navegador

- **Estado:** Propuesto
- **Fecha:** 2026-11-11
- **Tarea:** F2-04

## Contexto

ADR-0003 decidió que una CLI local de solo lectura verifica las misiones prácticas y entrega un recibo a la web; ADR-0006 fijó el recibo v2 y el canal de ajustes; ADR-0007, cómo la CLI carga los cursos. Quedaban pendientes para la CLI (ADR-0003, "Consecuencias"): mapear los errores de acceso denegado, el tiempo límite de los checks de red, de dónde sale la URL de esos checks, los códigos de salida y cuándo abrir el navegador.

La CLI es agnóstica del curso (`docs/f2-integration-contract.md` §4): todo lo específico de AWS vive en el `runtime` de `course-aws`. Por lo tanto, nada de lo que sigue puede depender del SDK de AWS.

## Decisión

### Estructura

- Núcleo `runCli(argv, deps)`: parsea, ejecuta y escribe en los flujos inyectados; devuelve el código de salida y nunca lanza. `deps` trae el registro de cursos, los flujos de salida, el entorno, el reloj, el generador de nonce, `fetch`, la función que abre el navegador y si hay entorno gráfico.
- `main.ts` cablea los efectos reales: `process.stdout`/`stderr`, `new Date()`, `createReceiptNonce` del SDK (Web Crypto), `globalThis.fetch` (solo para checks de red) y el abridor del sistema. Ningún módulo de `src/` importa `node:fs` ni módulos de red; un test lo comprueba sobre el código fuente.
- El registro (`src/courses/registry.ts`) es el único archivo que importa cursos y hoy está vacío. Los tests usan un curso de fixtures propio que no es de AWS.

### Códigos de salida

| Código | Significado                                                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 0      | Todo bien: la verificación aprobó, `doctor` no encontró errores, `list`/`--help`/`--version` terminaron.                                 |
| 1      | La verificación no aprobó (check obligatorio fallado o bloqueado, o ninguno aprobado), o `doctor` encontró al menos un error.            |
| 2      | Uso incorrecto: argumentos, curso o misión inexistente, misión no verificable, `--teardown` sin limpieza, ajustes inválidos o faltantes. |
| 3      | No se pudo ejecutar: curso mal armado, `createServices` falló o superó su tiempo, error interno.                                         |
| 4      | Verificador rechazado: no se puede comprobar que sea de solo lectura.                                                                    |

Sin argumentos, la CLI muestra la ayuda y sale con 0.

### Mapeo de errores de un verificador

`run` es una sola función para todos los checks, así que la CLI no puede saber a qué check pertenece una excepción. Por eso:

| Situación                                                  | Resultado del check                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| El plan no lo ejecuta (`appliesWhen` o `--no-network`)     | `skipped` con el motivo del plan (`not-applicable` o `network-disabled`); la CLI escribe el mensaje.                            |
| `run` lanza un error de acceso denegado                    | Todos los checks planificados: `skipped`, `access-denied`, con una pista que nombra los permisos del check (o del verificador). |
| `run` lanza otro error                                     | Todos los checks planificados: `failed`, con `Nombre: mensaje` (una línea, sin stack, redactado).                               |
| `run` supera el tiempo límite                              | Se aborta su `AbortSignal` y todos los checks planificados quedan `failed` con una pista sobre reintentar.                      |
| `run` no informa un check planificado                      | Ese check `failed` ("el verificador no informó"); los demás conservan su resultado.                                             |
| `run` informa un resultado que no pasa `CheckResultSchema` | Ese check `failed` con el motivo.                                                                                               |
| `run` informa `skipped` `access-denied` sin pista          | La CLI agrega la pista con los permisos.                                                                                        |
| `run` informa una severidad distinta a la del plan         | Gana el plan (como en `checkReceiptAgainstCourse`).                                                                             |

El error de cada check lo maneja el verificador del curso (que es quien sabe qué llamada falló); la CLI es la red de seguridad. **Acceso denegado** se detecta de forma genérica: `name`, `code` o `Code` igual a `AccessDenied`, `AccessDeniedException`, `UnauthorizedOperation`, `Unauthorized*`, `Forbidden*`, `AuthorizationError`, `NotAuthorized`, `EACCES` o `EPERM`, o un estado HTTP 403 en `status`, `statusCode` o `$metadata.httpStatusCode`. Es una heurística: se propone un gancho del curso para reemplazarla (ver "Consecuencias").

### Checks de red

- **De dónde sale la URL:** casi siempre se conoce recién al ejecutar (por ejemplo, el dominio de una distribución). El verificador la informa en el resultado de ese check, en `details.url` (`NETWORK_URL_DETAIL`). Si el verificador informa el check como `skipped` (por ejemplo, `precondition-failed` porque el recurso no existe), la CLI respeta el omitido y no hace ningún GET. Si no hay URL, o no es `http(s)`, el check falla con un mensaje que dice que es un problema del curso.
- **El estado lo decide la CLI,** con `matchesNetworkExpectation`: el estado que informe el verificador para un check de red se ignora, así no puede debilitar la expectativa.
- **GET anónimo:** `fetch` con `method: 'GET'`, `redirect: 'manual'` (no sigue redirecciones: un 3xx se evalúa como está), `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, sin encabezados propios ni cuerpo. Tiempo límite de 10 s por GET y cuerpo leído hasta 1 MiB.
- **`ctx.network`** (el `NetworkAccess` del contrato) solo está habilitado si el verificador tiene algún check de red planificado para ejecutarse; si no, `get` rechaza. Hace el mismo GET anónimo.
- Los mensajes de expectativa incumplida se escriben en el idioma de la CLI; `matchesNetworkExpectation` sigue siendo la autoridad.

### Garantía de solo lectura

Antes de ejecutar un verificador, la CLI exige que: su spec pase `VerifierSpecSchema` (que tiene `readOnly: true` como literal); el ejecutable también diga `readOnly: true` y tenga los mismos datos que su spec (`validateCourseRuntime`); y todo permiso declarado (del verificador y de cada check, en la spec y en el ejecutable) pase el predicado del curso `isReadOnlyPermission`. Si declara permisos y el curso no exporta el predicado, o el predicado lanza o devuelve algo distinto de `true`, la CLI se niega (código 4) sin llamar a `createServices` ni a `run`.

### Ajustes

`--setting` se parsea con `parseSettingArgs` y se completa con `resolveSettings`. Si falta un ajuste que usa alguna condición de la misión (variantes, `appliesWhen`/`optionalWhen` de los checks del verificador, autodeclaraciones: el mismo conjunto que compara `checkReceiptAgainstCourse`), la CLI se detiene (código 2) y muestra la bandera exacta con sus valores posibles. Como los mensajes de `parseSettingArgs` están en inglés, la CLI los explica en su idioma; `parseSettingArgs` decide la validez.

### Sujeto verificado

El contrato no dice si el sujeto es sensible, así que la CLI **siempre** lo trata como sensible: `doctor` lo muestra enmascarado (solo los últimos 4 caracteres) junto al prefijo de su SHA-256; el recibo lleva solo `subjectHash`; la salida de texto y `--json` reemplazan el sujeto, si aparece, por su versión enmascarada, y enmascaran además toda secuencia de 10 o más dígitos (ids de cuenta dentro de ARNs o mensajes de error). En `verify`, `describeSubject` se llama después del verificador; si falla, la CLI avisa y emite el recibo sin `subjectHash`.

### Recibo

Si la verificación aprueba: recibo v2 con `settings` efectivos, checks compactos (con `skipReason` solo si `skipped`), `issuedAt` del reloj inyectado, `cliVersion`, `subjectHash` opcional y un nonce de Web Crypto. Antes de imprimirlo, la CLI lo concilia con `checkReceiptAgainstCourse` contra el mismo curso y ajustes; si no concilia, es un error interno (código 3). La URL de reclamo es `<web-url>/claim#r=<recibo>`: el recibo va en el fragmento y no se envía en ninguna petición.

### Navegador

Se abre la URL de reclamo solo si la verificación aprobó y no se pasó `--no-open` ni `--json`, y hay entorno gráfico (macOS y Windows fuera de una sesión SSH; en Linux y otros Unix, con `DISPLAY` o `WAYLAND_DISPLAY`). Se usa el abridor del sistema sin shell (`open`, `xdg-open`, `rundll32 url.dll,FileProtocolHandler`), separado del proceso, y solo para URLs `http(s)` sin caracteres especiales. Si no se puede abrir, la CLI lo dice y el código de salida no cambia: la URL y el recibo siempre se imprimen.

### Salida

- Colores solo si el flujo es una terminal, `NO_COLOR` no está definido (o está vacío) y `TERM` no es `dumb`.
- `--json`: un único documento JSON en stdout, sin colores ni texto extra; los errores también salen en JSON por stdout (`{ command, ok: false, error: { code, message, hint?, details? } }`) con el mismo código de salida.
- Mensajes en español en `src/i18n/es.ts`; sumar un idioma es agregar otro catálogo con el mismo tipo `Messages`.

### Tiempos límite

`createServices` 30 s, un `run` 120 s, cada GET de red 10 s, `describeSubject` 15 s. Son inyectables para los tests; no hay opción de línea de comandos.

## Alternativas consideradas

- **Que el verificador haga el GET y decida el estado del check de red:** el SDK ya decidió lo contrario (`NetworkExpectationSchema`): la CLI decide, para que un verificador no pueda debilitar la expectativa.
- **Una URL fija en la spec:** casi nunca se conoce de antemano (dominios generados), y la spec es apta para el navegador, sin datos del alumno.
- **Mapear errores con conocimiento de AWS en la CLI** (por ejemplo, `$metadata` o nombres de excepción por servicio): rompe el agnosticismo. Se dejó una heurística genérica y se propone un gancho del curso.
- **Llamar a `describeSubject` antes del verificador** para redactar desde el principio: convertiría credenciales rotas en un error genérico de la CLI y taparía los checks pensados para explicarlo (por ejemplo, `caller-resolves` de `n0-m07`).
- **Frameworks de CLI (commander, yargs):** `node:util` `parseArgs` alcanza y no suma dependencias.

## Consecuencias

- `course-aws` debe: exportar `isReadOnlyPermission` junto a las specs; informar la URL de los checks de red en `details.url`; manejar por check sus errores esperables (por ejemplo, `NoSuchEntity`, `AWSOrganizationsNotInUseException`, _throttling_), porque si `run` lanza, fallan todos los checks planificados; y no poner datos sensibles en `message`, `hint` ni `details`.
- Ganchos que se proponen al SDK (requieren ADR; no se tocó `course-sdk`):
  1. `NetworkCheck.request.followRedirects?: boolean`: hoy la CLI nunca sigue redirecciones porque el contrato no permite pedirlo.
  2. Un campo tipado para la URL de un check de red (por ejemplo, `CheckResult.target?: string`) en lugar de la convención `details.url`.
  3. `CourseRuntimeModule.classifyError?(error) => { kind: 'access-denied' | 'throttled' | 'not-found' | 'unknown', permission?: string }` para reemplazar la heurística de acceso denegado y nombrar el permiso exacto.
  4. `CourseRuntimeModule.diagnose?(services, { settings }) => Promise<Diagnostic[]>` para los diagnósticos propios del curso en `doctor` (por ejemplo, si existe el perfil `aws-quest` o si la región del perfil coincide con la del alumno).
  5. `describeSubject` que devuelva también si es sensible y una etiqueta ("cuenta de AWS"), para mostrarlo mejor sin depender de suponer que siempre es sensible.
  6. Códigos de error estables en `parseSettingArgs` para que los hosts los traduzcan.
- El curso de fixtures de la CLI es independiente del SDK de AWS; los verificadores reales se prueban en `course-aws` con `aws-sdk-client-mock` (F2-07).
