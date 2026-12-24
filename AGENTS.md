# AGENTS.md

Guía para agentes de IA que trabajen en este repositorio. Léela antes de tocar código.

## Jerarquía documental

`docs/constitution.md` contiene los principios innegociables y **prevalece sobre todo**. `docs/REFERENCIA.md` es la fuente oficial de funcionalidades, reglas de dominio, modelo y API. `README.md` es la presentación del proyecto y la guía de puesta en marcha (demo, capturas, arquitectura y ejecución local). `AGENTS.md` es la guía operativa: cómo aplicar los principios (capas, tests, convenciones, flujo y comandos). Ante conflicto, se sigue la constitución y se corrige este documento. `AGENTS.md` no duplica reglas de negocio: remite a `docs/REFERENCIA.md`.

## Descripción del proyecto

**StudyTrack**: aplicación para el control de horas de estudio. Ver [`README.md`](README.md) para la presentación y puesta en marcha y [`docs/REFERENCIA.md`](docs/REFERENCIA.md) para funcionalidades, reglas y modelo; esta guía explica cómo trabajar con el repositorio.

- **Frontend**: React 19 + Vite (JavaScript/JSX).
- **Backend**: Node.js + Express 5.
- **Persistencia**: archivos JSON (`backend/data/sessions.json`, `backend/data/themes.json` y `backend/data/settings.json`), ignorados por git.
- **Monorepo**: npm workspaces (`frontend`, `backend` y `packages`).

## Cómo trabajar con el agente

- **Idioma**: textos para el usuario (planes, explicaciones, resúmenes y razonamiento) en español; identificadores y código, en inglés (principio 6).
- **Perfil**: estudiante autodidacta (Full Stack Open, parte 7), nivel básico-intermedio y arquitecto de las decisiones. Explica de forma **detallada y simple**: el objetivo es que aprenda. El usuario supervisa paso a paso, así que antes de actuar muestra qué vas a hacer, por qué, qué esperas y qué dudas hay.
- **Aprobación**: no avances en decisiones de fondo (dependencias, arquitectura, ficheros nuevos importantes) sin aprobación; propón y espera.
- **Formato de propuesta** (hallazgos, cambios, fixes):

  ```text
  Problema:      qué está mal, en concreto
  Consecuencia:  qué se rompe o qué riesgo hay
  Solución:      qué se va a hacer
  Por qué:       y por qué no la alternativa
  ```

- **Arranque de sesión**: `AGENTS.md` ya se inyecta en el contexto; lee `MEMORY.md` y `DEUDA_TECNICA.md`, confirma el contexto y propón un plan antes de tocar código. Si retomas una feature, `/statusSDD` resume el punto exacto.
- **Commits**: Conventional Commits en español (`feat(inicio): …`, `docs: …`, `chore(calidad): …`), asunto **sin tildes**, cuerpo con el qué y el por qué.

## Comandos

Todos se ejecutan desde la raíz.

```bash
npm install          # instala todos los workspaces con las versiones fijadas
npm run dev          # frontend (5173) y backend (3001) juntos
npm run frontend     # solo frontend (vite)
npm run backend      # solo backend (node --watch src/server.js)
npm run build        # build de producción del frontend (vite build)
npm start            # sirve frontend/dist y /api en el mismo origen (backend)
npm test             # tests de backend, frontend y contrato
npm run test:e2e     # suite E2E en Chromium (requiere navegador instalado)
npm run lint         # ESLint sobre todo el monorepo
```

