# @reino/engine

Motor de gamificación de Reino de la Nube: **XP, niveles, rangos, insignias y rachas derivados de eventos** (ADR-0002). TypeScript puro, sin React, sin SDKs de nube y sin APIs de Node ni del navegador: corre en ambos. Solo depende de `@reino/course-sdk`. No sabe nada de ningún curso en particular.

Principios:

- **Funciones puras.** El motor nunca lee el reloj (`Date.now()`) ni genera ids: el reloj (`Clock = () => Date`), el generador de ids (`IdGenerator = () => string`) y el "ahora" entran por parámetro.
- **El estado se deriva.** Nunca se persiste un total. `deriveProgress` recalcula todo desde los eventos; es determinista e idempotente (ordena por `at` y luego por `id`, y los ids repetidos cuentan una vez; un id repetido con contenido distinto se informa en `duplicates`).
- **El host escribe, el motor decide.** El motor devuelve eventos nuevos (constructores, `evaluateBadges`); el host los agrega al `ProgressStore`.

## API

### Derivación

```ts
deriveProgress(courses: CourseManifest[], events: ProgressEvent[], options: {
  now: Date | string;      // decide qué día es "hoy" (racha actual)
  timeZone?: string;       // zona IANA que corta los días; por defecto 'UTC'
  curve?: LevelCurve;      // curva global; por defecto DEFAULT_LEVEL_CURVE
}): DerivedProgress
```

`DerivedProgress`:

- `courses[courseId]` (`CourseProgress`): `xp` (= `missionXp` + `bonusXp`), `missions[id]` (`status`: `locked | available | completed`, XP, pistas, `verificationCount`, limpieza verificada, ajustes faltantes), `completedMissionIds`, `verifiedTeardownIds`, `availableMissionIds`, `lockedMissionIds`, `unlockedMissionIds` (completadas + disponibles), `levels` y `completedLevelIds`, `rank` (rango actual) y `ranksEarned`, `badges`, `settings` (ajustes resueltos: valor registrado o por defecto), `missingRequiredSettings`, `skills` (misiones completadas / totales por habilidad) y `streak`.
- `global`: `xp` (suma de todos los cursos), `level` (`LevelProgressInfo`: nivel, XP dentro del nivel, XP que falta, fracción), `streak` (actual y máxima, sobre la actividad de todos los cursos), `badges`, `badgeCount`, `completedMissionCount`.
- `orphans`: eventos de cursos o misiones (o insignias y ajustes) que ya no existen en los manifiestos (`unknown-course`, `unknown-mission`, `unknown-badge`, `unknown-setting`), y eventos con `at` inválido (`invalid-time`). No suman nada, el host los conserva en el store, y los de cursos o misiones vuelven a contar si el curso se carga de nuevo.
- `duplicates`: `{ id, event, kept }` por cada evento descartado que comparte `id` con otro de **contenido distinto** (ver "Ids de evento"). Las repeticiones idénticas se ignoran sin informar.
- `inconsistencies`: `{ event, reason, countedXp }` por cada evento recortado o ignorado porque no coincide con el manifiesto (ver "Coherencia con el manifiesto"). No se mezcla con `orphans`.

`deriveProgress` lanza `EngineError('invalid-argument')` si `now` no es una fecha válida (un `at` inválido de un evento no lo tumba: va a `orphans`).

Reglas: una misión se completa **una vez** (cuenta la primera finalización; las repeticiones no dan XP). `verification.recorded` no da XP: solo cuenta en `verificationCount` y en las insignias `checks-passed` / `verifications`. El XP de una misión es la instantánea guardada en su evento, recortada al XP del manifiesto. Un nivel se completa al vencer su jefe, o al completar todas sus misiones si no tiene jefe. El rango actual es el de `grantsRank` del último nivel completado que lo otorga (si no hay ninguno, el `startingRank` del curso). Una misión está disponible cuando todos sus prerrequisitos están completados.

### Ids de evento

Los ids de evento son **únicos globalmente** (entre todos los cursos): usá un UUID (`crypto.randomUUID()` en el navegador). Un contador por sesión **no** sirve: al recargar o importar desde otro dispositivo repetiría ids. Qué hace el motor con un id repetido, nunca en silencio:

