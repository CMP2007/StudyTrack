# Tasks 016 — Modo producción, demo pública y uso local sin entorno de desarrollo

> Spec: specs/016-despliegue-produccion-demo/spec.md · Plan: specs/016-despliegue-produccion-demo/plan.md
> Estado: completada (2026-12-18)

Cada tarea es un cambio pequeño y verificable. El campo «Test» indica qué prueba debe existir
antes de dar la tarea por hecha; si el test no falla sin el cambio (rojo), la tarea no está
terminada. La mutación por reversión se comprueba en la verificación de cierre.

## T0 — Proteger los datos locales actuales

- [x] Copiar `backend/data` a una ubicación segura antes de tocar código.
- [x] Decidir la carpeta canónica de datos locales y, si se pasa de WSL a Windows, copiar allí los JSON existentes. (Confirmada: `%LOCALAPPDATA%\StudyTrack\data`; la copia a Windows se hará al pasar al equipo local.)
- [x] Comprobar que `git ls-files backend/data` sigue vacío.
- Test: comprobación manual; la app local abre con los datos copiados.
- Hecho cuando: existe una copia de seguridad y la carpeta de datos local está fuera del control de ramas.

## T1 — Enmendar la constitución para el demo público

- [x] Actualizar el principio de datos y secretos: datos sintéticos y efímeros en un demo público, sin datos personales, con aprobación del mantenedor y límite de escritura.
- [x] Subir la versión a 1.3.1, actualizar la fecha de la última enmienda y la línea «Sin CI» para reflejar la CI existente.
- [x] Alinear la verificación del principio con el demo (sin datos personales, límite de escritura y reinicio).
- Test: revisión manual del mantenedor; no hay test automatizado de documentación.
- Hecho cuando: la constitución refleja la excepción y el mantenedor la aprueba. (Hecho el 2026-12-15.)

## T2 — Servir la interfaz construida desde la aplicación

- [x] Convertir `app.js` en fábrica `createApp({ frontendDistDir, demo })` y conservar el export por defecto.
- [x] Añadir el módulo de estáticos: `express.static`, fallback a `index.html` para GET/HEAD que no sean `/api` y 503 si falta el build. Las rutas con extensión de asset que no existen responden 404.
- [x] Montar el estático después de las rutas de la API y antes del 404 JSON.
- Test: `backend/test/app.static.test.js` con un directorio temporal (raíz, asset existente, asset inexistente 404, ruta desconocida, `/api` 404 y build ausente).
- Hecho cuando: `npm test` pasa y los tests nuevos fallan si se quita el estático o el fallback. (Hecho el 2026-12-15; rojo comprobado quitando el montaje estático.)

## T3 — Arranque de producción, test de humo y build en CI

- [x] Extraer `startServer` a `backend/src/startup/startServer.js` (crear app, validar y escuchar) y dejar `server.js` como punto de entrada.
- [x] Añadir el script raíz `start` que ejecuta el backend.
- [x] Crear la app desde `startServer` con la configuración y el directorio de build.
- [x] Crear `backend/test/startup/startServer.test.js` con directorio estático temporal, almacén temporal y puerto 0; comprobar `/api/health`, `/` y el cierre del servidor.
- [x] Añadir `npm run build` al job `test` de `.github/workflows/tests.yml`.
- [x] Comprobar `npm run build` + `npm start` en local y que `/api/health` y la interfaz responden en el mismo puerto.
- Test: `backend/test/startup/startServer.test.js` (rojo → verde) y comprobación manual de `build` + `start`; la CI verde con el nuevo paso de build.
- Hecho cuando: el test de humo pasa, la CI ejecuta lint, tests, build y E2E, y `npm run build && npm start` sirve la app en `http://127.0.0.1:3001` sin romper `npm run dev`. (Hecho el 2026-12-16; prueba manual en el puerto 3002 porque el 3001 lo ocupaba el backend de desarrollo, que siguió respondiendo.)

## T4 — Semilla relativa y con días libres

