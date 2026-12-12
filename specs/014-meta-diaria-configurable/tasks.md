# Tasks 014 — Meta diaria configurable, días libres y descansos indicados

> Spec: specs/014-meta-diaria-configurable/spec.md · Plan: specs/014-meta-diaria-configurable/plan.md
> Estado: completada (2026-12-11)

Cada tarea es un cambio pequeño y verificable. El campo «Test» indica qué prueba debe existir
antes de dar la tarea por hecha; si el test no falla sin el cambio (rojo), la tarea no está
terminada. La mutación por reversión se comprueba en la verificación detallada o de cierre.

## T1 — Dominio: validación y versiones de configuración

- [x] Crear `packages/domain-settings` con `package.json` (`"test": "node --test"`) e `index.js`.
- [x] Implementar `DEFAULT_SETTINGS`, `validateSettingsInput`, `validateVersionShape`,
      `validateSettingsVersions`, `configForDate` y `upsertVersion`.
- [x] Añadir tests puros de meta en minutos (15/1439 y fuera de rango), cupo 0–6, fijos repetidos
      o por encima del cupo, versión por fecha, misma fecha y sin versiones.
- Test: RF-3, RF-4, RF-6, RF-7, RF-8, RF-12, RF-14, RF-16 y RF-32.
- Hecho cuando: `npm test --workspace domain-settings` pasa y los tests fallan si se revierte cada
  regla.

## T2 — Dominio: días libres, cupo semanal y racha

- [x] Implementar `evaluateDays` con configuración por fecha, días fijos, consumo de sueltos en
      orden cronológico, sin consumir hoy ni el futuro y devolviendo solo las fechas pedidas.
- [x] Implementar `weekRestSummary` con cupo total, fijos, sueltos totales y disponibles.
- [x] Implementar el cálculo de racha (`current` y `best`) saltando libres no cumplidos y
      manteniendo viva la racha si hoy aún no llegó a la meta.
- [x] Cubrir cambios a mitad de semana, cambio solo de meta, cupo ya consumido, reinicio del lunes,
      libre sin clases, libre con meta, hoy y fechas futuras.
- Test: RF-19, RF-20, RF-21, RF-22, RF-23, RF-24 y casos límite de descansos.
- Hecho cuando: los tests del paquete pasan y demuestran que un libre bajo meta no rompe la racha
  y que un día con meta no consume suelto.

## T3 — Contrato de configuración y estadísticas

- [x] Añadir `Settings` con `validateSettings`/`assertSettings` en `packages/domain-contracts`.
- [x] Añadir `global.restDays`, `today.restDay`, `HeatmapDay.goalMinutes`, `HeatmapDay.restDay` y
      `Stats.rest`.
- [x] Retirar `heatmap.goalMinutes` global y actualizar los tests de contrato y
      `frontend/test/fixtures/contracts.js`.
- Test: contrato válido, campo ausente, tipo incorrecto y campos extra tolerados.
- Hecho cuando: `npm test --workspace domain-contracts` pasa. El resto del monorepo puede quedar
  rojo hasta que T5 devuelva los campos nuevos y T6 actualice los componentes; no es un fallo de
  esta tarea.

## T4 — Backend: persistencia y API de configuración

- [x] Añadir `settingsFile` en `backend/src/storage/fileStore.js`.
- [x] Crear `settings.repository.js` con caché, single-flight y cola de escritura como sesiones;
      métodos `findAll`, `upsert` y `replaceAll` para el guardado de recuperación.
- [x] Crear `settings.service.js`: `getCurrent` valida y devuelve la configuración de hoy; `save`
      valida, conserva versiones válidas, descarta inválidas y añade/actualiza la de hoy.
- [x] Crear `settings.routes.js` (`GET` y `PUT /api/settings`) y montarlo en `app.js`.
- [x] Extender `validateStoredData` para validar la estructura de `settings.json` al arrancar.
- [x] Devolver 422 con mensaje explícito si la configuración guardada incumple las reglas.
- Test: RF-9, RF-12, RF-13, RF-14, RF-16, RF-17, RF-32, guardado que sustituye y arranque con
  estructura inválida.
- Hecho cuando: los tests de `backend/test/settings/` y `backend/test/startup/` pasan; guardar dos
  veces el mismo día deja una sola versión y no toca sesiones ni temáticas.

## T5 — Backend: estadísticas con meta y descansos por fecha

- [x] Reescribir `stats.service.js` sobre `evaluateDays`: meta y descanso de la fecha de referencia,
      actividad global con `restDays`, racha con la regla nueva y días con meta del periodo.
- [x] Añadir `goalMinutes` y `restDay` a cada día del calendario y `rest` con el resumen de la
      semana en curso, independiente de la fecha consultada.
- [x] Ajustar la memoización de la racha a la firma de estados y mantener `notice`.
- [x] Cubrir fechas anteriores a la primera clase, referencias futuras, cambios de meta y de cupo,
      libres con y sin clases, porcentaje sin días computables y racha viva.
- Test: RF-13, RF-15, RF-18, RF-19, RF-20, RF-21, RF-22, RF-23, RF-24, RF-25 a RF-30.
- Hecho cuando: `npm test --workspace backend` pasa y una misma respuesta sirve a Inicio y
  Estadísticas con la meta vigente de cada día.

## T6 — Frontend: tiempo, calendario y tarjeta de actividad