- `deriveProgress`: mismo id y mismo contenido = repetición, se ignora. Mismo id y contenido distinto = conflicto: gana el primero según el orden determinista (`at`, `id`, contenido) y el descartado va a `duplicates` con su `id` y el evento que ganó (`kept`).
- `MemoryProgressStore.append`: id existente con contenido idéntico = no-op; con contenido distinto lanza `EngineError('duplicate-event-id')` y el store no cambia.
- `MemoryProgressStore.import` devuelve un `MemoryImportSummary`: el `ImportSummary` del SDK (`skippedDuplicates` = todo lo salteado por id) más `identicalDuplicates` y `conflicts` (`{ index, id, event }`, con el `index` entre los eventos válidos del documento). El evento ya guardado se conserva.
- Los constructores y `evaluateBadges` lanzan `EngineError('duplicate-event-id')` si `newId` devuelve un id que ya está en `events` (o uno que ya devolvió en la misma llamada).

### Coherencia con el manifiesto

El progreso es local y el motor no es antitrampa, pero el estado derivado tiene que ser coherente con el curso cargado:

- XP de una misión contado = `min(event.xp, mission.xp del manifiesto)`, nunca negativo. Menos XP (pistas) se respeta.
- `teardown.verified` solo suma si la misión define limpieza **y** estaba completada (completada en un instante igual o anterior): si no, se ignora. El bonus contado = `min(event.bonusXp, bonus del manifiesto)`. Un segundo `teardown.verified` de la misma misión es una repetición y no se informa.
- Un `mission.completed` cuyos prerrequisitos no están completos **se cuenta** (el grafo del curso pudo cambiar entre versiones) y no se informa.
- Todo evento recortado o ignorado queda en `inconsistencies` con su motivo: `xp-capped`, `teardown-not-defined`, `teardown-before-completion`, `bonus-capped`. Las insignias y las demás cuentas usan los hechos ya recortados.

Una misión con práctica verificada (`createVerifiedMissionCompleted`) otorga **siempre el XP completo** de la misión: las pistas no descuentan en misiones con recibo (solo en quizzes y terminales simuladas).

### Curva de nivel global (ADR-0005)

```ts
levelForXp(xp, curve?): number            // XP -> nivel (empieza en 1)
xpForLevel(level, curve?): number         // nivel -> XP acumulado (inversa exacta)
levelProgress(xp, curve?): LevelProgressInfo
DEFAULT_LEVEL_CURVE = { firstLevelCost: 100, costIncrement: 50 }
```

El costo de pasar del nivel `n` al `n + 1` es `firstLevelCost + costIncrement * (n - 1)`. Con la curva por defecto, un curso de ~10.700 XP llega al nivel 20 y dos cursos así, al 28. Los rangos de cada curso **no** dependen de esta curva.

Dominio y errores (`EngineError('invalid-argument')`): el XP debe ser un número finito, no negativo y no mayor que `Number.MAX_SAFE_INTEGER` (las fracciones se redondean hacia abajo; negativo, `NaN`, infinito o demasiado grande se **rechazan**, ya no cuentan como 0); el nivel de `xpForLevel` debe ser un entero seguro positivo (y no pasar de `maxLevel`) y su resultado, exacto (con la curva por defecto, hasta el nivel 18.000.000 aproximadamente). La cuenta es exacta (`bigint`) y la búsqueda del nivel es una búsqueda binaria de a lo sumo 54 pasos: nunca itera sin cota. `levelProgress` también calcula el XP del nivel siguiente, así que a pocos miles de XP de `MAX_SAFE_INTEGER` lanza el mismo error (con `maxLevel` no hay "siguiente" y no pasa). Los parámetros de la curva deben ser enteros seguros (`invalid-curve`).

`levelProgress` en el nivel máximo (`maxLevel`): `level = maxLevel`, `nextLevelXp` y `xpToNext` son `undefined`, `fraction` es 1 y `xpIntoLevel` queda acotado al costo del último nivel (`firstLevelCost + costIncrement * (maxLevel - 1)`), por muy grande que sea el XP; `xp` conserva el total.

### Constructores de eventos

