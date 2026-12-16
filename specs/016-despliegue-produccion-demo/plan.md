# Plan 016 — Modo producción, demo pública y uso local sin entorno de desarrollo

> Spec: specs/016-despliegue-produccion-demo/spec.md
> Estado: aprobado (2026-12-15)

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

1. **Enmendar la constitución** (principio de datos y secretos) para permitir un demo público con datos sintéticos, efímeros y con límite de escritura, manteniendo la prohibición de datos personales y secretos fuera del equipo. Aprobada el 2026-12-15 (versión 1.3.1).
2. **Convertir la app en fábrica**: `createApp({ frontendDistDir, demo })` y mantener el export por defecto para los tests existentes. Así se puede inyectar un directorio temporal en los tests sin depender de `frontend/dist`. `trust proxy` se configura dentro de la fábrica solo con `demo` activo (ver punto 7).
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
7. **Límite de escrituras del demo**: middleware en memoria, sin dependencias, que cuenta altas, ediciones y borrados por IP real en una ventana de 5 minutos (60 máximo). Responde `429` con `Retry-After` y un mensaje en español. Solo se monta con `demo` activo.
   - `trust proxy` se fija a `1` solo dentro de la rama demo (`createApp({ demo: true })`); en desarrollo y en local queda desactivado. No se usa `true`, que confiaría en todos los saltos.
   - El limitador usa `req.ip`; no lee `X-Forwarded-For` directamente. Así, sin `trust proxy`, una cabecera falsa no cambia la IP.
   - Tests: `trust proxy` es `false` sin demo y `1` con demo; sin demo, dos `X-Forwarded-For` distintos comparten contador; con demo, se distinguen; el limitador no cuenta lecturas.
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
   - `scripts/local/studytrack.vbs` y `stop.vbs`: envoltorios sin ventana para el acceso directo. Un README local explica requisitos, instalación, atajos, logs, datos, puertos, estado y problemas.
   - No se reconstruye automáticamente: se documenta `npm ci` y `npm run build` una vez (o tras cambiar código).
10. **Documentación**: README (demo, modo producción, Render, limitaciones, uso local, semilla, datos, almacenamiento efímero y escritura atómica), AGENTS (comandos, estructura, variable demo), MEMORY al cierre.

## Archivos afectados

