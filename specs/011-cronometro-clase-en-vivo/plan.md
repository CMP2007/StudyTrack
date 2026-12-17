# Plan 011 — Cronómetro para clases en vivo

> Spec: specs/011-cronometro-clase-en-vivo/spec.md
> Estado: aprobado (2026-12-03, revisado 2026-12-05 y 2026-12-06)

## Contexto técnico

- `frontend/src/App.jsx` es el orquestador que permanece montado al cambiar de pestaña. El cronómetro debe vivir ahí, no dentro de `HomeView`, `HistoryView` o `StatsPanel`, para que siga contando y visible en las tres pestañas.
- `frontend/src/sessions/SessionForm.jsx` ya concentra la carga del catálogo, el alta inline de temáticas, el aviso de temática inexistente, la validación de duración, el límite de 500 caracteres de la nota y el tratamiento del error del servidor. Es la única pieza que garantiza que el formulario final aplique **exactamente** las mismas reglas que el formulario manual; por eso se reutiliza en lugar de duplicarlo.
- `useThemes`, `ThemeSelect` y `CreatedThemesNotice` resuelven el catálogo y el alta inline. `Modal` y `ConfirmDialog` resuelven foco, apilado, `Escape` y confirmación. `DataRefreshContext` mantiene actualizados los nombres de las temáticas y refresca historial/estadísticas tras guardar.
- `packages/domain-constants` ya expone `DURATION_MIN` (15), `DURATION_MAX` (1439) y `NOTES_MAX` (500). `packages/domain-dates` expone `isValidDateString`, que valida fechas reales entre 1990-01-01 y 9999-12-31. No hace falta duplicar esas reglas.
- El frontend no habla con el servidor para el cronómetro: no hay cambios de API, modelo ni persistencia del backend. El único almacén nuevo es el navegador (`localStorage`).
- `frontend/src/styles/index.css` es el manifiesto de estilos; cada hoja cubre una responsabilidad, no supera 200 líneas y los colores viven en `tokens.css`. La nueva hoja `live.css` debe respetar esas reglas y el test `frontend/test/styles.test.js`.

## Enfoque

### 1. Dominio puro del cronómetro

Crear `frontend/src/live/liveTimer.js` sin React ni acceso al navegador. Concentra las reglas que se pueden probar sin montar componentes:

- `MAX_SECONDS = DURATION_MAX * 60` (86 340 s = 23:59:00).
- `formatTimer(seconds)` devuelve `HH:MM:SS` con dos cifras por bloque.
- `proposedMinutes(seconds)` devuelve `Math.round(seconds / 60)`: 869 s → 14; 870 s → 15; 86 340 s → 1439.
- `isBelowMinimum(minutes)` compara con `DURATION_MIN`.
- `elapsedSeconds(baseSeconds, startedAt, now)` calcula el tiempo de una carrera con `Math.floor((now - startedAt) / 1000)`, sin acumular ticks. Así el throttling de una pestaña oculta no provoca deriva.
- `validateStoredTimer(value)` normaliza y valida el estado persistido:
  - `version === 1`.
  - `themeId`: cadena no vacía.
  - `notes`: cadena de 0 a `NOTES_MAX` caracteres.
  - `startedOn`: fecha real según `isValidDateString`.
  - `status`: `'running'` o `'paused'`.
  - `accumulatedSeconds`: entero entre 0 y `MAX_SECONDS`.
  - Si `accumulatedSeconds === MAX_SECONDS`, el estado normalizado pasa a `'stopped'`.
  - Devuelve `null` si algo no encaja; no lanza.

La validación no exige que la temática exista: el catálogo es otra fuente y una temática eliminada se resuelve al finalizar (RF-26).

### 2. Persistencia en el navegador

Crear `frontend/src/live/liveTimerStorage.js` con el almacén inyectable para poder probarlo:

- Clave `studytrack.live-timer.v1`.
- `readStoredTimer(storage = window.localStorage)`:
  - Si no hay clave, `{ timer: null, error: '' }`.
  - Si el JSON o la validación fallan, elimina la clave y devuelve `{ timer: null, error: '' }` (estado inválido descartado, RF-21).
  - Si el almacén no está disponible o lanza al leer, `{ timer: null, error: STORAGE_UNAVAILABLE }`.
- `saveTimer(storage, timer)` serializa y escribe. Devuelve `true` o `false`; nunca lanza hacia el hook. Recibe el estado ya normalizado por el hook: `'stopped'` llega convertido en `'paused'` con `accumulatedSeconds: 86340` y `startedAt` no forma parte del objeto guardado.
- `clearStoredTimer(storage)` elimina la clave y tolera errores.

Forma guardada:

```json
{
  "version": 1,
  "themeId": "uuid",
  "notes": "",
  "startedOn": "2026-12-03",
  "status": "running",
  "accumulatedSeconds": 0
}
```

Mientras está en marcha, `accumulatedSeconds` es el tiempo real acumulado en el momento de guardar. Al restaurar siempre se interpreta como pausa; por eso no se guarda `startedAt` ni se suma el tiempo con la página cerrada.

El estado detenido en el máximo no se serializa como `'stopped'`: se guarda como `status: 'paused'` con `accumulatedSeconds: 86340` (23:59:00). Al restaurar, el hecho de haber alcanzado `MAX_SECONDS` lo normaliza a detenido con el aviso de máximo. Así la validación guardada solo necesita aceptar `'running'` y `'paused'` (RF-21) sin perder el cronómetro detenido (RF-18 y RF-20).

### 3. Hook `useLiveTimer`

Crear `frontend/src/live/useLiveTimer.js`. Es la máquina de estados del cronómetro y la única pieza que conoce `localStorage`, `Date.now()` y los eventos del navegador.

Estado en memoria:

```text
timer = null | {
  themeId,
  notes,
  startedOn,        // todayString() al empezar
  status: 'running' | 'paused' | 'stopped',
  baseSeconds
}
dialog = null | 'discard' | 'final'
draft = null | { themeId, date, durationMinutes, notes }
restoreNotice
maxNotice
minimumNotice
storageWarning
```

`baseSeconds` es el tiempo acumulado en la última transición. Mientras está en marcha, el tiempo mostrado se calcula con `baseSeconds + floor((Date.now() - runStartedAt) / 1000)` y se recorta a `MAX_SECONDS`. El segundo mostrado no vive en `useLiveTimer`: lo mantiene `useLiveClock` dentro de `LiveTimerCard` para que un tick no vuelva a renderizar `App` (ver sección 13).

