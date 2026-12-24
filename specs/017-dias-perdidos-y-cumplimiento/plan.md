# Plan 017 — Días perdidos y cumplimiento con días sin clases

> Spec: specs/017-dias-perdidos-y-cumplimiento/spec.md
> Estado: implementado (2026-12-24)

## Contexto técnico

- Las estadísticas se calculan en una sola pasada en `backend/src/stats/stats.service.js`.
  `evaluateDays` (de `domain-settings`) ya evalúa todos los días desde la semana del primer
  registro hasta hoy para la racha y los días libres, y produce `goalMet`, `restDay` y `minutes`
  por fecha. El servicio ya construye `totalsByDate`, `sessionDates`, `historyDates` y
  `periodDates`, así que los días perdidos y el cumplimiento pueden calcularse sobre esos mismos
  estados sin una consulta adicional ni recorrer los datos dos veces.
- Hoy `global.activeDays` y `global.goalDays` cuentan días con clases (incluidas clases futuras
  preexistentes), y `summary.compliancePercent` calcula meta cumplida sobre días activos no
  libres. En el frontend, `ComplianceCard` de Inicio recalcula el porcentaje por su cuenta con
  `activeDays`, `goalDays` y `restDays`, mientras `StatsPanel` pinta el porcentaje dentro de la
  tarjeta de días con meta. El porcentaje pasa a ser un único dato del backend, consumido por
  Inicio y por la nueva tarjeta de Estadísticas.
- `sessions.validation.js` valida las fechas con `isValidDateString`, que admite hasta
  `9999-12-31`; no existe todavía ninguna comprobación contra la fecha local de hoy. `buildSeed`
  usa `validateSessionInput` con un `today` inyectable en los tests, así que la nueva regla debe
  recibir la fecha de referencia para no invalidar la semilla con fechas fijas.
- El contrato de `/api/stats` está definido en `packages/domain-contracts/index.js` y lo validan
  tanto el backend como el frontend. Cualquier campo nuevo debe añadirse ahí y en la fixture
  `frontend/test/fixtures/contracts.js`.
- `frontend/src/stats/percentages.js` ya ofrece `formatPercent`, que redondea al entero y devuelve
  `«<1 %»` cuando hay parte positiva y el entero es 0, justo lo que pide RF-11. Las hojas de
  estilo tienen un límite de 200 líneas comprobado por `frontend/test/styles.test.js`; en
  `stats.css` se retiran los estilos de `.goal-card__compliance`, que dejan de usarse.
- No hay migración de datos ni cambio de esquema: las clases futuras preexistentes se conservan en
  `sessions.json` y la regla se aplica al validar altas/ediciones y al calcular estadísticas.

## Enfoque

1. **Regla pura de días perdidos y cumplimiento** (RF-3, RF-7, RF-11, RF-12, RF-15, RF-16,
   RF-17, RF-19, RF-21, RF-22):
   - Añadir `packages/domain-settings/compliance.js` y reexportarlo desde
     `packages/domain-settings/index.js`, junto a `computeStreak` y `evaluateDays`.
   - Función pura `summarizeCompliance({ states, activityDates, firstRecord, from, to, today })`.
     Recibe fechas y estados ya evaluados; no accede a disco, HTTP ni al reloj. Devuelve
     `{ goalDays, withoutGoalDays, lostDays, computableDays, compliancePercent }`.
   - Pseudocódigo de la clasificación por fecha:

     ```text
     si no hay firstRecord -> todo a 0 y compliancePercent 0
     inicio = máximo(from, firstRecord)
     fin = mínimo(to, today)
     para cada state de states cuya fecha esté entre inicio y fin:
       si fecha === today y today no está en activityDates -> ignorar (hoy sin clases)
       si state.goalMet -> goalDays++            (incluye día libre con meta)
       si no, si state.restDay -> ignorar        (libre sin meta o libre estudiado sin meta)
       si no, si fecha está en activityDates -> withoutGoalDays++ (no libre con clases sin meta)
       si no -> lostDays++                        (no libre, terminado, sin clases ni meta)
     computableDays = goalDays + withoutGoalDays + lostDays
     compliancePercent = computableDays > 0 ? round(goalDays / computableDays * 100) : 0
     ```

   - Hoy con clases queda incluido por estar en `activityDates`; hoy sin clases se ignora aunque
     ya haya empezado el día. Un día libre con clases por debajo de la meta queda fuera de
     `withoutGoalDays` y de `lostDays` (RF-16), aunque sea hoy. Los días futuros y anteriores al
     primer registro quedan fuera por los límites `inicio` y `fin`.
   - Tests unitarios en `packages/domain-settings/test/compliance.test.js` para todas las
     categorías, `today` con/sin clases, día libre con meta/sin meta/con clases, primer registro,
     día actual y porcentaje con redondeo y sin denominador.

