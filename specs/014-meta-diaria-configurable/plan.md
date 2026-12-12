# Plan 014 — Meta diaria configurable, días libres y descansos indicados

> Spec: specs/014-meta-diaria-configurable/spec.md
> Estado: aprobado (2026-12-10)

## Contexto técnico

La meta está fijada hoy en `GOAL_MINUTES = 180` (`packages/domain-constants`) y se usa en tres
lugares: `backend/src/stats/stats.service.js` (hoy, días con meta, racha y `goalMet` del
calendario), `frontend/src/utils/time.js` (`goalProgress`) y
`frontend/src/stats/heatmapLevel.js` (cortes 60/120/180). No existe configuración persistida ni
concepto de día libre.

Condicionantes reales del repositorio:

- `backend/src/storage/fileStore.js` solo acepta un **array JSON**; cualquier otra cosa lanza error.
  Una configuración con versiones encaja como array, sin tocar el lector.
- Los repositorios siguen el patrón fábrica con almacén inyectable, caché single-flight y cola de
  escritura (`sessions.repository.js`). El nuevo repositorio de configuración debe replicarlo.
- `stats.service.js` calcula la racha con una memoización cuya clave incluye hoy y las fechas con
  meta; al cambiar la meta por fecha, la clave debe incluir también los días libres y las metas.
- El contrato de `/api/stats` (`packages/domain-contracts`) es la fuente única para backend y
  frontend; hoy no contempla configuración, días libres ni metas por día.
- Inicio y Estadísticas consumen el mismo `GET /api/stats`; cualquier dato nuevo debe llegar por
  ahí para que ambas vistas sean coherentes (RF-15).
- `DataRefreshContext` ya expone `refreshStats`; guardar la configuración solo necesita invalidar
  estadísticas, no sesiones ni temáticas.

## Enfoque

### 1. Dominio compartido `packages/domain-settings`

Nuevo paquete puro (sin dependencias externas) que concentra las reglas que comparten backend y
formulario. Depende solo de `domain-constants` y `domain-dates`.

- `DEFAULT_SETTINGS = { goalMinutes: GOAL_MINUTES, quota: 0, fixedDays: [] }`.
- `validateSettingsInput(input)` → lista de errores `{ field, message }` en español. Reglas:
  meta entera 15–1439; cupo entero 0–6; `fixedDays` lista de enteros 0–6 sin repetir y con
  longitud ≤ cupo; si cupo 0, sin días fijos.
- `validateVersionShape(version)` → valida la estructura y que `effectiveDate` sea una fecha
  válida; la usa el arranque para detectar un archivo incoherente sin bloquear una configuración
  que solo incumple rangos (eso se corrige desde el formulario).
- `validateSettingsVersions(versions)` → validación completa de todas las versiones (rangos,
  cupo y días fijos); devuelve una lista de `{ effectiveDate, errors }` para las inválidas. Las
  métricas usan el primer fallo y el guardado de recuperación usa la lista para descartarlas.
- `weekdayIndex(date)` interno (lunes = 0) para no duplicar la conversión en cada módulo; no se
  añade a `domain-dates` porque el frontend ya tiene su propio helper de presentación.
- `configForDate(versions, date)` → la última versión con `effectiveDate <= date`; si no hay,
  `DEFAULT_SETTINGS`.
- `upsertVersion(versions, version)` → array ordenado por `effectiveDate`; si ya hay una versión
  con la misma fecha, la sustituye (RF-16).
- `evaluateDays({ dates, minutesByDate, versions, today })` → array con una entrada por cada
  fecha solicitada, `{ date, minutes, goalMinutes, goalMet, restDay, restKind }`. `restKind` es
  `'fixed'`, `'loose'` o `null` y solo lo usa el backend para calcular el cupo. Para que el
  consumo de sueltos sea correcto, la función recorre desde el lunes de la semana de la primera
  fecha solicitada, pero devuelve solo las fechas pedidas.
- `weekRestSummary({ versions, today, days })` → `{ quota, fixedDays, looseTotal, looseAvailable }`
  de la semana en curso.

