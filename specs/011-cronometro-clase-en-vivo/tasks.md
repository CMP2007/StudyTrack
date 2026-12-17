# Tasks 011 — Cronómetro para clases en vivo

> Spec: `specs/011-cronometro-clase-en-vivo/spec.md` · Plan: `specs/011-cronometro-clase-en-vivo/plan.md`
> Estado: completada (2026-12-05, revisada 2026-12-06)

Cada tarea es un cambio pequeño y verificable. El campo «Test» indica qué prueba debe existir
antes de dar la tarea por hecha; si el test no falla sin el cambio (rojo), la tarea no está
terminada. La mutación por reversión se comprueba en la verificación detallada o de cierre.

## T1 — Dominio del cronómetro y persistencia local

- [x] Crear `frontend/src/live/liveTimer.js` con `MAX_SECONDS`, `formatTimer`, `proposedMinutes`,
      `isBelowMinimum`, `elapsedSeconds` y `validateStoredTimer`. La validación acepta solo
      `'running'` y `'paused'` y normaliza a `'stopped'` cuando `accumulatedSeconds` es
      `MAX_SECONDS`; devuelve `null` si el estado no encaja.
- [x] Crear `frontend/src/live/liveTimerStorage.js` con la clave `studytrack.live-timer.v1`,
      almacén inyectable y `readStoredTimer` / `saveTimer` / `clearStoredTimer`. JSON corrupto o
      estado inválido se borra y devuelve `{ timer: null, error: '' }`; un almacén que lanza
      devuelve `STORAGE_UNAVAILABLE` sin romper el hook.
- [x] Limpiar `localStorage` en `frontend/test/setup.js` después de cada test para que el estado
      guardado del cronómetro no contamine la prueba siguiente.
- [x] Escribir primero los tests de `frontend/test/live/liveTimer.test.js` y
      `frontend/test/live/liveTimerStorage.test.js`: formato, redondeo 14:29/14:30, máximo,
      estado inválido, JSON corrupto, nota de 500, fecha irreal y almacén que falla.
- Test: RF-7, RF-11, RF-12, RF-18, RF-20, RF-21 y RF-22.
- Hecho cuando: `npm run test --workspace frontend` deja en verde los dos archivos nuevos y sus
  casos fallan si se retira la normalización o la validación.

## T2 — Hook: máquina de estados y temporizador

- [x] Crear `frontend/src/live/useLiveTimer.js` con el estado `timer`, `displaySeconds`,
      `dialog`, `draft` y los avisos; `currentSeconds` calcula con `Date.now()` y recorta a
      `MAX_SECONDS`.
- [x] Implementar `start`, `pause`, `resume`, `requestFinalize`, `requestDiscard`,
      `cancelDialog`, `confirmDiscard` y `completeFinalize` con `useCallback` y refs estables.
      `start` fija `startedOn = todayString()`; `finalizar` redondea con `proposedMinutes` y solo
      abre el formulario con 15 minutos o más.
- [x] Implementar el temporizador único: 1000 ms con la página visible (actualiza y guarda) y
      60000 ms con la página oculta (solo guarda); el periodo se decide consultando
      `document.visibilityState` al programar. Al alcanzar el máximo pasa a detenido, guarda como
      pausa con 86340 y deja de contar.
- [x] Añadir `frontend/test/live/useLiveTimer.test.jsx` con temporizadores simulados y
      `vi.setSystemTime`: marcha, pausa, reanudación, 14:29/14:30, descarte, estado anterior,
      máximo y periodo de 1 s visible / 60 s oculto.
- Test: RF-7 a RF-12, RF-18, RF-19 (cadencia 1 s/60 s), RF-22 y RF-28.
- Hecho cuando: el hook actualiza el tiempo con temporizadores simulados, no deriva al avanzar el
  reloj del sistema y la suite del archivo nuevo está en verde.

## T3 — Hook: restauración, visibilidad y avisos

- [x] Leer el estado guardado al montar: `'running'` se muestra en pausa con el aviso de
      restauración y tarjeta expandida; `'paused'` sin aviso; `MAX_SECONDS` detenido con aviso de
      máximo. Un estado inválido no deja tarjeta.
