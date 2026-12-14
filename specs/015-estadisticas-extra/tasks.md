# Tasks 015 — Estadísticas extra, días libres y periodo «Todos los registros»

> Spec: specs/015-estadisticas-extra/spec.md · Plan: specs/015-estadisticas-extra/plan.md
> Estado: completada (2026-12-13)

Cada tarea es un cambio pequeño y verificable. El campo «Test» indica qué prueba debe existir
antes de dar la tarea por hecha; si el test no falla sin el cambio (rojo), la tarea no está
terminada. La mutación por reversión se comprueba en la verificación detallada o de cierre.

## T1 — Constantes y contrato de estadísticas

- [x] Añadir `all` al final de `PERIODS` y `PERIOD_OPTIONS` con la etiqueta «Todos los registros».
- [x] Cambiar la etiqueta de `year` a «Año natural».
- [x] Exportar `HEATMAP_PERIODS` sin `all`.
- [x] Ampliar typedefs y descriptor de `Stats` con `averageActiveDayMinutes`,
      `averageTotalDayMinutes`, `totalDays`, `compliancePercent` y `restPeriod`.
- [x] Actualizar los fixtures de contrato de backend y frontend.
- Test: constantes (orden y etiquetas), contrato acepta campos nuevos y los señala si faltan.
- Hecho cuando: `npm test --workspace=domain-constants` y el test de contrato pasan, y
  `assertStats` falla con un `Stats` al que le falta `restPeriod`.

## T2 — Periodo «Todos los registros» en backend

- [x] Añadir `getAllRange(dates, fallback)` a `backend/src/utils/date.js`.
- [x] Usar `getAllRange` en `statsService` cuando `period === 'all'`.
- [x] Validar `heatmap` contra `HEATMAP_PERIODS` y responder `400` si llega `all`.
- [x] No evaluar días libres en `all` sin sesiones: métricas a cero y promedios `null`.
- Test: `getAllRange` con/sin fechas; `all` usa mínima/máxima sesión, devuelve las horas
  históricas por temática, ignora la fecha de referencia, admite el contrato, un historial de más
  de 4000 días no se trunca y `heatmap=all` falla con `400`.
- Hecho cuando: `node --test backend/test/date.test.js backend/test/stats.service.test.js` pasa y
  los tests nuevos fallan sin el cambio.

## T3 — Promedios y porcentaje de cumplimiento

- [x] Calcular las fechas del periodo hasta hoy y añadirlas a `wanted`.
- [x] Contar días libres tomados y construir la unión de días activos y libres.
- [x] Calcular `averageActiveDayMinutes`, `averageTotalDayMinutes`, `totalDays` y
      `compliancePercent` con la regla de la opción A.
- [x] Devolver `null` en promedios sin denominador y `0` en cumplimiento sin días computables.
- Test: promedio por día activo, promedio por día total sin duplicar un día activo y libre,
      periodo solo con libres (activo `null`, total 0m), cumplimiento con un libre sin meta y
      cumplimiento sin días computables.
- Hecho cuando: `node --test backend/test/stats.service.test.js` pasa y cada caso falla al revertir
  su cálculo.

## T4 — Bloque `restPeriod` en backend

- [x] Contar días libres tomados, con actividad y con meta dentro del periodo.
- [x] Sumar el tiempo de las clases en días libres.
- [x] Agrupar esas clases por temática y devolver el top 3.
- [x] Mantener ceros y lista vacía cuando no hay días libres o no hay actividad.
- [x] No contar días fijos futuros como tomados.
- Test: días tomados, actividad, meta, tiempo, top 3 ordenado, sin actividad, sin días libres,
      futuro no contado y `all` con días libres.
- Hecho cuando: `node --test backend/test/stats.service.test.js` pasa y el contrato valida la
  respuesta real.

## T5 — Selector, fecha oculta y preferencia de periodo

- [x] Añadir `showDate` a `PeriodFilter` y ocultar la fecha cuando el periodo es `all`.
- [x] Mantener la fecha en el estado al cambiar a `all` y al volver.
- [x] Excluir `all` de `home` en `periodPreference`.
- [x] Excluir `all` de las opciones del calendario en `StatsDashboard`.
- Test: selector de nueve etiquetas, «Año natural», fecha oculta en `all`, fecha recuperada,
      preferencia de Estadísticas guarda `all`, Inicio lo rechaza y el calendario no lo ofrece.
