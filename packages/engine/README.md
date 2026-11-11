# @reino/engine

Motor de gamificación de Reino de la Nube: **XP, niveles, rangos, insignias y rachas derivados de eventos** (ADR-0002). TypeScript puro, sin React, sin SDKs de nube y sin APIs de Node ni del navegador: corre en ambos. Solo depende de `@reino/course-sdk`. No sabe nada de ningún curso en particular.

Principios:

- **Funciones puras.** El motor nunca lee el reloj (`Date.now()`) ni genera ids: el reloj (`Clock = () => Date`), el generador de ids (`IdGenerator = () => string`) y el "ahora" entran por parámetro.
- **El estado se deriva.** Nunca se persiste un total. `deriveProgress` recalcula todo desde los eventos; es determinista e idempotente (ordena por `at` y luego por `id`, y los ids repetidos cuentan una vez).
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

- `courses[courseId]` (`CourseProgress`): `xp` (= `missionXp` + `bonusXp`), `missions[id]` (`status`: `locked | available | completed`, XP, pistas, limpieza verificada, ajustes faltantes), `completedMissionIds`, `verifiedTeardownIds`, `availableMissionIds`, `lockedMissionIds`, `unlockedMissionIds` (completadas + disponibles), `levels` y `completedLevelIds`, `rank` (rango actual) y `ranksEarned`, `badges`, `settings` (ajustes resueltos: valor registrado o por defecto), `missingRequiredSettings`, `skills` (misiones completadas / totales por habilidad) y `streak`.
- `global`: `xp` (suma de todos los cursos), `level` (`LevelProgressInfo`: nivel, XP dentro del nivel, XP que falta, fracción), `streak` (actual y máxima, sobre la actividad de todos los cursos), `badges`, `badgeCount`, `completedMissionCount`.
- `orphans`: eventos de cursos o misiones (o insignias y ajustes) que ya no existen en los manifiestos. No suman nada, el host los conserva en el store, y vuelven a contar si el curso se carga de nuevo.

Reglas: una misión se completa **una vez** (cuenta la primera finalización; las repeticiones no dan XP). El XP de una misión es la instantánea guardada en su evento. Un nivel se completa al vencer su jefe, o al completar todas sus misiones si no tiene jefe. El rango actual es el de `grantsRank` del último nivel completado que lo otorga (si no hay ninguno, el `startingRank` del curso). Una misión está disponible cuando todos sus prerrequisitos están completados.

### Curva de nivel global (ADR-0005)

```ts
levelForXp(xp, curve?): number            // XP -> nivel (empieza en 1)
xpForLevel(level, curve?): number         // nivel -> XP acumulado (inversa exacta)
levelProgress(xp, curve?): LevelProgressInfo
DEFAULT_LEVEL_CURVE = { firstLevelCost: 100, costIncrement: 50 }
```

El costo de pasar del nivel `n` al `n + 1` es `firstLevelCost + costIncrement * (n - 1)`. Con la curva por defecto, un curso de ~10.700 XP llega al nivel 20 y dos cursos así, al 28. Los rangos de cada curso **no** dependen de esta curva.

### Constructores de eventos

Todos reciben un `BuilderContext` (`{ course, events, clock, newId }`; `events` es todo lo que hay en el store), validan contra el curso y los eventos existentes, devuelven un evento ya validado con el esquema del SDK y lanzan `EngineError` con un `code` tipado si algo no corresponde. No guardan nada.

