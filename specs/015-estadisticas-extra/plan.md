# Plan 015 — Estadísticas extra, días libres y periodo «Todos los registros»

> Spec: specs/015-estadisticas-extra/spec.md
> Estado: implementado (2026-12-13)

## Contexto técnico

`statsService.getStats` calcula el resumen del periodo, los globales históricos, el día de
referencia, el calendario y el resumen de la semana en curso. El contrato de `domain-contracts`
valida la forma de la respuesta y el frontend la consume con `statsApi.get`.

Tres piezas actuales condicionan el enfoque:

1. `getRange(period, reference)` deriva el rango de una fecha. El periodo «Todos los registros» no
   puede derivarse de una fecha: depende de las clases guardadas. Hace falta un helper aparte.
2. El servicio evalúa `evaluateDays` solo con las fechas que necesita (historial, calendario,
   semana y sesiones). Para contar días libres del periodo hay que añadir todas las fechas del
   periodo hasta hoy a esa evaluación.
3. La tarjeta «Global» y el porcentaje de cumplimiento viven en el frontend. El backend ya expone
   los datos necesarios para Inicio; las métricas nuevas del periodo deben calcularse en el
   servicio y viajar en la respuesta para que el contrato siga siendo la fuente única.

`PERIODS` y `PERIOD_OPTIONS` son compartidos. Añadir `all` afecta también a la validación del
calendario y a los periodos admitidos en Inicio, que deben excluirlo.

## Enfoque

### 1. Constantes y contrato

- Añadir `all` al final de `PERIODS` y `PERIOD_OPTIONS` con la etiqueta «Todos los registros».
- Cambiar la etiqueta de `year` de «Año natural (ene–dic)» a «Año natural». El rango del backend
  conserva su etiqueta contextual «Año {año}».
- Exportar `HEATMAP_PERIODS = PERIODS.filter((period) => period !== 'all')` para que el backend
  rechace `all` en `heatmap`.
- Ampliar el contrato `Stats`:

```text
summary:
  averageActiveDayMinutes: number|null   // total ÷ días activos; null si no hay activos
  averageTotalDayMinutes:  number|null   // total ÷ días totales; null si no hay totales
  totalDays:               number        // |activos ∪ libres tomados|
  compliancePercent:       number        // 0–100, entero
restPeriod:
  takenDays:    number
  activeDays:   number                   // libres tomados con actividad
  goalDays:     number                   // libres tomados con meta
  totalMinutes: number
  topSubjects:  Subject[]                // hasta 3, ordenados por minutos
```

`global` se mantiene sin cambios porque Inicio sigue usándolo. Se actualizan typedefs, descriptor
runtime y fixtures de tests.

### 2. Rango «Todos los registros»

- Añadir a `backend/src/utils/date.js` una función pura:

```text
getAllRange(dates, fallback):
  si dates está vacío → { key: 'all', label: 'Todos los registros', from: fallback, to: fallback }
  si no → from = mínima fecha, to = máxima fecha
```

- En `statsService`, elegir el rango así:

```text
periodRange = periodKey === 'all' ? getAllRange(sessionDates, today) : getRange(periodKey, reference)
```

- El recorte con `clampDateRange` se mantiene. Con datos dentro de 1990–9999 no hay recorte.
- La validación del calendario usa `HEATMAP_PERIODS`; `heatmap=all` responde `400`.
- Para `all` sin clases, el resumen queda a cero, los promedios a `null`, `restPeriod` a cero y no
  se evalúan días libres: el periodo se define por los registros existentes.

### 3. Días totales, promedios y cumplimiento

En `statsService`, tras calcular `periodTotals` y los estados:

```text
restWindowEnd = min(periodClamped.to, today)
periodDates   = enumerateAllDays(periodClamped.from, restWindowEnd)  // solo si hay rango
wanted        = unión de las fechas actuales + periodDates
restDates     = fechas de periodDates con state.restDay
activeDates   = claves de periodTotals
totalDays     = |activeDates ∪ restDates|
restActiveWithoutGoal = fechas de restDates activas y sin meta
computableDays        = activeDays - restActiveWithoutGoal
```

- `averageActiveDayMinutes = activeDays > 0 ? round(totalMinutes / activeDays) : null`.
- `averageTotalDayMinutes = totalDays > 0 ? round(totalMinutes / totalDays) : null`.
- `compliancePercent = computableDays > 0 ? round(goalDays / computableDays * 100) : 0`.
- No se usa `global` para estas métricas: todas se limitan al periodo seleccionado, incluido `all`.

### 4. Bloque `restPeriod`

Con las fechas libres tomadas del periodo:

```text
restSessions = periodSessions cuya date está en restDates
restPeriod = {
  takenDays:    restDates.size,
  activeDays:   restDates con minutesByDate > 0,
  goalDays:     restDates con state.goalMet,
  totalMinutes: suma de restSessions,
  topSubjects:  groupBySubject(restSessions, themeNames).slice(0, 3),
}
```

- Solo cuentan fechas libres `<= today`; los días fijos futuros no se suman.
- `takenDays === 0` oculta la sección en el frontend; el backend devuelve el bloque con ceros.
- El porcentaje de cada temática del top 3 se calcula en el frontend sobre `restPeriod.totalMinutes`.

### 5. Frontend

- `PeriodFilter` recibe `showDate` (por defecto `true`). En `StatsPanel` se pasa
  `showDate={filter.period !== 'all'}`; la fecha en estado se conserva para recuperarla al volver.
- `periodPreference`: `stats` admite `PERIODS`; `home` filtra `day` y `all`.
- `StatsDashboard`: las opciones del calendario excluyen `day` y `all`.
- `StatsPanel`:
  - Tarjetas: «Horas del periodo», «Horas promedio», «Días que alcanzaron su meta» y clase más
    larga. Se elimina «Global».
  - «Días que alcanzaron su meta»: sin subtítulo, valor `goalDays`, «🔥 Mejor racha: N días» y
    «X % de cumplimiento» destacado en `var(--primary)`.
  - «Horas promedio»: dos valores con las etiquetas «Días activos» y
    «Días totales (activos + libres)»; `null` se muestra como «Sin datos».
  - Orden: tarjetas, «Horas por temática», sección «Días libres», «Registros del periodo».
- Pulido visual:
  - `.average .metric__value` a 1.33rem (−30 % respecto a la métrica principal) y
    `.average .metric__hint` con `margin-top: 2px`.
  - `.goal-card__compliance strong` a 1.5rem en `var(--primary)`.
  - `.longest__title` a 1.3rem (+30 %).
  - `.period-filter > .field` con `margin-left: auto` para que la fecha quede a la derecha cuando
    baja de línea.
- `SubjectBreakdown`: horas y porcentaje a la derecha; el porcentaje usa el tamaño de
  `.card__title` (1rem) y `var(--primary)`. La barra usa el porcentaje sobre el total del periodo.
- `percentages.js`: helpers puros `percentOf(part, total)`, `roundPercent(part, total)` y
  `formatPercent(part, total)`; este último devuelve «<1 %» cuando hay tiempo y redondea a 0.
- `AverageHoursCard.jsx`: tarjeta de promedios.
- `RestPeriodSection.jsx`: sección con encabezado «Días libres» y tres tarjetas:
  - «Días tomados»: cuántos días libres se han tomado.
  - «Actividad en días libres»: tiempo total, «Con actividad: N de M (X %)» y
    «Con meta: N de M (X %)».
  - «Temáticas en días libres»: top 3 con tiempo y porcentaje sobre el tiempo en días libres;
    estado vacío si no hay actividad.
- Estilos en `frontend/src/styles/stats.css`: `.stats-section`, `.stats-section__title`,
  `.averages`, `.subject__stats` y `.subject__percent`. Sin colores literales; todo con tokens.
  La rejilla de promedios usa `minmax(140px, 1fr)` para no desbordar a 375 px.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `packages/domain-constants/index.js` | Añadir `all`, renombrar `year`, exportar `HEATMAP_PERIODS`. |