Todos reciben un `BuilderContext` (`{ course, events, clock, newId }`; `events` es todo lo que hay en el store), validan contra el curso y los eventos existentes, devuelven un evento ya validado con el esquema del SDK y lanzan `EngineError` con un `code` tipado si algo no corresponde. No guardan nada.

| Función                                                             | Eventos                                                                                          | Notas                                                                                                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createMissionCompleted({ missionId, score? })`                     | `mission.completed`                                                                              | Lecciones, quizzes, terminales simuladas y jefes de quiz. XP = XP de la misión menos las pistas reveladas (`HintPolicy` / `xpAfterHints`, con su piso). |
| `createVerifiedMissionCompleted({ missionId, receipt, verifiers })` | `{ events, warnings }`: `verification.recorded` siempre; `mission.completed` solo la primera vez | Prácticas y jefes con práctica. Re-verificar una misión ya completada **no** es un error: registra la verificación y no suma XP.                        |
| `createTeardownVerified({ missionId, receipt, verifiers })`         | `{ events, warnings }`: `verification.recorded` siempre; `teardown.verified` solo la primera vez | Recibo `teardown`; la misión debe estar completada. El bonus se da una sola vez.                                                                        |
| `createHintUsed({ missionId, hintId })`                             | `hint.used`                                                                                      | Costo = `xpCost` de la pista o el de la política. Una pista se cobra una sola vez. Sobre una misión ya completada: `already-completed`.                 |
| `createQuizAnswered({ missionId, questionId, correct })`            | `quiz.answered`                                                                                  | `attempt` = respuestas previas a esa pregunta + 1.                                                                                                      |
| `createTerminalStepCompleted({ missionId, stepId })`                | `terminal.step-completed`                                                                        |                                                                                                                                                         |
| `createSettingRecorded({ key, value })`                             | `setting.recorded`                                                                               | Valida opción (`choice`) o patrón (`text`).                                                                                                             |
| `createSelfCheckDeclared({ missionId, selfCheckId })`               | `self-check.declared`                                                                            | Nunca da XP.                                                                                                                                            |

### Recibos (ADR-0006)

Los dos constructores de recibos reciben el recibo **decodificado** (`decodeReceipt`) y las specs de los verificadores del curso (`VerifierSpec[]`, la parte apta para el navegador). Hacen, en orden:

1. `receipt.missionId` coincide con `missionId` (`mission-mismatch`) y `receipt.kind` es el que corresponde al constructor (`wrong-receipt-kind`).
2. `checkReceiptAgainstCourse(receipt, course, verifiers, ajustes)` con los **ajustes resueltos del alumno** (valor registrado o por defecto). Si lo rechaza, lanzan `EngineError` con `code` igual al motivo del SDK (`course-mismatch`, `unknown-mission`, `mission-not-verifiable`, `kind-mismatch`, `unknown-verifier`, `major-version-mismatch`, `settings-mismatch`, `required-check-missing`, `required-check-not-passed`, `nothing-passed`), el mensaje del SDK y, según el caso, `error.checkIds` o `error.settingKeys`.
3. El `nonce` no está en ningún `verification.recorded` (de cualquier curso): si no, `receipt-replayed`. Esto es del motor porque necesita el historial.
4. Misión bloqueada (`mission-locked`) si es la primera vez y faltan prerrequisitos; `mission-not-completed` si se verifica la limpieza antes de la misión.

Devuelven `{ events, warnings }`: `events[0]` es siempre `verification.recorded` (recibo codificado) y, la primera vez, le sigue `mission.completed` (el único que da XP) o `teardown.verified` (el único que da el bonus). El host agrega **todos** los eventos al store y puede mostrar las `warnings` (por ejemplo `version-differs`: mismo major, distinto minor).

Otros códigos de error: `unknown-mission`, `mission-locked`, `already-completed`, `requires-receipt` (`createMissionCompleted` sobre una misión con práctica), `mission-not-completed`, `missing-settings`, `quiz-not-passed`, `terminal-incomplete`, `unknown-hint`, `unknown-question`, `unknown-step`, `unknown-setting`, `invalid-setting-value`, `unknown-self-check`, `already-recorded`, `invalid-event`, `invalid-import`, `duplicate-event-id`, `invalid-argument` (reloj con fecha inválida, entre otros). `usedReceiptNonces(events)` expone los nonces usados.

### Insignias

```ts
evaluateBadges(courses, events, { clock, newId, timeZone? }): BadgeEvaluation
// { events: badge.earned NUEVOS, warnings: BadgeWarning[] }
```

Recibe **la misma lista de cursos y de eventos que `deriveProgress`**. Si hay eventos de un curso que no está en `courses` y alguna insignia cargada tiene un átomo `scope: 'global'` (también dentro de `all` / `any`), `warnings` incluye `{ type: 'global-badges-missing-courses', courseIds }`: el XP y la racha globales ignoran esos cursos. No lanza; los eventos igual se devuelven. Un reloj con fecha inválida lanza `invalid-argument`.

Evalúa, para cada curso de `courses`, todos los átomos de `BadgeCondition` del SDK más `all` / `any`. Cada evento devuelto lleva el `courseId` del curso que declara la insignia. Nunca devuelve una insignia que ya tiene evento. Qué eventos lee cada átomo:

- `mission-completed`, `level-completed`: `mission.completed`. `teardown-verified`, `level-teardowns-verified`: `teardown.verified`.
- `checks-passed` y `verifications`: `verification.recorded`, o sea **cada recibo aceptado**, re-verificaciones incluidas. `checks-passed` mira UN recibo de esa misión y propósito (sin `checkIds`: todos los checks que aplicaron, los opcionales también, deben haber pasado; los omitidos por `not-applicable` no cuentan). `verifications` suma eventos `verification.recorded` del curso.
- `streak` y `xp-total` llevan `scope?: 'course' | 'global'` (ausente = `course`). Con `course` usan la racha máxima y el XP del curso de la insignia; con `global`, el XP total y la racha sobre la actividad de **todos** los cursos que recibe `evaluateBadges`. Por eso hay que pasarle todos los cursos cargados y todos los eventos: con un solo curso, una insignia global solo ve ese curso.

Un nivel sin limpiezas no cumple `level-teardowns-verified`, y un nivel sin quizzes no cumple `perfect-quizzes` (no hay verdad por vacuidad). `perfect-quizzes` exige las misiones completadas y un intento (el primero si `firstAttempt`) con todas las preguntas bien.

### Rachas

```ts
computeStreak(activity: string[] /* instantes ISO */, { now, timeZone? }): StreakState
```

Los días posteriores a "hoy" (el día de `now`) no cuentan ni para la racha actual ni para la máxima, y `activeToday` es verdadero solo si hay actividad en el día de `now`; un evento fechado en el futuro conserva su XP. `now` o un instante de actividad inválidos lanzan `EngineError('invalid-argument')`.

Cuenta como actividad la **primera finalización de cada misión** (`mission.completed`). `verification.recorded` **no** cuenta como actividad de racha, ni tampoco las demás señales (respuestas, pistas, limpiezas, ajustes): verificar de nuevo una misión ya completada no mantiene la racha. Detalles y motivos en el ADR-0005: días calendario en la zona IANA recibida, la racha sigue viva hasta el final del día siguiente a la última actividad, comparación por número de día (inmune al horario de verano).

### Store en memoria y conformidad

```ts
const store = new MemoryProgressStore({ clock, initial?, migrations? });
```

Implementa `ProgressStore`: `append` ignora un id repetido con contenido idéntico, lanza `duplicate-event-id` si el contenido difiere y rechaza eventos inválidos, `export` produce el documento `reino-progress` (con `exportedAt` del reloj inyectado) y `import` fusiona por defecto (`{ mode: 'replace' }` reemplaza). `import` usa `parseProgressExport` (con `migrations`, por defecto las del SDK):

- Un documento que **no es un export válido** (no es JSON, formato o versión ajenos, sobre mal formado) se rechaza entero con `EngineError('invalid-import')` y el store no cambia.
- Un documento válido con **algunos eventos inválidos** importa los válidos y los demás quedan en `ImportSummary.rejected` (`{ index, id?, error }`), junto con `added` y `skippedDuplicates` (más `identicalDuplicates` y `conflicts`, ver "Ids de evento"). En modo `replace` el contenido previo se reemplaza aunque no quede ningún evento válido.

Soporta `subscribe`.

Otras implementaciones (por ejemplo la del navegador) deben pasar los mismos tests:

```ts
// my-store.test.ts
import { runProgressStoreConformance } from '@reino/engine/testing';

