# StudyTrack

[![CI](https://github.com/CMP2007/StudyTrack/actions/workflows/tests.yml/badge.svg)](https://github.com/CMP2007/StudyTrack/actions/workflows/tests.yml)
[![Demo en vivo](https://img.shields.io/badge/Demo-Render-7c3aed?style=flat-square&logo=render&logoColor=white)](https://studytrack-l5ma.onrender.com)
[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-5fa04e?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com)

Aplicación web para **controlar tus horas de estudio**: registra clases por temática, mide el tiempo con
un cronómetro en vivo, define una meta diaria con días libres y sigue tu progreso con estadísticas y un
calendario de actividad.

**Demo en vivo:** [studytrack-l5ma.onrender.com](https://studytrack-l5ma.onrender.com)

> La demo corre en el plan gratuito de Render con datos de ejemplo sintéticos. El servicio puede tardar
> hasta un minuto en despertar tras un periodo de inactividad. El almacén es efímero y compartido: se
> reinicia al dormir o redesplegar y cualquier visitante puede editar los datos, así que no introduzcas
> información personal.

**Enfoque de ingeniería:** proyecto desarrollado mediante Spec-Driven Development (SDD) con agentes de
código supervisados. La implementación se delegó a agentes a partir de especificaciones aprobadas,
mientras que la arquitectura, los contratos en runtime, la orquestación de contexto/modelos y la
validación por tests y mutaciones fueron dirigidas y auditadas por mí.

## Capturas

![Vista de Inicio: meta del día, racha, resumen semanal y calendario de actividad](docs/screenshots/inicio.png)

| Historial de clases | Cronómetro de clase en vivo |
| --- | --- |
| ![Historial con filtros por fecha, temática y observaciones](docs/screenshots/historial.png) | ![Cronómetro activo con la tarjeta expandida](docs/screenshots/cronometro.png) |

![Estadísticas por periodo, horas por temática y días libres](docs/screenshots/estadisticas.png)

<p align="center">
  <img src="docs/screenshots/movil.png" alt="StudyTrack en una pantalla móvil de 390 px" width="260">
</p>

## Características principales

- **Registro de clases por temática**: catálogo con alta, renombrado y borrado (con reasignación o
  eliminación de sus clases). Cada clase guarda fecha (no posterior a hoy), duración y observaciones.
- **Cronómetro de clase en vivo**: mide tiempo real acumulado, se pausa y reanuda, sobrevive a recargas
  (se restaura en pausa) y solo crea la clase al confirmar el formulario final. No envía el cronómetro al
  servidor.
- **Meta diaria, días libres y racha**: meta configurable por versiones con fecha de vigencia; cupo
  semanal de días libres fijos y sueltos; racha actual y mejor racha calculadas con la meta vigente de
  cada día.
- **Días perdidos y cumplimiento**: tarjeta propia con los días no libres sin clases ni meta en Inicio
  y Estadísticas; el porcentaje de cumplimiento incluye días con meta, sin meta y perdidos, con su
  desglose en Estadísticas.
- **Calendario de actividad**: mapa de calor que adapta el tamaño de sus celdas al periodo elegido
  (semana, 2 semanas, mes, 3/6/12 meses y año), con intensidad relativa a la meta de cada fecha y marca
  propia para hoy y para los días libres.
- **Estadísticas**: horas por periodo (día, semana, 2 semanas, mes, 3/6/12 meses, año natural y todos
  los registros), promedios por día activo y por día total, días con meta y mejor racha, días
  perdidos, cumplimiento con desglose de días sin meta y perdidos, desglose por temática con
  porcentaje, clase más larga y días libres del periodo.
- **Historial con filtros**: por rango de fechas, temática y búsqueda en observaciones (con retardo de
  300 ms para no consultar en cada tecla); edición y borrado con confirmación; notas expandibles.
- **Navegación con URL propia**: `#/inicio`, `#/historial` y `#/estadisticas`, con Atrás/Adelante y
  normalización de rutas desconocidas. El periodo elegido se recuerda en el navegador.
- **Accesibilidad y móvil**: foco visible, diálogos modales con trampa de foco y restauración al
  cerrarlos, mensajes con roles ARIA y ninguna vista con scroll horizontal a 375 px.
- **Modo demo reproducible**: semilla de 17 clases sintéticas relativas a hoy, configuración inicial con
  días libres y almacén efímero para despliegues públicos.

## Stack tecnológico

| Capa | Tecnología | Notas |
| --- | --- | --- |
| Frontend | **React 19** + **Vite 8** | JavaScript/JSX, CSS propio con tokens semánticos, sin framework de UI |
| Backend | **Node.js 22.12+** + **Express 5** | ESM, API REST en capas, sin base de datos |
| Persistencia | Ficheros JSON con `fs` | Escritura atómica (temporal + `rename`), cola de escrituras y lectura *single-flight* |
| Dominio compartido | **npm workspaces** en `packages/domain-*` | Reglas puras y contrato de la API compartidos entre backend y frontend, sin dependencias |
| Pruebas | `node:test`, **Vitest** + Testing Library, **Playwright** | 1 116 tests unitarios/integración/contrato + 35 escenarios E2E en Chromium |
| Calidad | **ESLint 10** + GitHub Actions | Linter, tests, build y E2E en cada push y pull request |
| Despliegue | Render (plan free) | Blueprint [`render.yaml`](render.yaml); versiones exactas en los `package.json` |

## Arquitectura

```text
frontend (React + Vite)
  componentes ─▶ hooks use* ─▶ api/*.api.js ──┐  HTTP /api (JSON)
                                             ▼
backend (Express 5)  routes ─▶ services ─▶ repositories ─▶ fileStore (JSON atómico)
        ▲
        └─ packages/domain-*: constantes, fechas, temáticas, contrato y reglas de dominio
```

- **Monorepo**: `frontend`, `backend` y cinco paquetes de dominio (`domain-constants`, `domain-dates`,
  `domain-contracts`, `domain-themes` y `domain-settings`). Las reglas de negocio que ambos lados
  necesitan viven en un solo sitio.
- **Backend en capas**: `routes` (HTTP) → `service` (reglas de negocio) → `repository` (datos) →
  `fileStore` (JSON). Los repositorios son fábricas con almacenamiento inyectable, por lo que los tests
  simulan los datos sin tocar disco.
- **Frontend separado por responsabilidad**: HTTP en `*.api.js`, estado y carga en hooks `use*`, lógica
  pura en módulos sin React y presentación en componentes. `App` solo orquesta.
- **Contrato validado en runtime**: `packages/domain-contracts` define los tipos con JSDoc y
  validadores `assert*` que se ejecutan al recibir cada respuesta de la API. Un campo ausente o con tipo
  incorrecto lanza `ContractError` con la ruta exacta y la UI evita mostrar datos corruptos.
- **Persistencia robusta**: tres JSON (`sessions.json`, `themes.json`, `settings.json`); si un fichero
  está corrupto o es incoherente, el arranque falla con un mensaje explícito en lugar de sobrescribir.
- **Red mínima**: el frontend usa `/api` relativa (proxy de Vite en desarrollo, mismo origen en
  producción), el backend no habilita CORS y escucha en `127.0.0.1` salvo `HOST` explícito.

### Decisiones de diseño

- **Sin base de datos, a propósito**: para el volumen de una app personal, tres JSON con escritura
  atómica evitan infraestructura y permiten trabajar a fondo la concurrencia (lectura *single-flight*,
  cola de escrituras, fallo ante corrupción). El coste asumido es no tener consultas complejas ni
  concurrencia multiusuario real; si el producto creciera, una base de datos sería el siguiente paso.
- **Sin TypeScript, con contrato en runtime**: JSDoc y validadores compartidos sustituyen al
  compilador a cambio de perder comprobación estática en el editor. Se gana un contrato que protege
  también los datos que llegan por HTTP, se comparte entre frontend y backend y no añade un paso de
  build al backend; con más superficie de API, TypeScript sería la opción natural.
- **Sin router, con enrutado por hash**: tres pestañas no justifican una dependencia; el hash resuelve
  recarga, enlaces compartidos y Atrás/Adelante. Se renuncia a rutas anidadas y parámetros, algo que
  esta interfaz no necesita.
- **Cronómetro local**: el tiempo se calcula con la hora del sistema (sin deriva si la pestaña se
  oculta) y el estado vive solo en `localStorage` hasta confirmar la clase.
- **Validación en el servidor**: toda entrada del usuario se valida en el backend (fechas reales
  1990–9999 y no posteriores a hoy al crear o editar clases, duraciones de 15 a 1439 minutos,
  temáticas únicas sin distinguir mayúsculas ni tildes, nombres de 1 a 80 caracteres).

### API HTTP (resumen)

| Método y ruta | Uso |
| --- | --- |
| `GET /api/health` | Estado del servicio |
| `GET`, `POST`, `PUT /api/themes`, `DELETE /api/themes/:id` | Catálogo de temáticas; el borrado con clases exige estrategia de reasignación o borrado |
| `GET`, `POST`, `PUT /api/sessions`, `DELETE /api/sessions/:id` | Clases; filtros `from`, `to`, `themeId` y búsqueda `q` en observaciones |
| `GET /api/stats` | Métricas por periodo, racha, días libres y calendario (`period`, `date`, `heatmap`) |
| `GET`, `PUT /api/settings` | Configuración vigente hoy y guardado de una nueva versión por fecha |
| `POST /api/seed` | Carga manual de los datos de ejemplo (`204`, o `409` si ya hay clases) |

El detalle de reglas, modelo y respuestas está en [`docs/REFERENCIA.md`](docs/REFERENCIA.md).

## Calidad e ingeniería

- **1 116 tests** (`npm test`): 685 de frontend con Vitest + Testing Library + jsdom, 316 de backend con
  el runner nativo de Node y 115 de los paquetes de dominio (reglas de fechas, temáticas, contrato y
  configuración).
- **35 escenarios E2E** con Playwright + Chromium (`npm run test:e2e`): flujos de clases, temáticas,
  búsqueda, calendario, meta y días libres, cronómetro con reloj simulado, modo demo, accesibilidad y
  comprobación a 375 px sin scroll horizontal.
- **CI en GitHub Actions** ([workflow](.github/workflows/tests.yml)): en cada push y pull request a
  `main` ejecuta linter, tests y build del frontend, y en un job aparte la suite E2E completa.
- **Desarrollo dirigido por especificaciones (SDD)**: el proyecto tiene una
  [constitución](docs/constitution.md) con principios innegociables, un flujo de specs con plantillas
  y puertas de clarificación y validación ([`specs/`](specs/)), 16 specs que documentan qué se pidió,
  cómo se diseñó y qué tareas se completaron, y un registro histórico de
  [deuda técnica](DEUDA_TECNICA.md) con 70 de 70 hallazgos resueltos. Las features se validaron con
  mutaciones por reversión de reglas para comprobar que los tests fallan cuando deben.
- **Datos y secretos**: los datos de usuario viven solo en local (`backend/data/`, ignorado por Git),
  nunca en el repositorio; la demo pública usa exclusivamente datos sintéticos y efímeros.

## Cómo ejecutarlo en local

Todos los comandos de esta guía se ejecutan desde la raíz del repositorio, la carpeta que contiene
`package.json`.

### Requisitos

- **Node.js 22.12+** (rama 22), **24 LTS** o **26+**; la versión recomendada está en
  [`.node-version`](.node-version).
- **npm 10 o superior** (viene con Node.js).
- **Git** para clonar el repositorio.
- Para los tests E2E, Chromium instalado mediante Playwright (se indica más abajo).

Comprueba tu entorno antes de empezar:

```bash
node --version
npm --version
```

### 1. Clonar e instalar

```bash
git clone https://github.com/CMP2007/StudyTrack.git
cd StudyTrack
npm install
```

`npm install` instala todos los workspaces (frontend, backend y paquetes de dominio). Si quieres
reproducir exactamente las versiones del `package-lock.json`, usa `npm ci` en su lugar.

### 2. Modo desarrollo

```bash
npm run dev
```

Este comando lanza **dos procesos en paralelo** con `concurrently`:

- **Frontend**: Vite en <http://localhost:5173> con recarga en caliente. Si el puerto 5173 está ocupado,
  Vite elige el siguiente libre y lo muestra en la terminal.
- **Backend**: Express en <http://127.0.0.1:3001> con recarga automática (`node --watch`).

Abre <http://localhost:5173>: el frontend pide `/api/...` en el mismo origen y **Vite reenvía esas
peticiones al backend** según `VITE_PROXY_TARGET` (por defecto `http://localhost:3001`). El backend no
usa CORS, así que el proxy es lo que conecta ambos mundos. Para cambiar el puerto del backend:

```bash
PORT=4000 VITE_PROXY_TARGET=http://localhost:4000 npm run dev
```

Puedes definir `VITE_PROXY_TARGET` en el entorno o en un archivo `.env` en la raíz del repositorio.

**Datos y primer arranque:** la aplicación guarda sus datos en `backend/data/` (`sessions.json`,
`themes.json` y `settings.json`), una carpeta ignorada por Git que se crea al guardar la primera
información. La primera vez que abres la app sin clases verás un diálogo que ofrece cargar 17 clases de
ejemplo: no se escribe nada hasta que aceptas, y si rechazas se te volverá a preguntar en la siguiente
carga. También puedes crear tus propias temáticas y clases desde cero. Para empezar de cero más
adelante, detén la app y borra `backend/data/`.

Para detener ambos procesos pulsa `Ctrl+C`. Si solo necesitas uno de los dos lados, existen
`npm run frontend` y `npm run backend`.

### 3. Modo producción local

Así se ejecuta exactamente igual que en la demo pública, con un único proceso y sin Vite:

```bash
npm run build
npm start
```

- `npm run build` genera la interfaz optimizada en `frontend/dist/`.
- `npm start` arranca Express, que sirve **la interfaz construida y la API en el mismo origen y puerto**:
  <http://127.0.0.1:3001>.

Según la arquitectura del servidor, las rutas de navegación sin extensión devuelven `index.html`, los
recursos o rutas de API inexistentes responden `404` y, si te olvidaste de construir el frontend, las
rutas de navegación responden `503` con un mensaje explícito mientras `/api` sigue funcionando. Puedes
comprobar que todo está en marcha con:

```bash
curl http://127.0.0.1:3001/api/health
# {"status":"ok","app":"StudyTrack"}
```

Variables útiles en este modo:

- `PORT=4000 npm start` cambia el puerto (por defecto `3001`).
- `HOST=0.0.0.0 npm start` expone el servidor en la red local; úsalo solo en una red de confianza,
  porque la aplicación no tiene autenticación.

### 4. Reproducir la demo pública en local

Para probar la app como la demo de Render, con datos de ejemplo cargados automáticamente al arrancar y
sin tocar tu carpeta `backend/data/`:

```bash
npm run build
STUDYTRACK_DEMO=true STUDYTRACK_DATA_DIR=/tmp/studytrack-demo npm start
```

En Windows PowerShell:

```powershell
npm run build
$env:STUDYTRACK_DEMO = "true"
$env:STUDYTRACK_DATA_DIR = "$env:TEMP\studytrack-demo"
npm start
```

Con `STUDYTRACK_DEMO=true` (o `1`) y sin clases, el servidor carga la semilla de 17 clases sintéticas y
la configuración inicial después de validar los datos y antes de aceptar peticiones. Sin esa variable
—o con `false`— no se siembra automáticamente. `STUDYTRACK_DATA_DIR` apunta el almacén a otra carpeta
para aislar los datos; para reiniciar la demo local, detén el servidor y borra esa carpeta. En
desarrollo (`npm run dev`) no se define `STUDYTRACK_DEMO` por defecto.

### 5. Ejecutar los tests y el linter

```bash
npm test          # tests de backend, frontend y paquetes de dominio (1 116 en total)
npm run lint      # ESLint sobre todo el monorepo
npm run build     # comprueba que el frontend de producción compila
```

Los tests E2E se ejecutan aparte porque levantan servidores propios (puertos 3101 y 5174) y usan el
almacén desechable `e2e/.data`, sin leer ni escribir `backend/data`:

```bash
npx playwright install chromium   # solo la primera vez
npm run test:e2e                  # 35 escenarios en Chromium
```

La suite E2E cubre los flujos completos en un navegador real y tarda más que los tests unitarios; por
eso no forma parte de `npm test`.

### 6. Uso en Windows sin entorno de desarrollo

Si solo quieres usar StudyTrack en Windows con doble clic, sin abrir una terminal ni WSL, el proyecto
incluye un lanzador en `scripts\local\` escrito en PowerShell y VBScript. Desde la raíz del repositorio:

- `scripts\local\install.vbs` instala y construye la aplicación con una ventana de progreso y crea los
  accesos directos `StudyTrack`, `Instalar StudyTrack` y `Desinstalar StudyTrack`.
- `scripts\local\studytrack.vbs` alterna entre iniciar y detener la aplicación y guarda los datos en
  `%LOCALAPPDATA%\StudyTrack\data`.
- `scripts\local\uninstall.vbs` detiene la aplicación si está en marcha y elimina las dependencias, el
  build y los datos locales.

La instalación, el uso y la solución de problemas están documentados en
[`scripts/local/README.md`](scripts/local/README.md).

### Problemas frecuentes

- **La demo de Render tarda en abrir**: es el arranque en frío del plan gratuito; espera hasta un minuto
  y recarga.
- **Un puerto está ocupado**: en desarrollo Vite elige otro puerto automáticamente; para el backend usa
  `PORT` y `VITE_PROXY_TARGET` como se indicó arriba.
- **El arranque falla por datos inválidos**: la app valida los JSON guardados y no los sobrescribe. El
  mensaje indica el archivo o campo afectado; corrige o elimina el fichero en `backend/data/` (o en tu
  `STUDYTRACK_DATA_DIR`).
- **Los E2E fallan porque falta el navegador**: ejecuta `npx playwright install chromium`.
- **No aparecen datos de ejemplo**: en desarrollo es intencional; acepta el aviso inicial o arranca
  con `STUDYTRACK_DEMO=true`.

## Estructura del proyecto

```text
.
├── backend/src/            Express: app, errores, configuración y servidor
│   ├── sessions/           Clases: repositorio, validación, servicio y rutas
│   ├── themes/             Catálogo de temáticas
│   ├── settings/           Configuración diaria versionada (meta y días libres)
│   ├── stats/              Racha, periodos, temáticas del periodo y calendario
│   ├── seed/               Semilla de datos de ejemplo y carga manual
│   ├── startup/            Validación de datos, siembra demo y arranque
│   ├── storage/            Escritura atómica de los JSON
│   ├── static/             Servido del frontend construido
│   └── middleware/         Registro de peticiones
├── frontend/src/           React
│   ├── api/                Cliente HTTP y ApiError
│   ├── components/         Modal, Tabs, Card, ErrorBoundary…
│   ├── context/            Versiones para refresco de datos
│   ├── hooks/              Hooks genéricos
│   ├── live/               Cronómetro de clase en vivo
│   ├── navigation/         Pestañas y ruta por hash
│   ├── seed/               Aviso de datos de ejemplo
│   ├── sessions/           Formulario, historial, filtros y notas
│   ├── settings/           Formulario de meta y días libres
│   ├── stats/              Tarjetas, calendario y estadísticas
│   ├── themes/             Selector y gestor de temáticas
│   └── styles/             Hojas CSS por responsabilidad con tokens
├── packages/               Reglas de dominio compartidas, sin dependencias
│   ├── domain-constants/   Límites, periodos y valores por defecto
│   ├── domain-contracts/   Contrato de la API y validadores en runtime
│   ├── domain-dates/       Validación, comparación y recorte de rangos de fecha
│   ├── domain-settings/    Meta, días libres, vigencias y racha
│   └── domain-themes/      Normalización, duplicados y orden de temáticas
├── e2e/                    Suite Playwright y configuración de sus servidores
├── scripts/local/          Lanzador local de Windows (PowerShell + VBScript)
│   ├── install.vbs         Instala, construye y crea los accesos directos
│   ├── studytrack.vbs      Inicia o detiene la aplicación con doble clic
│   ├── uninstall.vbs       Desinstala y limpia los datos locales
│   └── README.md           Instalación, uso y solución de problemas
├── docs/                   Constitución, referencia técnica y capturas
├── specs/                  Especificaciones SDD (001–016)
└── render.yaml             Blueprint de Render
```

## Documentación

| Documento | Contenido |
| --- | --- |
| [`docs/REFERENCIA.md`](docs/REFERENCIA.md) | Referencia oficial: funcionalidades detalladas, reglas de negocio, modelo, API, despliegue y lanzador Windows |
| [`docs/constitution.md`](docs/constitution.md) | Principios innegociables del proyecto |
| [`AGENTS.md`](AGENTS.md) | Guía operativa para agentes: capas, convenciones, comandos y flujo de trabajo |
| [`specs/`](specs/) | Especificaciones de las 16 features del proyecto (qué, cómo y tareas) |
| [`MEMORY.md`](MEMORY.md) | Diario de decisiones, cambios y aprendizajes entre sesiones |
| [`DEUDA_TECNICA.md`](DEUDA_TECNICA.md) | Registro histórico de la auditoría de calidad (70/70 resuelta) |
| [`scripts/local/README.md`](scripts/local/README.md) | Instalación, uso y desinstalación del lanzador de Windows |

## Alcance y autoría

StudyTrack es un proyecto personal de portafolio con la v1 cerrada. El alcance es de uso individual:
no hay cuentas ni sincronización entre dispositivos, y la demo pública es compartida y efímera. El
desarrollo combinó implementación asistida por agentes («vibe coding» supervisado) con dirección y
validación humana:

**Delegado a los agentes**

- Implementar features acotadas a partir de specs aprobadas: código, tests y documentación.
- Iterar sobre fallos de lint y tests y explorar alternativas dentro de una tarea.
- Redactar borradores de documentación y preparar capturas de la interfaz.

**Dirigido y validado por mí**

- Arquitectura del monorepo con npm workspaces, separación de capas y paquetes de dominio.
- Contrato de datos en runtime y reglas compartidas entre frontend y backend.
- Metodología SDD: constitución, specs, plantillas y puertas de clarificación y validación.
- Configuración de los agentes: `AGENTS.md`, MCP, skills versionadas en `.agents/skills/`, comandos de
  `.opencode/commands/` y orquestación de contexto/modelos y proveedores.
- Revisión de diffs, decisiones de alcance, tests y mutaciones por reversión; despliegue y demo.

**Autor:** [CMP2007](https://github.com/CMP2007).