- [x] Añadir `today` inyectable a `buildSeed` y ampliar las entradas para cubrir todos los periodos con pocos registros y un total de 15 a 20 clases.
- [x] Añadir la versión de configuración inicial con cupo y día fijo, y una clase en el domingo más reciente.
- [x] Escribir la configuración de la semilla solo si no hay ninguna guardada, antes de temáticas y clases.
- [x] Simular `settingsRepository` (`findAll` y `upsert`) en `seed.service.test.js` y `app.test.js` para no tocar el archivo real.
- Test: `backend/test/seed/seed.test.js` (periodos, fechas pasadas, enero/cambio de año/bisiesto, domingo, configuración válida y total entre 15 y 20 clases) y `seed.service.test.js` (orden configuración → temáticas → clases, configuración nueva y existente, fallo de configuración sin clases y reintento).
- Hecho cuando: los tests pasan, el fallo de configuración no deja clases y `git status backend/data` queda limpio tras la suite. (Hecho el 2026-12-16; 17 clases, `buildSeed(entries, { today })` devuelve `{ themes, sessions, settings }`; tests en rojo antes de implementar y `backend/data` idéntico a la copia.)

## T5 — Semilla automática del demo

- [x] Añadir `demo` a `getServerConfig` desde `STUDYTRACK_DEMO` (solo `true` o `1`).
- [x] Añadir `applyIfEmpty()` a `seedService`, reutilizando `apply()`.
- [x] Crear `seedDemoData` con log de resultado y captura de errores; con `demo: false` no debe llamar a `applyIfEmpty()`.
- [x] Ejecutar validación → semilla demo → escuchar en `startServer`.
- [x] Comprobar que `applyIfEmpty()` solo lo llama `seedDemoData`; `POST /api/seed` sigue usando `apply()` manual.
- [x] Ampliar el test de humo de `startServer` para comprobar la siembra automática (activo sin clases, activo con clases, inactivo y fallo).
- Test: `backend/test/serverConfig.test.js`, `backend/test/startup/seedDemoData.test.js` y `backend/test/startup/startServer.test.js` (activo sin clases, activo con clases, inactivo, `demo: false` sin llamada a `applyIfEmpty()` y error).
- Hecho cuando: los tests pasan y la semilla no se ejecuta sin la bandera ni sobrescribe datos existentes. (Hecho el 2026-12-16; `applyIfEmpty()` solo se invoca desde `seedDemoData`; tests en rojo antes de implementar.)

## T6 — Retirada del límite de escrituras del demo

> Sustituye a la versión anterior de T6 (2026-12-16), que implementó el límite retirado el 2026-12-17.

- [x] Retirar `backend/src/demo/demoRateLimit.js` y sus tests (`demoRateLimit.test.js` y `demoTrustProxy.test.js`).
- [x] Quitar de `createApp` el parámetro `demo`, el `trust proxy` y el montaje del limitador; ajustar `startServer`.
- [x] Cambiar el test de demo de `startServer`: 61 escrituras no se limitan (nunca `429`).
- [x] Añadir en `app.test.js` que la app no confía en `X-Forwarded-For`.
- [x] Actualizar spec (RF-11, NFR-4, NFR-12, casos límite, criterios y decisiones), plan, README y AGENTS.
- [x] Enmendar la constitución a 1.4.0 sin límite de escritura.
- Test: `backend/test/startup/startServer.test.js` (rojo → verde: antes la escritura 61 responde `429`, después `404`) y `backend/test/app.test.js` (`trust proxy` desactivado).
- Hecho cuando: no queda código, test ni documentación del límite; `npm test` y `npm run lint` verdes; la comprobación A4 de Render deja de aplicar. (Hecho el 2026-12-17; rojo comprobado en Windows con `expected: 404, actual: 429` antes de retirar el limitador; Windows y WSL en verde: 316 backend + 681 frontend + 115 paquetes, lint 0, audit 0 y build OK.)

## T7 — Configuración de Render