```text
currentSeconds():
  si no hay timer: 0
  si status !== 'running': baseSeconds
  si no: min(MAX_SECONDS, baseSeconds + floor((Date.now() - runStartedAt) / 1000))

tick():
  segundos = currentSeconds()
  persistir('running', segundos)
  si segundos >= MAX_SECONDS: detenerEnMaximo()

pausar():
  segundos = currentSeconds()
  timer = { ...timer, status: 'paused', baseSeconds: segundos }
  runStartedAt = null
  persistir('paused', segundos)

reanudar():
  si timer.status === 'stopped': no hacer nada
  runStartedAt = Date.now()
  timer = { ...timer, status: 'running' }
  persistir('running', timer.baseSeconds)

abrirDialogo('final' | 'discard'):
  previousStatus = timer.status
  segundos = currentSeconds()
  pausarEn(segundos)
  dialog = tipo

cancelarDialogo():
  si previousStatus === 'running': reanudarDesde(segundos)
  si no: timer.status = previousStatus; baseSeconds = segundos
  dialog = null

finalizar():
  si proposedMinutes(currentSeconds()) < DURATION_MIN:
    minimumNotice = 'La clase debe durar al menos 15 minutos.'
    restaurarEstadoAnterior()
    return
  draft = { themeId, date: startedOn, durationMinutes: proposedMinutes, notes }
  abrirDialogo('final')
```

Detalles obligatorios:

- `start({ themeId, notes })` fija `startedOn = todayString()` (fecha local del momento de inicio), guarda el estado como `'running'` con `baseSeconds = 0` y arranca el intervalo. Esa fecha es la que se propone en el formulario final y la que el usuario puede cambiar (RF-25).
- Con `status === 'running'` hay dos temporizadores con el mismo periodo según la visibilidad: 1000 ms con la página visible y 60000 ms con la página oculta. El de `useLiveTimer` solo guarda el tiempo real calculado desde `Date.now()` (y detiene al alcanzar el máximo); el de `useLiveClock` actualiza el segundo mostrado dentro de `LiveTimerCard`. El cambio de visibilidad recrea ambos; el periodo de 60 s es un objetivo, porque el navegador puede frenar los temporizadores en segundo plano. Si un tick detecta el máximo, pasa a `'stopped'` en memoria, guarda el estado como pausa en el máximo (86340), muestra el aviso y deja de contar.
- `visibilitychange`, `freeze` (si el navegador lo emite) y `pagehide` guardan el estado actual. Al ocultar se guarda de inmediato; al volver a `visible`, se recalcula el tiempo real, se guarda y se recupera el intervalo de 1 s. No se depende de que el navegador haya ejecutado todos los ticks ocultos.
- `start`, `pause`, `resume`, `requestFinalize`, `requestDiscard`, `cancelDialog`, `confirmDiscard` y `completeFinalize` se memoizan con `useCallback` y leen el estado desde refs. Así el efecto de navegación de `App` no se dispara en cada tick y no cierra diálogos por accidente.
- Si `saveTimer` falla, se activa `storageWarning` una vez y el cronómetro sigue en memoria (RF-19).
- Al restaurar:
  - `status === 'running'` → se muestra en pausa y se activa el aviso de restauración; la tarjeta se abre expandida.
  - `status === 'paused'` → se muestra en pausa sin aviso.
  - `accumulatedSeconds === MAX_SECONDS` → se muestra detenido y con el aviso de máximo.
  - `resume()` limpia el aviso de restauración: solo tiene sentido mientras el cronómetro sigue en pausa tras la restauración.
- Descartar o guardar la clase final limpia el timer, el borrador, el diálogo y `localStorage` (RF-22). El estado guardado inválido no deja tarjeta ni clave (RF-21).

### 4. Formulario inicial

Crear `frontend/src/live/LiveSessionStartForm.jsx`, un modal independiente del formulario manual:

- Título `Registrar clase en vivo`.
- Temática con `ThemeSelect`, carga, error con `Reintentar` y alta inline con `+`.
- Observaciones opcionales con `maxLength={NOTES_MAX}`.
- Sin campos de fecha ni de duración.
- Botón `Empezar`; se desactiva mientras no hay catálogo, hay error de carga o no hay temáticas.
- Si no hay temática elegida al enviar, muestra `La temática es obligatoria.` y asocia el error al selector, igual que el formulario manual.
- Al cancelar con temáticas creadas, muestra `CreatedThemesNotice` antes de cerrar. La temática permanece en el catálogo (RF-5).
- Para colocar el foco en el primer control útil, el selector se monta siempre (aunque esté vacío mientras carga); el `Modal` lo enfoca al abrir y las opciones aparecen al terminar la carga.

Al confirmar entrega `{ themeId, notes: notes.trim() }` a `App`, que llama a `start` del hook y cierra el modal.

### 5. Formulario final reutilizando `SessionForm`

Extender `frontend/src/sessions/SessionForm.jsx` con tres props opcionales, sin cambiar el comportamiento actual:

- `initialValues`: objeto `{ themeId, date, durationMinutes, notes }` para precargar un formulario nuevo. Solo se usa si `session` es `null`.
- `durationLocked`: si es `true`, la duración se muestra como texto de solo lectura y no se renderizan los campos de horas/minutos. El estado interno conserva `hours`/`minutes` derivados de `splitDuration(initialValues.durationMinutes)` para enviar el mismo contrato de la API.
- `title`: título del modal; por defecto mantiene `Nueva clase` / `Editar clase`.

El resto no cambia:

- La fecha sigue siendo un `<input type="date">` editable.
- La temática, la nota y el aviso de temática inexistente usan el mismo código.
- `handleSubmit` sigue usando `parseDurationInput`; con la duración bloqueada los valores derivados son válidos por construcción (15–1439).
- El error del servidor se sigue mostrando dentro del formulario y el botón vuelve a `Guardar` al terminar.
- `onSubmit` sigue enviando `{ themeId, date, hours, minutes, notes }`; no se envía `durationMinutes` porque la API lo ignora.

`App` pasa un borrador estable guardado en el hook (`draft`), no un objeto creado en cada render, para que el `useEffect` de inicialización de `SessionForm` no reinicie el formulario en cada tick.

### 6. Tarjeta del cronómetro

Crear `frontend/src/live/LiveTimerCard.jsx`:

