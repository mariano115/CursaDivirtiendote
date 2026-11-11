# 0005. Curva de XP y nivel global

- **Estado:** Aceptado en el CHECKPOINT 1 (actualizado el 2026-11-11 por la adaptación al recibo v2, ADR-0006, y por la corrección de la revisión independiente: dominio de la curva, ids únicos, coherencia con el manifiesto y fechas inválidas)
- **Fecha:** 2026-11-11
- **Tarea:** F1-05

## Contexto

El motor (`@reino/engine`) deriva el progreso de los eventos (ADR-0002). Hay dos escalas distintas:

- **Por curso:** XP del curso, niveles del curso completados y **rango** (`Level.grantsRank`). Los rangos se otorgan al completar un nivel del curso (su jefe vencido, o todas sus misiones si no tiene jefe). **No dependen de ninguna curva.**
- **Global:** un sitio anfitrión con varios cursos suma el XP de todos y muestra un nivel global. Esta es la única que necesita una curva.

Restricciones que pesan sobre la curva:

- El curso completo de AWS da unos **10.700 XP**. Un segundo curso de tamaño parecido debería sentirse como un avance real, no como un detalle.
- Tiene que ser fácil de explicar al alumno ("el siguiente nivel cuesta X XP"), determinista, entera (sin errores de punto flotante en los bordes) e **invertible** (nivel → XP y XP → nivel).
- El XP ya ganado se guarda como instantánea en los eventos (ADR-0002). La curva solo interpreta el total: cambiarla nunca pierde historia, solo reubica niveles.

## Decisión

**Progresión aritmética del costo por nivel.** Pasar del nivel `n` al `n + 1` cuesta

```
costo(n) = firstLevelCost + costIncrement * (n - 1)
```

y el XP acumulado para **llegar** al nivel `n` (el nivel 1 vale 0) es

```
xpForLevel(n) = (n - 1) * firstLevelCost + costIncrement * (n - 1) * (n - 2) / 2
```

- Parámetros (`LevelCurve`): `firstLevelCost` (entero ≥ 1), `costIncrement` (entero ≥ 0) y, opcional, `maxLevel`. Con `costIncrement = 0` la curva es lineal. Por defecto (`DEFAULT_LEVEL_CURVE`): **`firstLevelCost = 100`, `costIncrement = 50`**.
- `levelForXp(xp)` es la inversa exacta: resuelve la cuadrática en forma cerrada y corrige con aritmética entera (`xpForLevel(levelForXp(x)) <= x < xpForLevel(levelForXp(x) + 1)` siempre). las fracciones se redondean hacia abajo; el XP negativo, `NaN`, infinito o mayor que `Number.MAX_SAFE_INTEGER` es un error (`EngineError('invalid-argument')`), ya no cuenta como 0. Ver "Dominio y exactitud".
- `levelProgress(xp)` devuelve el nivel, el XP dentro del nivel, lo que falta y la fracción hacia el siguiente (para la barra de progreso). Con `maxLevel`, en el tope la fracción es 1, no hay "siguiente" (`nextLevelXp` y `xpToNext` son `undefined`) y `xpIntoLevel` se acota al costo del último nivel, `firstLevelCost + costIncrement * (maxLevel - 1)`.
- **Nivel global = `levelForXp(suma del XP de todos los cursos)`.** El XP de un curso es la suma del XP de sus misiones completadas (primera finalización de cada una) más los bonus de limpieza verificada. Las insignias no dan XP.

Tabla con la curva por defecto:

| Nivel | XP acumulado | Costo de pasar al siguiente |
| ----: | -----------: | --------------------------: |
|     1 |            0 |                         100 |
|     2 |          100 |                         150 |
|     3 |          250 |                         200 |
|     4 |          450 |                         250 |
|     5 |          700 |                         300 |
|     6 |        1.000 |                         350 |
|    10 |        2.700 |                         550 |
|    15 |        5.950 |                         800 |
|    20 |       10.450 |                       1.050 |
|    25 |       16.200 |                       1.300 |
|    28 |       20.250 |                       1.450 |
|    30 |       23.200 |                       1.550 |
|    40 |       40.950 |                       2.050 |
|    50 |       63.700 |                       2.550 |

Con esta curva el curso de AWS completo (~10.700 XP) termina en el **nivel 20**; dos cursos de ese tamaño (~21.400 XP), en el **nivel 28**. Pasar de un nivel al siguiente cuesta, a esa altura, alrededor de una misión grande: el avance se nota pero se desacelera.