2. **Contrato de datos** (RF-7, RF-9, RF-10, RF-11, RF-12, RF-19):
   - `packages/domain-contracts/index.js`:
     - `global`: añadir `lostDays`, `computableDays` y `compliancePercent`.
     - `summary`: añadir `lostDays`, `withoutGoalDays` y `computableDays`; `compliancePercent`
       ya existe y mantiene su nombre con la definición nueva.
   - Actualizar los typedefs JSDoc y el descriptor runtime `STATS`.
   - Actualizar `frontend/test/fixtures/contracts.js` con valores coherentes de ejemplo.
   - Tests de contrato: respuesta válida con los campos nuevos y error explícito si falta
     `global.lostDays`, `summary.lostDays`, `summary.withoutGoalDays` o `summary.computableDays`.

3. **Cálculo en el backend** (RF-3 a RF-12, RF-15 a RF-22):
   - En `backend/src/stats/stats.service.js`, separar las sesiones almacenadas de las
     **sesiones elegibles** para métricas: `date <= today` (usando `todayString()`). Las clases
     futuras preexistentes siguen en el repositorio y en `/api/sessions`, pero no entran en
     `global`, `summary`, `periodSessions`, `restPeriod`, `today` ni `heatmap` (RF-21). El
     chequeo de temáticas inexistentes se mantiene sobre todas las sesiones almacenadas.
   - Calcular `totalsByDate`, `sessionDates`, `firstRecord`, `periodSessions` y `getAllRange`
     con las sesiones elegibles. `firstRecord` es la fecha mínima de `sessionDates` o `null`.
   - `historyDates` sigue yendo de `startOfWeek(firstRelevant)` a `today`; `periodDates` ya
     termina en `min(periodClamped.to, today)`. Añadir a `wanted` las fechas necesarias para el
     ámbito de cumplimiento si no estuvieran ya (en la práctica las cubren `historyDates` y
     `periodDates`), para que `states` tenga un estado por cada día que se vaya a clasificar.
   - Llamar a `summarizeCompliance` dos veces:
     - `globalCompliance`: `from = firstRecord`, `to = today`, `states`, `activityDates`.
     - `periodCompliance`: si `periodKey === 'all'`, reutilizar `globalCompliance` para garantizar
       RF-18; en el resto, `from = periodClamped.from`, `to = periodClamped.to`.
   - Calcular `periodRange` de `all` con `getAllRange(sessionDates, today)` (sin cambiar el
     cálculo de horas, promedios, temáticas, clase más larga ni días libres). El ámbito de
     `globalCompliance`/`periodCompliance` de `all` sí llega hasta hoy, de modo que los días
     transcurridos posteriores a la última clase cuentan como perdidos/sin meta igual que en
     Inicio (RF-18).
   - Mantener las métricas existentes sobre sesiones elegibles: `global.totalMinutes`,
     `global.totalSessions`, `global.activeDays`, `global.restDays`, `summary.totalMinutes`,
     `summary.totalSessions`, `summary.activeDays`, `summary.totalDays`, promedios,
     `restPeriod`, `longestClass`, `subjects` y `streak`. Usar `globalCompliance.goalDays` y
     `periodCompliance.goalDays` como `global.goalDays` y `summary.goalDays` para que el
     numerador del cumplimiento y la tarjeta de actividad compartan el mismo conteo.
   - Añadir a `global`: `lostDays`, `computableDays`, `compliancePercent`.
     Añadir a `summary`: `lostDays`, `withoutGoalDays`, `computableDays` y actualizar
     `compliancePercent`.
   - Tests en `backend/test/stats.service.test.js`: históricos y por periodo, todos los casos
     límite de la spec, coherencia `all` ↔ Inicio, sesiones futuras ignoradas, métricas antiguas
     sin cambios y respuesta que cumple `assertStats`.