- [x] Guardar al ocultar, al congelar (si el navegador emite `freeze`) y al cerrar con
      `pagehide`; al volver a visible, recalcular, guardar y recuperar el intervalo de 1 s.
- [x] Activar `storageWarning` una sola vez si el almacén falla, sin detener el cronómetro; el
      borrador final se guarda en el hook con referencia estable.
- [x] Cubrir en `useLiveTimer.test.jsx` la restauración en marcha/pausa/máximo, el guardado a
      60 s en oculto y el fallo de almacenamiento.
- Test: RF-19, RF-20, RF-21 y RF-24.
- Hecho cuando: la recarga restaura siempre sin contar, el guardado oculto avanza cada minuto y los
  casos de fallo de almacén no lanzan errores hacia la interfaz.

## T4 — Formulario inicial

- [x] Crear `frontend/src/live/LiveSessionStartForm.jsx` con título «Registrar clase en vivo»,
      temática mediante `ThemeSelect`, nota opcional limitada a `NOTES_MAX` y botón «Empezar».
      Sin campos de fecha ni duración.
- [x] Reutilizar la carga, el error con «Reintentar», el alta inline y `CreatedThemesNotice` del
      formulario manual; desactivar «Empezar» sin catálogo y exigir una temática al enviar.
- [x] Añadir `frontend/test/live/LiveSessionStartForm.test.jsx`: apertura, validación, alta
      inline, carga/error, envío con la nota recortada y cancelación sin cronómetro.
- Test: RF-2, RF-3 y RF-5.
- Hecho cuando: el formulario solo entrega `{ themeId, notes }`, no crea ninguna clase y cancela
  conservando las temáticas creadas.

## T5 — Extender `SessionForm` para el formulario final

- [x] Añadir a `frontend/src/sessions/SessionForm.jsx` las props opcionales `initialValues`
      (solo con `session === null`), `durationLocked` y `title`, sin cambiar el comportamiento
      actual del formulario manual.
- [x] Con `durationLocked`, mostrar la duración como texto de solo lectura y conservar
      `hours`/`minutes` derivados con `splitDuration` para enviar el mismo contrato a la API.
- [x] Añadir casos en `frontend/test/sessions/SessionForm.test.jsx`: precarga del borrador,
      duración no editable, fecha/temática/nota editables y validaciones compartidas.
- Test: RF-13, RF-14 y RF-25.
- Hecho cuando: el formulario final envía `{ themeId, date, hours, minutes, notes }` y toda la
  suite existente de `SessionForm` sigue en verde.

## T6 — Tarjeta del cronómetro

- [x] Crear `frontend/src/live/LiveTimerCard.jsx`: tarjeta contraída con nombre vigente del
      catálogo, reloj `HH:MM:SS` con `role="timer"` y `aria-live="off"`, estado y umbral con
      `role="status"`, expansión con `aria-expanded`/`aria-controls` y controles hermanos del
      botón de expansión.
- [x] Mostrar «Pausar»/«Continuar», «Descartar» y «Finalizar» según el estado; con detenido no
      ofrecer «Continuar». Los avisos de restauración, máximo, mínimo y almacenamiento se leen
      aunque la tarjeta esté contraída.
- [x] Resolver «Temática eliminada» y el reintento de catálogo; añadir
      `frontend/test/live/LiveTimerCard.test.jsx` con expansión, estados, umbral rojo/verde,
      avisos y temática eliminada.
- Test: RF-6, RF-7, RF-18, RF-26, RF-29 y NFR de accesibilidad.
- Hecho cuando: la tarjeta se expande con teclado, no anuncia el reloj cada segundo y anuncia los
  cambios de estado/umbral con texto. El delta visual T13 sustituye el ✓ por el color verde como
  aviso suficiente cuando la duración es válida.

## T7 — Estilos del cronómetro

- [x] Crear `frontend/src/styles/live.css` con la columna de la cabecera, la tarjeta, los estados
      rojo/verde, el reloj monoespaciado/tabular de aspecto digital, el foco visible y la
      adaptación a 375 px. Importarla en `frontend/src/styles/index.css` antes de `utilities.css`.