runProgressStoreConformance(() => new MyBrowserStore(/* aislado y vacío */), {
  name: 'MyBrowserStore',
});
```

`@reino/engine/testing` importa Vitest (peer dependency opcional): es solo para tests, nunca para código de aplicación.

## De punta a punta

El mismo código corre en `test/readme-example.test.ts`.

```ts
import { decodeReceipt, defineCourse, type VerifierSpec } from '@reino/course-sdk';
import {
  createMissionCompleted,
  createVerifiedMissionCompleted,
  deriveProgress,
  evaluateBadges,
  MemoryProgressStore,
} from '@reino/engine';

const course = defineCourse({/* manifiesto: ver packages/course-sdk/README.md */});
const verifiers: VerifierSpec[] = [/* specs del curso (parte apta para el navegador) */];

// El host inyecta reloj e ids. Los ids deben ser únicos globalmente: UUID, nunca un contador.
const clock = () => new Date();
const newId = () => crypto.randomUUID();
const store = new MemoryProgressStore({ clock });
const ctx = async () => ({ course, events: await store.all(), clock, newId });

// 1. Una lección.
await store.append(createMissionCompleted({ ...(await ctx()), missionId: 'intro' }));

// 2. Una práctica: el host decodifica el recibo que produjo la CLI.
const decoded = decodeReceipt(encodedReceiptFromTheUrl);
if (!decoded.ok) throw new Error(decoded.error);
const verified = createVerifiedMissionCompleted({
  ...(await ctx()),
  verifiers,
  missionId: 'taller',
  receipt: decoded.receipt,
}); // lanza EngineError si el recibo es ajeno, reprobado, de otros ajustes o repetido
for (const event of verified.events) await store.append(event); // verification.recorded (+ mission.completed la primera vez)
// verified.warnings: avisos para el alumno (p. ej. misma versión mayor, distinto minor)