4. **Rechazar clases con fecha futura** (RF-20, RF-21):
   - `backend/src/sessions/sessions.validation.js`: `validateSessionInput(payload, today =
     todayString())` importa `todayString` y `compareDateStrings`; después de validar que la
     fecha es real, rechaza si `compareDateStrings(date, today) > 0` con `ValidationError`
     `'La fecha de la clase no puede ser posterior a hoy.'`. Se aplica automáticamente a
     `create`, `update` y a la semilla.
   - `backend/src/seed/seed.js`: pasar su `today` inyectable a `validateSessionInput` para que
     los tests con fechas fijas sigan siendo válidos y la semilla nunca se rompa por el reloj.
   - `frontend/src/sessions/SessionForm.jsx`:
     - Importar `compareDateStrings` de `domain-dates`.
     - El input de fecha lleva `max={todayString()}`.
     - En `handleSubmit`, tras validar temática y antes de la duración, rechazar si la fecha es
       posterior a `todayString()` con el mismo mensaje; el error se asocia al campo de fecha
       (`aria-invalid`, `aria-describedby`) y se limpia al cambiar la fecha, siguiendo el patrón
       de los errores de temática y duración.
   - No tocar los filtros de sesiones ni las fechas de referencia/calendario de estadísticas:
     siguen aceptando fechas futuras.
   - Tests: `sessionsService`/`validateSessionInput` rechazan crear y editar con mañana o
     posterior sin llamar a `insert`/`update`; `app.test.js` comprueba el `400` y el mensaje en
     la API; `seed.test.js` mantiene las fechas fijas; `SessionForm.test.jsx` comprueba que no
     se envía, el mensaje en español, el `max` y la limpieza al corregir; los tests existentes de
     filtros/estadísticas con fechas futuras siguen en verde.

5. **Tarjetas de Inicio** (RF-1, RF-2, RF-6, RF-8, RF-22):
   - Nuevo componente `frontend/src/stats/LostDaysCard.jsx`: `Card` con título «Días perdidos»,
     descripción recibida por prop, número con unidad `día`/`días` y nota «Sin clases ni meta,
     no libres». Se reutiliza en Inicio y Estadísticas.
   - `frontend/src/stats/StatsDashboard.jsx`: insertar `LostDaysCard` con
     `description="Histórico completo"` y `lostDays={stats.global.lostDays}` después de
     `ActivityDaysCard` y antes de `RestDaysCard` (si hay cupo) y `ComplianceCard`. Mantener
     `ComplianceCard` como última tarjeta.
   - `frontend/src/stats/ComplianceCard.jsx`: dejar de calcular el porcentaje en el componente;
     recibir `goalDays`, `computableDays` y `percent` (de `stats.global`) y mostrar
     `{percent}%` y `{goalDays} de {computableDays} días`. `StatsDashboard` le pasa los campos
     nuevos del backend.
   - `ActivityDaysCard` no cambia.

6. **Tarjetas de Estadísticas** (RF-5, RF-9, RF-10, RF-11, RF-12, RF-13, RF-14, RF-19):
   - Nuevo componente `frontend/src/stats/StatsComplianceCard.jsx`: `Card` titulada
     «Cumplimiento de la meta» con descripción del periodo, porcentaje principal, y lista de dos
     filas: «Sin meta» y «Días perdidos», cada una con su cantidad en días (singular/plural) y su
     porcentaje calculado con `formatPercent(cantidad, computableDays)`. Sin fila de días con
     meta. Siempre se muestra; con 0 computables muestra 0 % y filas a 0. Usar etiquetas de texto
     visibles y asociaciones accesibles, sin depender solo del color.
   - `frontend/src/stats/StatsPanel.jsx`:
     - Orden de tarjetas: Horas del periodo → Horas promedio → Días que alcanzaron su meta →
       Días perdidos → Cumplimiento de la meta → Clase más larga.
     - En «Días que alcanzaron su meta»: dejar solo el número de `goalDays` con unidad y la línea
       «🔥 Mejor racha: N días», con una clase nueva para aumentar su tamaño; quitar el párrafo
       de porcentaje. Sin subtítulo.
     - Insertar `LostDaysCard` con `description={stats.period.label}` y
       `lostDays={stats.summary.lostDays}`.
     - Insertar `StatsComplianceCard` con `description={stats.period.label}` y los campos
       `compliancePercent`, `withoutGoalDays`, `lostDays`, `computableDays` de `summary`.
     - Mantener `LongestClassCard` después de las nuevas tarjetas.
   - Tests de componentes: `LostDaysCard.test.jsx`, `StatsComplianceCard.test.jsx`,
     `ComplianceCard.test.jsx` actualizado, `StatsDashboard.test.jsx` con orden y porcentaje
     global, `StatsPanel.test.jsx` con orden, filas, `<1 %`, cero, ausencia de porcentaje en la
     tarjeta de meta y racha ampliada.