- [x] Añadir a `frontend/src/styles/tokens.css` solo los tokens nuevos necesarios para el verde
      suave; ningún color literal fuera de `:root`.
- [x] Ampliar `frontend/test/styles.test.js` con las comprobaciones estáticas: dígitos
      tabulares/monoespaciados, ausencia de `@font-face` o fuentes externas, uso de tokens y
      límite de 200 líneas. La adaptación a 375 px y 900 px se comprueba manualmente.
- Test: NFR de presentación y móvil.
- Hecho cuando: `styles.test.js` está en verde y la comprobación manual a 375 px y 900 px no
  muestra scroll horizontal ni pierde legibilidad.

## T8 — Integración en `App`

- [x] Llamar a `useLiveTimer` en `frontend/src/App.jsx` y colocar «Registrar clase en vivo» o la
      tarjeta debajo de «+ Nueva clase», visibles en las tres pestañas.
- [x] Renderizar el formulario inicial, el formulario final con `SessionForm` (`title="Finalizar
      clase"`, `initialValues={draft}`, `durationLocked`) y la confirmación de descarte con los
      textos acordados y el botón «Descartar».
- [x] Conectar guardado y descarte: `createSession` solo al confirmar el formulario final;
      cancelar limpia el error y restaura el estado anterior; el efecto de pestaña interna cierra
      los diálogos del cronómetro y el foco vuelve a «Registrar clase en vivo» al terminar.
- [x] Añadir los casos en `frontend/test/App.test.jsx` y `frontend/test/live/liveTimerFlow.test.jsx`
      para el flujo completo, la recarga con el formulario final abierto (no se reabre, se
      descarta el borrador y la tarjeta vuelve en pausa) y comprobar que no se llama a
      `POST /api/sessions` hasta guardar.
- Test: RF-1, RF-4, RF-5, RF-10, RF-15, RF-16, RF-17, RF-23, RF-24 y RF-27.
- Hecho cuando: iniciar, cambiar de pestaña, finalizar, descartar y guardar funcionan desde `App`
  sin afectar a los diálogos existentes.

## T9 — Escenarios de extremo a extremo

- [x] Añadir `startLiveTimer(page, { themeName, notes })` a `e2e/fixtures.js`: pulsar «Registrar
      clase en vivo», elegir la temática, escribir la nota si se pasa, pulsar «Empezar» y esperar
      a la tarjeta.
- [x] Crear `e2e/tests/live-timer.spec.js` con el reloj simulado de Playwright: iniciar, pausar,
      continuar, recargar, finalizar y guardar; y otro escenario de descarte con confirmación.
      Comprobar el aviso rojo con texto y el verde por color al cruzar los 15 minutos.
- Test: criterios de finalización de la spec (iniciar, pausar, continuar, recargar, finalizar y
  descartar).
- Hecho cuando: `npm run test:e2e` ejecuta los escenarios en verde sin esperar minutos reales y sin
  tocar `backend/data`.

## T10 — Documentación y cierre

- [x] Actualizar `README.md` con la funcionalidad, el mínimo/máximo, el redondeo, la persistencia
      local (1 s visible / 1 min oculto y el posible frenado del navegador) y el alcance sin
      servidor ni sincronización.
- [x] Actualizar `AGENTS.md` con `frontend/src/live/`, sus tests y `live.css`, y anotar que el
      estado vive en `localStorage` y no en la API. Añadir la entrada de cierre en `MEMORY.md`.
- [x] Ejecutar `npm test`, `npm run lint` y `npm run test:e2e`; aplicar la validación de cierre y
      comprobar la matriz RF → test.
- Test: matriz RF → test completa y puerta de calidad.
- Hecho cuando: los tres comandos están en verde, la documentación refleja el comportamiento real y
  no queda deuda nueva abierta.

## T11 — Cabecera estable y pestañas ancladas