Pseudocódigo del consumo de sueltos (RF-22 a RF-24, RF-23):

```text
consumedByWeek = Map<lunes, número>
para cada fecha en orden ascendente:
  config = configForDate(versions, fecha)
  fixed  = weekdayIndex(fecha) ∈ config.fixedDays
  met    = minutos(fecha) >= config.goalMinutes
  rest   = fixed
  si no fixed y no met y fecha < today:
    looseTotal = max(0, config.quota - config.fixedDays.length)
    consumed   = consumedByWeek[lunes(fecha)] ?? 0
    si consumed < looseTotal:
      rest = true
      consumedByWeek[lunes(fecha)] = consumed + 1
  // fecha == today: no se consume todavía; si es fija ya se indica.
  // fecha > today: solo es libre si es fija.
```

Como cada día usa su propia versión y `consumedByWeek` no se reinicia al cambiar de versión, un
cambio a mitad de semana conserva lo ya consumido y lo descuenta del cupo nuevo (RF-23). El cupo
se reinicia solo al cambiar de lunes (RF-24).

Racha (RF-20, RF-21) sobre los estados ya evaluados:

```text
run = 0; best = 0
para cada día ascendente hasta hoy:
  si goalMet: run += 1; best = max(best, run)
  si no goalMet y restDay: no cambia run
  si no goalMet y no restDay: run = 0
current: empezar en hoy; si hoy no cumplió, empezar en ayer;
  avanzar hacia atrás contando goalMet y saltando restDay, parar al primer no libre sin meta.
```

La racha global se calcula siempre con el día real de hoy, no con la fecha de referencia que se
consulte en Inicio (la tarjeta «Meta de hoy» sí usa la fecha de referencia). `current` y `best`
se calculan en **la misma pasada**: `best` es el máximo de `run` visto hasta la fecha, no un
cálculo aparte ni un valor persistido. No hay duplicación. Guardarlo en disco
sería peor: editar o borrar una clase pasada puede bajar la mejor racha real y el valor guardado
quedaría obsoleto. Los datos de sesiones siguen siendo la fuente de verdad.

### 2. Backend: configuración versionada

- `backend/src/storage/fileStore.js`: añadir `settingsFile = data/settings.json`.
- `backend/src/settings/settings.repository.js`: fábrica con el mismo patrón que sesiones
  (caché, single-flight, cola de escritura). Métodos `findAll()`, `upsert(version)` y
  `replaceAll(versions)` sobre el array de versiones; el último lo usa la recuperación.
- `backend/src/settings/settings.service.js`:
  - `getCurrent()`: lee versiones, aplica `validateSettingsVersions` y devuelve
    `configForDate(versiones, hoy)`. Si hay una versión inválida, lanza `AppError` 422 con la
    fecha y el motivo (RF-13).
  - `save(input)`: valida `input` con `validateSettingsInput`. Si las versiones guardadas son
    válidas, construye `{ effectiveDate: todayString(), goalMinutes, quota, fixedDays }` y hace
    upsert (RF-9, RF-14, RF-16, RF-17). Si alguna versión guardada incumple las reglas, el
    guardado **descarta solo las versiones inválidas, conserva las válidas y añade la versión
    válida de hoy**: es la vía de recuperación que eligió el mantenedor y el formulario avisa de
    que se descarta la configuración inválida. Un archivo con JSON corrupto no se sobrescribe:
    eso sigue siendo reparación manual, igual que en sesiones y temáticas.
- `backend/src/settings/settings.routes.js`: `GET /` y `PUT /`; montar en `app.js` como
  `/api/settings`.
- Arranque (RF-32, AGENTS): `validateStoredData` comprueba además que `settings.json` sea un
  array de versiones con `effectiveDate` válida y tipos correctos. Una estructura corrupta falla
  con mensaje explícito, como sesiones y temáticas. No valida rangos de negocio para no impedir
  que la UI arranque y el estudiante pueda corregirlos guardando.