7. **Estilos y responsive** (NFR de accesibilidad y responsive):
   - En `frontend/src/styles/stats.css`: retirar `.goal-card__compliance` y su `strong`; añadir
     `.goal-card__streak` con tamaño de fuente mayor que `.metric__hint`; añadir estilos compactos
     para la lista de detalle de la tarjeta de cumplimiento (filas etiqueta/valor con
     `justify-content: space-between`, `gap`, `min-width: 0` y `overflow-wrap: anywhere` en la
     etiqueta, y valor sin salto). Mantener el archivo por debajo de 200 líneas.
   - `LostDaysCard` reutiliza los estilos de tarjeta, métrica y `metric__hint` existentes.
   - Añadir comprobaciones en `frontend/test/styles.test.js` para el tamaño de la racha y la
     lista de detalle, y mantener las guardas existentes de hojas y tokens.

8. **Documentación y cierre**:
   - `docs/REFERENCIA.md`: definiciones y reglas de día perdido, día computable y porcentaje;
     campos nuevos de `/api/stats`; ámbito de `all`; regla de fechas futuras en alta/edición de
     clases y aclaración de que filtros/consultas siguen admitiendo fechas futuras; clases
     futuras preexistentes ignoradas en métricas.
   - `README.md`: actualizar la descripción de estadísticas y validación de fechas si procede.
   - `AGENTS.md`: ampliar la convención de `domain-settings` para incluir días perdidos y
     cumplimiento; revisar si la estructura o las convenciones de fechas necesitan mención.
   - `MEMORY.md`: registrar estado, decisiones y aprendizajes al cerrar.
   - `DEUDA_TECNICA.md` no se modifica: es un registro histórico cerrado.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `packages/domain-settings/compliance.js` | Nuevo módulo puro con `summarizeCompliance`. |