- Frontend: http://localhost:5173 · Backend: http://localhost:3001 (`127.0.0.1` por defecto; `HOST=0.0.0.0` lo expone).
- Modo producción/demo: `npm run build && npm start` sirve `frontend/dist` y `/api` en el mismo origen (`PORT` y `HOST` opcionales). `STUDYTRACK_DEMO=true` o `1` activa la siembra automática sin clases; ausente o `false` la desactiva. El demo no limita escrituras. `STUDYTRACK_DATA_DIR` cambia el directorio de datos.
- Tests: backend con `node --test` (`backend/test/`), frontend con Vitest + jsdom (`frontend/test/`), contrato y paquetes de dominio con `node --test` (`packages/domain-contracts`, `packages/domain-settings`…) y E2E con Playwright + Chromium (`e2e/`). Convención: `*.test.js` / `*.test.jsx`.
- E2E: comando separado de `npm test`; usa `e2e/.data` y `STUDYTRACK_DATA_DIR` para no tocar `backend/data`. Antes de la primera ejecución: `npx playwright install chromium`.
- Linter: ESLint (flat config en `eslint.config.js`).
- `~/.npmrc` fija `save-exact=true` e `ignore-scripts=true`: las dependencias se instalan con versión exacta.

## Estructura

Un archivo = una responsabilidad. Nada de mezclar funcionalidades o roles en un archivo.

```
.opencode/commands/            # comandos del proyecto y protocols/ (clarification, validation)
docs/constitution.md           # principios innegociables
docs/REFERENCIA.md             # referencia oficial: funcionalidades, reglas, modelo y API
docs/screenshots/              # capturas usadas en el README
specs/
  _templates/                  # plantillas de spec, plan y tareas
  <NNN>-<slug>/                # spec.md (qué), plan.md (cómo), tasks.md (pasos)
.node-version                  # versión de Node fijada para Render
render.yaml                    # Blueprint de Render (servicio web Node free)
scripts/local/                 # lanzador local de Windows (start/stop/toggle/install/statusUi.ps1, .vbs y README)
e2e/                           # suite de extremo a extremo (Playwright + Chromium)
  playwright.config.js         # puertos 3101/5174, webServer, navegador
  startBackend.js              # limpia e2e/.data antes de importar el backend
  globalSetup.js, globalTeardown.js
  fixtures.js                  # limpieza por API y helpers
  tests/                       # escenarios por flujo
packages/
  domain-constants/            # reglas de dominio compartidas
  domain-dates/                # isValidDateString, compareDateStrings, clampDateRange
  domain-contracts/            # contrato de la API (typedefs + assert/validate runtime)
  domain-themes/               # normalizeThemeName, isSameThemeName, compareThemeNames
  domain-settings/             # validación, versiones por fecha, días libres, racha y cumplimiento
backend/src/
  server.js, serverConfig.js, app.js, errors.js
  storage/fileStore.js         # lectura/escritura atómica de los JSON
  startup/
    validateStoredData.js      # valida los datos guardados antes de servir
    seedDemoData.js            # siembra automática del demo con log y captura de errores
    startServer.js             # validar → siembra demo → crear app → escuchar
  static/frontendAssets.js     # sirve frontend/dist, fallback a index.html y 503 sin build
  middleware/requestLogger.js  # logging de peticiones
  sessions/                    # repository (datos), validation (campos), service (reglas), routes (HTTP)
  themes/                      # repository, validation, service (reasignación), routes
  seed/                        # semilla manual (POST /api/seed) y applyIfEmpty() del demo
  settings/                    # repository, service y routes de /api/settings
  stats/                       # racha, periodos, temáticas, heatmap (/api/stats)
  utils/date.js                # utilidades de fecha y periodos
backend/test/                  # espejo de backend/src/; la capa de datos se simula
frontend/vitest.config.js      # configuración de Vitest + jsdom
frontend/public/               # favicon.svg (logotipo) y favicon.ico multimesura (pestaña y accesos directos)
frontend/test/                 # espejo de frontend/src/; setup.js y fixtures/contracts.js
frontend/src/
  main.jsx, App.jsx            # entrada y orquestador (sin acceso a datos)
  api/                         # client.js (fetch) y ApiError.js
  components/                  # Modal, Tabs, Card, ErrorBoundary…
  context/DataRefreshContext.jsx  # versiones de sesiones, estadísticas y temáticas
  hooks/                       # hooks genéricos (useDebouncedValue)
  live/                        # cronómetro de clase en vivo: dominio, almacén local,
                               # hook, formulario inicial, tarjeta, anclaje y flujo en App
  navigation/                  # pestañas, direcciones y hook de ruta
  seed/                        # aviso de datos de ejemplo: api + diálogo
  sessions/                    # api, hooks, formulario, historial y nota reducible
                               # (notePreview.js, useNoteLayout.js, SessionNotes.jsx)
  settings/                    # api, hook y formulario emergente de meta y días libres
  stats/                       # api, hook, tarjetas, descansos, heatmap y preferencia de periodo
  themes/                      # api, hook, selector, gestor y borrado
  utils/                       # helpers de tiempo y fecha
  styles/                      # hojas por responsabilidad; index.css fija el orden
```