- Configuración inválida guardada (RF-13, RF-32): las métricas y `GET /api/settings` lanzan
  `AppError` **422** con mensaje explícito. `app.js` respeta los 4xx y devuelve el mensaje, así
  que Inicio y Estadísticas lo muestran. No se sustituye por la configuración por defecto ni se
  calcula nada con ella.

### 3. Backend: estadísticas con meta y descansos por fecha

`backend/src/stats/stats.service.js` deja de usar `GOAL_MINUTES` directo:

1. Lee sesiones, temáticas y versiones de configuración en paralelo.
2. Calcula `minutesByDate` y el rango global a evaluar: desde el lunes de la semana del mínimo
   entre la primera clase, la fecha de referencia y `heatmap.from`, hasta el máximo entre hoy, la
   fecha de referencia y `heatmap.to`. Así la tarjeta funciona aunque se consulte una fecha
   anterior a la primera clase o posterior a hoy.
3. Llama a `evaluateDays` una vez y reutiliza los estados para:
   - `today`: meta, `goalMet` y `restDay` de la fecha de referencia (RF-19).
   - `global`: `activeDays`, `goalDays`, `restDays` (libres estudiados por debajo de meta) y
     `streak` (RF-20, RF-21).
   - `summary.goalDays`: días del periodo que alcanzaron la meta vigente de cada día (RF-15).
   - `heatmap.days`: cada día con `minutes`, `goalMinutes`, `goalMet` y `restDay` (RF-18,
     RF-19); se evalúa el rango del calendario más el lunes de su primera semana para que el
     consumo de sueltos sea correcto.
   - `rest`: resumen de la semana en curso con independencia de la fecha consultada (RF-25 a
     RF-28).
4. Mantiene `notice` de recorte de rangos sin cambios.

La memoización de la racha pasa a usar como clave el día de referencia y la firma de los estados
(`fecha:meta:libre`) para no devolver resultados obsoletos.

### 4. Contrato

`packages/domain-contracts`:

- Nuevo typedef `Settings` y `validateSettings`/`assertSettings`.
- `Stats.global.restDays` (entero).
- `Stats.today.restDay` (booleano).
- `HeatmapDay.goalMinutes` y `HeatmapDay.restDay`.
- `Stats.rest = { quota, fixedDays: number[], looseTotal, looseAvailable }`.
- Se retira `heatmap.goalMinutes` global: con varias versiones no representa nada; la meta vive
  en cada día. Se actualizan los fixtures de test.

### 5. Frontend: tarjeta «Meta de hoy» y formulario

- `frontend/src/settings/settings.api.js`: `get()` y `save(settings)` contra `/api/settings`,
  validados con `assertSettings`.
- `frontend/src/settings/useSettings.js`: carga perezosa al abrir el formulario y guarda; expone
  `settings`, `loading`, `error`, `save` y `reload`, con el mismo patrón que `useThemes`.
- `frontend/src/settings/GoalSettingsForm.jsx`: campos de horas (0–23), minutos (0–59), cupo
  (0–6) y casillas de días de la semana, reutilizando `.form-grid`, `.field` y
  `.duration__inputs` como el formulario de clases (esas clases compartidas se mueven de
  `sessions.css` a `forms.css` para que el formulario de ajustes no dependa de una hoja de
  sesiones). Los campos vacíos se convierten en 0 antes de validar (RF-3) y el total se compone
  con `hours * 60 + minutes`. Validación en vivo con `validateSettingsInput`; errores asociados
  a cada campo; aviso de salud si el total ≥ 600 min (RF-5). Mientras carga muestra «Cargando configuración…»; si la carga falla, muestra el error
  con `role="alert"` y un botón «Reintentar», sin montar los campos hasta tener datos (misma
  pauta que `SessionForm` con las temáticas). Al guardar llama a `useSettings.save`, invalida
  estadísticas con `refreshStats`, cierra y devuelve el foco. Cancelar o Escape descartan
  (RF-10); un fallo de guardado mantiene el formulario y los valores (RF-11).
- `frontend/src/settings/restDayLabels.js`: nombres de días y textos de la tarjeta, en un solo
  sitio.