| `packages/domain-settings/index.js` | Reexportar `summarizeCompliance`. |
| `packages/domain-settings/test/compliance.test.js` | Tests unitarios de clasificación y porcentaje. |
| `packages/domain-contracts/index.js` | Typedefs y validador `STATS` con los campos nuevos. |
| `packages/domain-contracts/test/contracts.test.js` | Fixture y casos de contrato nuevos. |
| `backend/src/stats/stats.service.js` | Filtrar sesiones futuras, calcular días perdidos y cumplimiento global/periodo, añadir campos a `global` y `summary`. |
| `backend/src/sessions/sessions.validation.js` | Rechazar fechas posteriores a hoy con `today` inyectable. |
| `backend/src/seed/seed.js` | Pasar `today` a `validateSessionInput`. |
| `backend/test/stats.service.test.js` | Tests de días perdidos, cumplimiento, ámbitos, sesiones futuras y regresión. |
| `backend/test/sessions.service.test.js` | Tests de alta/edición con fecha futura y filtros que siguen admitiéndola. |
| `backend/test/app.test.js` | Test HTTP de rechazo de clase futura y consultas futuras permitidas. |
| `backend/test/seed/seed.test.js` | Comprobar que la semilla sigue funcionando con `today` fijo. |
| `frontend/src/stats/LostDaysCard.jsx` | Nuevo componente de tarjeta «Días perdidos». |
| `frontend/src/stats/StatsComplianceCard.jsx` | Nueva tarjeta de cumplimiento con detalle para Estadísticas. |
| `frontend/src/stats/ComplianceCard.jsx` | Consumir porcentaje y días computables del backend. |
| `frontend/src/stats/StatsDashboard.jsx` | Colocar «Días perdidos» y pasar datos nuevos a cumplimiento. |
| `frontend/src/stats/StatsPanel.jsx` | Reorganizar tarjetas, quitar porcentaje de meta y añadir perdidos/cumplimiento. |
| `frontend/src/sessions/SessionForm.jsx` | `max` en fecha y validación de fecha futura en el envío. |
| `frontend/src/styles/stats.css` | Estilos de racha ampliada y detalle de cumplimiento; retirar estilos obsoletos. |
| `frontend/test/fixtures/contracts.js` | Campos nuevos en `buildStats`. |
| `frontend/test/stats/LostDaysCard.test.jsx` | Tests de la tarjeta de días perdidos. |
| `frontend/test/stats/StatsComplianceCard.test.jsx` | Tests de porcentaje, filas, singular/plural y «<1 %». |
| `frontend/test/stats/ComplianceCard.test.jsx` | Tests con props nuevas. |
| `frontend/test/stats/StatsDashboard.test.jsx` | Orden de tarjetas y porcentaje global. |
| `frontend/test/stats/StatsPanel.test.jsx` | Orden, tarjeta de meta sin porcentaje y tarjetas nuevas. |
| `frontend/test/styles.test.js` | Guardas de los estilos nuevos. |
| `frontend/test/sessions/SessionForm.test.jsx` | Tests de fecha futura en UI. |
| `docs/REFERENCIA.md` | Reglas, modelo de respuesta y fechas. |
| `README.md` | Descripción de funcionalidades si cambia. |
| `AGENTS.md` | Convención de `domain-settings` y fechas si aplica. |
| `MEMORY.md` | Registro de cierre. |

## Decisiones y alternativas

- **Regla pura en `domain-settings`.** Los días perdidos y el cumplimiento son reglas de dominio
  que dependen de los estados de `evaluateDays` y de la fecha de hoy; mantenerlas en un módulo
  puro permite tests sin mocks y evita duplicar la fórmula entre Inicio y Estadísticas.
  Alternativa descartada: calcularlo solo en el frontend, que repetiría la lógica y no podría
  incluir los días sin clases en el contrato ni validarlo en backend.
- **Un único cálculo en backend por pasada.** Se reutilizan `states`, `totalsByDate` y
  `periodDates` ya existentes. Alternativa descartada: recorrer las fechas otra vez con una
  función nueva de enumeración, que duplicaría el coste y podría desincronizar el consumo de
  días libres.
- **Filtrar sesiones futuras en todas las métricas de estadísticas.** `date <= today` define las
  sesiones elegibles para `global`, `summary`, `restPeriod`, `today` y `heatmap`; las clases
  futuras se conservan y se listan en `/api/sessions`, pero no influyen en ninguna métrica.
  Alternativa descartada: excluirlas solo de días perdidos y cumplimiento, que dejaría
  contradicciones con días con actividad y con el primer registro.
- **`all` comparte el resultado global de cumplimiento.** Se reutiliza `globalCompliance` para
  `periodCompliance` cuando el periodo es `all`; así Inicio y Estadísticas coinciden por
  construcción sin cambiar el rango de horas/promedios del periodo. Alternativa descartada:
  ampliar `period.to` hasta hoy, que alteraría `averageTotalDayMinutes` y los días libres del
  periodo.
- **Validación de fecha futura en `validateSessionInput` con `today` inyectable.** Es la única
  puerta de alta/edición y la usa también la semilla; pasar `today` mantiene los tests con fechas
  fijas y la fecha local coherente. Alternativa descartada: comprobar solo en el formulario, que
  dejaría la API expuesta, o usar el reloj real dentro de `buildSeed`, que rompería la semilla
  inyectable.
- **Un componente reutilizable `LostDaysCard`.** Inicio y Estadísticas comparten texto, unidad y
  nota; solo cambia la descripción. Alternativa descartada: duplicar la tarjeta en dos archivos.