- [x] Reorganizar `App.jsx` para que `<Tabs>` viva dentro de `<header>` en una columna de marca (`app__brand`); mantener `Registrar clase en vivo` debajo de `+ Nueva clase`.
- [x] Añadir a `base.css` las columnas de marca y acciones y el apilado móvil; a `live.css`, la altura reservada de `.app__actions-main`.
- [x] Escribir primero los tests de `App.test.jsx` y `styles.test.js`: el `tablist` está dentro del banner, la separación subtítulo-pestañas es la misma con y sin el botón de inicio y con y sin la tarjeta; el test falla si las pestañas vuelven al flujo antiguo.
- Test: RF-31 y RF-1.
- Hecho cuando: a 900 px la posición de las pestañas no cambia al añadir el botón de inicio ni al iniciar el cronómetro; la suite de navegación sigue en verde.

## T12 — Tarjeta flotante, compacta y animada

- [x] Sacar `LiveTimerCard` de `.app__actions-main` y renderizarla como panel flotante; en escritorio anclada al hueco del botón de inicio y en móvil abajo a lo ancho, con `z-index` por debajo de los modales.
- [x] Compactar la tarjeta con la rejilla apaisada de `live.css`: ancho `--live-timer-width`, estado a la izquierda, nombre y reloj a la derecha, aviso de umbral solo si es inválido, sin texto ni símbolo cuando es válida, altura ≤ 96 px contraída y ≤ 140 px expandida.
- [x] Añadir la animación de apertura/cierre del contenedor y el espacio inferior de `.app--live-timer` en móvil.
- [x] Escribir primero los tests de `styles.test.js` y `LiveTimerCard.test.jsx` (clases, estructura apaisada y umbral) y el E2E de medidas/estabilidad; el test falla si la tarjeta vuelve al flujo, deja de ser apaisada o supera las alturas.
- Test: RF-4, RF-30, RF-29 y NFR de presentación/móvil.
- Hecho cuando: iniciar, expandir y contraer no mueven cabecera, pestañas ni contenido; a 375 px no hay scroll horizontal y la tarjeta se muestra abajo.

## T13 — Interacción de toda la tarjeta

- [x] Añadir el manejador de clic en la sección de la tarjeta que expande/contrae salvo en botones, enlaces y controles; conservar el botón de expansión para teclado y `aria-expanded`/`aria-controls`.
- [x] Añadir el cierre al salir el foco (`onBlur` con `relatedTarget` fuera de la tarjeta), desactivado mientras hay un diálogo del cronómetro abierto.
- [x] Colocar el nombre y el reloj a la derecha, el estado a la izquierda y los botones en una fila al pie al expandir; colocar «Menos de 15 min» encima del estado y a la izquierda. Cuando la duración es válida no se muestra texto ni símbolo: solo el color verde.
- [x] Escribir primero los casos de `LiveTimerCard.test.jsx`: clic en estado/umbral/zona vacía expande, clic en control no, el foco fuera contrae, el foco fuera con diálogo abierto no contrae, texto solo cuando la duración es inválida y ausencia de texto/símbolo cuando es válida.
- Test: RF-6, RF-29 y NFR de accesibilidad.
- Hecho cuando: toda la tarjeta responde al clic salvo los controles, el teclado sigue funcionando, la tarjeta se recoge al salir el foco o al pulsar fuera y el umbral no ocupa espacio ni añade símbolos cuando la duración es válida.

## T14 — E2E, documentación y cierre

- [x] Ampliar `e2e/tests/live-timer.spec.js` con la estabilidad de cabecera/pestañas, el cierre al perder el foco o al pulsar fuera y las medidas de la tarjeta a 900 px y 375 px; comprobar `scrollWidth` sin desbordamiento.
- [x] Actualizar `README.md` (panel flotante, tarjeta apaisada y compacta, umbral solo si es inválido y color como aviso válido, cierre al perder el foco o al pulsar fuera) y `MEMORY.md` (decisión y medidas). `AGENTS.md` solo si cambia la estructura operativa; `DEUDA_TECNICA.md` no cambia.
- [x] Ejecutar el test concreto, `npm test`, `npm run lint` y `npm run test:e2e`; comprobar 375 px y 900 px en Chrome.
- Test: criterios de finalización del delta.
- Hecho cuando: los tres comandos están en verde, las medidas se cumplen y no queda deuda nueva.

