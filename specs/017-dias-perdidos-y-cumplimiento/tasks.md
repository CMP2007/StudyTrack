# Tasks 017 — Días perdidos y cumplimiento con días sin clases

> Spec: specs/017-dias-perdidos-y-cumplimiento/spec.md · Plan: specs/017-dias-perdidos-y-cumplimiento/plan.md
> Estado: completada (2026-12-24)

Cada tarea es un cambio pequeño y verificable. El campo «Test» indica qué prueba debe existir
antes de dar la tarea por hecha; si el test no falla sin el cambio (rojo), la tarea no está
terminada. La mutación por reversión se comprueba en la verificación detallada o de cierre.

## T1 — Regla pura de días perdidos y cumplimiento

- [x] Crear `packages/domain-settings/compliance.js` con `summarizeCompliance({ states, activityDates, firstRecord, from, to, today })` y reexportarlo desde `packages/domain-settings/index.js`.
- [x] Implementar la clasificación por fecha: hoy solo si tiene clases; meta cumplida; día libre sin meta excluido; día libre con meta computable; día sin meta con actividad no libre; día perdido sin clases ni meta; límites por primer registro y fecha de hoy; porcentaje redondeado y 0 sin denominador.
- [x] Añadir `packages/domain-settings/test/compliance.test.js` con casos de todas las categorías, hoy con/sin clases, día libre, primer registro, futuro, día actual y redondeo.
- Test: RF-3, RF-7, RF-11, RF-12, RF-15, RF-16, RF-17, RF-19.
- Hecho cuando: `npm test --workspace domain-settings` pasa y los tests nuevos fallan sin la función.

## T2 — Contrato de datos y fixture

- [x] Ampliar `packages/domain-contracts/index.js`: typedefs y validador `STATS` con `global.lostDays`, `global.computableDays`, `global.compliancePercent`, `summary.lostDays`, `summary.withoutGoalDays` y `summary.computableDays`.
- [x] Actualizar `frontend/test/fixtures/contracts.js` con valores coherentes para los campos nuevos.
- [x] Ampliar `packages/domain-contracts/test/contracts.test.js`: respuesta válida con los campos nuevos y error explícito si falta cada campo obligatorio.
- Test: RF-7, RF-9, RF-10, RF-11, RF-12, RF-19.
- Hecho cuando: `npm test --workspace domain-contracts` pasa y los tests nuevos fallan sin los campos.

## T3 — Cálculo de días perdidos y cumplimiento en el backend

- [x] En `backend/src/stats/stats.service.js`, filtrar las sesiones elegibles con `date <= today` para `global`, `summary`, `periodSessions`, `restPeriod`, `today` y `heatmap`, conservando la validación de temáticas sobre todas las sesiones y las clases futuras en el repositorio.
- [x] Calcular `firstRecord` con las sesiones elegibles y usar `summarizeCompliance` para el ámbito global y el del periodo; en `all`, reutilizar el resultado global para que coincida con Inicio.
- [x] Añadir a `global` los campos `lostDays`, `computableDays` y `compliancePercent`; a `summary`, `lostDays`, `withoutGoalDays`, `computableDays` y actualizar `compliancePercent` y `goalDays`.
- [x] Mantener sin cambios horas, promedios, temáticas, clase más larga, días libres y racha sobre sesiones elegibles.
- [x] Ampliar `backend/test/stats.service.test.js`: días perdidos, día sin meta, día libre, hoy con/sin clases, primer registro, periodo, `all` igualando Inicio, sesiones futuras ignoradas, cero sin datos, contrato y regresión de métricas existentes.
- Test: RF-3 a RF-12, RF-15 a RF-19, RF-21, RF-22.
- Hecho cuando: `npm test --workspace backend` pasa y los tests nuevos fallan sin el cálculo.

## T4 — Rechazo de fechas futuras en backend y semilla

- [x] En `backend/src/sessions/sessions.validation.js`, añadir `today = todayString()` a `validateSessionInput` y rechazar fechas con `compareDateStrings(date, today) > 0` con `ValidationError('La fecha de la clase no puede ser posterior a hoy.')`.
- [x] En `backend/src/seed/seed.js`, pasar su `today` inyectable a `validateSessionInput`.
- [x] Ampliar `backend/test/sessions.service.test.js` con alta y edición con fecha futura rechazadas sin `insert`/`update`, y filtros con fechas futuras admitidos.
- [x] Añadir en `backend/test/app.test.js` el rechazo HTTP `400` con el mensaje en español y la consulta de estadísticas con fecha futura admitida.
- [x] Añadir/ajustar en `backend/test/seed/seed.test.js` la regresión de la semilla con `today` fijo.
- Test: RF-20, RF-21.
- Hecho cuando: `npm test --workspace backend` pasa y los tests de fecha futura fallan sin la validación.

## T5 — Tarjetas de Inicio