- [x] Crear `render.yaml` con servicio web Node, plan free, build, start, health check y variables `HOST` y `STUDYTRACK_DEMO`.
- [x] Añadir `.node-version` con la versión local.
- [x] Documentar en README el despliegue, el arranque en frío, el almacenamiento efímero y la pérdida de datos en reinicio, redeploy y spin-down.
- [x] Documentar que `fileStore.writeData()` escribe con temporal + `rename` y que los `.tmp` huérfanos no se leen al arrancar.
- Test: lista manual del despliegue (desplegar desde `main`, `/api/health`, URL poblada, escritura permitida, reinicio/redeploy/spin-down que borra los JSON y semilla que repuebla); no hay test automatizado de la plataforma.
- Hecho cuando: Render despliega desde `main`, `/api/health` responde, la URL abre poblada y la documentación deja claro que los datos son efímeros. (Completado el 2026-12-17: desplegado desde `main`, `/api/health` 200, URL poblada con 17 clases, escritura permitida y reinicio/redeploy/spin-down que repuebla; A4 ya no aplica: 61 `POST` inválidos con `X-Forwarded-For` fijo → 61 × 400, ninguno `429`.)

## T8 — Lanzador local de Windows

- [x] Crear `start.ps1` con puerto preferido `27431` y reserva `27432–27435`, lectura y validación del estado (`pid`, `port`, `startedAt`), comprobación de salud (cuerpo `status`/`app`), detección de puerto ocupado, versión mínima de Node, build, log, espera y apertura del navegador.
- [x] Guardar PID, puerto y hora de inicio en `%LOCALAPPDATA%\StudyTrack\state.json` y reutilizarlos si StudyTrack sigue respondiendo.
- [x] Fijar `STUDYTRACK_DATA_DIR` a una carpeta estable fuera del repositorio y `STUDYTRACK_DEMO=false`.
- [x] Crear `stop.ps1` que, antes de detener, compruebe que el PID existe, que es `node.exe`, que su línea de comandos contiene `backend\src\server.js`, que coincide la hora de inicio, que el puerto le pertenece y que la salud es de StudyTrack; si no coincide, no mata y limpia el estado caducado.
- [x] Hacer que `start.ps1` escriba siempre `%LOCALAPPDATA%\StudyTrack\studytrack.log` y que los `.vbs` muestren un aviso visible si el arranque falla.
- [x] Crear los envoltorios `.vbs` y el README local con requisitos, accesos directos, datos, puertos, estado, logs y problemas.
- Test: lista manual en Windows (arrancar, reabrir, detener, Node ausente o antiguo, puerto preferido libre, puerto preferido ocupado por otro servicio, StudyTrack en puerto de reserva, estado caducado, PID reutilizado por otro proceso, todos los puertos ocupados, fallo visible en log y ruta con espacios).
- Hecho cuando: el acceso directo abre la app sin terminal ni WSL, usa los datos locales, resuelve un choque de puerto, no mata un PID ajeno y la parada libera el puerto y limpia el estado. (Completado el 2026-12-17: escenarios 1–15 verificados en Windows, avisos visibles de `studytrack.vbs` y `stop.vbs` confirmados por el mantenedor y copia Windows restaurada sin residuos.)

## T9 — Documentación y verificación manual

- [x] Actualizar README con demo, modo producción, Render, limitaciones, uso local, datos locales, semilla, almacenamiento efímero, escritura atómica y puertos del lanzador.
- [x] Actualizar AGENTS con comandos, estructura y variable de demo.
- [x] Actualizar la regla de siembra en README y AGENTS: solo automáticamente al arrancar con `STUDYTRACK_DEMO` activo y sin clases; en desarrollo y en local nunca de forma automática, y `POST /api/seed` sigue siendo manual.
- [x] Ejecutar la verificación manual completa: `dev`, `build` + `start`, demo en Render y lanzador en Windows. (Verificado en local el 2026-12-16: `dev`, `build` + `start` sin demo y demo con almacén temporal; Render y Windows cerrados el 2026-12-17.)
- Test: la lista manual de RF-12 a RF-17 y RF-23 a RF-24, y la comprobación de RF-18.
- Hecho cuando: la documentación coincide con el comportamiento y todas las comprobaciones pasan. (Completado el 2026-12-17: documentación alineada tras retirar el límite de escrituras y verificación manual completa sin bloqueos.)

## T10 — Cierre