- Resuelve el nombre vigente con `useThemes`; si la temática ya no existe, muestra `Temática eliminada` y el aviso correspondiente. Si el catálogo falla, ofrece `Reintentar`.
- La tarjeta es un panel flotante: se renderiza fuera de la cabecera y no ocupa espacio en su flujo (RF-30).
- La tarjeta empieza contraída. El botón de expansión tiene `aria-expanded` y `aria-controls`; los controles (`Pausar`/`Continuar`, `Descartar`, `Finalizar`) son hermanos del botón, no hijos, para que pulsarlos no contraiga la tarjeta.
- Pulsar cualquier zona de la tarjeta fuera de sus controles la expande o la contrae (RF-6). El botón de expansión se conserva como control de teclado y con nombre accesible estable (`Expandir controles del cronómetro` / `Contraer controles del cronómetro`). El manejador de clic de la tarjeta ignora los clics en botones, enlaces y controles que no sean el propio botón de expansión.
- La tarjeta se contrae al salir el foco: un `onBlur` en la sección comprueba `event.relatedTarget` y solo contrae cuando el foco queda fuera de la tarjeta. No se contrae si hay un diálogo del cronómetro abierto, porque el foco pasa al modal y la tarjeta debe seguir expandida detrás (RF-6 y NFR de accesibilidad). El botón de expansión sigue permitiendo abrir y cerrar con teclado. La sección es enfocable con `tabIndex={-1}` y recibe el foco al expandirse con clic, para que el cierre por `blur` funcione también cuando se pulsa una zona no interactiva del cuerpo. Además, mientras está expandida escucha `pointerdown` en el documento y se contrae al pulsar fuera si no hay diálogo; así se cierra también después de restaurar, cuando se expande sola y nunca recibió el foco.
- Disposición apaisada: nombre de la temática y reloj alineados a la derecha, estado a la izquierda. En la tarjeta contraída se ven ambos bloques; al expandir se conserva la misma disposición y los controles aparecen en una fila al pie.
- El reloj visible usa `role="timer"` con `aria-live="off"` para no anunciar cada segundo. La temática se muestra como título pequeño encima del reloj y el reloj usa `HH:MM:SS`.
- Estado visible y accesible: `En marcha`, `En pausa` o `Detenido en 23:59`, en un párrafo con `role="status"` colocado a la izquierda. Como solo cambia en las transiciones y no en cada tick, el lector de pantalla lo anuncia una vez.
- Umbral: cuando la duración propuesta es menor de 15 minutos, se muestra el texto `Menos de 15 min` (rojo) encima del estado y alineado a la izquierda, con `role="status"`. Cuando es de 15 minutos o más, no se muestra ningún texto ni símbolo adicional: el tratamiento verde de la tarjeta es el aviso suficiente. El color se aplica con `live-timer--below-min` o `live-timer--ready` (RF-29).
- El estado y el indicador de umbral se ven tanto con la tarjeta contraída como expandida; solo los botones de acción se ocultan al contraer.
- La expansión y la contracción animan el contenedor completo de la tarjeta con una animación CSS breve; el movimiento se desactiva con `prefers-reduced-motion` (RF-6 y NFR de presentación).
- Con `stopped` no se ofrece `Continuar`; solo `Finalizar` y `Descartar`.
- Los avisos de restauración, máximo, mínimo y fallo de almacenamiento se renderizan fuera del botón de expansión, de modo que se leen aunque la tarjeta esté contraída. La tarjeta se abre al recibir un aviso de restauración o máximo. El aviso de restauración se limpia al reanudar (`resume()`), porque solo tiene sentido mientras el cronómetro está en pausa.
- El botón `Finalizar` está disponible cuando la tarjeta está expandida; si la duración propuesta es menor de 15 minutos, el hook muestra el aviso y no abre el formulario.

### 7. Integración en `App.jsx`

- Llamar a `useLiveTimer` en `App`.
- Reorganizar la cabecera en dos columnas: una columna de marca (`app__brand`) con el título, el subtítulo y las pestañas, y la columna de acciones. Las pestañas quedan dentro de la columna de marca, justo debajo del subtítulo, con la misma separación de 20 px que tenían antes de añadir el botón de inicio. Su posición no depende de la altura de las acciones (RF-31):

```text
[StudyTrack]                         [Temáticas] [+ Nueva clase]
[Control de tus horas de estudio]    [Registrar clase en vivo]
[Inicio | Historial | Estadísticas]
```

- Mantener `Registrar clase en vivo` dentro de `.app__actions-main`, debajo de `+ Nueva clase` (RF-1). La columna de acciones reserva la altura del botón de inicio para que, al aparecer la tarjeta flotante, la cabecera no cambie de altura.
- Renderizar `LiveTimerCard` fuera de la cabecera, en un panel flotante (RF-30). No se renderiza dentro de `.app__actions-main`. Pasarle si hay un diálogo del cronómetro abierto para que el cierre por pérdida de foco no se active mientras el foco está en el modal.
- En móvil, la cabecera apila la columna de marca (título, subtítulo y pestañas) y después las acciones; la tarjeta flotante se muestra abajo.
- Renderizar `LiveSessionStartForm` cuando se pulse `Registrar clase en vivo`.
- Renderizar `SessionForm` con `title="Finalizar clase"`, `initialValues={draft}` y `durationLocked` cuando `dialog === 'final'`.
- Renderizar `ConfirmDialog` cuando `dialog === 'discard'` con: título `Descartar la clase en vivo`, mensaje `Se perderá el tiempo registrado y no se guardará ninguna clase. Esta acción no se puede deshacer.`, botón principal `Descartar` (estilo de peligro) y botón secundario `Seguir con la clase`. No se pasa `busy` porque descartar es inmediato y no llama al servidor.
- `handleFinalSubmit` llama a `createSession(payload)` y, si resuelve, a `completeFinalize`. Si rechaza, relanza el error para que `SessionForm` lo muestre y el cronómetro siga en pausa.
- Cancelar el formulario final descarta los cambios, conserva el tiempo acumulado y restaura el estado anterior (marcha, pausa o detenido). El handler llama primero a `clearError()` y después a `cancelDialog()`, igual que `closeForm` y `closeDeleteDialog`, para no dejar en pantalla el error de un guardado abandonado.
- El efecto de cambio de pestaña **interna** de la app (Inicio / Historial / Estadísticas, incluido Atrás/Adelante) cierra también el formulario inicial, el formulario final y la confirmación de descarte, y llama a `cancelDialog` del cronómetro. Si el cronómetro estaba en marcha antes de abrir el diálogo, se reanuda; si estaba en pausa o detenido, se mantiene. Cambiar de pestaña del **navegador** no cierra nada: el cronómetro sigue contando y los diálogos permanecen abiertos.
- El aviso global de `mutationError` se oculta también mientras hay un diálogo del cronómetro abierto, para no duplicar el error que ya muestra `SessionForm`.
- Al terminar el cronómetro (guardar o descartar), un efecto enfoca el botón `Registrar clase en vivo` que reaparece. Es necesario porque el control que abrió el modal desaparece con la tarjeta y el `Modal` ya no puede devolverle el foco.
- Los demás diálogos (`Nueva clase`, `Temáticas`, borrado) no llaman al hook y, por tanto, no pausan el cronómetro.

### 8. Estilos

Crear `frontend/src/styles/live.css` e importarla en `frontend/src/styles/index.css` antes de `utilities.css`:

- La cabecera estable vive en `base.css`: `.app__header` pasa a un flex con `.app__brand` (título, subtítulo y pestañas) y `.app__actions`; `.app__brand` es una columna y `.app__brand .tabs` lleva `margin-top: 20px`. En móvil se apilan la columna de marca y las acciones. La separación subtítulo-pestañas es ese margen de 20 px.
- `.app__actions-main` reserva la altura de dos botones (`calc(var(--button-min-height) * 2 + 10px)`) para que la desaparición del botón de inicio no mueva la cabecera.
- La tarjeta flotante en `live.css`: `position: absolute` sobre el documento (fuera del flujo y se desplaza con la página), ancho `var(--live-timer-width)`, anclada al hueco del botón de inicio en escritorio y abajo a lo ancho en móvil; sombra propia con `--live-timer-shadow`, más suave que la de los modales, y `z-index` por debajo de `--z-modal`.
- Composición compacta y apaisada con rejilla: aviso de umbral arriba (solo si corresponde), estado a la izquierda, tema y reloj a la derecha, y controles en una fila al pie al expandir. La misma disposición se mantiene contraída y expandida; solo aparecen los controles.
- Borde/fondo rojo o verde según el umbral, usando tokens de color.
- Reloj con `font-family` monoespaciada del sistema, `font-variant-numeric: tabular-nums`, `letter-spacing` y tamaño legible; sin `@font-face`, sin fuentes externas y sin dependencias.
- Animación de apertura y cierre del contenedor completo con `@keyframes` y transición de sombra; el `prefers-reduced-motion` global ya la reduce.
- Foco visible reutilizando el estilo global de botones.
- Sin scroll horizontal en móvil; la tarjeta flotante no tapa el botón de inicio ni las pestañas, ni el filtro de fecha cuando está expandida a 900 px.

