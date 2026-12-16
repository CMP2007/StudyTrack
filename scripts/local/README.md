# Lanzador local de StudyTrack para Windows

Arranca y detiene StudyTrack con un acceso directo, sin abrir WSL, el editor ni una terminal.
Usa PowerShell y VBScript incluidos en Windows; no añade dependencias.

## Requisitos

- Windows 10 u 11 con Windows PowerShell 5.1.
- **Node.js 22.12.0 o superior** en el `PATH` (recomendada 22.22.2, la de `.node-version`;
  también es válida la 24 LTS). Si falta o es anterior, el lanzador lo indica y no arranca.
- Haber instalado dependencias y construido la interfaz **una vez** (o tras cambiar código) desde
  la raíz del repositorio. El lanzador no reconstruye automáticamente:

  ```powershell
  npm ci
  npm run build
  ```

  Sin `frontend\dist\index.html` avisa con un error explícito y no arranca.

## Instalación y accesos directos

1. Crea un acceso directo en el Escritorio o en Inicio apuntando a
   `scripts\local\studytrack.vbs` (Inicio) y otro a `scripts\local\stop.vbs` (Detener).
2. Opcionalmente fija ambos accesos directos a la barra de tareas o al menú Inicio.

No crea ni modifica accesos directos por sí solo. Funciona con rutas que contienen espacios.

## Uso

- **Inicio** (`studytrack.vbs`): comprueba Node y el build, busca servidores de StudyTrack ya
  activos, elige un puerto libre, arranca `backend\src\server.js` oculto, espera la salud y abre el
  navegador en `http://127.0.0.1:<puerto>`. Sin ventana ni consola.
- **Detener** (`stop.vbs`): detiene el servidor comprobando antes que el proceso guardado es
  realmente StudyTrack, libera el puerto y limpia el estado. Si no está en marcha, lo registra y
  termina sin hacer nada.
- Los `.vbs` muestran un aviso visible si el arranque o la detención fallan, además de escribir el
  motivo en el registro.

### Puertos

- Preferido: **27431**. Reserva: **27432, 27433, 27434 y 27435**, en ese orden.
- Si ya hay un StudyTrack en marcha en el puerto guardado o en otro de la lista, solo abre el
  navegador en ese puerto y no inicia un segundo servidor.
- Si el preferido está ocupado por otro proceso o un servicio que no responde como StudyTrack,
  prueba el siguiente; si encuentra StudyTrack, abre su puerto; si encuentra uno libre, arranca
  ahí; si todos están ocupados, muestra el conflicto y no abre el navegador.
- Si se usa un puerto de reserva, el origen del navegador cambia y el `localStorage` de ese origen
  (cronómetro y periodo recordado) empieza vacío, pero los datos de la aplicación se conservan.

### Datos locales

- Carpeta de datos: **`%LOCALAPPDATA%\StudyTrack\data`**. Es estable y queda fuera del repositorio,
  así que sobrevive a cambios de rama y a `git pull`. El lanzador fija `STUDYTRACK_DATA_DIR` a esa
  carpeta.
- Si vienes de WSL, copia a mano `backend/data/*.json` a esa carpeta antes de usar el acceso directo.
- El lanzador fija `HOST=127.0.0.1` y `STUDYTRACK_DEMO=false`: escucha solo en loopback y nunca
  carga la semilla automáticamente en local. Si no hay clases, la aplicación ofrece cargarlas y
  solo las escribe si lo aceptas.
- Para cambiar de datos, copia o restaura los JSON de esa carpeta con la aplicación detenida.

### Estado, registro y problemas

En `%LOCALAPPDATA%\StudyTrack\`:

- `state.json`: `{ "pid", "port", "startedAt" }` del servidor local. `startedAt` es la hora de
  inicio del proceso en UTC y sirve para detectar un PID reutilizado.
- `studytrack.log`: registro de cada arranque con versión de Node, puerto elegido, salida del
  servidor, resultado de la salud y errores claros.
- `server.stdout.log` y `server.stderr.log`: salida del proceso `node`.
- `data\`: los JSON de la aplicación.

`stop.ps1` solo detiene el proceso si el PID existe, es `node.exe`, su línea de comandos contiene
`backend\src\server.js`, la hora de inicio coincide con `startedAt` (tolerancia de 2 s), el puerto
guardado le pertenece y `/api/health` responde `{ status: 'ok', app: 'StudyTrack' }`. Si algo no
coincide, **no** mata el proceso, informa, limpia el estado caducado y muestra un aviso visible.

Problemas frecuentes:

- **Node no disponible o antiguo:** aparece un aviso y el motivo en `studytrack.log`. Instala Node
  22.12.0 o superior y comprueba `node -v`.
- **Falta el build:** ejecuta `npm ci` y `npm run build` en la raíz del repositorio.
- **Todos los puertos ocupados (27431–27435):** cierra el proceso que los esté usando; el lanzador
  no lo mata.
- **Estado caducado o PID ajeno:** `stop.ps1` no detiene ese proceso, avisa y borra `state.json`.
  La siguiente ejecución de `start.ps1` puede sobrescribir el estado si arranca.
- **El arranque falla sin ventana:** el aviso del `.vbs` y `studytrack.log` indican la causa; las
  salidas del servidor también se guardan en `server.stdout.log` y `server.stderr.log`.
- **Cambios en el código no aparecen:** reconstruye con `npm run build` y detén y vuelve a iniciar.