## T15 — Ubicación del panel en el hueco de la cabecera

- [x] Alinear el borde derecho del panel con el borde izquierdo del bloque de acciones y subir su parte superior a la altura de la cabecera cuando la ventana tenga 1072 px o más; mantener el anclaje superior derecho en pantallas estrechas y el inferior en móvil.
- [x] Fijar el ancho de `.app__actions` con `--app-actions-width` para que la alineación sea estable, y usar el mismo token en el `right` del panel.
- [x] Escribir primero las comprobaciones de `styles.test.js` y el E2E a 1280 px: borde derecho del panel contra borde izquierdo de acciones, panel dentro de la cabecera expandido y sin invadir las pestañas.
- Test: RF-30 y NFR de presentación.
- Hecho cuando: a 1280 px el panel ocupa el hueco entre pestañas y acciones y cabe expandido en la cabecera; a 900 px y 375 px no hay regresiones.
- Nota: el anclaje a `--app-actions-width` a 1280 px queda sustituido por el anclaje al hueco del botón de inicio y al documento (T16).

## T16 — Anclaje al documento y tarjeta abierta compacta (2026-12-06)

- [x] Cambiar `.live-timer` de `position: fixed` a `position: absolute` sobre el documento, manteniendo las coordenadas de `anchorPosition.js`/`useAnchoredPosition.js`: la tarjeta sigue fuera del flujo, pero se desplaza con la página al hacer scroll.
- [x] Compactar los controles con `--live-timer-button-height: 36px`, quitar el margen superior y ocultar el bloque de avisos vacío, para que la tarjeta abierta no tape el filtro de fecha a 900 px.
- [x] Actualizar el E2E de scroll (la tarjeta se desplaza con la página) y las guardas de `styles.test.js`.
- Test: RF-30 y NFR de presentación.
- Hecho cuando: `npm test`, `npm run lint` y `npm run test:e2e` en verde; la tarjeta abierta termina por encima del contenido a 900 px.

## T17 — Reloj fuera de `App` (2026-12-17)

- [x] Quitar `displaySeconds` de `useLiveTimer`: los ticks periódicos solo persisten y comprueban el máximo, sin `setState`. Mantener el guardado cada segundo visible / minuto oculto.
- [x] Crear `useLiveClock.js` y usarlo en `LiveTimerCard` con `getElapsedSeconds`; el estado del reloj ya no vive en `App`.
- [x] Añadir el test de que dos ticks con el cronómetro en marcha no re-renderizan al consumidor de `useLiveTimer` y actualizar los tests de tarjeta; los tests de flujo y visibilidad siguen en verde.
- Test: RF-7, RF-19 y NFR de rendimiento.
- Hecho cuando: `npm test`, `npm run lint` y `npm run build` pasan; el cronómetro sigue mostrando y guardando cada segundo visible y cada minuto oculto, y `App` no se re-renderiza por el tick.

## Orden y dependencias

T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10. Delta visual: T11 → T12 → T13 → T14 → T15. Ajuste de anclaje: T16. Ajuste de rendimiento: T17.

T1 es la base pura de todo: T2 y T3 no pueden empezar sin el dominio y la persistencia. T2 y T3
comparten `useLiveTimer.js`: T3 añade restauración y visibilidad sobre la máquina de T2. T4, T5 y
T6 son componentes independientes que dependen de T1–T3 para sus contratos. T7 necesita las clases
de T6. T8 integra T4, T5 y T6 y es requisito de T9. T10 cierra cuando la suite completa es estable.
En el delta visual, T11 fija la cabecera antes de sacar la tarjeta del flujo; T12 la compacta y la
anima; T13 ajusta la interacción y los textos; T14 cierra con E2E, documentación y puerta de calidad.
T16 sustituye el anclaje fijo por el anclaje al documento y compacta los controles para no tapar el
filtro de fecha. T17 saca el reloj de `useLiveTimer`/`App` y mantiene el guardado de RF-19.
