# Plan 016 — Modo producción, demo pública y uso local sin entorno de desarrollo

> Spec: specs/016-despliegue-produccion-demo/spec.md
> Estado: implementado (2026-12-18)

## Contexto técnico

- Hoy `npm run dev` levanta dos procesos: Vite en `5173` y Express en `3001`; Vite hace de proxy de `/api`. El frontend pide `/api` relativo, así que en producción la interfaz y la API deben compartir origen.
- La navegación usa hash (`#/inicio`, `#/historial`, `#/estadisticas`), no rutas de servidor. El build de Vite genera assets con ruta absoluta `/assets/...`, así que abrir el `index.html` con `file://` no funciona.
- `frontend/dist` está ignorado por git. En CI no existe; los tests nuevos no pueden depender de él y la CI añadirá `npm run build` como paso independiente.
- `getServerConfig` ya lee `PORT` y `HOST` (por defecto `127.0.0.1:3001`). Render exige escuchar en `0.0.0.0` y usar el `PORT` que inyecta.
- `validateStoredData` valida los JSON antes de abrir el puerto. Hoy la semilla solo se escribe con `POST /api/seed`; la feature añade la siembra automática del demo. `seedService.apply()` ya rechaza el caso de clases existentes.
- `app.js` es un singleton y el 404 JSON actual atrapa cualquier ruta desconocida. Para probar el servido estático con un directorio temporal hace falta una fábrica de la app.
- Render free: 0,1 CPU / 512 MB, 750 h/mes, se duerme a los 15 min sin tráfico y tarda ~1 min en despertar; el sistema de archivos es efímero y no admite disco persistente en el plan free. Node por defecto 24.22.1; se puede fijar con `NODE_VERSION` o `.node-version`.
- Node local está instalado con nvm (22.22.2); en Windows hará falta una instalación nativa. La CI ya ejecuta tests, linter y E2E y está en verde; se le añade el paso de build.

## Datos existentes

- `backend/data/*.json` no está versionado y nunca se despliega: Render construye desde el repositorio y la carpeta no existe allí. Sus datos son sintéticos y efímeros.
- La funcionalidad no cambia el esquema ni migra datos. La única escritura automática al arrancar es la semilla demo, y solo con `STUDYTRACK_DEMO` activo y sin clases; `POST /api/seed` sigue siendo una acción manual.
- El lanzador local fuerza `STUDYTRACK_DEMO=false`. Aun si la variable se activara por error, `applyIfEmpty()` no toca un almacén con clases.
- Antes de implementar se hace una copia de `backend/data`. Para el uso diario se recomienda fijar `STUDYTRACK_DATA_DIR` a una carpeta estable fuera del repositorio (por ejemplo, en el perfil de Windows) y, al pasar de WSL a Windows, copiar allí los JSON existentes.
- Los tests no escriben en `backend/data`: usan repositorios simulados o directorios temporales con `STUDYTRACK_DATA_DIR`.

## Enfoque

1. **Enmendar la constitución** (principio de datos y secretos) para permitir un demo público con datos sintéticos y efímeros, manteniendo la prohibición de datos personales y secretos fuera del equipo. Aprobada el 2026-12-15 (versión 1.3.1); el límite de escritura se retiró el 2026-12-17 (versión 1.4.0).
2. **Convertir la app en fábrica**: `createApp({ frontendDistDir })` y mantener el export por defecto para los tests existentes. Así se puede inyectar un directorio temporal en los tests sin depender de `frontend/dist`.
3. **Servir la interfaz construida** desde el mismo proceso, después de las rutas de la API y antes del 404:
   - `express.static(distDir)` para `/assets` y `/`.
   - Fallback para peticiones GET/HEAD de navegación (sin extensión de archivo) que no empiecen por `/api`: entrega `index.html`; una ruta de asset inexistente responde 404.
   - Si falta `index.html`, responde `503` con un texto en español que indique ejecutar el build; la API sigue operativa.
   - El 404 JSON se mantiene para `/api` y para métodos no GET.
4. **Arranque de producción y test de humo**:
   - Script raíz `start` que ejecuta el backend con `node`. En Render se usa `HOST=0.0.0.0`; en local se mantiene `127.0.0.1`.
   - Separar la orquestación del arranque en `backend/src/startup/startServer.js`: crear la app con la configuración, validar, sembrar demo si corresponde y escuchar. `server.js` queda como punto de entrada que lo invoca con la configuración real.
   - Test de humo en `npm test` (`backend/test/startup/startServer.test.js`): arranca con un directorio estático temporal, un almacén temporal y puerto `0`, comprueba `/api/health` y `/`, y cierra el servidor. Sin navegador, sin build real y sin red externa.
   - Añadir el paso `npm run build` al job `test` de `.github/workflows/tests.yml`.
   - Comprobar una vez a mano `npm run build && npm start`; Render y el lanzador de Windows se verifican con lista manual.