// 3. Insignias: el motor devuelve eventos NUEVOS y el host los agrega.
for (const badge of evaluateBadges([course], await store.all(), { clock, newId }).events) {
  await store.append(badge);
}

// 4. Todo el estado sale de los eventos.
const progress = deriveProgress([course], await store.all(), {
  now: clock(),
  timeZone: 'America/Argentina/Buenos_Aires',
});
progress.courses['forja']?.xp; // XP del curso
progress.courses['forja']?.rank; // rango actual
progress.global.level.level; // nivel global
progress.global.streak.current; // racha actual
```

## Sitio anfitrión con varios cursos

El anfitrión carga **todos** los manifiestos y le pasa **todos** los eventos de su store (un solo store para todos los cursos):

```ts
const state = deriveProgress([awsCourse, dockerCourse, terraformCourse], await store.all(), {
  now: clock(),
});

state.global.xp; // XP global = suma del XP de todos los cursos
state.global.level; // nivel global y progreso hacia el siguiente (curva del ADR-0005)
state.global.streak; // racha sobre la actividad de todos los cursos
state.courses['docker']; // progreso del curso docker, solo con sus eventos
state.orphans; // eventos de cursos que el anfitrión ya no carga
```

- Cada curso solo ve sus propios eventos (`courseId`), aunque dos cursos usen los mismos ids de misión.
- Los constructores trabajan sobre **un** curso: pasales `course` y el store completo (filtran solo). `evaluateBadges` recibe **todos** los cursos (las insignias `scope: 'global'` los necesitan).
- Si un curso se quita del sitio, sus eventos quedan en el store como huérfanos y su XP deja de sumar; si vuelve, vuelve a contar.
- Los rangos son por curso (`courses[id].rank`); el nivel global es otra escala.

## Desarrollo

```bash
corepack pnpm --filter @reino/engine test    # tests con cobertura (umbral 90 %)
corepack pnpm --filter @reino/engine build
```