| Archivo | Cambio |
|---|---|
| `docs/constitution.md` | Enmienda aprobada del principio de datos y secretos; versión 1.3.1. |
| `backend/src/app.js` | Fábrica `createApp` con `frontendDistDir` y `demo`; `trust proxy` solo en demo; export por defecto. |
| `backend/src/static/frontendAssets.js` | Servido estático, fallback a `index.html` y respuesta 503 si falta el build. |
| `backend/src/demo/demoRateLimit.js` | Middleware en memoria del límite de escrituras del demo; usa `req.ip`. |
| `backend/src/serverConfig.js` | Bandera `demo` desde `STUDYTRACK_DEMO`. |
| `backend/src/startup/seedDemoData.js` | Siembra automática condicionada, con log y captura de errores; único llamador de `applyIfEmpty()`. |
| `backend/src/startup/startServer.js` | Orquestación testeable del arranque: validar, sembrar demo y escuchar. |
| `backend/src/seed/seed.js` | Entradas relativas ampliadas por periodos, configuración inicial con días libres y `today` inyectable. |
| `backend/src/seed/seed.service.js` | `applyIfEmpty()` que reutiliza `apply()`; orden configuración → temáticas → clases; no sobrescribe configuración. |
| `backend/src/server.js` | Punto de entrada que invoca `startServer` con la configuración real. |
| `backend/test/app.static.test.js` | Tests del servido estático y del fallback. |
| `backend/test/demo/demoRateLimit.test.js` | Tests del límite de escrituras y de `X-Forwarded-For` según `trust proxy`. |
| `backend/test/demo/demoTrustProxy.test.js` | Tests de que `trust proxy` solo se activa en demo con valor `1`. |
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
| `scripts/local/start.ps1` | Arranque local con puerto preferido y reserva, salud, estado con PID/puerto/hora, log y navegador. |
| `scripts/local/stop.ps1` | Parada segura: verifica proceso, comando, hora y puerto antes de detener; limpia el estado. |
| `scripts/local/studytrack.vbs` | Envoltorio oculto para el acceso directo de inicio; propaga el fallo y avisa. |
| `scripts/local/stop.vbs` | Envoltorio oculto para el acceso directo de parada; propaga el fallo y avisa. |
| `scripts/local/README.md` | Requisitos, uso, puertos, estado, logs y datos del lanzador local. |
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
- **Límite en memoria.** No añade dependencias ni infraestructura y es suficiente para un demo efímero. Alternativa descartada: Redis o un limitador externo, desproporcionado para el plan free.
- **`trust proxy` acotado.** Solo se activa con demo y valor `1`, que corresponde al proxy de Render; en local y desarrollo no se confía en `X-Forwarded-For`. Alternativa descartada: `trust proxy: true` global, que acepta saltos no verificados y permite falsificar la IP.
- **Render Blueprint versionado.** Hace reproducible el despliegue y deja la configuración en el repo. Alternativa descartada: configurar solo desde el panel, que no queda documentado.
- **Lanzador PowerShell + VBS.** Es nativo en Windows, no añade dependencias y permite ejecución oculta con PID. Alternativa descartada: un lanzador Node multiplataforma, que sigue necesitando un envoltorio para el acceso directo y añade más código que probar.
- **Estado con PID, puerto y hora de inicio.** Permite reconocer el servidor y evita matar un PID reciclado por otro proceso. `stop.ps1` verifica proceso, línea de comandos, hora y puerto antes de detener. Alternativa descartada: guardar solo el PID y confiar en que Windows no lo reutilice.
- **Log y aviso visible.** El `.vbs` no debe ocultar errores; `start.ps1` registra el motivo y el envoltorio muestra un aviso si el arranque falla. Alternativa descartada: ejecución silenciosa sin rastro, que hace imposible diagnosticar Node, build o puerto.
- **Puerto preferido con reserva.** `27431` queda fuera de los puertos de desarrollo habituales y del rango efímero típico del sistema; `27432–27435` evitan rendirse ante un choque puntual. Se guarda el puerto en el estado para que RF-13 encuentre el servidor en el siguiente arranque. Alternativa descartada: un único puerto fijo (se rinde ante cualquier choque) y un puerto aleatorio (cambia el origen y pierde el `localStorage` en cada arranque).
- **Sin disco persistente.** El plan free no lo permite y el demo no lo necesita; cada reinicio, redeploy o spin-down borra los JSON y la semilla repuebla. La escritura atómica ya evita archivos a medias. Alternativa descartada: Postgres, que caduca a los 30 días y obliga a reescribir la persistencia.

## Riesgos

- **Escrituras públicas y abuso.** Se mitiga con el límite por IP, datos sintéticos, almacenamiento efímero y reinicio al dormir o redesplegar; se revisan logs tras el despliegue. Si el abuso crece, se pasa a solo lectura en una iteración posterior.
- **Conflicto con la constitución.** Resuelto con la enmienda 1.3.1; cualquier cambio futuro del demo debe respetar sus condiciones.
- **Escritura accidental en los tests.** La semilla ahora toca la configuración; todos los tests que la ejecutan deben simular `settingsRepository`. Se revisa `git status backend/data` tras ejecutar la suite.
- **Semilla con fechas límite.** Enero, cambio de año y año bisiesto se prueban con `today` fijo; las fechas se generan con la misma utilidad local que usa la app (sin UTC para el día).
- **Esquema de `render.yaml`.** Se valida en el primer despliegue; si el panel rechaza algún campo, se corrige y se documenta la configuración equivalente.
- **Ruta del build.** Se resuelve desde el módulo, no desde el `cwd`; los tests usan un directorio temporal y el despliegue se comprueba a mano.
- **Cobertura del build real.** El test de humo usa un directorio estático temporal; `npm run build` en CI y la comprobación manual `build && start` cubren el build real de Vite.
- **Semilla al arrancar.** Cambia la regla actual; se limita a `STUDYTRACK_DEMO` y se actualiza README/AGENTS. Los tests cubren los tres casos (activa, inactiva, con datos) y que `demo: false` no llama a `applyIfEmpty()`.
- **Fallo parcial de la semilla.** El orden configuración → temáticas → clases evita dejar clases sin configuración; el reintento conserva lo ya escrito y completa lo que falte.
- **IP falsificada.** Sin `trust proxy`, `X-Forwarded-For` no se tiene en cuenta; con demo y valor `1` solo se confía en el proxy inmediato. Se prueba con cabeceras falsas.
- **PID reciclado.** Windows puede reutilizar un PID; el lanzador comprueba proceso, línea de comandos, hora de inicio y puerto antes de detener, y no mata si no coincide.
- **Fallo silencioso del `.vbs`.** El log y el aviso visible cubren Node ausente, build ausente, puerto ocupado y errores de arranque.
- **Lanzador no cubierto por CI.** Es específico de Windows y se verifica con una lista manual; la lógica se mantiene pequeña y con mensajes claros.
- **Puerto ocupado, estado caducado o Node ausente.** El lanzador comprueba salud, prueba la lista de reserva, descarta un estado que ya no responde y muestra el log si el arranque falla.
- **Cambio de puerto y `localStorage`.** Si se usa un puerto de reserva, el origen cambia y el cronómetro/periodo guardados en el navegador no aparecen en ese origen; los datos del backend se conservan. Se documenta como limitación del caso excepcional.
- **Arranque en frío.** Se documenta el minuto aproximado de espera; no se intenta mantener despierto el servicio.
- **Memoria del limitador.** Se purgan las entradas caducadas al superar un tamaño razonable; el test cubre la reutilización de la ventana.
- **Rutas con espacios.** PowerShell y VBS citan las rutas; se prueba con una carpeta que contenga espacios.