- `frontend/src/stats/GoalTodayCard.jsx`: botón de rueda en la cabecera, a la derecha y a la altura
  del título, con nombre accesible, formulario emergente, indicación «Día libre» y estado combinado
  «Día libre con meta cumplida» (RF-1, RF-2, RF-19).
  La meta mostrada sale de `today.goalMinutes`, nunca de la constante (RF-15).
- Recuperación de configuración inválida: `useStats` expone también `errorStatus`. Si es 422,
  `StatsDashboard` muestra el error y una `GoalTodayCard` en modo recuperación: la tarjeta no
  muestra métricas, solo el mensaje de configuración no válida y la rueda; el formulario se
  precarga con 180/0/sin fijos y un aviso de que guardar sustituirá la configuración inválida.
  Al guardar se crea la versión válida de hoy y se refrescan las métricas. En Estadísticas solo se
  muestra el error (la edición vive en Inicio).

### 6. Frontend: tarjetas, calendario y textos

- `frontend/src/utils/time.js`: `goalProgress(minutes, goalMinutes = GOAL_MINUTES)`.
- `frontend/src/stats/RestDaysCard.jsx`: tarjeta «Días libres» con el resumen `stats.rest`.
  Visible solo si `quota > 0`; visible también con 0 disponibles. Para RF-29 no fija altura
  propia: usa la misma rejilla `.cards` que las demás, cuya fila iguala la altura de las tarjetas
  y no cambia al variar el contenido. Copy definitivo, con el valor en negrita:
  - un fijo: `Días libres fijos: sábado`;
  - varios fijos: `Días libres fijos: sábado y domingo` (coma entre todos y «y» antes del último);
  - solo sueltos: `Días de descanso disponibles: N`;
  - híbrido: la línea de fijos y, debajo, `Días de descanso disponibles: N`.

  Las etiquetas y los nombres de los días viven en `restDayLabels.js` y la tarjeta usa siempre el
  resumen de la semana en curso que envía el backend.
- `frontend/src/stats/StatsDashboard.jsx`: pinta `RestDaysCard` junto a las demás; el orden y el
  tamaño no dependen de la fecha seleccionada.
- `frontend/src/stats/ActivityDaysCard.jsx`: tercer campo «Días libres estudiados», cálculo
  `notMet = activeDays - goalDays - restDays` y porcentaje
  `goalDays / (goalDays + notMet)` (RF-30).
- `frontend/src/stats/heatmapLevel.js`: `heatmapLevel(minutes, goalMinutes)` con cortes
  `round(goal/3)` y `round(2·goal/3)` y máximo en `goal`; conserva los 5 niveles (RF-18).
- `frontend/src/stats/HeatCell.jsx`: usa la meta del día, pinta una marca diagonal de día libre
  (negra sin clases y blanca cuando hay actividad) y compone el texto accesible: sin clases y
  libre → «día libre»; con clases → minutos y «día libre»; convive con meta, selección y día
  actual (RF-19).
- `frontend/src/stats/StatsPanel.jsx`: sustituye «Días con 3h o más» por un texto que no fija una
  cifra (RF-15).
- Estilos: se reutilizan las clases existentes de formulario, botones, tarjetas y errores. Las
  clases compartidas `.form-grid`, `.duration__inputs` y `.duration__item` se mueven de
  `sessions.css` a `forms.css`, que también recibe el aviso de salud y el error de configuración;
  `sessions.css` conserva solo lo propio de las sesiones. La tarjeta de días libres y la marca
  diagonal de la celda van a una hoja nueva `rest.css`. `heatmap.css` ya tiene 194 líneas, así que
  no se le añaden reglas de descanso. `index.css` importa `rest.css` en orden de cascada y ninguna
  hoja supera 200 líneas.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `packages/domain-settings/package.json` | Nuevo paquete workspace con `"test": "node --test"`, sin dependencias externas. |