Añadir a `frontend/src/styles/tokens.css` solo los tokens nuevos necesarios: `--live-timer-width: 360px`, `--live-timer-shadow` (sombra suave propia) y los tokens de verde suave (`--success-soft`, `--success-border` si se usan). No se introducen literales de color fuera de `:root`. El estado válido no necesita clase de utilidad: no hay texto ni símbolo oculto que anunciar.

### 9. Cambio visual 2026-12-05

Delta acotado sobre la implementación de la spec 011. No cambia la API, el modelo, la persistencia ni las reglas del cronómetro; solo la presentación y la interacción de la tarjeta y la cabecera.

**Medidas de partida (Chrome, 1000 px):** tarjeta contraída 139 px de alto y 191 px de ancho; expandida 191 px de alto y 373 px de ancho; pestañas a 121 px sin el botón de inicio, 146 px con el botón y 243 px con la tarjeta en flujo.

**Objetivo:**

- Pestañas siempre a 121 px, con 20 px desde el subtítulo, con y sin botón de inicio y con y sin tarjeta (RF-31).
- Tarjeta contraída ≤ 96 px de alto (objetivo ~88 px) y expandida ≤ 140 px (objetivo ~136 px), incluido el texto «Menos de 15 min» y sin contar los avisos de restauración, máximo, mínimo, almacenamiento o temática eliminada. El ancho es `--live-timer-width: 360px`, próximo a los 374 px de la fila de acciones (NFR de presentación). La tarjeta es apaisada: más ancha que alta en ambos estados.
- Tarjeta fuera del flujo, anclada al hueco del botón de inicio en escritorio (debajo de `+ Nueva clase`) y abajo a lo ancho en móvil (RF-30); se desplaza con la página al hacer scroll y los controles compactos evitan tapar el filtro de fecha.
- Toda la tarjeta, salvo los controles, expande y contrae; la apertura y el cierre animan el contenedor completo; al salir el foco se contrae (RF-6).
- Nombre y reloj a la derecha, estado a la izquierda, tanto contraída como expandida; al expandir, los controles van en una fila al pie.
- «Menos de 15 min» solo cuando corresponde, encima del estado y a la izquierda; cuando la duración es válida no hay texto ni símbolo adicional, solo el color verde (RF-29).

**Archivos y detalles:**

- `App.jsx`: añadir `app__brand`, mover `<Tabs>` dentro de `<header>` y renderizar `LiveTimerCard` fuera de `.app__actions-main`. Añadir la clase `app--live-timer` al contenedor cuando hay cronómetro para reservar espacio inferior en móvil. Pasar a la tarjeta si hay un diálogo del cronómetro abierto para que el cierre por pérdida de foco no luche con el modal.
- `LiveTimerCard.jsx`: manejador de clic en la sección que ignora controles; `onBlur` que contrae al salir el foco salvo con diálogo abierto (el delta 11 añade el cierre por `pointerdown` fuera de la tarjeta); nombre y reloj a la derecha; estado a la izquierda; aviso de umbral solo si la duración es menor de 15 minutos; sin ✓ ni texto oculto cuando es válida; clase `live-timer--expanded` para la animación.
- `base.css`: columnas de marca y acciones, pestañas dentro de la marca y adaptación móvil.
- `live.css`: panel flotante, composición apaisada, animación, ancho y adaptación a 375 px.
- `tokens.css`: `--live-timer-width` y `--live-timer-shadow`.
- Tests: `LiveTimerCard.test.jsx` (clic en toda la tarjeta, controles que no contraen, cierre al perder el foco o al pulsar fuera, umbral visible solo si es inválido, ausencia de texto/símbolo cuando es válida, clase expandida), `App.test.jsx` (pestañas dentro de la cabecera, tarjeta fuera de las acciones, la tarjeta no se contrae con un diálogo abierto), `styles.test.js` (columnas de cabecera, panel fuera del flujo, disposición apaisada, animación, ancho, móvil y controles compactos), `live-timer.spec.js` (medidas, estabilidad del layout, anclaje al documento al hacer scroll y cierre por foco o clic fuera a 900 px y 375 px).

**Orden del delta:**

1. Escribir los tests de layout y de interacción en rojo.
2. Reorganizar la cabecera y mover la tarjeta fuera del flujo.
3. Compactar la tarjeta, colocar estado a la izquierda y nombre/reloj a la derecha, ajustar el umbral y el cierre por pérdida de foco.
4. Añadir la animación y la adaptación móvil.
5. Ejecutar el test concreto, `npm test`, `npm run lint` y `npm run test:e2e`; comprobar 375 px y 900 px en Chrome.

### 10. Anclaje al documento y tarjeta abierta compacta (2026-12-06)

Ajuste visual sobre el delta anterior. La tarjeta pasa de `position: fixed` a `position: absolute` sobre el documento: sigue fuera del flujo, pero se desplaza con la página al hacer scroll en vez de acompañar al usuario. `anchorPosition.js` y `useAnchoredPosition.js` calculan las coordenadas del documento (`anchorRect.top + window.scrollY`).

Para que la tarjeta abierta no tape el filtro de fecha de Inicio ni de Estadísticas, los controles usan `--live-timer-button-height: 36px`, pierden el margen superior y el bloque de avisos vacío deja de ocupar hueco (`:empty`). A 900 px la tarjeta expandida mide ~110 px y su borde inferior (194 px) queda por encima del contenido (197 px).

### 11. Ajustes de interacción y sombra (2026-12-06)

Delta sobre el cronómetro ya implementado:

- `resume()` limpia `restoreNotice`: el aviso solo describe el estado restaurado en pausa y desaparece al continuar, sin esperar a finalizar o descartar.
- `LiveTimerCard` añade un listener de `pointerdown` en el documento mientras está expandida. Si el objetivo queda fuera de la tarjeta y no hay diálogo del cronómetro abierto (`keepExpanded`), se contrae. Cubre la restauración tras recargar, donde la tarjeta se expande sola y nunca recibe el foco, por lo que el `blur` no llega a dispararse.
- `tokens.css` define `--live-timer-shadow`, una sombra más suave que `--modal-shadow`, y `live.css` la usa en la tarjeta para no oscurecer el título del filtro inferior.
- Tests: `useLiveTimer.test.jsx` (aviso al reanudar), `LiveTimerCard.test.jsx` (clic dentro no cierra, clic fuera sí, también sin foco), `liveTimerFlow.test.jsx`, `styles.test.js` (token) y el E2E del cronómetro (clic fuera tras restaurar).

### 12. Documentación y cierre

