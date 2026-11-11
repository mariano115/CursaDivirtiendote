# 0003. Verificación por CLI local y recibo

- **Estado:** Aceptado; el formato del recibo (v2), la regla de aceptación y la conciliación los reemplaza [0006](0006-recibo-v2-y-conciliacion.md)
- **Fecha:** 2026-11-10
- **Tarea:** F1-02 / F1-04

## Contexto

Las misiones prácticas se hacen en la cuenta real de AWS del alumno y se verifican automáticamente. No hay backend y la web corre en `localhost`. Está decidido (`PROMPT_FABLE.md`) que verifica una CLI local, `aws-quest`, con las credenciales del alumno y en solo lectura. Las decisiones D4, D5 y D6 del temario, aprobadas, piden además checks omitidos, checks de red anónimos y limpieza opcional en el contrato.

Hay que definir cómo el resultado llega de la CLI a la web y qué garantías da.

## Decisión

- **La CLI ejecuta verificadores de solo lectura** definidos por cada curso (`Verifier`). Cada verificador declara `readOnly: true`, las acciones de lectura que necesita (`requiredPermissions`) y sus checks (`CheckDefinition`). El perfil `aws-quest` usa una política IAM mínima generada a partir de esas acciones. La CLI no crea ni borra nada.
- **Checks con estado de tres valores:** `passed`, `failed` o `skipped` (con `skipReason`). Un check se omite si no aplica a los ajustes del alumno (`appliesWhen`), si es de red y el alumno los desactivó (`--no-network`), o si la plataforma deniega una lectura esperable en su situación. `optionalWhen` baja un check obligatorio a opcional. La función pura `planChecks` decide esto igual en la CLI y en la web.
- **Checks de red anónimos:** un check `source: 'network'` hace un `GET` sin credenciales (por ejemplo, el sitio servido por CloudFront o el 403 del bucket). Se declaran en el contrato; la implementación va en la CLI.
- **Recibo de verificación** (`VerificationReceipt`, versión 1): `courseId`, `courseVersion`, `missionId`, `kind` (`verify` | `teardown`), checks compactos (`id`, `status`, `severity`), `issuedAt`, `cliVersion`, `accountHash` (SHA-256 del id de cuenta) y `nonce`.
- **Transporte:** JSON → UTF-8 → base64url sin relleno. `encodeReceipt` / `decodeReceipt` son puras y corren en el navegador (sin `Buffer`). La CLI abre `http://localhost:3000/claim#r=<recibo>` y además lo imprime para pegarlo a mano. Al ir en el fragmento (`#`), el recibo no se envía en ninguna petición HTTP.
- **La web acepta un recibo** si el esquema es válido, el curso y la misión existen, el `nonce` no se usó antes y el resultado pasa (`evaluateChecks`: ningún check obligatorio falló y al menos uno pasó). Entonces registra `mission.completed` o `teardown.verified` con el recibo adjunto.
- **Limpieza:** `teardown` es opcional en el contrato y el validador lo exige cuando `costRisk` no es `none`. El verificador de limpieza (`purpose: 'teardown'`) comprueba que los recursos ya no existen.

## El recibo NO es antitrampa

Hay que decirlo sin vueltas: **cualquiera puede fabricar un recibo válido**. No está firmado, el formato es público y todo corre en la máquina del alumno; aun firmándolo, la clave viviría en la misma máquina. El `nonce` solo evita reclamar dos veces el mismo recibo por error, y el hash del id de cuenta no prueba nada (además, un id de 12 dígitos se puede recuperar de su SHA-256 por fuerza bruta: es una seudonimización, no un anonimato).

Es aceptable porque el objetivo del producto es **aprender, no certificar**. El progreso es del propio alumno y no hay ranking ni premios. Si en el futuro hubiera ranking o certificados, haría falta verificación del lado de un servidor (por ejemplo, con un rol de solo lectura asumido por el servidor), y eso requiere un ADR nuevo.

## Alternativas consideradas

- **Verificar desde el navegador con credenciales del alumno:** exige pegar credenciales en una web. Descartado por seguridad.
- **Backend que verifica con un rol asumido:** sería verificable de verdad, pero está fuera de alcance (sin backend).
- **Recibo firmado con una clave de la CLI:** no agrega garantías reales (la clave está en la máquina del alumno) y da una falsa sensación de seguridad.
- **Booleano `passed` en `CheckResult`:** no distingue "no aplica" de "falló" (por ejemplo, el MFA del root en una cuenta sin root). Reemplazado por `status`.
- **Un verificador por variante de cuenta:** duplica código y permisos. Reemplazado por checks condicionados.

## Consecuencias

- El contrato de verificación (`VerifierSpec`, `CheckResult`, `VerifyContext`) vive en `course-sdk` y no importa ningún SDK de nube: `VerifyContext<TServices>` es genérico y cada curso lo estrecha con sus clientes.
- La parte declarativa (`VerifierSpec`) es apta para el navegador, así que la web puede mostrar los checks de una misión antes de verificar.
- El URL del recibo es corto porque los checks no llevan textos (los mensajes y pistas solo se muestran en la consola).
- Queda pendiente para la CLI: mapear errores `AccessDenied` esperables a `skipped`, el timeout de los checks de red y la política IAM generada.