### Dominio y exactitud

Todo el cálculo es entero y exacto (`bigint`) y se verifica contra `Number.MAX_SAFE_INTEGER`; nunca se devuelve una aproximación en coma flotante.

- `levelForXp`, `levelProgress`: el XP (tras redondear hacia abajo) debe ser un entero seguro no negativo. `xpForLevel`: el nivel debe ser un entero seguro positivo (y no mayor que `maxLevel`). Los parámetros de la curva deben ser enteros seguros (`invalid-curve`).
- Si el resultado no sería un entero seguro exacto (por ejemplo `xpForLevel(2 ** 40)`, o un nivel por encima de 2^53 - 1), se lanza `invalid-argument`. Con la curva por defecto, `xpForLevel` es exacto hasta el nivel 18.000.000 aproximadamente.
- `levelForXp` busca el mayor `steps` con `xpForLevel(steps + 1) <= xp` por **búsqueda binaria** sobre `[0, xp]` (la cota vale porque cada nivel cuesta al menos 1): a lo sumo 54 iteraciones, sin forma cerrada ni bucles de corrección sin tope. Reemplaza al esquema anterior (raíz cuadrada en coma flotante y bucles `while`), que no terminaba con `1e300` y daba un nivel incorrecto con `1e20`.
- `levelProgress` también necesita el XP del nivel siguiente: a pocos miles de XP de `MAX_SAFE_INTEGER` lanza `invalid-argument` (con `maxLevel` no hay siguiente y no ocurre). El XP real de un curso nunca se acerca a ese rango; el límite existe para que el motor no devuelva basura ante datos corruptos.

### Reglas que el motor fija junto con la curva

- **Qué cuenta para la racha:** un día "activo" es un día calendario con al menos una **primera finalización de misión** (`mission.completed`; las repeticiones de una misión ya completada no cuentan). Los demás eventos (respuestas, pistas, limpiezas, ajustes y `verification.recorded`, o sea las re-verificaciones de una misión ya completada) no mantienen la racha: así coincide con la condición `streak` de las insignias del SDK ("días consecutivos con al menos una misión completada"). La racha **sigue viva hasta el final del día siguiente** a la última actividad (`current` > 0 si la última actividad fue hoy o ayer); `longest` es la racha máxima histórica.
- **Hoy y el futuro:** los días posteriores al día de `now` (reloj desfasado, datos importados) no cuentan para la racha actual ni para la máxima, y `activeToday` es verdadero solo si hay actividad en el día de `now`. Un evento fechado en el futuro **conserva su XP**. Una racha cuya última actividad es futura da `current = 0` y `lastActiveDay` es el último día no posterior a hoy.
- **Día calendario:** se calcula en una zona horaria IANA recibida por parámetro (por defecto `UTC`) y el "hoy" también se recibe por parámetro. Los días se comparan como **números de día de calendario** (no restando horas), por lo que los días de 23 o 25 horas por horario de verano no rompen ni inventan rachas. **Limitación conocida:** hay días calendario que no existen en una zona (por ejemplo `Pacific/Apia` saltó del 29 al 31 de diciembre de 2011, así que el 30-12-2011 no existe allí). Los números de día se comparan por consecutividad aritmética, de modo que dos días reales separados por el salto aparecen como "no consecutivos" (la racha se corta) aunque para la persona fueran días seguidos. No se corrige: es un caso histórico único y el costo de un calendario por zona no lo justifica.
- **Racha y XP global:** la racha global se calcula sobre la actividad de todos los cursos juntos y cada curso expone además la suya. Las insignias `streak` y `xp-total` usan por defecto la del curso que las declara; con `scope: 'global'` (contrato del SDK) usan la racha global y el XP global, que el motor calcula con todos los cursos que recibe `evaluateBadges(courses, events, options)`.
- **Qué da XP:** solo `mission.completed` (una vez por misión: si hay dos, cuenta la primera) y `teardown.verified` (el bonus, una vez por misión). `verification.recorded` se emite por cada recibo aceptado, re-verificaciones incluidas, pero no da XP; alimenta las insignias `checks-passed` y `verifications` (ADR-0006).
- **Eventos huérfanos:** un evento de un curso o misión que ya no está en los manifiestos (o una insignia o ajuste que ya no existe) no suma nada, se conserva en el store y se informa en `orphans`. Si el curso vuelve a cargarse, vuelve a contar.
- **Orden y duplicados:** los eventos se ordenan por `at` (instante) y luego por `id` (y, a igual id, por contenido canónico); el resultado no depende del orden de llegada. Los **ids de evento son únicos globalmente** (entre cursos). Un id repetido con contenido idéntico (comparación con claves ordenadas) se ignora; un id repetido con contenido distinto es un **conflicto**: gana el primero en el orden determinista y el descartado se informa en `duplicates` (`{ id, event, kept }`). Nunca se descarta un evento sin dejar rastro.
- **Fechas inválidas:** un `now` inválido en `deriveProgress`, `computeStreak` o `evaluateBadges` lanza `EngineError('invalid-argument')`. Un evento con `at` inválido no tumba la derivación: se excluye y se informa en `orphans` con motivo `invalid-time`. En el orden, una fecha inválida va antes que cualquier fecha válida (no se confunde con la época 0).