- `README.md`: nueva funcionalidad, reglas del mínimo/máximo, redondeo, persistencia local (guardado cada segundo visible y cada minuto oculto, con el posible frenado del navegador), restauración en pausa, aviso que se retira al continuar, cierre por foco o clic fuera y alcance (sin servidor ni sincronización).
- `AGENTS.md`: nueva carpeta `frontend/src/live/`, sus tests y `live.css` en el árbol; mención operativa de que el estado vive en `localStorage` y no en la API, y de `--live-timer-shadow` y el cierre por foco o clic fuera.
- `MEMORY.md`: entrada de cierre con decisiones y aprendizajes.
- `DEUDA_TECNICA.md` es un registro histórico cerrado: no se añaden ítems nuevos salvo que aparezca deuda real; el alcance del cronómetro no la genera.

### 13. Aislamiento del reloj respecto de `App` (2026-12-17)

Ajuste de rendimiento sin cambio observable en la API, el modelo, la persistencia ni las reglas del cronómetro:

- `useLiveTimer` deja de mantener `displaySeconds` y no llama a `setState` en los ticks periódicos; solo persiste el estado (y pasa a detenido al alcanzar el máximo). Se conserva el guardado cada segundo visible y cada minuto oculto de RF-19.
- El nuevo `useLiveClock.js` mantiene el segundo mostrado dentro de `LiveTimerCard`, con temporizador de 1 s visible / 60 s oculto, escucha de `visibilitychange` y lectura directa de `getElapsedSeconds` cuando el cronómetro está en pausa o detenido. Así el tick solo vuelve a renderizar la tarjeta y no el árbol completo de `App`.
- `LiveTimerCard` recibe `getElapsedSeconds` en lugar de `displaySeconds`; `App` no cambia de comportamiento.
- Tests: `useLiveTimer.test.jsx` comprueba que dos ticks con el cronómetro en marcha no han vuelto a renderizar el componente y que se guarda cada segundo; los tests existentes de tarjeta, flujo y visibilidad se mantienen en verde. `npm test`, `npm run lint` y `npm run build` pasan.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `frontend/src/live/liveTimer.js` | Nuevo. Constantes, formato, redondeo, cálculo por timestamps y validación del estado guardado. |
| `frontend/src/live/liveTimerStorage.js` | Nuevo. Lectura, escritura y borrado de `localStorage` con almacén inyectable y errores tolerados. |
| `frontend/src/live/useLiveTimer.js` | Nuevo. Máquina de estados, intervalo de persistencia, eventos de visibilidad, diálogos y guardado; sin estado del segundo mostrado. |
| `frontend/src/live/useLiveClock.js` | Nuevo. Reloj local de la tarjeta (1 s visible / 60 s oculto) para que el tick no re-renderice `App`. |
| `frontend/src/live/LiveSessionStartForm.jsx` | Nuevo. Modal de temática + nota para iniciar el cronómetro. |
| `frontend/src/live/LiveTimerCard.jsx` | Nuevo. Tarjeta flotante apaisada, expandible con toda la superficie salvo controles, cierre al perder el foco o al pulsar fuera, reloj, estado, umbral y controles. |
| `frontend/src/sessions/SessionForm.jsx` | Extender con `initialValues`, `durationLocked` y `title`; conservar el comportamiento actual. |
| `frontend/src/App.jsx` | Integrar el hook, la cabecera en columnas con pestañas estables, la tarjeta fuera del flujo, los tres diálogos y el foco al terminar. |
| `frontend/src/styles/base.css` | Columnas de la cabecera (`app__brand`, `tabs`, `actions`) y apilado móvil. |
| `frontend/src/styles/live.css` | Nuevo. Panel flotante, tarjeta compacta, reloj digital, umbral rojo/verde, animación y adaptación móvil. |
| `frontend/src/styles/index.css` | Importar `live.css`. |
| `frontend/src/styles/tokens.css` | `--live-timer-width`, `--live-timer-shadow` y tokens de color para el estado verde, si se necesitan. |
| `frontend/test/setup.js` | Limpiar `localStorage` después de cada test para evitar contaminación entre pruebas. |
| `frontend/test/live/liveTimer.test.js` | Nuevo. Pruebas puras de formato, redondeo, máximo y validación. |
| `frontend/test/live/liveTimerStorage.test.js` | Nuevo. Lectura, escritura, borrado, JSON corrupto, estado inválido y almacén que falla. |
| `frontend/test/live/useLiveTimer.test.jsx` | Nuevo. Marcha, pausa, reanudación, máximo, restauración, visibilidad (1 s visible / 60 s oculto), diálogos y persistencia. |
| `frontend/test/live/LiveTimerCard.test.jsx` | Nuevo. Expansión con toda la tarjeta, controles que no la contraen, cierre al perder el foco o al pulsar fuera, umbral visible solo si es inválido, color sin texto cuando es válido, estados visuales, avisos y temática eliminada. |
| `frontend/test/live/LiveSessionStartForm.test.jsx` | Nuevo. Temática, nota, alta inline, validación, carga/error y cancelación. |
| `frontend/test/live/liveTimerFlow.test.jsx` | Nuevo. Flujo integrado en `App`: iniciar, cambiar de pestaña, finalizar, descartar, restaurar (incluida la recarga con el formulario final abierto) y guardar. |
| `frontend/test/sessions/SessionForm.test.jsx` | Añadir casos de formulario final con duración bloqueada y fecha/temática/nota editables. |
| `frontend/test/App.test.jsx` | Añadir el botón de inicio, la tarjeta, el flujo final, el descarte y la cabecera con pestañas estables. |
| `frontend/test/styles.test.js` | Añadir comprobaciones de reloj digital, ausencia de fuentes externas, columnas de cabecera, panel flotante, animación y adaptación móvil. |
| `e2e/tests/live-timer.spec.js` | Nuevo. Iniciar/pausar/continuar/recargar/finalizar y descartar con confirmación. |
| `e2e/fixtures.js` | Nuevo helper `startLiveTimer(page, { themeName, notes })`: pulsa «Registrar clase en vivo», elige la temática, escribe la nota si se pasa, pulsa «Empezar» y espera a la tarjeta. |
| `README.md` | Documentar funcionalidad y reglas. |
| `AGENTS.md` | Actualizar estructura y nota operativa. |
| `MEMORY.md` | Entrada de cierre. |

## Decisiones y alternativas

