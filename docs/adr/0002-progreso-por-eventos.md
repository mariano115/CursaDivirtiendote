# 0002. Progreso derivado de eventos

- **Estado:** Aceptado
- **Fecha:** 2026-11-10
- **Tarea:** F1-02 / F1-04

## Contexto

La persistencia es solo local (localStorage/IndexedDB) detrás de una interfaz `ProgressStore`, con exportar e importar en JSON. Además, la plataforma tiene que integrarse en un sitio más grande con XP global entre cursos, y las reglas de gamificación (curva de XP, insignias, rachas) van a cambiar con el tiempo. Hace falta un modelo de progreso que:

- sobreviva a cambios de reglas sin perder historia;
- se pueda exportar, importar y fusionar entre dispositivos sin conflictos;
- sea compartido por el motor, la web y cualquier anfitrión externo.

## Decisión

- El progreso se guarda como una **secuencia append-only de eventos** (`ProgressEvent`). XP, nivel, rango, insignias y rachas se **derivan** de los eventos con funciones puras del motor. Nunca se persiste un total.
- Los tipos de eventos y `ProgressStore` viven en `@reino/course-sdk` (no en `engine`), porque los comparten el motor, la web y los anfitriones.
- Eventos de la versión 1 (unión discriminada por `type`):
  `mission.completed`, `teardown.verified`, `quiz.answered`, `hint.used`, `terminal.step-completed`, `badge.earned`, `setting.recorded`, `self-check.declared`.
- Todo evento lleva `schemaVersion`, `id` único, `courseId`, `courseVersion` y `at` (ISO 8601).
- `mission.completed` guarda el XP otorgado como **instantánea** (después de las pistas). Si cambia la curva o el XP base de una misión, lo ya ganado no cambia.
- `badge.earned` también es un evento: las insignias ganadas no se pierden si cambia la condición.
- Exportación: documento `ProgressExport` (`format: 'reino-progress'`, `version: 1`, `exportedAt`, `events`). La importación por defecto **fusiona** por `id` de evento.
- Migraciones: un cambio de forma crea `schemaVersion: 2` y una migración en `parseProgressEvent`. Los eventos almacenados no se reescriben.

## Alternativas consideradas

- **Guardar el estado agregado** (XP total, misiones hechas): más simple al principio, pero fusionar dos dispositivos o corregir una regla de XP pierde información y produce conflictos.
- **Eventos en `engine`:** obligaría a que la web y los anfitriones dependan del motor solo para los tipos, y a la CLI también si alguna vez escribe eventos.
- **CRDT o sincronización:** innecesario sin backend.

## Consecuencias

- El motor recalcula el estado completo en cada carga. Con cientos o pocos miles de eventos es trivial; si crece, se agrega una caché derivada (descartable) sin cambiar el contrato.
- Las rachas y las insignias por fecha dependen del reloj del dispositivo (`at`). Aceptado: no hay servidor que lo garantice.
- Exportar e importar es copiar eventos; fusionar es unión por `id`.
- La historia completa queda disponible para nuevas insignias retroactivas.