| Función                                                  | Evento                    | Notas                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createMissionCompleted({ missionId, score? })`          | `mission.completed`       | Lecciones, quizzes, terminales simuladas y jefes de quiz. XP = XP de la misión menos las pistas reveladas (`HintPolicy` / `xpAfterHints`, con su piso). |
| `createVerifiedMissionCompleted({ missionId, receipt })` | `mission.completed`       | Prácticas y jefes con práctica. Recibe el recibo **decodificado** (`decodeReceipt`).                                                                    |
| `createTeardownVerified({ missionId, receipt })`         | `teardown.verified`       | Recibo `teardown`; bonus del manifiesto; la misión debe estar completada y la limpieza no verificada.                                                   |
| `createHintUsed({ missionId, hintId })`                  | `hint.used`               | Costo = `xpCost` de la pista o el de la política. Una pista se cobra una sola vez.                                                                      |
| `createQuizAnswered({ missionId, questionId, correct })` | `quiz.answered`           | `attempt` = respuestas previas a esa pregunta + 1.                                                                                                      |
| `createTerminalStepCompleted({ missionId, stepId })`     | `terminal.step-completed` |                                                                                                                                                         |
| `createSettingRecorded({ key, value })`                  | `setting.recorded`        | Valida opción (`choice`) o patrón (`text`).                                                                                                             |
| `createSelfCheckDeclared({ missionId, selfCheckId })`    | `self-check.declared`     | Nunca da XP.                                                                                                                                            |

Códigos de error de recibos: `receipt-wrong-course`, `receipt-wrong-mission`, `receipt-wrong-kind` (un recibo `teardown` no completa una práctica), `receipt-not-passed` (`receiptOutcome` no aprobado) y `receipt-replayed` (el `nonce` ya está en un evento, de cualquier curso). Otros: `unknown-mission`, `mission-locked`, `already-completed`, `requires-receipt`, `not-verifiable`, `no-teardown`, `mission-not-completed`, `missing-settings`, `quiz-not-passed`, `terminal-incomplete`, `unknown-hint`, `unknown-question`, `unknown-step`, `unknown-setting`, `invalid-setting-value`, `unknown-self-check`, `already-recorded`, `invalid-event`. `usedReceiptNonces(events)` expone los nonces usados.

### Insignias

```ts
evaluateBadges(course, events, { clock, newId, timeZone? }): ProgressEvent[] // solo `badge.earned` NUEVOS
```

Evalúa todos los átomos de `BadgeCondition` del SDK más `all` / `any`, sobre los eventos de **ese curso** (`xp-total` es el XP del curso; `streak` es la racha máxima del curso). Nunca devuelve una insignia que ya tiene evento. Un nivel sin limpiezas no cumple `level-teardowns-verified`, y un nivel sin quizzes no cumple `perfect-quizzes` (no hay verdad por vacuidad). `perfect-quizzes` exige las misiones completadas y un intento (el primero si `firstAttempt`) con todas las preguntas bien.

### Rachas

```ts
computeStreak(activity: string[] /* instantes ISO */, { now, timeZone? }): StreakState
```

Cuenta como actividad la **primera finalización de cada misión**. Detalles y motivos en el ADR-0005: días calendario en la zona IANA recibida, la racha sigue viva hasta el final del día siguiente a la última actividad, comparación por número de día (inmune al horario de verano).

### Store en memoria y conformidad

```ts
const store = new MemoryProgressStore({ clock, initial? });
```

Implementa `ProgressStore`: `append` ignora ids repetidos y rechaza eventos inválidos, `export` produce el documento `reino-progress` (con `exportedAt` del reloj inyectado), `import` fusiona por defecto (`{ mode: 'replace' }` reemplaza), valida con `parseProgressExport` y rechaza con `EngineError('invalid-import')` sin tocar el store. Soporta `subscribe`.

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
import { decodeReceipt, defineCourse } from '@reino/course-sdk';
import {
  createMissionCompleted,
  createVerifiedMissionCompleted,
  deriveProgress,
  evaluateBadges,
  MemoryProgressStore,
} from '@reino/engine';

const course = defineCourse({/* manifiesto: ver packages/course-sdk/README.md */});

// El host inyecta reloj e ids (en el navegador: crypto.randomUUID()).
let n = 0;
const clock = () => new Date();
const newId = () => `evt-${String(++n)}`;
const store = new MemoryProgressStore({ clock });
const ctx = async () => ({ course, events: await store.all(), clock, newId });

// 1. Una lección.
await store.append(createMissionCompleted({ ...(await ctx()), missionId: 'intro' }));

// 2. Una práctica: el host decodifica el recibo que produjo la CLI.
const decoded = decodeReceipt(encodedReceiptFromTheUrl);
if (!decoded.ok) throw new Error(decoded.error);
await store.append(
  createVerifiedMissionCompleted({
    ...(await ctx()),
    missionId: 'taller',
    receipt: decoded.receipt,
  }),
); // lanza EngineError si el recibo es ajeno, reprobado o repetido

// 3. Insignias: el motor devuelve eventos NUEVOS y el host los agrega.
for (const badge of evaluateBadges(course, await store.all(), { clock, newId })) {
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
- Los constructores y `evaluateBadges` trabajan sobre **un** curso: pasales `course` y el store completo (filtran solo).
- Si un curso se quita del sitio, sus eventos quedan en el store como huérfanos y su XP deja de sumar; si vuelve, vuelve a contar.
- Los rangos son por curso (`courses[id].rank`); el nivel global es otra escala.

## Desarrollo

```bash
corepack pnpm --filter @reino/engine test    # tests con cobertura (umbral 90 %)
corepack pnpm --filter @reino/engine build
```