- **Persistencia en `localStorage`, no en servidor.** Cumple «mismo navegador y equipo» sin cambiar API, modelo ni persistencia del backend; el guardado cada segundo deja una pérdida máxima esperada de ~1 s. Alternativa descartada: guardar en el servidor para recuperar desde cualquier equipo, porque la spec lo excluye y ampliaría el alcance.
- **Cálculo por timestamps, no por contador de ticks.** Un contador que suma 1 por intervalo se atrasa con el throttling de pestañas ocultas o el suspenso del equipo. `Date.now()` y el recálculo al volver a visible mantienen el tiempo real. Alternativa descartada: acumular en cada `setInterval`, que produce deriva.
- **Reutilizar `SessionForm` para el formulario final.** Garantiza las mismas validaciones, mensajes, asociación de errores, alta inline y tratamiento del fallo del servidor sin duplicar reglas. Alternativa descartada: un formulario final propio, que tendería a divergir del manual.
- **Formulario inicial independiente.** Solo tiene temática y nota; forzar tres modos en `SessionForm` añadiría condicionales y riesgo de regresión en el formulario manual. Alternativa descartada: un único formulario con modos `manual`/`inicio`/`final`.
- **El borrador final es estado del hook y se pasa por referencia estable.** Evita que el efecto de `SessionForm` reinicie los cambios del usuario en cada render. Alternativa descartada: construir el objeto en línea en `App`.
- **Dos temporizadores con periodo según visibilidad: 1 s visible y 60 s oculto.** El de `useLiveTimer` guarda y el de `useLiveClock` actualiza la tarjeta. Con la página visible se cumple la actualización y el guardado por segundo sin re-renderizar `App`; con la página oculta se reduce la pérdida ante un apagón a como máximo el último minuto, sin escribir cada segundo en balde porque el navegador lo frena igual. Se guarda además en las transiciones y al ocultar/congelar/cerrar. Alternativa descartada: guardar cada segundo también con la página oculta, que el navegador espacia de todos modos y solo añade escrituras; alternativa descartada: 15 s ocultos, que en la práctica el frenado del navegador redondea a ~1 min. Alternativa descartada: un solo temporizador con estado del reloj en `App`, que re-renderiza todo el árbol cada segundo.
- **Tarjeta montada en `App`, fuera del flujo.** `App` es el único lugar siempre montado y visible en todas las pestañas, y el panel fuera del flujo no ocupa espacio en la cabecera ni en el contenido. Alternativa descartada: colocarla dentro de una vista, donde se desmontaría al navegar.
- **Temática resuelta desde el catálogo, no guardada como nombre.** Así el renombrado se refleja y una temática eliminada se detecta. Alternativa descartada: persistir `themeName`, que quedaría obsoleto.
- **Estilo digital con CSS y fuentes del sistema.** Cumple el aspecto de reloj digital sin dependencias ni fuentes externas. Alternativa descartada: una fuente de siete segmentos, que exigiría un recurso adicional y revisar legibilidad/accesibilidad.
- **Sin sincronización entre pestañas.** La spec asume una sola pestaña con el cronómetro; añadir `storage` events o `BroadcastChannel` sería alcance nuevo. Alternativa descartada: bloquear o sincronizar varias pestañas.
- **Callbacks estables con refs.** Evita que el efecto de navegación de `App` se reejecute en cada tick y cierre diálogos. Alternativa descartada: depender del estado en las funciones y volver a registrar el efecto constantemente.
- **Estado detenido serializado como pausa en el máximo.** Guardar `status: 'stopped'` obligaría a ampliar la validación guardada (RF-21) y a distinguir un valor que la propia interfaz puede reconstruir. Se guarda `'paused'` con `accumulatedSeconds: 86340` y la restauración lo normaliza a detenido por haber alcanzado `MAX_SECONDS`. Alternativa descartada: aceptar `'stopped'` en el almacén, que añade un estado más al contrato sin aportar información.
- **Estado y umbral anunciados con `role="status"` visible, el reloj con `aria-live="off"`.** Los textos de estado y umbral cambian solo en transiciones, así que una región viva los anuncia una vez sin convertir el cronómetro en un flujo continuo de mensajes. Alternativa descartada: una región oculta combinada, que duplica el texto visible y requiere una clase de utilidad nueva.
- **La confirmación de descarte reutiliza `ConfirmDialog` con textos propios.** No hay que duplicar foco, `Escape` ni apilado de modales, y se evita que el botón diga «Eliminar», que sugeriría que se borra una clase ya guardada. Alternativa descartada: un diálogo propio para el cronómetro.
- **Cancelar el formulario final limpia el error como el resto de diálogos.** `closeForm` y `closeDeleteDialog` ya llaman a `clearError()`; seguir el mismo patrón evita un aviso obsoleto en la pantalla principal tras abandonar un guardado fallido. Alternativa descartada: dejar que el error desaparezca al abrir otro diálogo, que lo mantendría visible mientras no se haga nada.
- **Panel flotante anclado al documento con `position: absolute`.** Sigue fuera del flujo, así que iniciar, expandir o contraer no mueve nada, y al hacer scroll se queda en su posición en la página en vez de acompañar al usuario. En escritorio ocupa el hueco del botón de inicio; en móvil se muestra abajo. Alternativa descartada: `position: fixed`, que mantiene la tarjeta siempre en el viewport y tapa contenido al desplazarse.
- **Pestañas dentro de la columna de marca.** Su posición depende solo del bloque título/subtítulo, no de la altura de las acciones; así el botón de inicio y la tarjeta no las mueven. Alternativa descartada: posicionar las pestañas con márgenes negativos o `position: absolute`, que es frágil y rompe el flujo.
- **Ancho fijo de 360 px para la tarjeta.** Queda a 14 px de los 374 px de la fila de acciones y no depende de medir el DOM. Alternativa descartada: calcular el ancho de la cabecera con JavaScript, que añade complejidad y se desincroniza al redimensionar.
- **Estado a la izquierda y nombre/reloj a la derecha.** La tarjeta queda apaisada, con la información principal (tema y tiempo) en el lado de lectura natural y el estado como etiqueta de un vistazo a la izquierda. Alternativa descartada: mantener todo en una columna, que hacía la tarjeta más alta que ancha.
- **Umbral solo cuando es inválido, sin ✓.** Ahorra una línea completa en el caso normal y el color verde basta como aviso cuando la duración es válida, tal como se decidió en la revisión. Alternativa descartada: mantener «Duración válida» o un ✓ con texto oculto, que añadía ruido y altura.
- **Cierre al salir el foco o al pulsar fuera.** La tarjeta expandida se recoge sola cuando el usuario pasa a otro elemento, sin dejar un panel grande tapando contenido. El `blur` no basta tras recargar: la tarjeta se expande sola por el aviso de restauración sin haber recibido el foco, así que un `pointerdown` fuera de la tarjeta también la contrae. Se exceptúa mientras hay un diálogo del cronómetro abierto, porque el foco pasa al modal y la tarjeta debe seguir visible detrás. Alternativa descartada: cerrar solo con clic en la tarjeta, que dejaba el panel abierto al navegar con teclado y tras restaurar.
- **Animación del contenedor completo con `@keyframes`.** Cumple el efecto de apertura en toda la tarjeta sin animar solo el reloj. El `prefers-reduced-motion` global ya la reduce. Alternativa descartada: animar solo los controles, que no cubre la petición.
- **Reservar la altura de la columna de acciones.** Mantiene la cabecera estable en móvil cuando el botón de inicio desaparece y deja un hueco que la tarjeta flotante aprovecha visualmente. Alternativa descartada: dejar que la columna encoja, que movería el contenido al iniciar el cronómetro.

## Riesgos