| `packages/domain-settings/index.js` | Validación, versiones, `configForDate`, `evaluateDays`, resumen semanal y racha. |
| `packages/domain-settings/test/*.test.js` | Tests puros de reglas, vigencias y consumo de sueltos. |
| `packages/domain-constants/index.js` | `REST_QUOTA_MAX` y `HEALTH_WARNING_MINUTES`. |
| `packages/domain-contracts/index.js` | Contrato `Settings` y nuevos campos de `Stats`. |
| `packages/domain-contracts/test/contracts.test.js` | Casos del contrato nuevo y campos añadidos. |
| `backend/src/storage/fileStore.js` | `settingsFile` y exportación. |
| `backend/src/settings/settings.repository.js` | Fábrica con caché y cola de escritura sobre `settings.json`. |
| `backend/src/settings/settings.service.js` | Lectura validada, configuración vigente y guardado versionado. |
| `backend/src/settings/settings.routes.js` | `GET /api/settings` y `PUT /api/settings`. |
| `backend/src/app.js` | Montar las rutas de configuración. |
| `backend/src/stats/stats.service.js` | Metas por fecha, días libres, racha, actividad y resumen semanal. |
| `backend/src/stats/stats.routes.js` | Sin cambios de forma; propaga el error 422. |
| `backend/src/startup/validateStoredData.js` | Validar la estructura de `settings.json` antes de servir. |
| `backend/test/settings/*.test.js` | Repositorio, servicio, guardado que sustituye y rutas. |
| `backend/test/startup/validateStoredData.test.js` | Estructura inválida de configuración y arranque correcto. |
| `backend/test/stats/stats.service.test.js` | Metas por fecha, racha, descansos, actividad y resumen semanal. |
| `frontend/src/settings/settings.api.js` | Cliente HTTP de configuración. |
| `frontend/src/settings/useSettings.js` | Carga y guardado con error y estado. |
| `frontend/src/settings/GoalSettingsForm.jsx` | Formulario accesible con aviso de salud. |
| `frontend/src/settings/restDayLabels.js` | Nombres de días y copy. |
| `frontend/src/stats/GoalTodayCard.jsx` | Rueda, formulario, indicación de día libre, meta vigente y modo recuperación. |
| `frontend/src/stats/RestDaysCard.jsx` | Tarjeta «Días libres». |
| `frontend/src/stats/StatsDashboard.jsx` | Render de la tarjeta, recuperación con 422 y paso de datos. |
| `frontend/src/stats/useStats.js` | Exponer `errorStatus` para distinguir el error de configuración. |
| `frontend/src/stats/ActivityDaysCard.jsx` | Tercer campo y porcentaje sin libres. |
| `frontend/src/stats/heatmapLevel.js` | Escala proporcional por meta diaria. |
| `frontend/src/stats/HeatCell.jsx` | Marca de día libre y texto accesible. |
| `frontend/src/stats/StatsPanel.jsx` | Textos sin cifra fija. |
| `frontend/src/utils/time.js` | `goalProgress` con meta como parámetro. |
| `frontend/src/styles/forms.css` | Clases compartidas de formulario, aviso de salud y error de configuración. |
| `frontend/src/styles/sessions.css` | Mover a `forms.css` las clases compartidas de formulario y duración. |
| `frontend/src/styles/rest.css` | Estilos de la tarjeta de días libres y de la marca diagonal de descanso. |
| `frontend/src/styles/index.css` | Importar `rest.css` en orden. |
| `frontend/test/settings/*.test.jsx` | Formulario, carga, reintento, teclado, foco, aviso y errores. |
| `frontend/test/stats/*.test.jsx` | Tarjetas, calendario, textos, escala y recuperación con 422. |
| `frontend/test/fixtures/contracts.js` | Fixtures de `Stats` y `Settings` actualizados. |
| `e2e/fixtures.js` | Reiniciar la configuración a 180/0/[] antes de cada test. |
| `e2e/tests/goal-settings.spec.js` | Flujo de meta, aviso, días libres y racha. |
| `README.md` | Funcionalidad, reglas de meta/días libres y `/api/settings`. |
| `AGENTS.md` | Nueva carpeta `settings`, paquete `domain-settings` y tarjeta de días libres. |
| `MEMORY.md` | Diario de la sesión y decisiones. |