### Modelo, reglas y API (fuente oficial: [`docs/REFERENCIA.md`](docs/REFERENCIA.md))

Reglas de negocio, modelo (`Theme`, `Session` con `themeId`/`themeName` y `Settings`) y endpoints (`/api/health`, `/api/sessions`, `/api/themes`, `/api/settings`, `/api/seed`, `/api/stats`) se mantienen en [`docs/REFERENCIA.md`](docs/REFERENCIA.md). Esta guía conserva lo operativo: capas, convenciones y flujo SDD.

## Convenciones de código

- **ES Modules** (`import`/`export`) en backend y frontend; los `package.json` usan `"type": "module"`.
- **Idioma**: identificadores y nombres técnicos en inglés; textos de UI, errores y comentarios en español (principio 6).
- **Backend**: `server.js` solo arranca; rutas en `*.routes.js`, lógica en `*.service.js`, datos en `*.repository.js` (principio 3).
- **Repositorios**: patrón fábrica (`createXRepository(store)`) con almacenamiento inyectable para poder simularlo en tests. Devuelven copias (`{ ...item }`).
- **Frontend**: un componente por archivo; datos en hooks (`use*.js`) y HTTP en `*.api.js`.
- **Estilos**: `frontend/src/styles/index.css` es el único punto de entrada (lo importa `main.jsx`) y solo contiene `@import` en orden de cascada. Cada hoja cubre una responsabilidad (tokens, base, botones, pestañas, tarjetas, formularios, sesiones, estadísticas, descansos, heatmap, modales, temáticas, cronómetro y utilidades) y no supera 200 líneas; `frontend/test/styles.test.js` lo comprueba. Los colores viven solo en `tokens.css` y los controles se estilan con la clase `.control`.
- **Cronómetro en vivo**: el estado de `frontend/src/live/` vive en `localStorage` (clave `studytrack.live-timer.v1`), no en la API ni en los JSON del backend; `liveTimer.js` es dominio puro, `liveTimerStorage.js` la persistencia y `useLiveTimer.js` la máquina de estados (sin estado de visualización por segundo, para no re-renderizar `App` en cada tick); `useLiveClock.js` mantiene el segundo mostrado dentro de la tarjeta. La tarjeta se ancla al hueco del botón de inicio con `anchorPosition.js` y `useAnchoredPosition.js` (`position: absolute` sobre el documento, fuera del flujo) en escritorio (≥ 800 px): se recoloca al redimensionar y se desplaza con la página al hacer scroll, no acompaña al usuario. En ventanas de 601–799 px es una barra fija al pie del viewport y en móvil (≤ 600 px) entra en el flujo justo bajo los botones de la cabecera. El hueco del ancla se oculta con la cabecera apilada (≤ 759 px), pero se conserva en la fila compacta (760–799 px) para que la columna de acciones no cambie de ancho con el cronómetro activo. Entre 760 y 799 px la cabecera mantiene esa fila compacta (pestañas a la izquierda, algo más estrechas, y botones a su tamaño a la derecha); a 759 px o menos se apila y pestañas y botones pasan juntos a ancho completo. El hueco del ancla es una copia invisible del botón de inicio, para que la columna de acciones conserve su ancho cuando el cronómetro está activo. Sus controles usan `--live-timer-button-height` para que la tarjeta abierta no tape el contenido. Usa `--live-timer-shadow` (más suave que la de los modales), se contrae al salir el foco o al pulsar fuera —también cuando se expande sola al restaurar sin recibir foco— y el aviso de restauración se limpia al reanudar. Sus tests están en `frontend/test/live/`.
- **Periodo recordado**: `frontend/src/stats/periodPreference.js` guarda en `localStorage` (`studytrack.period.home.v1` y `studytrack.period.stats.v1`) el periodo elegido en Inicio (rango del calendario) y Estadísticas; la fecha de referencia y los filtros no se persisten. Un valor ausente o inválido cae en `week` e Inicio no admite `day`.
- **Contrato de datos**: `packages/domain-contracts` es la fuente única de `/api/themes`, `/api/settings`, `/api/stats` y `/api/sessions`. El frontend valida con `assertTheme`, `assertThemeList`, `assertSettings`, `assertStats`, `assertSession` o `assertSessionList`; el backend usa las mismas funciones en sus tests. Se valida presencia, tipo y obligatoriedad (no formatos ni reglas de negocio) y se toleran campos extra. Un fallo lanza `ContractError` con la ruta del primer campo inválido (`summary.totalMinutes`, `[1].durationMinutes`).
- **Temáticas**: `packages/domain-themes` es la fuente única para normalizar (`normalizeThemeName`), comparar duplicados (`isSameThemeName`) y ordenar (`compareThemeNames`). Se conserva el nombre visible; la comparación ignora extremos, mayúsculas y tildes.
- **Fechas**: `packages/domain-dates` es la fuente única para validar (`isValidDateString`), comparar por tupla (`compareDateStrings`) y recortar rangos derivados (`clampDateRange`). Las entradas de usuario se validan, nunca se recortan; solo los rangos del sistema se recortan a 1990-01-01–9999-12-31 y, si cambian, la API lo comunica en `notice`. Al crear o editar una clase, la fecha no puede ser posterior a hoy (`validateSessionInput(payload, today)`); filtros, fecha de referencia y consultas de estadísticas siguen admitiendo fechas futuras. Las clases futuras preexistentes se conservan, pero el backend las excluye de todas las métricas y del primer registro.
- **Configuración diaria**: `packages/domain-settings` es la fuente única de la meta, el cupo de días libres, las vigencias por fecha, el consumo de sueltos, la racha y el cumplimiento (`evaluateDays`, `summarizeCompliance`). `settings.json` es un array de versiones `{ effectiveDate, goalMinutes, quota, fixedDays }`; `GET /api/settings` devuelve la vigente hoy y `PUT` guarda o sustituye la del día local. Al arrancar solo se valida la estructura; los rangos se validan al leer y provocan `422`, de modo que la UI puede corregirlos desde Inicio. Las estadísticas calculan la meta y el descanso de cada fecha en una misma pasada; `summarizeCompliance` clasifica días con meta, sin meta, perdidos y computables (excluye libres sin meta, anteriores al primer registro, futuros y hoy sin clases) y el periodo `all` reutiliza el resultado global para coincidir con Inicio. La mejor racha no se persiste.
- **Arranque y demo**: `backend/src/startup/validateStoredData.js` valida los datos guardados antes de servir (clase con `themeId` existente, sin `title` antiguo y estructura de las versiones de `settings.json`); un dato incoherente falla con mensaje explícito y no sobrescribe nada. Después, `backend/src/startup/startServer.js` ejecuta `seedDemoData`: solo con `STUDYTRACK_DEMO=true` o `1` y sin clases llama a `seedService.applyIfEmpty()` (que reutiliza `apply()`); registra el resultado, captura fallos sin tumbar el arranque y no siembra sin la bandera. En desarrollo y en el lanzador local la bandera está ausente o en `false`, y `POST /api/seed` sigue siendo la carga manual. `STUDYTRACK_DATA_DIR` sobrescribe el directorio de datos (por defecto `backend/data`; E2E `e2e/.data`; lanzador Windows `%LOCALAPPDATA%\StudyTrack\data`).
- **Producción y estático**: `backend/src/static/frontendAssets.js` sirve `frontend/dist`; los recursos inexistentes con extensión y las rutas desconocidas de la API responden `404`, las rutas de navegación sin extensión entregan `index.html` y, si falta el build, responden `503` manteniendo la API operativa. `createApp({ frontendDistDir })` no configura `trust proxy` (queda `false`) ni monta limitadores; el demo no limita escrituras.
- **Icono**: `frontend/public/favicon.svg` es la fuente visible del logotipo (cuaderno y reloj con los colores de los tokens) y `favicon.ico` (16/32/48/256, PNG incrustado) su respaldo en la pestaña y el icono de los accesos directos de Windows. `frontend/index.html` enlaza ambos y Vite los copia a `frontend/dist`; los tests de `frontend/test/favicon.test.js` comprueban enlaces, SVG e ICO.
- **Lanzador local de Windows**: `scripts/local/` usa PowerShell + VBScript sin dependencias; `statusUi.ps1` concentra la ventana de progreso y los diálogos de Windows Forms; `studytrack.vbs` alterna inicio y parada mediante `toggle.ps1`, que bloquea las ejecuciones solapadas con un mutex, pide confirmación antes de detener (No por defecto) y muestra el indicador de progreso desde el inicio de la operación (al menos 2 s aunque el arranque sea rápido); un segundo lanzamiento muestra un aviso breve en la esquina inferior derecha que se cierra solo; la confirmación de parada usa una ventana propietaria `TopMost` para no quedar detrás del navegador; `New-StatusForm` y `New-DialogOwner` (usado por `Confirm-Stop`, `Confirm-Uninstall` y `Show-ErrorDialog`) hacen `Show()`, `Hide()` y `Show()` porque los `.vbs` lanzan PowerShell con `Run(..., 0)` y Windows aplica `SW_HIDE` al primer `ShowWindow` (si no, la ventana existe pero no se ve); `install.vbs`/`install.ps1` ejecutan `npm ci --include=dev`, `npm run build` y `npm prune --omit=dev` con indicador de progreso y log, dejando solo dependencias de producción, y al terminar crean o actualizan con `frontend/public/favicon.ico` los accesos directos `StudyTrack.lnk` en el Escritorio e `Instalar StudyTrack.lnk` y `Desinstalar StudyTrack.lnk` en la raíz (apuntan a `wscript.exe` con el `.vbs` entre comillas; los `.lnk` se ignoran en git y los `.vbs` sueltos conservan el icono genérico); `uninstall.vbs`/`uninstall.ps1` confirman con No por defecto, detienen StudyTrack con verificación si está en marcha y eliminan `node_modules`, `frontend\dist` y `%LOCALAPPDATA%\StudyTrack\` completo (estado, logs y datos locales) de forma idempotente, avisando de las rutas que permanezcan; no tocan código fuente, accesos directos ni cachés compartidas de npm o Playwright. `stop.vbs` y la opción `-StopOnly` de `toggle.ps1` se retiraron el 2026-12-18. `start.ps1` (puertos `27431–27435`, estado y log en `%LOCALAPPDATA%\StudyTrack\`, `STUDYTRACK_DEMO=false`, `--max-old-space-size=192`) omite las comprobaciones de salud en puertos libres y, junto con `stop.ps1`, verifica proceso, línea de comandos, hora de inicio, puerto y salud antes de detener, con reintentos y márgenes para carga alta. `toggle.ps1` decide si StudyTrack está en marcha con la salud de `/api/health`; `Test-PortFree` (en `start.ps1` y `stop.ps1`) consulta los listeners TCP activos y, como respaldo, prueba un bind en `127.0.0.1`. Los logs se rotan a `.prev.log` al iniciar. Detalles en `scripts/local/README.md`.
- **Estilo**: punto y coma, comillas simples, 2 espacios, funciones flecha, sin clases (excepción: `ErrorBoundary` por `componentDidCatch`).
- El frontend usa `/api` relativo (sin `VITE_API_URL`); el proxy de Vite lo reenvía al backend, configurable con `VITE_PROXY_TARGET` en el entorno o en el `.env` de la raíz (el proceso tiene prioridad; por defecto `http://localhost:3001`).
- El backend no usa CORS ni emite `Access-Control-Allow-Origin`; escucha en `127.0.0.1` y solo se expone con `HOST` explícito.
- **Tests backend**: `node:test` + `node --test`, sin dependencias, en `backend/test/`. La capa de datos se simula con `mock.method`; la excepción es `fileStore`, que se prueba con ficheros reales temporales.
- **Tests frontend**: Vitest en modo run con jsdom, en `frontend/test/`. **Sin `globals`**: se importan `describe`/`it`/`expect` de `vitest`; el cleanup está en `frontend/test/setup.js`. Se mockean `*.api.js` con `vi.mock` y `fetch` con `vi.stubGlobal`.
- **Tests**: todo cambio de comportamiento lleva un test que falle sin él (rojo → verde). En un fix con test preexistente, ajústalo hasta verlo en rojo.
- **Mutación (solo en `/validate` o verificación detallada)**: copiar antes a `/tmp/opencode` y restaurar con `cp`; revertir con git **archivo por archivo**, nunca una carpeta entera. `git checkout -- <archivo>` solo es seguro si está commiteado; sobre cambios sin commitear los borra.
- **Lint**: ESLint con las reglas recomendadas, las de hooks de React y el estilo declarado. No impone opiniones no documentadas (paréntesis en flechas, saltos de línea en JSX…).