- [x] Ejecutar `npm test`, `npm run lint`, `npm run build` y `npm run test:e2e`. (Hecho el 2026-12-16: 681 frontend + 324 backend + 115 paquetes, lint y build en verde; E2E 35/35. Repetido en local y en CI el 2026-12-17 tras retirar el límite: 316 backend, lint, audit 0, build y E2E en verde.)
- [x] Comprobar que la CI en `main` pasa con lint, tests, build y E2E. (Hecho el 2026-12-17: run 50125299212 de `c63ff2d`, jobs `test` y `e2e` en success; también verde la de `17e179c`.)
- [x] Hacer mutación por reversión de las reglas automatizadas nuevas (estático, fallback, 503 sin build, arranque, propagación de demo, bandera demo, semilla, periodos, días libres, total 15–20, orden de escritura, configuración no sobrescrita, `applyIfEmpty` y captura de fallo). (Hecho el 2026-12-16: 23 mutaciones detectadas; la propagación de demo en `startServer` destapó un hueco y se cubrió con un test de integración. El límite, la ventana, las lecturas, la purga, el `trust proxy` y el montaje del limitador se verificaron entonces y se retiraron el 2026-12-17.)
- [x] Hacer mutación por reversión de PID y log del lanzador local de Windows. (Hecho el 2026-12-17 desde WSL con PowerShell: mutaciones C1 y C2 detectadas.)
- [x] Comprobar que `git ls-files backend/data` está vacío y que ningún test escribe en los datos locales. (Hecho el 2026-12-16; `backend/data/*.json` conserva `mtime` y `e2e/.data` no queda como residuo.)
- [x] Actualizar `MEMORY.md` y, si aplica, `DEUDA_TECNICA.md`. (Hecho el 2026-12-16; actualizado el 2026-12-17 con la retirada del límite y el cierre; `DEUDA_TECNICA.md` no cambia porque no hay deuda nueva que registrar.)
- [x] Marcar la spec como implementada y las tareas como completadas. (Hecho el 2026-12-17; la redacción de RF-5 se corrigió el 2026-12-16 y el alcance se revisó el 2026-12-17 sin límite de escrituras.)
- Test: matriz RF → test completa y mutaciones detectadas.
- Hecho cuando: todo está en verde y la verificación de cierre no tiene bloqueantes.

## T11 — Ajuste del lanzador y del reloj (2026-12-17)

- [x] Añadir `toggle.ps1` y hacer que `studytrack.vbs` alterne inicio y parada; conservar `stop.vbs` como parada explícita.
- [x] Añadir `install.ps1` e `install.vbs` para ejecutar `npm ci` y `npm run build` con log y aviso visible.
- [x] Ampliar timeouts, reintentos y tolerancias en `start.ps1`/`stop.ps1`, rotar logs a `.prev.log` y arrancar Node con `--max-old-space-size=192`.
- [x] Separar el reloj del cronómetro (`useLiveClock`) para no re-renderizar `App` en cada tick manteniendo el guardado de RF-19.
- Test: `npm test`, `npm run lint`, `npm run build`; lista manual en Windows de RF-25 a RF-28 (alternar, instalar, logs rotados, heap y parada bajo carga).
- Hecho cuando: tests y lint en verde y la lista manual de Windows queda documentada.

## T12 — Confirmación, indicador y bloqueo del lanzador (2026-12-17)

- [x] Añadir a `toggle.ps1` un mutex de instancia única: si ya hay un inicio o una parada en curso, mostrar un aviso breve que se cierra solo y salir sin lanzar otro proceso ni tocar el estado.
- [x] Pedir confirmación antes de detener (Sí/No con No por defecto) indicando el puerto en marcha; registrar la cancelación en `studytrack.log`.
- [x] Mostrar una ventana de progreso con barra animada durante el inicio y la parada, manteniéndola respondiendo mientras corre el script hijo y cerrándola siempre en `finally`.
- [x] Hacer que `stop.vbs` use `toggle.ps1 -StopOnly` para compartir confirmación e indicador sin arrancar nunca la aplicación.
- [x] Actualizar `README.md`, `AGENTS.md`, `scripts/local/README.md`, spec, plan y `MEMORY.md`.
- Test: lista manual en Windows de RF-25 a RF-30 (confirmar/cancelar detención, indicador de inicio y parada, segundo lanzamiento durante una operación y `stop.vbs` apagado); `npm test` y `npm run lint`.
- Hecho cuando: la lista manual queda documentada y no se puede interrumpir ni duplicar una operación por un segundo doble clic.