## Decisiones y alternativas

- **Configuración como array de versiones en `settings.json`.** `fileStore` solo lee arrays y ya
  garantiza escritura atómica y fallo ante JSON inválido. Alternativa descartada: cambiar
  `fileStore` a un lector genérico, que rompería el contrato de datos existente y añadiría riesgo
  sin beneficio.
- **Vigencia por fecha con `effectiveDate`.** Cada día se evalúa con la última versión con
  `effectiveDate <= fecha`; guardar hoy no reescribe el pasado (RF-14). Alternativa descartada:
  recalcular todo el histórico, ya prohibido por el cambio de alcance.
- **Un único paquete `domain-settings` para reglas puras.** Evita duplicar validación y consumo de
  sueltos entre backend y formulario, y hace testeable la lógica sin HTTP. Alternativa
  descartada: duplicar validación en el formulario, que derivaría en dos criterios.
- **Error de configuración inválida como 422 al leer, estructura validada al arrancar.** Inicio y
  Estadísticas muestran el mensaje explícito que exige RF-13 y `validateStoredData` mantiene la
  coherencia del proyecto para archivos estructuralmente corruptos. Alternativa descartada:
  validar también los rangos al arrancar, que impediría abrir la UI para corregirlos.
- **Guardar sustituye la configuración inválida.** Si las versiones guardadas incumplen las
  reglas, el formulario entra en modo recuperación y el guardado descarta las inválidas, conserva
  las válidas y añade la versión de hoy. Alternativa descartada: obligar a editar el archivo a
  mano, que dejaría al estudiante sin salida desde la aplicación. El JSON corrupto sigue sin
  sobrescribirse.
- **La mejor racha se calcula en la misma pasada que la actual.** `best` es el máximo de `run`;
  no se persiste ni se recalcula aparte. Alternativa descartada: guardar `best` en disco, que
  quedaría obsoleto al editar o borrar una clase pasada.
- **Estilos reutilizados.** El formulario usa las clases de `forms.css` y la tarjeta usa la rejilla
  `.cards`; solo se añaden reglas para el aviso y el descanso. Alternativa descartada: una hoja de
  estilos propia que duplicaría patrones ya existentes.
- **La tarjeta de días libres se calcula con «hoy» en backend.** Así no depende de la fecha de
  referencia seleccionada en Inicio (RF-27) ni de la zona horaria del navegador.
- **Los sueltos se consumen también en días sin clases.** Es lo que fija RF-22 y el caso límite;
  alternativa descartada: consumir solo días con clases, que dejaría días vacíos sin cubrir.
- **Cinco niveles de calendario con cortes 1/3 y 2/3.** Decisión aprobada en la spec; añadir un
  sexto nivel obligaría a tocar la leyenda y los estilos sin mejorar la lectura.
- **Sin dependencias nuevas.** Todo se resuelve con React, Express y los paquetes del monorepo
  (principio 1).

## Riesgos

- **Zona horaria y cambio de día.** La vigencia usa el día local del servidor (`todayString`). Un
  navegador en otra zona puede ver el cambio un día antes o después. Mitigación: probar con fechas
  inyectadas en dominio y documentar que la autoridad es el servidor; no usar la fecha del
  navegador para calcular vigencias.
- **Coste de recorrer el histórico día a día.** Se evalúa una sola vez por petición y con un rango
  acotado al histórico con clases. Mitigación: test de rendimiento básico y memoización de racha
  con clave completa.
- **Cambio de contrato de `/api/stats`.** Puede romper fixtures y tests existentes. Mitigación:
  actualizar contrato, fixtures y tests en el mismo paso, y ejecutar los tests de contrato de
  backend y frontend.
- **Consumo de sueltos a mitad de semana.** Un cambio de cupo puede dejar disponibles negativos.
  Mitigación: `looseAvailable = max(0, looseTotal - consumed)` y tests de cupo ya consumido y
  cambio a fijos.
- **Formulario dentro de una tarjeta.** Puede desbordar a 375 px. Mitigación: campos en columna,
  `min-width: 0`, sin scroll horizontal y prueba manual a 375 px.