- **Throttling en pestañas ocultas.** El navegador puede ejecutar el intervalo con menos frecuencia (Chrome tiende a ~1 vez por minuto y puede congelar la pestaña). Mitigación: el tiempo se calcula desde `Date.now()`, se guarda al ocultar/congelar/cerrar y se intenta guardar cada minuto mientras está oculta; al volver a visible se recalcula, se guarda y se retoma el intervalo de 1 s. El máximo se comprueba también al volver.
- **Apagón con la pestaña oculta.** El guardado oculto es un objetivo de un minuto, no una garantía: el frenado del navegador o la suspensión del equipo pueden espaciarlo. Mitigación: guardado inmediato al ocultar, al congelar y al cerrar, más el intento por minuto; se reduce la pérdida de «todo el tiempo oculto» a «como máximo el último minuto» en condiciones normales, sin prometer durabilidad absoluta.
- **`localStorage` bloqueado o lleno.** Puede lanzar en modo privado, por políticas del navegador o por cuota. Mitigación: todas las operaciones capturan el error, el cronómetro sigue en memoria y se muestra un aviso de que no se conservará al recargar.
- **Efectos duplicados en `React.StrictMode`.** Los intervalos y listeners se registran y limpian en efectos con cleanup; las lecturas iniciales son idempotentes y las escrituras no dependen de que el efecto se ejecute una sola vez.
- **Cambios manuales del reloj del sistema.** `Date.now()` puede saltar hacia atrás o adelante. Mitigación: recortar el tiempo entre 0 y `MAX_SECONDS`; no se promete exactitud ante cambios de hora del sistema, que quedan fuera del alcance.
- **Foco al desaparecer la tarjeta.** El `Modal` intenta devolver el foco al botón que lo abrió, pero ese botón se desmonta al guardar o descartar. Mitigación: un efecto de `App` enfoca el botón `Registrar clase en vivo` cuando el cronómetro pasa de activo a inactivo; se cubre con test.
- **Regresión en `SessionForm`.** Añadir props puede alterar el formulario manual. Mitigación: valores por defecto idénticos al comportamiento actual y ejecución de toda la suite existente de `SessionForm`.
- **Cabecera a 375 px.** La columna nueva puede desbordar. Mitigación: `flex-wrap`, ancho completo en móvil y comprobación manual/test de estilos.
- **E2E dependiente del tiempo real.** Esperar 15 minutos haría la suite lenta y frágil. Mitigación: usar el reloj simulado de Playwright (`page.clock.install` y avance de tiempo) y comprobar la interfaz, no temporizadores internos.
- **Múltiples pestañas del navegador.** Dos pestañas pueden escribir la misma clave y ganar la última. Está fuera de alcance; se documenta la suposición de una sola pestaña activa.
- **El panel flotante tapa contenido.** Al estar fuera del flujo, puede cubrir la parte derecha de las tarjetas o el inicio del contenido. Mitigación: en escritorio se ancla al hueco bajo las acciones, empieza contraído (≤ 96 px) y los controles compactos dejan la tarjeta abierta en ~110 px, por encima del filtro de fecha; al hacer scroll se desplaza con la página y deja de tapar. El usuario puede contraerlo.
- **El panel flotante choca con los modales.** Mitigación: `z-index` de la tarjeta por debajo de `--z-modal`; el modal sigue recibiendo el foco y el panel queda detrás del fondo.
- **El cierre automático compite con los diálogos del cronómetro.** Al abrir el formulario final o la confirmación de descarte el foco sale de la tarjeta y el `pointerdown` del modal cae fuera de ella; si se contrajera, incumpliría la regla de mantenerse expandida. Mitigación: con un diálogo del cronómetro abierto (`keepExpanded`) no se aplica ni el cierre por `blur` ni el de `pointerdown`; se cubre con test de `App` y de componente.
- **Tests de layout dependientes del viewport.** Mitigación: Playwright con viewports fijos (900 px y 375 px), tolerancias de 1-2 px y comprobaciones de `scrollWidth`/`scrollHeight`.
- **Regresión de la cabecera en otras vistas.** Mover las pestañas dentro de la cabecera afecta a Inicio, Historial y Estadísticas. Mitigación: ejecutar `App.test.jsx`, la suite de navegación y los E2E existentes; comprobar que el `tablist` sigue siendo accesible y que la navegación por hash no cambia.

## Verificación contra la constitución