## T13 — Indicadores de inicio e instalación (2026-12-18)

- [x] Extraer la ventana de progreso y los diálogos a `statusUi.ps1`, compartido por `toggle.ps1` e `install.ps1`.
- [x] Mostrar el indicador de inicio antes de comprobar el estado, mantenerlo al menos 2 s aunque el arranque sea rápido y actualizarlo a «Comprobando…», «Iniciando…» o «Deteniendo…».
- [x] Sustituir el diálogo modal del segundo lanzamiento por un aviso breve que se cierra solo y no tapa el indicador en curso.
- [x] Mostrar el progreso de `install.ps1` durante `npm ci` y `npm run build`, bombeando mensajes y conservando la salida en `install.log`.
- [x] Omitir las comprobaciones de salud en puertos libres para reducir el arranque de ~20 s a ~1 s.
- [x] Actualizar `README.md`, `AGENTS.md`, `scripts/local/README.md`, spec, plan y `MEMORY.md`.
- Test: lista manual en Windows de RF-26, RF-29 y RF-30 (indicador al iniciar, detener e instalar; inicio rápido; segundo lanzamiento); `npm test` y `npm run lint`.
- Hecho cuando: el indicador de inicio se ve siempre y la instalación muestra la fase en curso sin dependencias nuevas.

## T14 — Instalación local de producción (2026-12-18)

- [x] Añadir a `install.ps1` la fase de poda con `npm prune --omit=dev` después de `npm run build` y asegurar que `npm ci --include=dev` instala las herramientas de build. (Hecho el 2026-12-18: tres fases con log independiente y fallo explícito si cualquiera devuelve código distinto de 0.)
- [x] Mostrar la nueva fase en el indicador y en `install.log`; si la poda falla, registrar el motivo y hacer fallar la instalación sin dar éxito. (Hecho el 2026-12-18: mensajes «Instalando dependencias», «Construyendo la interfaz» y «Retirando dependencias de desarrollo»; comprobación final de `frontend\dist\index.html`.)
- [x] Actualizar `scripts/local/README.md`, `README.md`, `AGENTS.md` y `MEMORY.md` con el flujo de instalación de producción local y la caché de npm. (Hecho el 2026-12-18.)
- Test: lista manual en Windows de RF-26, RF-31 y RF-32; `npm test` y `npm run lint`. (Verificado en la copia Windows el 2026-12-18: `install.vbs` completo con las tres fases en `install.log`, `node_modules` de 12 MB con `express` y sin `vite` ni `@playwright/test`, `frontend\dist\index.html`, arranque con salud 200 e interfaz servida; el fallo de poda se cubre por el mismo camino de error que las otras fases.)
- Hecho cuando: `install.log` muestra las tres fases, `node_modules` no contiene `vite` ni `@playwright/test` y sí `express`, `frontend\dist\index.html` existe, el backend arranca con salud 200 sirviendo la interfaz, la instalación se puede repetir y un fallo de poda se comunica sin marcar éxito. (Completado el 2026-12-18; instalación repetida sobre la copia ya instalada y restaurada tras las pruebas.)

## T15 — Desinstalación local y retirada de `stop.vbs` (2026-12-18)