| `packages/domain-constants/test/constants.test.js` | Cubrir orden, etiquetas y periodos del calendario. |
| `packages/domain-contracts/index.js` | Ampliar typedefs y descriptor de `Stats` con promedios, cumplimiento y `restPeriod`. |
| `packages/domain-contracts/test/contracts.test.js` | Fixture y casos de campos nuevos. |
| `backend/src/utils/date.js` | Añadir `getAllRange`. |
| `backend/test/date.test.js` | Probar `all` válido y `getAllRange` con/sin fechas. |
| `backend/src/stats/stats.service.js` | Rango `all`, validación del calendario, promedios, cumplimiento y `restPeriod`. |
| `backend/test/stats.service.test.js` | Tests de periodo `all`, promedios, cumplimiento, días libres e historial largo. |
| `frontend/src/stats/PeriodFilter.jsx` | Prop `showDate`. |
| `frontend/src/stats/periodPreference.js` | `all` en Estadísticas y excluido en Inicio. |
| `frontend/src/stats/StatsDashboard.jsx` | Excluir `all` del calendario. |
| `frontend/src/stats/StatsPanel.jsx` | Nuevas tarjetas, orden, fecha oculta, pulido de la tarjeta de meta y sección de días libres. |
| `frontend/src/stats/AverageHoursCard.jsx` | Nuevo componente de promedios. |
| `frontend/src/stats/RestPeriodSection.jsx` | Nueva sección de días libres. |
| `frontend/src/stats/SubjectBreakdown.jsx` | Porcentaje y barra sobre el total. |
| `frontend/src/stats/percentages.js` | Helpers de porcentaje. |
| `frontend/src/styles/stats.css` | Estilos de promedios, sección, porcentaje, cumplimiento, tamaños y alineación de la fecha. |
| `frontend/test/fixtures/contracts.js` | Fixture con campos nuevos. |
| `frontend/test/stats/StatsPanel.test.jsx` | Etiquetas, tarjetas, fecha oculta y días libres. |
| `frontend/test/stats/SubjectBreakdown.test.jsx` | Porcentaje y anchura de barra. |
| `frontend/test/stats/AverageHoursCard.test.jsx` | Nuevo test de la tarjeta. |
| `frontend/test/stats/RestPeriodSection.test.jsx` | Nuevo test de la sección. |
| `frontend/test/stats/percentages.test.js` | Nuevo test de helpers. |
| `frontend/test/stats/periodPreference.test.js` | `all` por pestaña. |
| `frontend/test/stats/StatsDashboard.test.jsx` | Opciones del calendario sin «Todos los registros». |
| `README.md` | Periodo `all`, etiqueta «Año natural», respuesta de stats y sección de días libres. |
| `MEMORY.md` | Entrada de cierre al terminar. |

## Decisiones y alternativas

- **`all` se resuelve con `getAllRange(dates, fallback)` y no con `getRange`.** El rango depende de
  los datos, no de una fecha. Alternativa descartada: añadir un parámetro de sesiones a `getRange`,
  que ensuciaría una función pura usada por todos los periodos.
- **Los promedios y el cumplimiento se calculan en el backend.** El contrato ya es la fuente única
  y así Inicio y Estadísticas comparten criterio. Alternativa descartada: derivarlos en el frontend
  a partir de recuentos, que obligaría a duplicar la regla de días computables.
- **`restPeriod` es un bloque nuevo y no se mezcla con `rest`.** `rest` describe la semana en curso
  para Inicio; `restPeriod` describe el periodo elegido en Estadísticas. Alternativa descartada:
  reutilizar `rest`, que rompería Inicio.
- **El porcentaje del top 3 usa el tiempo en días libres como denominador.** Es el subconjunto que
  se está analizando; usar el total del periodo daría porcentajes poco útiles.
- **El porcentaje de cumplimiento reutiliza el criterio de Inicio (opción A).** Los días libres con
  actividad pero sin meta no penalizan. Alternativa descartada: dividir entre días activos, que
  cambia el significado de la tarjeta.
- **La barra de temáticas pasa de relativa al máximo a porcentaje del total.** Lo pide la spec y
  hace comparables las barras con el porcentaje mostrado.
- **La tarjeta del periodo anual mantiene «Año 2026» como etiqueta contextual.** El selector usa
  «Año natural» y la tarjeta conserva el año concreto del rango. Alternativa descartada: repetir
  «Año natural» en la tarjeta y perder la referencia del año.
- **La primera tarjeta de la sección se llama «Días tomados».** Evita repetir el encabezado «Días
  libres» y deja claro que cuenta descansos ya transcurridos. Alternativa descartada: duplicar el
  nombre de la sección.
- **El pulido refuerza la jerarquía sin cambiar los datos.** El cumplimiento gana peso (1.5rem,
  `var(--primary)`), los promedios bajan a 1.33rem y la clase más larga sube a 1.3rem; la racha
  conserva el fuego de Inicio. Alternativa descartada: convertir el porcentaje en el valor
  principal de la tarjeta, que restaría protagonismo a los días con meta.
- **Inicio no cambia de tarjetas.** El periodo `all` se excluye del calendario y de la preferencia
  de Inicio; `global` sigue alimentando sus tarjetas.

## Riesgos

- **Rango `all` muy largo.** Se enumeran días solo para detectar libres y solo hasta hoy. El
  historial de sesiones ya se recorre completo; el rango no trunca datos.
- **`all` sin sesiones.** Se usa hoy como rango de transporte para que el frontend pueda pedir
  clases, pero los cálculos del periodo quedan a cero. Se cubre con test.
- **Días fijos futuros.** `evaluateDays` los marca `restDay`; el servicio filtra `date <= today`
  antes de contarlos como tomados.
- **Cambio del contrato.** Todos los fixtures y el test de contrato se actualizan en la misma
  tarea para que `npm test` no quede roto entre tareas.