5. **Semilla representativa en el tiempo**:
   - `buildSeed` acepta `today` inyectable (por defecto `todayString()`) y genera las fechas con `addDays(today, -daysAgo)`: nunca hay fechas futuras y la semilla no caduca.
   - Las entradas se reparten en pocos registros por periodo: días recientes con meta cumplida para mostrar racha, hasta 12 días, ~3 meses, ~6 meses, ~12 meses y algún registro de más de un año para «Todos los registros». Entre 15 y 20 clases en total.
   - La semilla incluye una versión de configuración `{ effectiveDate: fecha más antigua, goalMinutes: 180, quota: 2, fixedDays: [6] }` (domingo fijo + un suelto semanal) y una clase en el domingo más reciente para que «Días libres» muestre días tomados y actividad en día libre. Se valida con las reglas de `domain-settings`.
   - `buildSeed` devuelve `{ themes, sessions, settings }`; `seedService.apply` escribe también la configuración solo si no hay ninguna guardada (RF-21). Si ya existe configuración, la conserva.
   - Orden de escritura: configuración → temáticas → clases. Si falla la configuración, no se escriben clases y el siguiente arranque puede reintentar (RF-22). Si la configuración ya existe, se conserva y se sigue con temáticas y clases.
   - El orden no es transaccional entre archivos, pero evita el caso peor: clases escritas sin configuración y sin posibilidad de reintento. Un fallo posterior deja datos parciales recuperables por el reintento.
   - Los tests de `seedService` y `app.test.js` deben simular `settingsRepository` (`findAll` y `upsert`) además de sesiones y temáticas para no tocar el `settings.json` real.
   - `buildSeed` recibe `today` fijo en los tests para cubrir enero, cambio de año y año bisiesto.
6. **Modo demo**:
   - `getServerConfig` añade `demo` a partir de `STUDYTRACK_DEMO` (solo `true` o `1`); cualquier otro valor o su ausencia deja `demo: false`.
   - `seedService.applyIfEmpty()` comprueba si hay clases y, si no las hay, reutiliza `apply()`. Mantiene el `409` actual del endpoint.
   - `seedDemoData({ demo, seedService, logger })` en `backend/src/startup/` decide si siembra, registra el resultado y captura cualquier error para no impedir el arranque. Con `demo: false` no llama a `applyIfEmpty()`.
   - `applyIfEmpty()` tiene un único llamador: `seedDemoData()`. No se usa desde rutas, `POST /api/seed` (que sigue llamando a `apply()`), desarrollo ni lanzador local.
   - `startServer` ejecuta la validación, después la semilla demo y solo entonces abre el puerto. `server.js` solo invoca `startServer` con la configuración real.
   - Tests: `seedDemoData({ demo: false })` no llama a `applyIfEmpty()`; `startServer` con `demo: false` y almacén vacío no escribe nada; con `demo: true` y almacén vacío sí; con clases existentes no.