- **Porcentajes de detalle con `formatPercent`.** Reutiliza la utilidad existente y su caso
  `«<1 %»`; el principal se toma del backend para no recalcular reglas. Alternativa descartada:
  calcular también el principal en el frontend, que volvería a crear dos fuentes de verdad.
- **Sin dependencias nuevas.** Todo se resuelve con utilidades y paquetes existentes.

## Riesgos

- **Contrato roto entre backend y frontend.** Los campos nuevos se añaden a la vez en
  `domain-contracts`, la fixture de frontend y `stats.service.js`; los tests de contrato y
  `assertStats` lo detectan. Se ejecuta la suite completa antes de cerrar.
- **Sesiones futuras preexistentes.** Al filtrarlas en todas las métricas cambian respuestas de
  casos extremos como `9999-12-31`; se añaden tests específicos y se comprueba que la clase sigue
  apareciendo en el listado de sesiones pero no en las métricas.
- **Semilla con fechas fijas futuras respecto al reloj real.** Pasar `today` a
  `validateSessionInput` evita que `buildSeed(undefined, { today: '2026-12-31' })` falle; se
  mantiene el test existente y se añade uno explícito de regresión.
- **Límite de 200 líneas por hoja CSS.** Al retirar `.goal-card__compliance` se libera espacio;
  las reglas nuevas se mantienen compactas y `styles.test.js` comprueba el límite.
- **Fechas de tests que envejecen.** Los tests nuevos de fecha futura usan `todayString()` y
  `addDays` en lugar de fechas fijas; los existentes con fechas fijas se revisan si quedan en el
  futuro.
- **Día libre y primer registro a mitad de semana.** El consumo semanal de días sueltos sigue
  usando el lunes de la semana natural, como hasta ahora (RF-22); los días anteriores al primer
  registro se excluyen del conteo, no se altera la regla de días libres. Se cubre con un test
  límite.
- **Precedencia de errores en el formulario.** La fecha futura se valida después de la temática y
  antes de la duración, con `aria-invalid`/`aria-describedby` y limpieza al corregir; se prueban
  la asociación accesible y que no se llame a `onSubmit`.

## Verificación contra la constitución

- Principio 1: no se añaden dependencias; se reutilizan `domain-dates`, `domain-settings`,
  `domain-contracts` y `percentages.js`.
- Principio 2: la spec está aprobada (2026-12-24) y todos los RF-1 a RF-22 tienen paso y test en
  este plan.
- Principio 3: la lógica pura vive en `domain-settings`; el backend mantiene repositorio/servicio/
  rutas y el frontend `*.api.js`/hooks/componentes; los componentes nuevos solo presentan datos.
- Principio 4: cada cambio de comportamiento tendrá test que falle antes (rojo → verde); la
  mutación por reversión y la comprobación manual en Chrome 375/900 px se hacen en la validación
  detallada o de cierre.
- Principio 5: no hay datos nuevos ni migraciones; las clases futuras se conservan; no se tocan
  secretos ni almacenes reales en tests.
- Principio 6: textos de UI, errores y comentarios en español; identificadores y nombres técnicos
  en inglés.
- Documentación prevista: `docs/REFERENCIA.md`, `README.md` si cambia, `AGENTS.md` si cambia la
  convención y `MEMORY.md`; `DEUDA_TECNICA.md` no se reabre.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| RF-1 | `StatsDashboard.test.jsx`: «Días perdidos» después de «Días con actividad» y antes de «Días libres» (si hay cupo) y de «Cumplimiento de la meta»; Inicio sin cupo también. |