- **Selector de nueve botones a 375 px.** `.segmented` ya envuelve; se comprueba manualmente y con
  la etiqueta larga de promedios.

## Verificación contra la constitución

- Principio 1: no se añaden dependencias; solo se amplían constantes, contrato y componentes.
- Principio 2: spec 015 aprobada; RF-1 a RF-33 tienen test asociado en la matriz.
- Principio 3: backend en `repository`/`service`/`routes` sin cambios de capas; frontend con
  `*.api.js`, `use*.js` y componentes de una responsabilidad.
- Principio 4: cada cambio se escribe con test que falla antes (rojo → verde); `npm test` y
  `npm run lint` en verde antes de cerrar.
- Principio 5: no se tocan los JSON ni la persistencia; `all` solo lee las sesiones existentes.
- Principio 6: identificadores en inglés, textos de UI y mensajes en español.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| RF-1 | `StatsPanel` muestra «Horas promedio» con dos valores etiquetados. |
| RF-2 | Backend: total ÷ días activos; frontend: valor formateado. |
| RF-3 | Backend: días totales = unión activos + libres, sin duplicar. |
| RF-4 | Backend: `averageActiveDayMinutes` `null`; frontend: «Sin datos». |
| RF-5 | Backend: `averageTotalDayMinutes` `null`; frontend: «Sin datos». |
| RF-6 | Backend redondea al minuto; `formatMinutes` presenta la duración. |
| RF-7 | `SubjectBreakdown` muestra horas y porcentaje a la derecha, con clase propia. |
| RF-8 | `percentages`: 0,4 % → «<1 %»; 0 minutos → «0 %». |
| RF-9 | `SubjectBreakdown` anchura de barra = porcentaje redondeado del total. |
| RF-10 | Constantes, selector y backend ofrecen `all` después de `year`. |
| RF-11 | Constantes y selector muestran «Año natural» sin «(ene–dic)». |
| RF-12 | Backend: `all` usa mínima/máxima sesión e ignora la fecha de referencia. |
| RF-13 | `StatsPanel` oculta «Fecha de referencia» con `all` y la recupera al volver. |
| RF-14 | Backend: `subjects` de `all` son las horas históricas; panel las muestra. |
| RF-15 | `StatsPanel` no renderiza «Global». |
| RF-16 | Tarjeta de meta muestra «🔥 Mejor racha: N días». |
| RF-17 | Tarjeta «Días que alcanzaron su meta» sin subtítulo, con días y «X % de cumplimiento». |
| RF-18 | `periodPreference` guarda/lee `all` en Estadísticas; Inicio lo rechaza. |
| RF-19 | Backend y panel: periodo vacío sin errores, totales cero, promedios vacíos. |
| RF-20 | `PeriodFilter` muestra la fecha en periodos distintos de `all`. |
| RF-21 | `RestPeriodSection` renderiza encabezado y tres tarjetas («Días tomados», actividad y temáticas) en el orden pedido. |
| RF-22 | Sección oculta si `takenDays === 0`. |
| RF-23 | Tarjeta de días libres muestra `takenDays`. |
| RF-24 | Actividad: «Con actividad: N de M (X %)». |
| RF-25 | Actividad: «Con meta: N de M (X %)». |
| RF-26 | Actividad: tiempo total de clases en días libres. |
| RF-27 | Top 3 con nombre, tiempo y porcentaje sobre el tiempo en días libres. |
| RF-28 | Sin actividad: ceros, 0m, lista vacía. |
| RF-29 | Sin días libres tomados no se calculan porcentajes ni se muestra la sección. |
| RF-30 | Backend: porcentajes de actividad y meta ÷ días libres tomados. |
| RF-31 | Backend y panel: `restPeriod` funciona también con `all`. |
| RF-32 | Backend: cumplimiento = días con meta ÷ días computables (opción A). |
| RF-33 | Backend: sin días computables, cumplimiento 0 %. |
| NFR-3 | Backend: `all` con un historial de más de 4000 días no se trunca. |

## Orden de implementación

1. Constantes y contrato (T1).
2. Rango `all` y validación del calendario (T2).
3. Promedios y cumplimiento (T3).
4. Bloque `restPeriod` (T4).
5. Selector, fecha oculta y preferencia (T5).
6. Tarjetas de Estadísticas y promedios (T6).
7. Porcentaje y barra por temática (T7).
8. Sección de días libres y estilos (T8).
9. Documentación y verificación final (T9).

## Fuera de alcance

Se respeta el fuera de alcance de la spec: no se añaden estadísticas no pedidas, gráficos,
desglose por sesión, cambios en las tarjetas de Inicio, calendario para `all`, recordatorios,
agenda, edición de días libres desde Estadísticas ni objetivos específicos para días libres.