- **Foco y cierre del formulario.** Riesgo de cerrar al pulsar dentro o de perder el foco. Mitigación:
  ahora el formulario es un modal compartido: solo cierra con Escape, la «×» o Cancelar, y el modal
  devuelve el foco al control de ajustes.
- **Configuración inválida persistida.** La estructura se valida al arrancar; los rangos, al leer.
  Mitigación: mensaje explícito, 422, ningún cálculo con datos inválidos y guardado que sustituye
  la configuración inválida por una versión válida de hoy.
- **Pérdida de versiones al recuperar.** Guardar en modo recuperación descarta las versiones
  inválidas, no las válidas. Mitigación: el formulario avisa antes de guardar; solo se descarta
  configuración que la aplicación no puede usar y el JSON corrupto nunca se sobrescribe.
- **E2E con estado compartido.** La configuración persiste entre tests. Mitigación: `resetStore`
  reinicia `/api/settings` a 180/0/[] antes de cada escenario.

## Verificación contra la constitución

- Principio 1: sin dependencias nuevas; solo paquetes internos y APIs existentes.
- Principio 2: spec aprobada el 2026-12-10; cada RF tiene paso y test en este plan.
- Principio 3: capas `repository`/`service`/`routes` en backend, `api`/`hook`/componente en
  frontend y reglas puras en `packages/domain-settings`.
- Principio 4: cada cambio con test que falla sin él; `npm test` y `npm run lint` en verde;
  mutación en la verificación detallada o de cierre.
- Principio 5: datos en `backend/data/settings.json`, escritura atómica, fechas estables,
  estructura validada al arrancar y fallo ante contenido inválido; sin secretos nuevos.
- Principio 6: identificadores y código en inglés; textos de UI, errores y copy en español.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| RF-1 | La tarjeta tiene un botón de rueda en la cabecera, a la derecha y a la altura del título, con nombre accesible y abre el formulario. |
| RF-2 | Al abrir, el formulario muestra la configuración vigente y el foco cae en el primer campo. |
| RF-3 | Horas 0–23 y minutos 0–59; campo vacío vale 0; total 15–1439. |
| RF-4 | Meta vacía, decimal, negativa, no numérica o fuera de rango: error asociado y sin guardar. |
| RF-5 | 599 min sin aviso; 600 min con aviso visible; el aviso desaparece al bajar; se puede guardar. |
| RF-6 | Cupo 0–6 y selección de días fijos dentro del cupo. |
| RF-7 | Más fijos que el cupo o día repetido: error asociado y sin guardar. |
| RF-8 | Cupo 0 deshabilita los días fijos y no muestra tarjeta. |
| RF-9 | Guardar persiste la versión de hoy, actualiza Inicio/Estadísticas, cierra y devuelve el foco. |
| RF-10 | Cancelar o Escape descartan; el modal devuelve el foco. |
| RF-11 | Fallo del servidor: error en español, formulario abierto con valores y reintento. |
| RF-12 | Sin versiones: 180 min, cupo 0 y sin tarjeta. |
| RF-13 | Versión inválida: 422 explícito en Inicio y Estadísticas, sin métricas ni valores por defecto; guardar en modo recuperación la sustituye. |
| RF-14 | Cada versión aplica desde su fecha; los días anteriores conservan su meta. |
| RF-15 | Tarjeta, días con meta, racha, calendario y textos usan la meta de cada fecha. |
| RF-16 | Dos guardados el mismo día: prevalece el último; el pasado no cambia. |
| RF-17 | Guardar configuración no altera sesiones, temáticas ni estadísticas históricas. |
| RF-18 | Niveles 1/3, 2/3 y meta con redondeo; el máximo se alcanza en la meta. |
| RF-19 | Tarjeta y celdas indican día libre; sin clases dice «día libre»; con clases, minutos + libre. |
| RF-20 | Libre con meta suma a la racha; libre bajo meta no la rompe. |
| RF-21 | Racha salta libres no cumplidos y sigue viva si hoy aún no llegó a la meta. |
| RF-22 | Sueltos se consumen en orden entre días no fijos bajo meta; uno con meta no consume. |
| RF-23 | Cambio a mitad de semana: lo consumido se descuenta; lo perdonado no se revoca. |
| RF-24 | El cupo suelto se reinicia el lunes y no se acumula entre semanas. |
| RF-25 | La tarjeta de días libres aparece solo con cupo > 0. |
| RF-26 | Solo fijos: «Días libres fijos: sábado» (o lista de días). |
| RF-27 | Con sueltos: «Días de descanso disponibles: N»; híbrido muestra ambas líneas; siempre hoy. |
| RF-28 | Con 0 sueltos disponibles la tarjeta sigue visible. |
| RF-29 | La tarjeta usa la rejilla `.cards` y no fija altura propia; la de meta queda excluida. |
| RF-30 | Tercer campo «Días libres estudiados»; porcentaje = meta / (meta + sin meta); sin duplicar días. |
| RF-31 | Etiquetas, errores anunciados, aviso accesible, Escape y 375 px sin scroll horizontal. |
| RF-32 | Entrada inválida rechazada en servicio y en ruta; no se persiste. |