| RF-2 | `LostDaysCard.test.jsx`: unidad `día`/`días`, nota «Sin clases ni meta, no libres» y descripción. |
| RF-3 | `compliance.test.js` y `backend/test/stats.service.test.js`: día no libre terminado sin clases ni meta; ayer; varios días; día libre/pre-registro/futuro excluidos. |
| RF-4 | `ActivityDaysCard.test.jsx` sin cambios; `stats.service.test.js`: el día perdido no altera `activeDays`/desglose de actividad. |
| RF-5 | `StatsPanel.test.jsx`: «Días perdidos» después de «Días que alcanzaron su meta» y antes de «Cumplimiento de la meta» y «Clase más larga»; descripción con `period.label`. |
| RF-6 | `LostDaysCard.test.jsx`, `StatsPanel.test.jsx`, `StatsDashboard.test.jsx`: tarjeta visible con 0. |
| RF-7 | `compliance.test.js` y `stats.service.test.js`: porcentaje = meta / (meta + sin meta + perdidos), excluye libres sin meta y anteriores al primer registro. |
| RF-8 | `ComplianceCard.test.jsx` y `StatsDashboard.test.jsx`: último lugar de Inicio y porcentaje/días computables del backend. |
| RF-9 | `StatsPanel.test.jsx`: tarjeta «Cumplimiento de la meta» con descripción del periodo y posición. |
| RF-10 | `StatsComplianceCard.test.jsx`: porcentaje principal y dos filas con cantidad y porcentaje; sin fila de días con meta. |
| RF-11 | `StatsComplianceCard.test.jsx` y `percentages.test.js`: denominador común, redondeo y «<1 %» con cantidad positiva que redondea a 0. |
| RF-12 | `StatsComplianceCard.test.jsx`, `ComplianceCard.test.jsx` y `stats.service.test.js`: 0 % y filas a 0 sin días computables. |
| RF-13 | `StatsPanel.test.jsx`: tarjeta de meta solo con cantidad y mejor racha, sin subtítulo, porcentaje ni días sin meta. |
| RF-14 | `StatsPanel.test.jsx` y `styles.test.js`: texto de mejor racha y tamaño de fuente mayor que el hint. |
| RF-15 | `compliance.test.js` y `stats.service.test.js`: hoy con clases sin meta → sin meta; hoy con meta → meta; hoy sin clases → no perdido; hoy libre sin clases → no cuenta. |
| RF-16 | `compliance.test.js` y `stats.service.test.js`: libre sin meta excluido; libre con meta computable; libre con clases sin meta fuera de perdidos/sin meta. |
| RF-17 | `compliance.test.js` y `stats.service.test.js`: anteriores al primer registro, futuros y fuera del periodo no cuentan. |
| RF-18 | `stats.service.test.js`: periodo `all` iguala `global` en días perdidos y cumplimiento, incluye días transcurridos posteriores a la última clase y conserva horas/promedios/días libres. |
| RF-19 | `stats.service.test.js`: sin clases → ceros, sin errores y contrato válido; componentes muestran estado vacío/0. |
| RF-20 | `sessions.service.test.js`/validación, `app.test.js` y `SessionForm.test.jsx`: alta/edición con mañana o posterior rechazada con mensaje español y sin guardar; filtros y estadísticas con fechas futuras siguen admitidos. |
| RF-21 | `stats.service.test.js`: clase futura preexistente conservada y fuera de primer registro, perdidos, cumplimiento, actividad y demás métricas; listado de sesiones la sigue devolviendo. |
| RF-22 | Tests existentes de estadísticas y tarjetas sin cambios funcionales; regresión de promedios, días libres, racha, temáticas y clase más larga. |

## Orden de implementación

1. Crear la regla pura `summarizeCompliance` y sus tests en `domain-settings`.
2. Ampliar contrato y fixture; actualizar tests de contrato.
3. Integrar el cálculo en `stats.service.js` y añadir tests de backend (días perdidos,
   cumplimiento, ámbitos, hoy, libres, futuros y regresión).
4. Añadir validación de fecha futura en backend, pasar `today` en la semilla y añadir tests de
   servicio/API/semilla.
5. Crear tarjetas y reorganizar Inicio y Estadísticas; actualizar tests de componentes.
6. Añadir validación de fecha futura en `SessionForm` y sus tests.
7. Ajustar `stats.css` y las guardas de estilos; comprobar límite de líneas y responsive.
8. Actualizar documentación y `MEMORY.md`; ejecutar `npm test`, `npm run lint` y build; validar
   manualmente en Chrome a 375 px y 900 px.

## Fuera de alcance

Un segundo porcentaje basado solo en días con actividad; cambiar el significado, título o desglose
de «Días con actividad»; cambiar la regla de racha o de días libres; rediseñar otras tarjetas;
nuevos periodos, filtros o listados de fechas perdidas; notificaciones o recomendaciones; borrar
automáticamente clases futuras preexistentes; cambiar filtros o fechas de referencia para admitir
o rechazar fechas futuras.