7. **Sin límite de escrituras en el demo** (decisión revisada el 2026-12-17): se retiran el middleware en memoria, el `trust proxy` y sus tests. El límite solo cubría disponibilidad, no confidencialidad ni integridad; los datos son sintéticos y efímeros, el contador se reiniciaba con la instancia y el límite por IP no era fiable detrás de Cloudflare y Render. `createApp` deja de recibir `demo`; la bandera solo controla la siembra en `startServer`. Tests: con demo activo, 61 escrituras no se limitan (nunca `429`) y la app no confía en `X-Forwarded-For`.
8. **Configuración de Render**:
   - `render.yaml` con servicio web Node, plan free, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/api/health` y variables `HOST=0.0.0.0` y `STUDYTRACK_DEMO=true`.
   - `.node-version` con `22.22.2` para fijar la versión; el `engines` actual ya la acepta.
   - No se añade disco ni base de datos. Cada reinicio, redeploy, spin-down o cambio de instancia borra `backend/data/*.json`; al arrancar de nuevo, la semilla vuelve a poblar. No es persistencia real y se documenta en README.
   - La escritura atómica ya existe en `fileStore.writeData()` (temporal + `rename`) y tiene tests; un corte de proceso no deja el JSON original a medias. Los `.tmp` huérfanos no se leen al arrancar.
9. **Lanzador local en Windows**:
   - `scripts/local/start.ps1` usa `27431` como puerto preferido y `27432–27435` como reserva. Lee `%LOCALAPPDATA%\StudyTrack\state.json` (o los ficheros equivalentes) con `pid`, `port` y `startedAt`; si el puerto guardado responde como StudyTrack, abre el navegador (RF-13). Si está ocupado por otro servicio o no responde, prueba la lista; si encuentra StudyTrack, actualiza el estado y abre; si encuentra uno libre, arranca con ese `PORT` y lo guarda; si todos están ocupados, muestra el conflicto (RF-17).
   - Antes de arrancar valida Node (versión mínima 22.12) y `frontend\dist\index.html`, y comprueba la salud (`200` con `{ status: 'ok', app: 'StudyTrack' }`). Arranca `node backend\src\server.js` oculto con log y PID en `%LOCALAPPDATA%\StudyTrack`, espera a la salud y abre `http://127.0.0.1:<puerto>`. Fuerza `HOST=127.0.0.1`, `STUDYTRACK_DEMO=false`, el puerto elegido y `STUDYTRACK_DATA_DIR` (por defecto una carpeta estable fuera del repositorio, para que los datos sobrevivan a cambios de rama y a `git pull`).
   - `stop.ps1` no mata por PID a ciegas: comprueba que el PID existe, que es `node.exe`, que su línea de comandos contiene `backend\src\server.js`, que coincide con `startedAt` y que el puerto guardado le pertenece; además valida la respuesta de StudyTrack. Si algo no coincide, no detiene el proceso, avisa y limpia el estado caducado (RF-23).
   - `start.ps1` escribe siempre `%LOCALAPPDATA%\StudyTrack\studytrack.log` con versión de Node, puerto elegido, errores, salida del servidor y resultado de la salud. Los `.vbs` no ocultan un fallo: si el arranque termina mal, muestran un aviso visible además del log (RF-24).
   - `scripts/local/studytrack.vbs` es el envoltorio sin ventana del acceso directo único (retira `stop.vbs` el 2026-12-18). Un README local explica requisitos, instalación, atajos, logs, datos, puertos, estado, desinstalación y problemas.
   - No se reconstruye automáticamente: se documenta `npm ci` y `npm run build` una vez (o tras cambiar código).
10. **Documentación**: README (demo, modo producción, Render, limitaciones, uso local, semilla, datos, almacenamiento efímero y escritura atómica), AGENTS (comandos, estructura, variable demo), MEMORY al cierre.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `docs/constitution.md` | Enmienda aprobada del principio de datos y secretos; versiones 1.3.1 y 1.4.0 (retira el límite de escritura). |
| `backend/src/app.js` | Fábrica `createApp` con `frontendDistDir`; export por defecto. |
| `backend/src/static/frontendAssets.js` | Servido estático, fallback a `index.html` y respuesta 503 si falta el build. |
| `backend/src/serverConfig.js` | Bandera `demo` desde `STUDYTRACK_DEMO`. |
| `backend/src/startup/seedDemoData.js` | Siembra automática condicionada, con log y captura de errores; único llamador de `applyIfEmpty()`. |
| `backend/src/startup/startServer.js` | Orquestación testeable del arranque: validar, sembrar demo y escuchar. |
| `backend/src/seed/seed.js` | Entradas relativas ampliadas por periodos, configuración inicial con días libres y `today` inyectable. |
| `backend/src/seed/seed.service.js` | `applyIfEmpty()` que reutiliza `apply()`; orden configuración → temáticas → clases; no sobrescribe configuración. |
| `backend/src/server.js` | Punto de entrada que invoca `startServer` con la configuración real. |
| `backend/test/app.static.test.js` | Tests del servido estático y del fallback. |
| `backend/test/app.test.js` | Comprueba que la app no confía en `X-Forwarded-For` y simula `settingsRepository` en `POST /api/seed`. |
| `backend/test/startup/seedDemoData.test.js` | Tests de la siembra demo y de que `demo: false` no la ejecuta. |
| `backend/test/startup/startServer.test.js` | Test de humo del arranque de producción y de la puerta de la semilla demo. |
| `backend/test/serverConfig.test.js` | Tests de la bandera demo. |
| `backend/test/seed/seed.test.js` | Tests de la semilla relativa, cobertura de periodos, días libres y fechas límite. |
| `backend/test/seed/seed.service.test.js` | Mocks de `settingsRepository`, orden de escritura y test de fallo/reintento y configuración existente. |
| `backend/test/app.test.js` | El test de `POST /api/seed` simula `settingsRepository` para no escribir el archivo real. |
| `package.json` | Script raíz `start`. |
| `.github/workflows/tests.yml` | Paso `npm run build` en el job `test`. |
| `render.yaml` | Blueprint del servicio web. |
| `.node-version` | Versión de Node para Render y nvm. |
| `scripts/local/start.ps1` | Arranque local con puerto preferido y reserva, salud (solo en puertos ocupados), estado con PID/puerto/hora, log y navegador. |
| `scripts/local/stop.ps1` | Parada segura: verifica proceso, comando, hora y puerto antes de detener; limpia el estado. |
| `scripts/local/studytrack.vbs` | Envoltorio oculto del acceso directo único; alterna inicio y parada mediante `toggle.ps1`. |
| `scripts/local/toggle.ps1` | Decide entre `start.ps1` y `stop.ps1` según el estado guardado y la salud; bloquea ejecuciones solapadas con un mutex, confirma la detención con No por defecto y muestra el indicador de progreso desde el primer momento. |
| `scripts/local/statusUi.ps1` | Ventana de progreso con barra animada, aviso breve y diálogo de confirmación con Windows Forms y respaldo de `WScript.Shell`. |
| `scripts/local/install.ps1` | Comprueba Node/npm, instala con `npm ci --include=dev`, ejecuta `npm run build` y retira las dependencias de desarrollo con `npm prune --omit=dev` con indicador de fase, registra la salida y avisa del resultado. |
| `scripts/local/install.vbs` | Envoltorio oculto del acceso directo de instalación; propaga el fallo y avisa. |
| `scripts/local/uninstall.ps1` | Desinstalación definitiva e idempotente: confirma con No por defecto, detiene StudyTrack con las comprobaciones de seguridad si está en marcha, elimina `node_modules`, `frontend\dist` y `%LOCALAPPDATA%\StudyTrack\`, y avisa de fallos sin dar éxito. |
| `scripts/local/uninstall.vbs` | Envoltorio oculto del acceso directo de desinstalación; ejecuta `uninstall.ps1`, propaga el fallo y avisa del resultado. |
| `scripts/local/README.md` | Requisitos, uso, puertos, estado, logs, datos, instalación de producción y desinstalación del lanzador local. |
| `README.md` | Demo, modo producción, Render, datos efímeros, escritura atómica y uso local. |
| `AGENTS.md` | Comandos, estructura y variable de demo. |
| `MEMORY.md` | Estado y decisiones al cierre. |

## Decisiones y alternativas

- **Fábrica de la app.** Permite inyectar un `frontend/dist` temporal en los tests y no obliga a construir en CI. Alternativa descartada: montar el estático solo en `server.js`, que dejaría el servido sin tests de integración.
- **Fallback a `index.html`.** Con rutas hash no es imprescindible, pero evita depender de que nunca se pida otra ruta y deja la app preparada para un router futuro. Alternativa descartada: servir solo `/` y devolver 404 en el resto.
- **503 si falta el build.** Mantiene la API operativa y da un mensaje accionable. Alternativa descartada: abortar el arranque, que impediría usar la API o diagnosticar el fallo.
- **Semilla en el servicio.** `applyIfEmpty()` mantiene el acceso a datos en la capa de servicio y reutiliza la lógica existente. Solo lo llama `seedDemoData()`; `POST /api/seed` sigue usando `apply()` manual. Alternativa descartada: comprobar el repositorio desde `server.js` o desde una ruta.
- **Orden configuración → temáticas → clases.** Evita el caso de clases sin configuración inicial cuando falla una escritura, porque el siguiente arranque puede reintentar la siembra. Alternativa descartada: escribir primero las clases, que dejaría el demo sin días libres y sin reintento automático.
- **Semilla relativa en vez de fechas fijas.** Con `today` inyectable, la semilla sigue cubriendo los periodos con el paso del tiempo y no depende del día del despliegue. Alternativa descartada: fechas fijas, que quedan fuera de los periodos y envejecen.
- **Pocos registros por periodo.** Se colocan unos pocos offsets representativos (días, 2 semanas, 3, 6, 12 meses y más de un año) en lugar de cientos de clases. Alternativa descartada: generar una clase diaria durante año y medio, que infla el almacén y los tests sin aportar más.
- **Configuración inicial con días libres.** `quota: 2` y `fixedDays: [6]` (domingo) más una clase en el domingo reciente hacen visible «Días libres»; solo se escribe si no hay configuración guardada. Alternativa descartada: dejar la configuración por defecto (`quota: 0`), que oculta la sección.
- **Test de humo del arranque.** Cubre el cableado de `startServer` (validar → sembrar → escuchar) sin build real ni proceso hijo. Alternativa descartada: lanzar `npm start` en cada test, que exige construir, reservar puerto y matar el proceso, con más tiempo y fragilidad.
- **Build en CI.** Añadir `npm run build` al job existente detecta fallos de compilación de producción sin depender de Render. Alternativa descartada: confiar solo en la comprobación manual antes de desplegar.
- **Manual para Render y Windows.** La plataforma externa y el acceso directo de Windows tienen credenciales, red, arranque en frío y UX que no conviene automatizar en este proyecto. Alternativa descartada: runner de Windows y llamadas a Render desde la CI, con más dependencias y fragilidad que valor.
- **Capturar el fallo de la semilla.** Un fallo de escritura no debe tumbar el demo; se registra y la app queda vacía. Alternativa descartada: abortar el arranque.
- **Sin límite de escrituras.** Se retiraron el limitador en memoria y el `trust proxy` porque no protegían confidencialidad ni integridad (datos sintéticos y sin secretos), el almacén es efímero y el contador se reiniciaba con la instancia, y el límite por IP no era fiable detrás de dos proxies (Cloudflare y Render). Alternativas descartadas: mantener el límite con `trust proxy` ajustado, que añadía fragilidad y tests sin cubrir un riesgo real; y un presupuesto global de escrituras, que sí acota el recurso pero puede bloquear a visitantes legítimos por culpa de uno solo.
- **Render Blueprint versionado.** Hace reproducible el despliegue y deja la configuración en el repo. Alternativa descartada: configurar solo desde el panel, que no queda documentado.
- **Lanzador PowerShell + VBS.** Es nativo en Windows, no añade dependencias y permite ejecución oculta con PID. Alternativa descartada: un lanzador Node multiplataforma, que sigue necesitando un envoltorio para el acceso directo y añade más código que probar.
- **Estado con PID, puerto y hora de inicio.** Permite reconocer el servidor y evita matar un PID reciclado por otro proceso. `stop.ps1` verifica proceso, línea de comandos, hora y puerto antes de detener. Alternativa descartada: guardar solo el PID y confiar en que Windows no lo reutilice.
- **Desinstalación destructiva con confirmación.** El script de desinstalación elimina las dependencias, el build y la carpeta local de estado, registros y datos, advirtiendo antes que los datos se pierden y usando «No» por defecto; es la única vía documentada para borrar todo. Alternativa descartada: limpiar solo archivos temporales y dejar datos y logs, que no cumple una desinstalación definitiva.
- **Log y aviso visible.** El `.vbs` no debe ocultar errores; `start.ps1` registra el motivo y el envoltorio muestra un aviso si el arranque falla. Alternativa descartada: ejecución silenciosa sin rastro, que hace imposible diagnosticar Node, build o puerto.
- **Puerto preferido con reserva.** `27431` queda fuera de los puertos de desarrollo habituales y del rango efímero típico del sistema; `27432–27435` evitan rendirse ante un choque puntual. Se guarda el puerto en el estado para que RF-13 encuentre el servidor en el siguiente arranque. Alternativa descartada: un único puerto fijo (se rinde ante cualquier choque) y un puerto aleatorio (cambia el origen y pierde el `localStorage` en cada arranque).
- **Sin disco persistente.** El plan free no lo permite y el demo no lo necesita; cada reinicio, redeploy o spin-down borra los JSON y la semilla repuebla. La escritura atómica ya evita archivos a medias. Alternativa descartada: Postgres, que caduca a los 30 días y obliga a reescribir la persistencia.

## Riesgos

- **Escrituras públicas y abuso.** Se acepta el riesgo: los datos son sintéticos, el almacén es efímero y la instancia se reinicia sola al dormir o redesplegar; se revisan logs tras el despliegue. Si el abuso crece, se pasa a solo lectura en una iteración posterior.
- **Conflicto con la constitución.** Resuelto con las enmiendas 1.3.1 y 1.4.0; cualquier cambio futuro del demo debe respetar sus condiciones.
- **Escritura accidental en los tests.** La semilla ahora toca la configuración; todos los tests que la ejecutan deben simular `settingsRepository`. Se revisa `git status backend/data` tras ejecutar la suite.
- **Semilla con fechas límite.** Enero, cambio de año y año bisiesto se prueban con `today` fijo; las fechas se generan con la misma utilidad local que usa la app (sin UTC para el día).
- **Esquema de `render.yaml`.** Se valida en el primer despliegue; si el panel rechaza algún campo, se corrige y se documenta la configuración equivalente.
- **Ruta del build.** Se resuelve desde el módulo, no desde el `cwd`; los tests usan un directorio temporal y el despliegue se comprueba a mano.
- **Cobertura del build real.** El test de humo usa un directorio estático temporal; `npm run build` en CI y la comprobación manual `build && start` cubren el build real de Vite.
- **Semilla al arrancar.** Cambia la regla actual; se limita a `STUDYTRACK_DEMO` y se actualiza README/AGENTS. Los tests cubren los tres casos (activa, inactiva, con datos) y que `demo: false` no llama a `applyIfEmpty()`.
- **Fallo parcial de la semilla.** El orden configuración → temáticas → clases evita dejar clases sin configuración; el reintento conserva lo ya escrito y completa lo que falte.
- **PID reciclado.** Windows puede reutilizar un PID; el lanzador comprueba proceso, línea de comandos, hora de inicio y puerto antes de detener, y no mata si no coincide.
- **Fallo silencioso del `.vbs`.** El log y el aviso visible cubren Node ausente, build ausente, puerto ocupado y errores de arranque.
- **Lanzador no cubierto por CI.** Es específico de Windows y se verifica con una lista manual; la lógica se mantiene pequeña y con mensajes claros.
- **Puerto ocupado, estado caducado o Node ausente.** El lanzador comprueba salud, prueba la lista de reserva, descarta un estado que ya no responde y muestra el log si el arranque falla.
- **Cambio de puerto y `localStorage`.** Si se usa un puerto de reserva, el origen cambia y el cronómetro/periodo guardados en el navegador no aparecen en ese origen; los datos del backend se conservan. Se documenta como limitación del caso excepcional.
- **Arranque en frío.** Se documenta el minuto aproximado de espera; no se intenta mantener despierto el servicio.
- **Rutas con espacios.** PowerShell y VBS citan las rutas; se prueba con una carpeta que contenga espacios.

## Ajuste del 2026-12-17

- `studytrack.vbs` delega en `toggle.ps1`: comprueba el puerto guardado con `/api/health`; si responde como StudyTrack pide confirmación (Sí/No, No por defecto) y llama a `stop.ps1` solo si se confirma; si no, llama a `start.ps1`. `stop.vbs` usaba `toggle.ps1 -StopOnly` para compartir la confirmación y el indicador sin arrancar nunca la aplicación (retirado el 2026-12-18).
- `toggle.ps1` usa un mutex de Windows para impedir operaciones solapadas: un segundo lanzamiento muestra un aviso de espera y termina sin tocar procesos ni estado. La confirmación y los avisos usan Windows Forms con respaldo de `WScript.Shell`.
- Durante el inicio y la parada, `toggle.ps1` muestra una ventana pequeña con barra de progreso de Windows Forms («Iniciando StudyTrack…» / «Deteniendo StudyTrack…») y sigue bombeando mensajes mientras espera al proceso hijo; la ventana se cierra siempre en `finally` y, si no se puede mostrar, la operación continúa y queda registrada.
- Se conservan los reintentos de salud (`toggle.ps1` y `stop.ps1` con 3 intentos de 3 s) y el resto de medidas de RF-27 y RF-28.
- `install.vbs`/`install.ps1` automatizan `npm ci` y `npm run build`, validan la versión de Node, registran la salida en `%LOCALAPPDATA%\StudyTrack\install.log` y avisan del resultado.
- Robustez en equipos saturados: `start.ps1` espera hasta 40 s con salud de 2,5 s; `stop.ps1` reintenta la salud 3 veces con 3 s por intento, tolera 5 s en `startedAt` y espera 15 s a la liberación del puerto. Los `TcpListener` y respuestas HTTP siguen liberándose en `finally`.
- Rotación de logs al iniciar a `.prev.log` y `--max-old-space-size=192` para Node.
- El cronómetro conserva el guardado de RF-19, pero el segundo mostrado vive en `useLiveClock` dentro de `LiveTimerCard`; `useLiveTimer` ya no actualiza estado en cada tick y `App` no se re-renderiza cada segundo.
- Ajuste posterior de indicadores (2026-12-17): `statusUi.ps1` concentra la ventana de progreso y los diálogos. `toggle.ps1` crea el indicador antes de comprobar el estado, lo actualiza a «Iniciando…»/«Deteniendo…» y lo mantiene al menos 2 s al iniciar (1,5 s al detener). Un segundo lanzamiento usa un aviso breve que se cierra solo (2,5 s) en lugar de un diálogo modal que pueda tapar el indicador. `install.ps1` muestra «Instalando StudyTrack…» y cambia la fase entre `npm ci` y `npm run build` mientras bombea mensajes; los procesos npm se lanzan con `cmd.exe` y la salida se redirige a archivos para conservar el log. `start.ps1` solo consulta `/api/health` en puertos ocupados, lo que reduce el arranque de ~20 s a ~1 s; el indicador mínimo de 2 s evita que pase desapercibido.

## Delta del 2026-12-18 — Instalación local de producción

- **Enfoque.** En `install.ps1`, tras validar Node y npm, ejecutar `npm ci --include=dev` (fase «Instalando dependencias»), `npm run build` (fase «Construyendo la interfaz») y `npm prune --omit=dev` (fase «Retirando dependencias de desarrollo»). Cualquier código de salida distinto de 0 se registra y hace fallar la instalación. Al finalizar, comprobar que `frontend\dist\index.html` existe y dejar el log con el resultado; no tocar los datos locales.
- **Archivos.** `scripts/local/install.ps1` (tres fases y mensajes), `scripts/local/README.md`, `README.md`, `AGENTS.md` y `MEMORY.md` (flujo de instalación y nota de caché). Sin cambios en `start.ps1`, `stop.ps1`, `toggle.ps1` ni en el backend.
- **Decisiones.**
  - **Podar en vez de distribuir `dist`.** El mantenedor elige el flujo más simple desde el zip (una sola acción de instalación) y acepta descargar las dev durante la instalación; la opción de empaquetar `frontend/dist` y usar solo `npm ci --omit=dev` queda fuera de alcance.
  - **`npm ci --include=dev` explícito.** Garantiza Vite y las demás herramientas de build aunque el entorno tenga `NODE_ENV=production` u otra omisión de dev; después la poda las retira del proyecto.
  - **`npm prune --omit=dev` y no reinstalar.** Conserva el build ya hecho, es más rápido que borrar `node_modules` y `npm ci --omit=dev`, y se probó con el backend arrancando y respondiendo 200.
  - **La caché de npm no se limpia desde el instalador.** Vive fuera del proyecto, es regenerable y puede afectar a otros proyectos; se documenta el comando manual opcional.
- **Riesgos.** El pico de espacio durante la instalación sigue existiendo y la caché de npm puede crecer con cada versión (documentado; `npm cache clean --force` es opcional). Si la poda falla, la instalación falla y no se informa de éxito. Si en Windows se quieren ejecutar tests, lint o E2E harán falta las dependencias de desarrollo (`npm ci`).
- **Verificación.** Lista manual en Windows con `install.vbs`: `install.log` con las tres fases, `node_modules\vite` y `node_modules\@playwright\test` ausentes, `node_modules\express` presente, `frontend\dist\index.html` presente, arranque local con salud 200 y interfaz servida, y repetición de la instalación sobre una copia ya instalada. `npm test` y `npm run lint` en verde.

## Delta del 2026-12-18 — Desinstalación local y retirada de `stop.vbs`

- **Enfoque.** Añadir `uninstall.vbs` y `uninstall.ps1` en `scripts/local/`, y retirar `stop.vbs` junto con la opción `-StopOnly` de `toggle.ps1`. La desinstalación se ejecuta desde el propio proyecto, no necesita Node ni npm y elimina de forma idempotente:
  - `node_modules\` y `frontend\dist\` de la raíz del proyecto;
  - `%LOCALAPPDATA%\StudyTrack\` completo (`state.json`, logs, salidas del servidor, `data\` con las sesiones, temáticas y configuración, y los logs temporales de npm).
  No elimina el código fuente, la carpeta que contiene el proyecto, los accesos directos que el mantenedor haya creado ni las cachés compartidas (`%LOCALAPPDATA%\npm-cache`, `ms-playwright`); el aviso final indica que el acceso directo y la carpeta del proyecto se borran a mano.
- **Flujo y seguridad.**
  - Al ejecutar `uninstall.vbs`, `uninstall.ps1` lee `state.json` y consulta `/api/health` en el puerto guardado para saber si StudyTrack está en marcha. Muestra una confirmación propia (`Confirm-Uninstall` en `statusUi.ps1`, ventana propietaria `TopMost`, botones Sí/No con **No** por defecto) que indica las tres rutas y que los datos locales se perderán sin posibilidad de recuperarlos. Si se cancela, no detiene ni elimina nada y lo registra.
  - Si la aplicación está en marcha y se confirma, ejecuta `stop.ps1` (misma verificación de proceso, línea de comandos, hora, puerto y salud) con el indicador de progreso y, si la parada falla, se detiene y no elimina ningún archivo. Si no está en marcha, continúa directamente.
  - Mientras elimina muestra el indicador «Desinstalando StudyTrack…». Cada ruta se comprueba antes de borrarse (si ya no existe, se ignora para permitir ejecutar la desinstalación dos veces) y se comprueba después que ya no existe. Si alguna eliminación falla o la ruta permanece, registra el motivo en `uninstall.log` si `%LOCALAPPDATA%\StudyTrack\` sigue existiendo, muestra un aviso con las rutas que permanecen y termina con error.
  - Si todo se elimina, no queda registro local (se borra con la carpeta) y el diálogo final indica que la desinstalación terminó y que hay que borrar a mano el acceso directo y la carpeta del proyecto. `uninstall.vbs` propaga el fallo con un aviso visible, igual que `install.vbs`.
- **`stop.vbs` y `-StopOnly`.** `studytrack.vbs` ya alterna inicio y parada y pide confirmación antes de detener; mantener un segundo acceso directo solo para detener era redundante. Se elimina `scripts/local/stop.vbs`, se retira `param([switch]$StopOnly)` y sus ramas de `toggle.ps1`, y se actualizan las referencias de `README.md`, `AGENTS.md`, `scripts/local/README.md`, spec, plan y `MEMORY.md`. Las tareas y notas históricas que mencionan `stop.vbs` se conservan como registro o se anotan como retiradas.
- **Archivos.** Nuevos: `scripts/local/uninstall.ps1`, `scripts/local/uninstall.vbs`. Modificados: `scripts/local/toggle.ps1`, `scripts/local/statusUi.ps1` (diálogo de confirmación de desinstalación), `scripts/local/README.md`, `README.md`, `AGENTS.md`, `MEMORY.md`, spec, plan y tareas. Eliminado: `scripts/local/stop.vbs`.
- **Decisiones.**
  - **Borrar datos locales incluidos.** Forma parte de una desinstalación definitiva solicitada por el mantenedor; la confirmación lo advierte de forma explícita y usa «No» por defecto. Alternativa descartada: conservar `data\` por defecto, que dejaría residuos y contradiría «eliminar todos los archivos residuales».
  - **No borrar la carpeta del proyecto ni los accesos directos.** El script vive dentro del proyecto y Windows no permite eliminar de forma fiable la carpeta en uso; el lanzador tampoco crea accesos directos, así que no hay una ubicación conocida que borrar. Se indica al mantenedor qué queda por borrar a mano.
  - **No tocar las cachés compartidas.** `%LOCALAPPDATA%\npm-cache` y `ms-playwright` las usan otros proyectos y herramientas; no son residuos exclusivos de StudyTrack. Se documenta el comando manual opcional.
  - **Confirmación y parada segura.** La desinstalación reutiliza las comprobaciones de `stop.ps1` y el diálogo `TopMost` de `statusUi.ps1` para no matar un PID ajeno ni quedar detrás del navegador. Alternativa descartada: borrar directamente sin comprobar si el servidor sigue escribiendo.
  - **Retirar `-StopOnly`.** Sin `stop.vbs` no tiene llamadores; se elimina para que `toggle.ps1` tenga un solo flujo (alternar) y no quede código muerto. Alternativa descartada: conservar la opción por si se usaba desde fuera, sin documentación ni necesidad real.
- **Riesgos.** La desinstalación es destructiva por diseño; la confirmación con «No» por defecto y la cancelación sin efectos mitigan el error. Un archivo bloqueado (por ejemplo, un proceso externo abriendo `node_modules` o `data`) impide completar y se informa. `uninstall.ps1` no requiere Node, así que funciona aunque se haya desinstalado Node o falle la instalación. No se ejecuta en CI (es específico de Windows) y se verifica con la lista manual.
- **Verificación.** Lista manual en Windows con `uninstall.vbs`: cancelar la confirmación con la app en marcha y parada (no se toca nada), confirmar con la app en marcha (se detiene con verificación y luego se borra), confirmar con la app parada y con Node ausente, comprobar que desaparecen `node_modules`, `frontend\dist` y `%LOCALAPPDATA%\StudyTrack\` (incluidos `data\` y logs), que el código fuente y las cachés de npm/Playwright siguen, repetir `uninstall.vbs` sin error (idempotente), y simular un archivo bloqueado para ver el aviso de fallo y la ruta que permanece. Comprobar que `stop.vbs` ya no existe y que `studytrack.vbs` inicia y detiene con confirmación. `npm test` y `npm run lint` en verde.

## Delta del 2026-12-18 — Logo, favicon y accesos directos

- **Enfoque.** Añadir `frontend/public/favicon.svg` y `frontend/public/favicon.ico` (mismo logotipo: cuaderno índigo sobre fondo `#EEF2FF` y reloj con aro verde, colores de `tokens.css`) y enlazarlos en `frontend/index.html`. `install.ps1` crea o actualiza al terminar con `WScript.Shell.CreateShortcut` los accesos directos `StudyTrack.lnk` (Escritorio → `studytrack.vbs`), `Instalar StudyTrack.lnk` y `Desinstalar StudyTrack.lnk` (raíz del proyecto → `install.vbs` y `uninstall.vbs`), con `TargetPath` en `wscript.exe`, argumento entrecomillado e `IconLocation` al `.ico`. Los `.lnk` se añaden a `.gitignore`.
- **Decisiones.**
  - **Accesos directos y no `.vbs`.** Windows no permite icono por archivo en un `.vbs`; se aplica al `.lnk`. Alternativa descartada: cambiar la asociación global de `.vbs`, que afectaría a todos los scripts del equipo.
  - **Ubicación pedida por el mantenedor.** Un solo `StudyTrack` en el Escritorio para uso diario; `Instalar StudyTrack` y `Desinstalar StudyTrack` en la raíz que se extrae del zip.
  - **Fallo explícito.** Si no se puede crear un acceso directo, se registra y la instalación termina con error; alternativa descartada: éxito silencioso que deje al mantenedor sin acceso directo.
- **Archivos.** Nuevos: `frontend/public/favicon.svg`, `frontend/public/favicon.ico`, `frontend/test/favicon.test.js`. Modificados: `frontend/index.html`, `scripts/local/install.ps1`, `scripts/local/install.vbs`, `.gitignore`, `scripts/local/README.md`, `README.md`, `AGENTS.md`, `MEMORY.md`, spec, plan y tareas.
- **Verificación.** `frontend/test/favicon.test.js` (enlaces, SVG, ICO multimesura); `npm run build` y comprobación de `/favicon.svg` y `/favicon.ico` servidos en producción; función `Set-StudyTrackShortcuts` extraída del `install.ps1` real ejecutada con Windows PowerShell 5.1 sobre una copia temporal con espacios en la ruta (tres `.lnk` con destino, argumentos, icono y descripción correctos, sobrescritura de uno existente y segunda ejecución idempotente), más `npm test` y `npm run lint`.

## Verificación contra la constitución

- Principio 1: no se añaden dependencias; se reutilizan Express, Node y PowerShell del sistema.
- Principio 2: la spec 016 define el comportamiento y sus criterios; no se implementa hasta su aprobación y la de la enmienda.
- Principio 3: el estático y la siembra viven en módulos separados; `startServer` solo orquesta y las rutas no acceden a datos.
- Principio 4: cada RF nuevo lleva test rojo → verde; al cierre se hace mutación por reversión de las reglas nuevas.
- Principio 5: se enmienda para permitir el demo público con datos sintéticos y efímeros; no se versionan datos ni secretos y no hay datos personales.
- Principio 6: mensajes y documentación en español; identificadores y código en inglés.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| NFR-8, NFR-9 | Los tests de semilla y de inicio usan un almacén temporal; `git ls-files backend/data` sigue vacío; el modo local no escribe en el demo; el número de clases de la semilla está entre 15 y 20. |
| NFR-10, NFR-11 | El test de humo usa estático y almacén temporales y puerto 0; la CI ejecuta `npm run build`. |
| NFR-13 | La documentación y la prueba manual de Render cubren reinicio, redeploy y spin-down; `fileStore.writeData` sigue usando temporal + `rename`. |
| RF-19 | Con `today` fijo en varios días del año, la semilla tiene fechas pasadas o iguales a hoy y cubre todos los periodos (día, semana, 2 semanas, mes, 3/6/12 meses, año natural y todos). |
| RF-20 | La semilla incluye una versión de configuración válida con cupo y día fijo, y al menos una clase en un domingo (día libre fijo). |
| RF-21 | Si ya hay configuración guardada, la semilla no la sobrescribe; si no hay, la escribe una vez. |
| RF-22 | Si falla la escritura de la configuración, no se escriben clases y el siguiente arranque puede reintentar; si ya existe configuración, se conserva. |
| RF-1, RF-2, RF-3, RF-5 | `GET /` y `GET /index.html` devuelven la interfaz; una ruta desconocida no API devuelve la interfaz; un asset inexistente responde 404. |
| RF-4 | `/api/desconocida` sigue devolviendo 404 JSON. |
| RF-6 | Sin `index.html`, `/` responde 503 con mensaje y `/api/health` sigue en 200. |
| RF-1, RF-18 (arranque) | `startServer` valida, siembra demo si corresponde, escucha en un puerto libre y responde `/api/health` y `/`; el servidor se cierra al terminar el test. |
| RF-7 | Demo activo y sin clases: se escribe la semilla antes de escuchar. |
| RF-8 | Demo activo con clases: no se escribe nada. |
| RF-9 | Demo inactivo: no se escribe nada y `applyIfEmpty()` no se llama; `POST /api/seed` manual sigue disponible. |
| RF-10 | La semilla lanza error: se registra y el arranque continúa. |
| RF-12 a RF-17 y RF-23 a RF-24 | Lista manual en Windows: arrancar, reabrir, detener, datos locales, Node ausente o antiguo, puerto preferido libre, puerto preferido ocupado por otro servicio, StudyTrack ya en un puerto de reserva, estado caducado, PID reutilizado por otro proceso, todos los puertos ocupados, fallo visible en log y ruta con espacios. |
| RF-25 a RF-28 | Lista manual en Windows: ejecutar `studytrack.vbs` dos veces (inicia, confirma y detiene), cancelar la confirmación, `install.vbs` con y sin build previo (con indicador de fase visible), arranque con logs anteriores (`.prev.log`), límite de heap activo y parada con el equipo cargado. |
| RF-29 y RF-30 | Lista manual en Windows: indicador visible desde el inicio al iniciar, detener e instalar (mantenido al menos 2 s al iniciar y cerrándose al terminar o fallar), y doble clic durante el arranque o la parada que solo muestra un aviso breve sin lanzar un segundo servidor ni modificar `state.json`. |
| RF-26, RF-31 y RF-32 | Lista manual en Windows: `install.vbs` con el proceso completo (tres fases en el indicador y en `install.log`), `node_modules` sin `vite` ni `@playwright/test`, `express` presente, `frontend\dist\index.html` presente, arranque con salud 200 e interfaz, repetición de la instalación y fallo simulado de la poda con aviso y sin éxito. |
| RF-33 a RF-37 | Lista manual en Windows: `uninstall.vbs` cancelado (con app en marcha y parada, no toca nada), confirmado con app en marcha (detiene con verificación y borra), confirmado con app parada y sin Node, rutas eliminadas (`node_modules`, `frontend\dist` y `%LOCALAPPDATA%\StudyTrack\` con `data\` y logs), código fuente y cachés compartidas intactas, repetición idempotente, archivo bloqueado que muestra aviso y ruta que permanece, y `stop.vbs` ausente. |
| Demo en Render | Lista manual: despliegue desde `main`, `/api/health`, URL poblada, escritura permitida, reinicio/redeploy/spin-down que borra los JSON y semilla que repuebla. |
| RF-18 | `npm run dev`, `npm test`, `npm run lint`, `npm run build` y `npm run test:e2e` siguen en verde. |

## Orden de implementación

1. Enmienda de la constitución (hecha) y aprobación de la spec.
2. Fábrica de la app y servido estático con tests.
3. Script de arranque de producción, test de humo, `npm run build` en CI y comprobación manual `build` + `start`.
4. Semilla relativa, cobertura de periodos y días libres con tests.
5. Bandera demo, `applyIfEmpty` y siembra automática con tests.
6. Retirada del límite de escrituras del demo (2026-12-17): código, tests, spec y documentación.
7. `render.yaml` y `.node-version`; despliegue manual en Render.
8. Lanzador local de Windows con puerto preferido y reserva, y su README.
9. Documentación general y verificación manual completa.
10. Cierre: mutación, `MEMORY.md`, estados de spec y tareas.

## Fuera de alcance

Lo indicado en la spec: autenticación y solo lectura, persistencia real en el demo, aviso o botón de demo, dominio propio, PWA, Electron/Tauri/Docker, cambios de UI o de negocio y cambios en la CI más allá del paso de build. No se introduce alcance nuevo durante la implementación.