Casos límite adicionales con test propio: meta 15/1439, horas 23:59, cupo 6 con 6 fijos, cupo
reducido por debajo de fijos, cupo 0 desmarca fijos, día fijo con meta, día no fijo con meta,
libre sin clases, semana sin metas, cambio solo de meta, varios cambios en la semana, fecha
futura, edición de clase pasada, porcentaje sin días computables y dos pestañas.

E2E (`e2e/tests/goal-settings.spec.js`): cambiar la meta desde la rueda, comprobar que la tarjeta
y la racha se actualizan, ver el aviso a 10 h, configurar días libres y comprobar la tarjeta
«Días libres». La recuperación de una configuración inválida se cubre en los tests de servicio
(con almacén inyectado) y de componente (con un 422 simulado), porque la API rechaza guardar
configuraciones inválidas y forzarlas en E2E exigiría tocar el archivo con el servidor en marcha.

## Orden de implementación

1. `packages/domain-settings` con tests puros (validación, `configForDate`, `upsertVersion`,
   `evaluateDays`, resumen semanal y racha).
2. Contrato `Settings` y campos nuevos de `Stats` en `packages/domain-contracts`, con tests.
3. Backend de configuración: `settingsFile`, repositorio, servicio (incluido el guardado que
   sustituye), rutas, montaje en `app.js`, validación estructural en `validateStoredData` y tests
   de capas.
4. `stats.service.js` sobre `evaluateDays`, `rest` y contrato; actualizar tests de estadísticas y
   fixtures.
5. Frontend de datos: `time.js`, `heatmapLevel`, `HeatCell`, `ActivityDaysCard`,
   `StatsPanel` y tests.
6. Tarjeta «Días libres», `StatsDashboard` y tests de visibilidad, copy y tamaño.
7. Formulario de la tarjeta «Meta de hoy»: api, hook, carga con reintento, formulario, modo
   recuperación, estilos, foco, Escape, aviso y errores; tests de componente.
8. E2E completo en `e2e/tests/goal-settings.spec.js` (incluido `resetStore` de configuración) y
   comprobación manual a 900 px y 375 px.
9. Documentación (`README.md`, `AGENTS.md`, `MEMORY.md` y `DEUDA_TECNICA.md` si surge deuda) y
   cierre con `npm test` + `npm run lint`.

Rollback: revertir el commit de la feature. No hay migración de datos: `settings.json` es un
archivo nuevo y las sesiones, temáticas y estadísticas no se reescriben; si se elimina el archivo,
la aplicación vuelve a la meta de 180 minutos.

## Fuera de alcance

Lo ya fijado en la spec: días libres por fecha concreta, cambios con fecha futura, historial
visible o edición de versiones pasadas, metas por día de la semana/temática/periodo,
notificaciones, edición desde Estadísticas, perfiles o sincronización, recálculo del pasado,
rediseño del calendario más allá de la escala y la marca de libre, y exportar/importar la
configuración.