- Hecho cuando: `npm test --workspace=frontend` pasa con los tests nuevos en rojo antes del cambio.

## T6 — Tarjetas de Estadísticas y promedios

- [x] Eliminar la tarjeta «Global».
- [x] Renombrar la tarjeta de meta a «Días que alcanzaron su meta» y quitar su subtítulo.
- [x] Mostrar en esa tarjeta «🔥 Mejor racha: N días» y «X % de cumplimiento» destacado.
- [x] Aplicar el pulido visual: promedios a 1.33rem con 2px de separación, cumplimiento a
      1.5rem en color primario y clase más larga a 1.3rem.
- [x] Crear `AverageHoursCard` con los dos promedios y «Sin datos» cuando sean `null`.
- [x] Colocar «Horas promedio» después de «Horas del periodo».
- [x] Añadir los estilos de la rejilla de promedios.
- Test: panel sin «Global», tarjeta de meta con «🔥 Mejor racha» y «X % de cumplimiento»,
      tarjeta de promedios con valores y estado vacío, y orden de tarjetas. El pulido visual se
      comprueba a mano a 375 y 900 px.
- Hecho cuando: `npm test --workspace=frontend` pasa y el test de la tarjeta falla sin el
  componente.

## T7 — Porcentaje y barra por temática

- [x] Crear `frontend/src/stats/percentages.js` con `percentOf`, `roundPercent` y `formatPercent`.
- [x] Mostrar el porcentaje como último valor a la derecha de las horas.
- [x] Usar el tamaño de `.card__title` y `var(--primary)` para el porcentaje.
- [x] Calcular la anchura de la barra como porcentaje del total del periodo.
- [x] Mostrar «<1 %» cuando hay tiempo y el entero redondeado es 0.
- Test: helpers de porcentaje, 67 %/33 % con los datos de ejemplo, «<1 %», «0 %» sin tiempo y
      anchura de barra igual al porcentaje.
- Hecho cuando: `npm test --workspace=frontend` pasa y la barra ya no se escala respecto al máximo.

## T8 — Sección de días libres y estilos

- [x] Crear `RestPeriodSection` con encabezado «Días libres» y tres tarjetas: «Días tomados»,
      «Actividad en días libres» y «Temáticas en días libres».
- [x] Mostrar días tomados, tiempo total, actividad y meta con cantidad y porcentaje.
- [x] Mostrar el top 3 con tiempo y porcentaje sobre el tiempo en días libres.
- [x] Ocultar la sección cuando `takenDays === 0`.
- [x] Insertar la sección entre «Horas por temática» y «Registros del periodo».
- [x] Añadir estilos de sección y porcentaje sin colores literales.
- Test: renderizado de las tres tarjetas, valor de días tomados, tiempo total, porcentajes,
      top 3, estado vacío, sección oculta y posición respecto a las tarjetas vecinas.
- Hecho cuando: `npm test --workspace=frontend` pasa y el test de la sección falla sin el
  componente.

## T9 — Documentación y verificación final

- [x] Actualizar `README.md`: periodo `all`, etiqueta «Año natural», promedios, cumplimiento,
      `restPeriod` y nota de que el calendario no admite `all`.
- [x] Actualizar `MEMORY.md` con el cierre de la feature.
- [x] Ejecutar `npm test` y `npm run lint` desde la raíz.
- [x] Comprobar en Chrome a 375 px y 900 px el selector de nueve periodos, la fecha alineada a la
      derecha, la tarjeta de promedios, el porcentaje por temática y la sección de días libres.
- Test: la suite completa en verde y la comprobación manual documentada.
- Hecho cuando: `npm test`, `npm run lint` y la revisión visual no dejan bloqueantes.

## Orden y dependencias

T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9.

T1 es la base del contrato y de los fixtures. T3 y T4 comparten el cálculo de fechas del periodo:
T3 deja los estados y recuentos, y T4 reutiliza `restDates`. T5 no depende del backend, pero se
hace después para que el panel ya tenga los campos del contrato. T6, T7 y T8 dependen de T1 y T5.
T9 cierra con la documentación y la puerta de calidad.