## Reglas al modificar el proyecto

Aplican los principios de [`docs/constitution.md`](docs/constitution.md); si hay conflicto, prevalece la constitución.

1. **Dependencias**: justifica que lo existente no basta y espera aprobación (principio 1). Consulta `npm outdated`; versiones exactas, nunca `@latest`.
2. **Capas**: `repository` / `service` / `routes` en backend; `*.api.js` / `use*.js` / componente en frontend (principio 3).
3. **Un archivo, una responsabilidad**: no mezclar funcionalidades ni roles (principio 3).
4. **Validación**: valida toda entrada del usuario en el backend antes de usarla.
5. **Persistencia**: datos en `backend/data/*.json` (ignorados por git), nunca solo en memoria; IDs estables; escritura atómica y fallo ante JSON corrupto o incoherente (principio 5). En el demo público el almacenamiento es efímero y solo contiene datos sintéticos.
6. **Documentación**: al añadir funcionalidad, actualiza `docs/REFERENCIA.md` (reglas, modelo y API) y `README.md` si cambia la presentación, la demo o el arranque; `AGENTS.md` solo si cambian estructura, convenciones o comandos; `MEMORY.md` si aporta valor.
7. **Spec**: funcionalidad o cambio de comportamiento → `/feature` desde `specs/_templates/`, con spec aprobada antes de codificar. Bugs, docs y refactors sin cambio observable no requieren spec (principio 2). `/task` no salta el gate; un requisito nuevo va por `/change` o `/feature`.
8. **Puerta de calidad**: `npm test` y `npm run lint` en verde antes de terminar (principio 4).
9. **Clarificación**: antes de aprobar spec, plan o tareas, aplica `protocols/clarification.md`; `/feature` lo hace en cada etapa y `/clarify` permite reanalizar a mano. Un bloqueante se resuelve antes de avanzar.
10. **Validación**: antes de cerrar una feature, aplica `protocols/validation.md`; `/validate` lo ejecuta a mano y comprueba la matriz RF → test, `npm test`, lint, mutación y UI. Un bloqueante impide cerrar.

## Notas

- `MEMORY.md` es el diario de estudio del proyecto (estado, decisiones, aprendizajes). Revisarlo al empezar una sesión.
- `.opencode/commands/` contiene los comandos del proyecto: `feature.md` (flujo completo), `clarify.md` (QA de artefactos), `validate.md` (validación de la implementación), `statusSDD.md` (estado y siguiente paso), `task.md` (una tarea), `change.md` (cambio de requisito) y `tokens.md` (consumo real de tokens y pasos por sesión).