- [x] `goalProgress(minutes, goalMinutes)` y textos de Estadísticas sin cifra fija.
- [x] `heatmapLevel(minutes, goalMinutes)` con cortes 1/3, 2/3 y meta redondeados.
- [x] `HeatCell` con meta del día, marca diagonal de día libre y texto accesible («día libre» sin
      clases; minutos + «día libre» con clases).
- [x] `ActivityDaysCard` con «Días libres estudiados» y porcentaje
      `meta / (meta + sin meta)`.
- Test: RF-15, RF-18, RF-19 y RF-30, incluidos meta 15/1439, cortes 1/3 y 2/3 y porcentaje sin
  días computables.
- Hecho cuando: los tests de `frontend/test/stats/` pasan y los tres campos suman los días con
  actividad sin duplicar ninguno.

## T7 — Frontend: tarjeta «Días libres»

- [x] Crear `RestDaysCard.jsx` y `restDayLabels.js` con el copy aprobado.
- [x] Integrarla en `StatsDashboard` solo si `quota > 0`, siempre con la semana en curso, y pasar
      `stats.global.restDays` a `ActivityDaysCard`.
- [x] Estilar la tarjeta y la marca diagonal de descanso en `rest.css`, sin altura propia, y
      añadir la hoja a `index.css`.
- Test: RF-25, RF-26, RF-27, RF-28 y RF-29 (solo fijos, solo sueltos, híbrido, 0 disponibles,
  cupo 0 y tamaño estable).
- Hecho cuando: la tarjeta muestra el copy correcto en los cuatro casos y no cambia de tamaño al
  variar el contenido.

## T8 — Frontend: API y hook de configuración

- [x] Crear `settings.api.js` con `get()` y `save()` validados con `assertSettings`.
- [x] Crear `useSettings.js` con carga perezosa, `loading`, `error`, `reload` y `save`, siguiendo
      el patrón de `useThemes`.
- [x] Cubrir carga correcta, carga fallida, reintento, guardado exitoso y guardado fallido.
- Test: RF-9, RF-11 y RF-13 en el límite del cliente.
- Hecho cuando: los tests de `frontend/test/settings/` pasan con la API simulada y el hook no
  monta datos obsoletos al abrir el formulario.

## T9 — Frontend: formulario y estilos

- [x] Crear `GoalSettingsForm.jsx` con horas, minutos, cupo y días fijos; validación en vivo,
      errores por campo, aviso de salud desde 600 min, carga con «Cargando configuración…» +
      «Reintentar» como `SessionForm` y valores iniciales para el modo recuperación.
- [x] Mover `.form-grid`, `.duration__inputs` y `.duration__item` a `forms.css`; añadir el aviso a
      `forms.css`.
- [x] Gestionar Escape, cancelar, foco inicial, foco de vuelta y fallo de guardado con el modal compartido.
- Test: RF-1 a RF-8 (incluido RF-5), RF-10, RF-11, RF-31 y RF-32; horas 0–23, minutos 0–59,
  vacío = 0, 599/600 min, carga fallida, reintento, teclado y foco. El ancho de 375 px se
  comprueba en T11.
- Hecho cuando: los tests de `frontend/test/settings/` pasan y el formulario no pierde valores si
  el guardado falla.

## T10 — Frontend: tarjeta «Meta de hoy» y recuperación

- [x] Añadir la rueda accesible y el formulario emergente a `GoalTodayCard`.
- [x] Mostrar meta vigente, «Día libre» y «Día libre con meta cumplida» sin tapar meta, selección
      ni día actual.
- [x] Exponer `errorStatus` en `useStats` y ajustar `StatsDashboard` y `StatsPanel`: con 422,
      pintar el error y, en Inicio, la tarjeta en modo recuperación (sin métricas, formulario con
      180/0/[] y aviso de sustitución).
- [x] Tras guardar, refrescar estadísticas, cerrar y devolver el foco.
- Test: RF-1, RF-2, RF-9, RF-10, RF-11, RF-13, RF-19 y RF-31; recuperación con 422 simulado.
- Hecho cuando: Inicio y Estadísticas muestran el error ante configuración inválida y desde Inicio
  se puede guardar una configuración válida que la sustituya.

## T11 — E2E, documentación y cierre

- [x] Añadir `e2e/tests/goal-settings.spec.js` y reiniciar configuración en `e2e/fixtures.js`.
- [x] Actualizar `README.md` (funcionalidad, reglas y `/api/settings`), `AGENTS.md` (carpetas,
      paquete y tarjeta) y `MEMORY.md`; añadir deuda a `DEUDA_TECNICA.md` si surge.
- [x] Ejecutar `npm test`, `npm run lint`, `npm run test:e2e` y la comprobación manual a 900 px y
      375 px.
- [x] Comprobar la matriz RF → test, la reversión de cada cambio y que el histórico no se reescribe.
- Test: flujo E2E completo y criterios de finalización de la spec.
- Hecho cuando: todo está en verde, la documentación refleja la funcionalidad y la matriz RF-1 a
  RF-32 no tiene huecos.

## Orden y dependencias

T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11.

- T1 y T2 no dependen del backend; T3 necesita el modelo de T1.
- T4 y T5 comparten el contrato de T3; T5 necesita `evaluateDays` de T2.
- T6, T7 y T8 solo necesitan el contrato; T9 necesita el hook de T8.
- T10 integra T7 y T9; T11 cierra la feature y no puede empezar hasta que T10 esté verde.