- [x] Crear `frontend/src/stats/LostDaysCard.jsx` con título «Días perdidos», descripción por prop, número con `día`/`días` y nota «Sin clases ni meta, no libres», siempre visible también con 0.
- [x] En `frontend/src/stats/StatsDashboard.jsx`, colocar `LostDaysCard` con «Histórico completo» después de «Días con actividad» y antes de «Días libres» (si hay cupo) y «Cumplimiento de la meta».
- [x] En `frontend/src/stats/ComplianceCard.jsx`, recibir `goalDays`, `computableDays` y `percent` del backend y mostrar `{percent}%` y `{goalDays} de {computableDays} días`; mantenerla como última tarjeta de Inicio.
- [x] No modificar `ActivityDaysCard.jsx`.
- [x] Añadir/actualizar tests en `frontend/test/stats/LostDaysCard.test.jsx`, `ComplianceCard.test.jsx` y `StatsDashboard.test.jsx` (orden, unidad, nota, singular/plural, 0 %, último lugar y porcentaje global).
- Test: RF-1, RF-2, RF-4, RF-6, RF-8, RF-12, RF-19.
- Hecho cuando: los tests de las tarjetas de Inicio pasan y fallan sin los componentes/orden nuevos.

## T6 — Tarjetas de Estadísticas

- [x] Crear `frontend/src/stats/StatsComplianceCard.jsx`: título «Cumplimiento de la meta», descripción del periodo, porcentaje principal y dos filas «Sin meta» y «Días perdidos» con cantidad en días y porcentaje con `formatPercent`; sin fila de días con meta y con estado 0 %.
- [x] En `frontend/src/stats/StatsPanel.jsx`, ordenar las tarjetas: Horas del periodo → Horas promedio → Días que alcanzaron su meta → Días perdidos → Cumplimiento de la meta → Clase más larga.
- [x] Quitar el porcentaje de la tarjeta «Días que alcanzaron su meta», mantener solo la cantidad de días con meta y la línea «🔥 Mejor racha: N días» con clase para aumentar la fuente.
- [x] Insertar `LostDaysCard` con la descripción del periodo y `StatsComplianceCard` con los datos de `summary`.
- [x] Añadir/actualizar tests en `StatsComplianceCard.test.jsx`, `LostDaysCard.test.jsx` y `StatsPanel.test.jsx`: orden, descripción, filas, `<1 %`, 0 %, sin fila de meta, tarjeta de meta sin porcentaje, racha con texto intacto y tarjeta de perdidos visible con 0.
- Test: RF-5, RF-6, RF-9, RF-10, RF-11, RF-12, RF-13, RF-14, RF-19.
- Hecho cuando: los tests de Estadísticas pasan y fallan sin los componentes/orden nuevos.

## T7 — Fecha futura en el formulario de clase

- [x] En `frontend/src/sessions/SessionForm.jsx`, importar `compareDateStrings` y añadir `max={todayString()}` al input de fecha.
- [x] En `handleSubmit`, rechazar fechas posteriores a `todayString()` con el mensaje `La fecha de la clase no puede ser posterior a hoy.`, asociándolo al campo de fecha (`aria-invalid` y `aria-describedby`) y limpiándolo al cambiar la fecha.
- [x] Añadir tests en `frontend/test/sessions/SessionForm.test.jsx`: fecha de mañana no envía, muestra el error en español, marca el campo, `max` presente y se limpia al corregir; edición con fecha futura rechazada.
- Test: RF-20.
- Hecho cuando: los tests de `SessionForm` pasan y fallan sin la validación.

## T8 — Estilos, accesibilidad y responsive

- [x] En `frontend/src/styles/stats.css`, retirar `.goal-card__compliance` y sus estilos asociados y añadir `.goal-card__streak` con tamaño de fuente mayor que `.metric__hint`.
- [x] Añadir estilos compactos para la lista de detalle de `StatsComplianceCard` con filas etiqueta/valor, `min-width: 0`, `overflow-wrap: anywhere` en la etiqueta y sin desbordamiento a 375 px.
- [x] Mantener `stats.css` por debajo de 200 líneas y actualizar `frontend/test/styles.test.js` con las guardas nuevas.
- Test: RF-10, RF-11, RF-14 y NFR de accesibilidad/responsive.
- Hecho cuando: `frontend/test/styles.test.js` y los tests de frontend pasan; no hay hoja por encima de 200 líneas.

## T9 — Documentación y verificación final

- [x] Actualizar `docs/REFERENCIA.md` con las definiciones y reglas de días perdidos, días computables, porcentaje, campos nuevos de `/api/stats`, ámbito `all`, fechas futuras en clases y exclusión de clases futuras preexistentes en métricas.
- [x] Revisar y actualizar `README.md` y `AGENTS.md` si cambian la presentación o las convenciones; registrar el cierre en `MEMORY.md`. No modificar `DEUDA_TECNICA.md`.
- [x] Ejecutar `npm test`, `npm run lint` y `npm run build`; revisar la matriz RF → test y comprobar manualmente en Chrome a 375 px y 900 px las tarjetas nuevas, el detalle de cumplimiento, la racha ampliada y la ausencia de scroll horizontal.
- Test: RF-1 a RF-22 (matriz completa y regresión).
- Hecho cuando: `npm test`, `npm run lint` y `npm run build` en verde; la comprobación manual queda registrada y la spec puede marcarse como implementada.

## Orden y dependencias

T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9

T1 y T2 son independientes entre sí; T3 depende de T1 y T2; T5 depende de T2; T6 depende de T5 (reutiliza `LostDaysCard`) y T2; T7 y T8 pueden hacerse en paralelo con T5/T6 si se respetan los cambios compartidos; T9 es la última.