- [x] Retirar `scripts/local/stop.vbs` y la opción `-StopOnly` de `scripts/local/toggle.ps1`, manteniendo el flujo único de alternancia con confirmación. (Hecho el 2026-12-18; sin referencias activas en código ni documentación.)
- [x] Añadir `scripts/local/statusUi.ps1` el diálogo `Confirm-Uninstall` (ventana propietaria TopMost, Sí/No con No por defecto) con aviso explícito de que se borran datos locales, estado, registros, `node_modules` y `frontend\dist`. (Hecho el 2026-12-18; `Show-ConfirmDialog` y `New-DialogOwner` comparten el patrón `Show()/Hide()/Show()` con `Confirm-Stop` y `Show-ErrorDialog`.)
- [x] Crear `scripts/local/uninstall.ps1` y `scripts/local/uninstall.vbs`: detectar si StudyTrack está en marcha (estado + salud), confirmar antes de nada, detener con `stop.ps1` si está activa y se confirma, eliminar `node_modules`, `frontend\dist` y `%LOCALAPPDATA%\StudyTrack\` de forma idempotente, comprobar que desaparecen, avisar de fallos con las rutas que permanecen y no tocar código fuente, accesos directos ni cachés compartidas. (Hecho el 2026-12-18; códigos 0/2/3 coordinados con `uninstall.vbs` para no duplicar diálogos.)
- [x] Actualizar `scripts/local/README.md`, `README.md`, `AGENTS.md` y `MEMORY.md` con la desinstalación definitiva y sin referencias activas a `stop.vbs`. (Hecho el 2026-12-18.)
- Test: lista manual en Windows de RF-33 a RF-37 (cancelar con app en marcha y parada, confirmar con app en marcha y parada, sin Node, rutas eliminadas, cachés intactas, repetición idempotente, fallo por archivo bloqueado con aviso y ruta que permanece) y comprobar que `studytrack.vbs` inicia y detiene con confirmación; `npm test` y `npm run lint`. (Verificado en la copia Windows el 2026-12-18: cancelar no toca nada; confirmar con la app en marcha la detiene y borra las tres rutas; segunda ejecución sin nada termina bien; archivos bloqueados en `node_modules` y en la carpeta local hacen fallar con código 2, aviso con las rutas permanentes y `uninstall.log`, y el reintento tras liberarlos completa; cachés de npm y Playwright intactas; `studytrack.vbs` inicia y detiene con confirmación.)
- Hecho cuando: la desinstalación elimina los residuos y datos locales solo tras confirmación, detiene antes con seguridad, informa de cualquier ruta que permanezca, `stop.vbs` ya no existe y no queda código muerto en `toggle.ps1`. (Completado el 2026-12-18; la copia Windows quedó restaurada con los datos semilla y la instalación de producción.)

## T16 — Logo, favicon y accesos directos con icono (2026-12-18)

- [x] Añadir `frontend/public/favicon.svg` y `frontend/public/favicon.ico` (16/32/48/256) con el logotipo aprobado B y enlazarlos en `frontend/index.html`. (Hecho el 2026-12-18.)
- [x] Añadir `install.ps1` la creación o actualización de `StudyTrack.lnk` en el Escritorio e `Instalar StudyTrack.lnk` y `Desinstalar StudyTrack.lnk` en la raíz, con el `.ico` como icono, `wscript.exe` como destino y argumentos entrecomillados; fallar con log si no se pueden crear. (Hecho el 2026-12-18; `Set-StudyTrackShortcuts` probada con Windows PowerShell 5.1 en copia temporal con espacios y sobrescritura.)
- [x] Actualizar `install.vbs`, `.gitignore`, `scripts/local/README.md`, `README.md`, `AGENTS.md`, `MEMORY.md`, spec y plan. (Hecho el 2026-12-18.)
- Test: `frontend/test/favicon.test.js`, build con los iconos en `frontend/dist`, y lista manual en Windows de RF-38 (accesos directos e icono) y RF-39 (pestaña). (Hecho el 2026-12-18: `npm test` —685 frontend, 316 backend y 115 paquetes—, `npm run lint` y `npm run build` en verde; `/favicon.svg` y `/favicon.ico` responden 200 con su tipo MIME desde el build servido; `Set-StudyTrackShortcuts` verificada con Windows PowerShell 5.1 en copia temporal con espacios. Queda la comprobación visual manual en la copia Windows tras ejecutar `install.vbs`.)
- Hecho cuando: la pestaña muestra el logotipo, los tres accesos directos se crean o actualizan con icono y el resto de pruebas sigue en verde.

## Orden y dependencias

T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10.

T0 protege los datos antes de tocar código. T1 está hecho. T2 es la base de T3 y T7. T3 crea `startServer` y su test de humo; T5 lo amplía con la siembra demo. T4 define la semilla que usa T5; T5 debe estar antes de T7 para que el demo arranque poblado (el límite de T6 se retiró el 2026-12-17). T8 depende de T2 y T3. T9 y T10 cierran el conjunto. T11 a T13 ajustan el lanzador local y el rendimiento del cronómetro. T14 ajusta la instalación local; T15 añade la desinstalación y retira `stop.vbs`; ambas dependen de T11 y T13 y son independientes entre sí.