- **Principio 1 (dependencias justificadas).** No se añade ninguna dependencia: se usan `localStorage`, `Date.now()`, `setInterval`, `visibilitychange` y `pagehide`, disponibles en el navegador, y paquetes ya existentes (`domain-constants`, `domain-dates`).
- **Principio 2 (spec aprobada y criterios cubiertos).** La spec 011 está aprobada el 2026-12-03; el plan cubre RF-1 a RF-31, los NFR, los casos límite y los criterios de finalización. No se escribe código hasta aprobar plan y tareas.
- **Principio 3 (capas y un archivo, una responsabilidad).** Dominio puro (`liveTimer.js`), persistencia (`liveTimerStorage.js`), estado React (`useLiveTimer.js`), componentes (`LiveTimerCard`, `LiveSessionStartForm`) y orquestación (`App`). El backend no se toca. `SessionForm` sigue siendo el formulario de clases.
- **Principio 4 (calidad).** Cada cambio de comportamiento lleva test que falle sin él (rojo → verde). `npm test` y `npm run lint` son obligatorios; la mutación se comprueba en la verificación de cierre y los escenarios E2E se ejecutan con `npm run test:e2e`.
- **Principio 5 (datos y secretos).** El estado del cronómetro vive solo en `localStorage`; no se envían datos al servidor ni se guardan como clase hasta confirmar el formulario final. No hay secretos. La escritura es una operación atómica por clave y los fallos se capturan.
- **Principio 6 (idioma).** Identificadores y código en inglés; textos de interfaz, avisos, errores y documentación en español.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| RF-1 | `App` y `styles`: sin cronómetro muestra «Registrar clase en vivo» debajo de «+ Nueva clase» y en las tres pestañas; su aparición no cambia la separación subtítulo-pestañas. |
| RF-2 | `LiveSessionStartForm`: abre con Temática y Observaciones, sin Fecha ni Duración; confirma con «Empezar». |
| RF-3 | `LiveSessionStartForm`: catálogo vacío desactiva «Empezar» y permite crear; error de carga con «Reintentar». |
| RF-4 | `App`: al confirmar cierra el formulario, oculta el botón, muestra la tarjeta flotante con el nombre vigente y `00:00:00`; no llama a `POST /api/sessions`. |
| RF-5 | `App` y `LiveSessionStartForm`: cancelar no crea cronómetro ni clase; la temática creada sigue en el catálogo. |
| RF-6 | `LiveTimerCard` y E2E: empieza contraída; expande/contrae con clic en cualquier zona fuera de los controles y con teclado; los controles no la contraen; se contrae al salir el foco y al pulsar fuera —también cuando se expandió sola al restaurar sin recibir foco— y no lo hace con un diálogo abierto; el nombre cambia tras renombrar; la clase expandida activa la animación. |
| RF-7 | `useLiveTimer` y `LiveTimerCard`: el reloj avanza cada segundo con formato `HH:MM:SS`; `styles.test.js` comprueba dígitos tabulares/monoespaciados. |
| RF-8 | `useLiveTimer` y `LiveTimerCard`: «Pausar» detiene el incremento y muestra «Continuar». |
| RF-9 | `useLiveTimer` y `LiveTimerCard`: «Continuar» reanuda desde el tiempo acumulado y muestra «Pausar». |
| RF-10 | `App`: «Descartar» pausa; confirmar elimina tarjeta y no guarda; cancelar restaura el estado anterior (marcha, pausa o detenido). |
| RF-11 | `useLiveTimer`: «Finalizar» pausa y calcula `Math.round(segundos / 60)`. |
| RF-12 | `App`: con 14:29 muestra el aviso, no abre el formulario y restaura el estado; con 14:30 abre el formulario. |
| RF-13 | `App` y `SessionForm`: con 15 min o más abre el formulario con tema, fecha de inicio, duración fija y nota; la duración no es editable. |
| RF-14 | `SessionForm`: mantiene las mismas validaciones y errores de temática, fecha y nota; no hay campos de duración editables. |
| RF-15 | `App`: cancelar el formulario final descarta los cambios, conserva el tiempo y restaura el estado anterior; la temática creada permanece. |
| RF-16 | `App`: guardar crea la clase con la duración propuesta, refresca historial/estadísticas y elimina la tarjeta. |
| RF-17 | `App`: si el guardado falla, el formulario sigue abierto con el error y el cronómetro en pausa; cancelar aplica RF-15. |
| RF-18 | `useLiveTimer` y `LiveTimerCard`: al llegar a 23:59 se detiene, avisa, no permite continuar y deja «Finalizar» y «Descartar»; cancelar no reanuda. |
| RF-19 | `liveTimerStorage` y `useLiveTimer`: guarda cada segundo visible y cada minuto oculto, y en iniciar/reanudar/pausar/detener/abrir diálogos/ocultar/congelar/cerrar; si el almacén falla, avisa y sigue en memoria. |
| RF-20 | `App` y `useLiveTimer`: restaurar en marcha → pausa con aviso y tarjeta expandida; el aviso se retira al pulsar «Continuar»; restaurar en pausa → pausa sin aviso; restaurar 23:59 → detenido con aviso. |
| RF-20 (caso límite) | `App` y `useLiveTimer`: recargar con el formulario final abierto no lo reabre, descarta los cambios escritos y restaura la tarjeta en pausa (con aviso si el estado guardado era «en marcha»). |
| RF-21 | `liveTimerStorage`: estado incompleto, tipos incorrectos, fecha irreal, nota >500 o tiempo fuera de 0–86 340 se ignora y borra; <15 min y temática inexistente son válidos. |
| RF-22 | `useLiveTimer` y `liveTimerStorage`: descartar o guardar elimina la clave del almacén. |
| RF-23 | `App`: solo hay un cronómetro; mientras existe la tarjeta no se muestra «Registrar clase en vivo». |
| RF-24 | `App`: abrir «Nueva clase», «Temáticas» o una confirmación de borrado no pausa; cambiar de pestaña interna no pausa pero cierra los diálogos del cronómetro y restaura el estado anterior; cambiar de pestaña del navegador no cierra nada; solo los diálogos del cronómetro pausan. |
| RF-25 | `useLiveTimer` y `SessionForm`: inicio a las 23:50 y fin a las 00:10 propone la fecha de inicio y permite cambiarla. |
| RF-26 | `App` y `LiveTimerCard`: temática eliminada → aviso en la tarjeta; el formulario final exige elegir o crear otra. |
| RF-27 | `App`: el tiempo no aparece en historial ni estadísticas y no se llama a `POST /api/sessions` hasta guardar. |
| RF-28 | `useLiveTimer`: ocultar la pestaña y volver muestra el tiempo real; si supera 23:59 queda detenido en 23:59. |
| RF-29 | `LiveTimerCard`: 14:29 → tarjeta roja y texto «Menos de 15 min» encima del estado; 14:30 → verde, sin ese texto ni ningún símbolo adicional; el color verde es el aviso. |
| RF-30 | `App`, `LiveTimerCard`, `styles` y E2E: la tarjeta es un panel fuera del flujo, anclado al documento; iniciar, pausar, expandir o contraer no mueve la cabecera, las pestañas ni el contenido, y al hacer scroll la tarjeta se desplaza con la página. |
| RF-31 | `App`, `styles` y E2E: la separación subtítulo-pestañas es la misma con y sin el botón de inicio y con y sin la tarjeta. |
| NFR accesibilidad | `App` y `LiveTimerCard`: `aria-expanded`, nombres accesibles, reloj sin anuncio continuo (`aria-live="off"`), estado y umbral con `role="status"`, toda la tarjeta responde al clic salvo los controles, cierre al salir el foco o al pulsar fuera con excepción de diálogos abiertos, animación reducida con `prefers-reduced-motion`, foco en el primer control y retorno al botón de inicio al terminar. |
| NFR móvil y presentación | `styles.test.js`, E2E y comprobación manual: 375 px sin scroll horizontal, tarjeta abajo, disposición apaisada (estado a la izquierda, nombre/reloj a la derecha), dígitos monoespaciados/tabulares, sin fuentes externas, contraste suficiente, ancho de 360 px, controles compactos de 36 px, altura ≤ 96 px contraída y ≤ 140 px expandida (~110 px), y sin tapar el filtro de fecha a 900 px. |

## Orden de implementación

1. `liveTimer.js` con formato, redondeo, máximo y validación del estado guardado; tests puros primero (rojo → verde).
2. `liveTimerStorage.js` con lectura, escritura, borrado y tolerancia a errores; tests con almacén real e inyectado.
3. `useLiveTimer.js` con la máquina de estados, intervalo, visibilidad y persistencia; tests con temporizadores simulados y `vi.setSystemTime`.
4. `LiveSessionStartForm.jsx` con temática, nota, alta inline, validación y cancelación; tests de componente.
5. Extensión de `SessionForm.jsx` con `initialValues`, `durationLocked` y `title`; tests nuevos y suite existente en verde.
6. `LiveTimerCard.jsx` con expansión, reloj, estado, umbral y avisos; tests de componente.
7. `live.css`, tokens e importación en el manifiesto; tests de estilos y comprobación a 375 px.
8. Integración en `App.jsx`: cabecera, diálogos, foco y efecto de navegación; tests de flujo integrado.
9. Escenarios E2E con reloj simulado: iniciar/pausar/continuar/recargar/finalizar y descartar con confirmación.
10. Documentación (`README.md`, `AGENTS.md`, `MEMORY.md`) y puerta de calidad: `npm test`, `npm run lint` y `npm run test:e2e`.

## Fuera de alcance

- Varios cronómetros simultáneos o en paralelo para distintas temáticas.
- Guardar el cronómetro en el servidor, sincronizarlo entre dispositivos o recuperarlo desde otro navegador.
- Sincronizar el cronómetro entre varias pestañas del mismo navegador; se asume una sola pestaña activa.
- Notificaciones del sistema, alarmas o avisos con la pestaña cerrada.
- Editar retroactivamente la hora de inicio o los intervalos de pausa.
- Cambiar manualmente la duración en el formulario final.
- Crear la clase automáticamente sin revisar el formulario final.
- Pausar el cronómetro al cambiar de pestaña o al abrir formularios que no sean los del propio cronómetro.
- Medir clases por tipos, materias o proyectos más allá de la temática existente.
- Cambios en la API, en el modelo de datos o en la persistencia del servidor.