## Verificación contra la constitución

- Principio 1: no se añaden dependencias; se reutilizan Express, Node y PowerShell del sistema.
- Principio 2: la spec 016 define el comportamiento y sus criterios; no se implementa hasta su aprobación y la de la enmienda.
- Principio 3: el estático, el limitador y la siembra viven en módulos separados; `startServer` solo orquesta y las rutas no acceden a datos.
- Principio 4: cada RF nuevo lleva test rojo → verde; al cierre se hace mutación por reversión de las reglas nuevas.
- Principio 5: se enmienda para permitir el demo público con datos sintéticos, efímeros y limitados; no se versionan datos ni secretos y no hay datos personales.
- Principio 6: mensajes y documentación en español; identificadores y código en inglés.

## Plan de pruebas (RF → test)

| RF | Caso |
|---|---|
| NFR-8, NFR-9 | Los tests de semilla y de inicio usan un almacén temporal; `git ls-files backend/data` sigue vacío; el modo local no escribe en el demo; el número de clases de la semilla está entre 15 y 20. |
| NFR-10, NFR-11 | El test de humo usa estático y almacén temporales y puerto 0; la CI ejecuta `npm run build`. |
| NFR-12 | Sin demo, `trust proxy` es `false` y `X-Forwarded-For` no altera la IP; con demo es `1` y el limitador distingue la IP real. |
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
| RF-11 | 60 escrituras permitidas; la 61 en la ventana responde 429 y no escribe; al caducar la ventana vuelve a permitir. |
| RF-12 a RF-17 y RF-23 a RF-24 | Lista manual en Windows: arrancar, reabrir, detener, datos locales, Node ausente o antiguo, puerto preferido libre, puerto preferido ocupado por otro servicio, StudyTrack ya en un puerto de reserva, estado caducado, PID reutilizado por otro proceso, todos los puertos ocupados, fallo visible en log y ruta con espacios. |
| Demo en Render | Lista manual: despliegue desde `main`, `/api/health`, URL poblada, escritura permitida, reinicio/redeploy/spin-down que borra los JSON y semilla que repuebla. |
| RF-18 | `npm run dev`, `npm test`, `npm run lint`, `npm run build` y `npm run test:e2e` siguen en verde. |

## Orden de implementación

1. Enmienda de la constitución (hecha) y aprobación de la spec.
2. Fábrica de la app y servido estático con tests.
3. Script de arranque de producción, test de humo, `npm run build` en CI y comprobación manual `build` + `start`.
4. Semilla relativa, cobertura de periodos y días libres con tests.
5. Bandera demo, `applyIfEmpty` y siembra automática con tests.
6. Límite de escrituras del demo con tests.
7. `render.yaml` y `.node-version`; despliegue manual en Render.
8. Lanzador local de Windows con puerto preferido y reserva, y su README.
9. Documentación general y verificación manual completa.
10. Cierre: mutación, `MEMORY.md`, estados de spec y tareas.

## Fuera de alcance

Lo indicado en la spec: autenticación y solo lectura, persistencia real en el demo, aviso o botón de demo, dominio propio, PWA, Electron/Tauri/Docker, cambios de UI o de negocio y cambios en la CI más allá del paso de build. No se introduce alcance nuevo durante la implementación.