### Coherencia de los eventos con el manifiesto

El progreso es local y no se busca antitrampa (ADR-0002), pero el estado derivado tiene que ser coherente con el curso cargado. Los eventos guardan una instantánea del XP, así que el motor la acota con el manifiesto vigente:

- **XP de misión contado** = `min(event.xp, mission.xp)`, nunca negativo. Un evento con menos XP (pistas) se respeta; con más, se recorta (`xp-capped`).
- **`teardown.verified`** solo suma si la misión define limpieza (si no: `teardown-not-defined`) **y** estaba completada en un instante igual o anterior (si no: `teardown-before-completion`; un `teardown.verified` posterior sí cuenta). El bonus contado = `min(event.bonusXp, bonus del manifiesto)` (`bonus-capped` si se recorta). Los `teardown.verified` repetidos de una misión ya contada son repeticiones y no se informan.
- **Prerrequisitos:** un `mission.completed` de una misión cuyos prerrequisitos no están completos **se cuenta** y no se informa: el grafo del curso puede haber cambiado entre versiones y no hay que quitarle al alumno lo que ya ganó.
- Todo evento recortado o ignorado por estas reglas se informa en `inconsistencies` (`{ event, reason, countedXp }`), separado de `orphans` (que son eventos de cosas que ya no existen). Las insignias, los niveles, los rangos y el XP global usan los hechos ya recortados.
- Una misión con práctica verificada otorga siempre el XP completo de la misión: las pistas solo descuentan en quizzes y terminales simuladas.

## Alternativas consideradas

- **Curva exponencial** (`costo(n) = base * r^n`): el nivel deja de avanzar enseguida (con `r = 1,15` el nivel 20 cuesta más de 10 veces el nivel 5) y desalienta al alumno que suma cursos. Además no es entera.
- **Curva lineal** (`costIncrement = 0`): predecible, pero el nivel crece sin freno y deja de significar nada después del segundo curso. Sigue disponible como parámetro.
- **Tabla fija de umbrales:** fácil de leer, pero hay que mantenerla a mano y define un tope arbitrario. La fórmula da infinitos niveles sin datos.
- **Una curva por curso y nivel global = promedio o máximo:** pierde la propiedad "más cursos = más nivel" que pide el sitio anfitrión.
- **Fórmula polinómica con exponente fraccionario (`n^1,5`):** más "natural" para algunos juegos, pero no se invierte exactamente en enteros y complica la explicación.

## Consecuencias

- Cambiar `firstLevelCost` o `costIncrement` reubica el nivel global de todos los alumnos sin tocar sus eventos. Los anfitriones pueden pasar su propia `LevelCurve` a `deriveProgress`.
- Los rangos narrativos siguen siendo por curso y no se ven afectados por la curva.
- La curva tiene un costo por nivel creciente sin tope; si un anfitrión quiere un tope, usa `maxLevel`.
- La definición de racha (solo primeras finalizaciones de misión) deja afuera, a propósito, la actividad "liviana" (leer, responder). Si el producto pide premiar esa actividad, hay que ampliar el ADR y la condición `streak` del SDK a la vez.
- La zona horaria es una preferencia del dispositivo: si el alumno viaja, su racha puede ganar o perder un día en los bordes. Aceptado (ADR-0002: sin servidor no hay reloj confiable).
