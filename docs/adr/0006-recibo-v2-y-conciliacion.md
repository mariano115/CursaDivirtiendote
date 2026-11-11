# 0006. Recibo v2, canal de ajustes y conciliación con el curso

- **Estado:** Aceptado
- **Fecha:** 2026-11-11
- **Tarea:** revisión de fundaciones (hallazgos B2, B3, I6, I7, I8)
- **Modifica:** [0003](0003-verificacion-por-cli-y-recibo.md) (formato del recibo y regla de aceptación) y [0004](0004-contrato-de-curso-y-ajustes-del-alumno.md) (`freeTier`, eventos)

## Contexto

La revisión independiente de `course-sdk` encontró que el recibo v1 no alcanzaba para interpretarlo ni para aceptarlo con seguridad:

1. La CLI planifica los checks con los ajustes del alumno (tipo de cuenta, región…), pero la web no sabe con qué ajustes se planificaron ni cómo llegan esos ajustes a la CLI.
2. Un check obligatorio `skipped` no bloqueaba nunca: con `--no-network` se aprobaba el jefe de N1 sin comprobar que el sitio responde.
3. `decodeReceipt` solo validaba la forma. Nadie comprobaba que el recibo correspondiera al curso instalado, a una misión verificable, a la versión del curso ni a la situación actual del alumno, y los ids de check podían repetirse.
4. `accountHash` era obligatorio y `freeTier` también: ambos suponen una plataforma con cuenta y capa gratuita, que un curso local no tiene.
5. `mission.completed` no decía si se emitía una vez o por verificación, y las insignias que cuentan verificaciones no tenían un evento propio.

## Decisión

### Canal de ajustes web → CLI

- La web muestra el **comando completo** con una bandera `--setting clave=valor` por cada ajuste declarado por el curso que tenga valor (efectivo: registrado o por defecto). Ejemplo: `aws-quest verify n0-m10 --setting account-kind=B-free --setting region=us-east-2`.
- `buildSettingArgs(definiciones, valores)` arma los argumentos y `formatShellCommand(tokens)` los muestra con comillas POSIX solo donde hace falta. `parseSettingArgs(asignaciones, definiciones)` los parsea y valida en la CLI: rechaza pares mal formados, claves desconocidas o repetidas y valores inválidos (opción inexistente o texto que no cumple `pattern`). Las tres son puras.
- La CLI no guarda ajustes propios: lo que recibe por banderas, más los valores por defecto (`resolveSettings`), son los ajustes efectivos.

### Recibo v2

`RECEIPT_VERSION = 2`. Cambios respecto de v1:

| Campo                 | v1              | v2                                                      |
| --------------------- | --------------- | ------------------------------------------------------- |
| `v`                   | `1`             | `2`                                                     |
| `settings`            | —               | obligatorio: ajustes efectivos con los que se planificó |
| `checks[].skipReason` | —               | opcional (presente cuando `status` es `skipped`)        |
| `checks[].id`         | podía repetirse | único (el esquema rechaza duplicados)                   |
| `accountHash`         | obligatorio     | reemplazado por `subjectHash`, **opcional**             |

`subjectHash` es el SHA-256 de lo que el curso considere el "sujeto verificado" (para AWS, el id de cuenta; lo provee `describeSubject` del módulo runtime, ADR-0007). Un curso sin sujeto lo omite. `hashAccountId` pasa a llamarse `hashSubject`.

`decodeReceipt` rechaza un recibo v1 con un mensaje explícito ("actualizá la CLI y verificá de nuevo"). No hay migración de recibos: el recibo es efímero (se reclama en el momento) y no existe todavía ninguna CLI publicada que emita v1.

### Semántica de aprobación (`evaluateChecks`)

- Un check obligatorio `failed` bloquea.
- Un check obligatorio `skipped` **bloquea**, salvo que su `skipReason` sea `not-applicable`. Por lo tanto `network-disabled`, `access-denied`, `unavailable`, `precondition-failed` y la falta de motivo bloquean: la misión no quedó probada. `--no-network` sirve para diagnosticar, no para aprobar.
- Sigue haciendo falta al menos un check aprobado.
- Los opcionales e informativos nunca bloquean. El resultado expone `failedRequired` y `blockedRequired`.

### Conciliación: `checkReceiptAgainstCourse`

Función pura `checkReceiptAgainstCourse(recibo, manifest, specs, ajustesActuales)` que devuelve `{ ok: true, mission, plan, outcome, warnings }` o `{ ok: false, reason, message, checkIds?, settingKeys?, warnings }`. `ajustesActuales` son los efectivos del alumno (`resolveSettings`). Reglas, en orden:

| #   | Regla                                                                                                                                                                               | Motivo de rechazo                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | El `courseId` es el del curso                                                                                                                                                       | `course-mismatch`                                     |
| 2   | La misión existe y tiene práctica verificada                                                                                                                                        | `unknown-mission`, `mission-not-verifiable`           |
| 3   | `kind: 'teardown'` solo si la práctica define limpieza; el curso instalado trae la spec                                                                                             | `kind-mismatch`, `unknown-verifier`                   |
| 4   | Misma versión **mayor** del curso. Minor o patch distintos: se acepta con advertencia `version-differs`                                                                             | `major-version-mismatch`                              |
| 5   | Los ajustes del recibo coinciden con los actuales en todo ajuste que use alguna condición de la misión (variantes, checks del verificador, autodeclaraciones)                       | `settings-mismatch` (con `settingKeys`)               |
| 6   | Se recalcula el plan con `planChecks` (ajustes del recibo, red habilitada): todo check obligatorio aplicable está presente y aprobado. La severidad la decide el plan, no el recibo | `required-check-missing`, `required-check-not-passed` |
| 7   | Al menos un check aprobado                                                                                                                                                          | `nothing-passed`                                      |

Ids de check desconocidos: se ignoran con advertencia `unknown-check-ignored`. Severidad distinta a la planificada: advertencia `severity-differs` (gana el plan). El `nonce` sigue siendo responsabilidad de la web, porque necesita el historial.

Los motivos son códigos estables en inglés para que la web los traduzca; `message` es una explicación legible para registros y pruebas.

### Práctica desacoplada de la plataforma (I6)

`PracticeBlock.freeTier` se renombra a `costNotes` (`{ services, notes }`) y es **opcional cuando `costRisk` es `none`**. El validador lo exige con `low` y `watch` (regla `cost-notes-required`), igual que `costEstimate` (`cost-estimate-required`) y, para `watch`, `maxLifetimeMinutes` (`cost-lifetime-required`).

### Eventos (I7, I8)

- `mission.completed` se emite **una sola vez** por misión y es el único evento que otorga el XP de la misión.
- Nuevo evento `verification.recorded { missionId, kind: 'verify' | 'teardown', receipt }`: uno por **cada** recibo aceptado, re-verificaciones incluidas. No otorga XP. Las condiciones de insignia `checks-passed` y `verifications` se evalúan sobre él.
- `teardown.verified` sigue otorgando el bonus una sola vez.
- Las condiciones de insignia `streak` y `xp-total` aceptan `scope: 'course' | 'global'` (ausente = `course`; helper `badgeScope`).
- `parseProgressEvent(raw, migrations?)` migra paso a paso con el registro `progressEventMigrations` (vacío hoy; cada entrada `N → N+1`). `parseProgressExport` procesa evento por evento: un evento inválido ya no rechaza la importación, se devuelve en `rejected` con su motivo. `ImportSummary` suma `rejected`.

`PROGRESS_EVENT_SCHEMA_VERSION` sigue en `1`: agregar un tipo de evento no cambia la forma de los existentes.

## Alternativas consideradas

- **Que la CLI lea los ajustes de un archivo local escrito por la web:** la web corre en el navegador y no puede escribir en el disco del alumno sin un paso manual equivalente a copiar un comando.
- **Que `skipped` obligatorio nunca bloquee (v1):** permite aprobar sin comprobar; contradice el objetivo didáctico de los checks de red.
- **Aceptar recibos v1 migrándolos:** no hay recibos v1 en circulación y a un v1 le faltan los ajustes, así que no se puede conciliar.
- **Confiar en la severidad que trae el recibo:** el recibo no es antitrampa, pero tampoco debería poder bajar un check obligatorio a opcional por un error de la CLI. Recalcular el plan es barato y puro.
- **Exigir igualdad de versión exacta del curso:** obligaría a re-verificar después de cada corrección de texto. La versión mayor es la que, por convención, cambia ids o checks.

## Consecuencias

- `@reino/engine` y la web deben adaptarse: recibo v2 (`settings`, `skipReason`, `subjectHash`), nuevo evento `verification.recorded`, `ImportSummary.rejected`, `scope` en insignias, nueva semántica de `evaluateChecks`. La lista de cambios incompatibles está en el informe de la tarea y en `packages/course-sdk/README.md`.
- La CLI (F3) usa `parseSettingArgs` para `--setting` y `matchesNetworkExpectation` para decidir los checks de red; la web usa `buildSettingArgs`/`formatShellCommand` para mostrar el comando y `decodeReceipt` + `checkReceiptAgainstCourse` + nonce para aceptar.
- Cambiar los ajustes después de verificar obliga a re-verificar si el ajuste afecta a la misión, lo cual es correcto: el plan de checks pudo haber sido otro.
- El recibo sigue sin ser antitrampa (ADR-0003): todo esto evita errores, no fraude.
