# Lanzador local de StudyTrack para Windows

Arranca y detiene StudyTrack con un acceso directo, sin abrir WSL, el editor ni una terminal.
Usa PowerShell y VBScript incluidos en Windows; no añade dependencias.

## Requisitos

- Windows 10 u 11 con Windows PowerShell 5.1.
- **Node.js 22.12.0 o superior** en el `PATH` (recomendada 22.22.2, la de `.node-version`;
  también es válida la 24 LTS). Si falta o es anterior, el lanzador lo indica y no arranca.
- Dependencias instaladas y frontend construido. El script **Instalar** (`install.vbs`) ejecuta
  `npm ci --include=dev`, `npm run build` y `npm prune --omit=dev` en la raíz del repositorio, de
  modo que al terminar solo quedan las dependencias de producción y la interfaz construida. Sin
  `frontend\dist\index.html` el arranque avisa con un error explícito y no arranca.

## Instalación y accesos directos

1. Haz doble clic en `scripts\local\install.vbs` cada vez que instales el proyecto o cambies
   código que afecte al frontend. Ejecuta `npm ci --include=dev`, `npm run build` y
   `npm prune --omit=dev` con una ventana de progreso visible («Instalando StudyTrack…» y la fase
   en curso), guarda el resultado en `%LOCALAPPDATA%\StudyTrack\install.log` y avisa al terminar
   o si falla. Al finalizar retira Vite, Playwright, ESLint, Vitest y el resto de dependencias de
   desarrollo: en el proyecto quedan solo las de producción (`node_modules` pasa de unos 154 MB a
   unos 13 MB). También puedes hacerlo a mano desde la raíz:

   ```powershell
   npm ci --include=dev
   npm run build
   npm prune --omit=dev
   ```

   La instalación sigue descargando las dependencias de desarrollo durante el build y las deja en
   la caché de npm (`%LOCALAPPDATA%\npm-cache`, fuera del proyecto); si algún día necesitas
   liberar espacio, `npm cache clean --force` limpia esa caché compartida, no rompe la aplicación
   y la próxima instalación volverá a descargar lo que necesite. Si vas a ejecutar `npm test`,
   lint o E2E en Windows harán falta las dependencias de desarrollo (`npm ci`).

2. Al terminar una instalación correcta, `install.ps1` crea o actualiza estos accesos directos con
   el icono de StudyTrack (`frontend\public\favicon.ico`):
   - **`StudyTrack`** en el Escritorio: apunta a `scripts\local\studytrack.vbs` y **alterna**
     entre iniciar y detener la aplicación según su estado; no hace falta un segundo acceso para
     detener.
   - **`Instalar StudyTrack`** y **`Desinstalar StudyTrack`** en la raíz del proyecto: apuntan a
     `scripts\local\install.vbs` y `scripts\local\uninstall.vbs`.

   Los `.lnk` generados se ignoran en git (`*.lnk`). Los archivos `.vbs` sueltos conservan el
   icono genérico de VBScript; el icono del logo se ve en los accesos directos. Si mueves la
   carpeta del proyecto, vuelve a ejecutar `install.vbs` para regenerarlos con las rutas nuevas.
   Funciona con rutas que contienen espacios.

## Uso

- **Alternar** (`studytrack.vbs` → `toggle.ps1`): si StudyTrack está en marcha según
  `state.json` y `/api/health`, pide confirmación antes de detenerla; en cualquier otro caso
  ejecuta el arranque. El indicador de progreso aparece desde el primer momento («Comprobando
  StudyTrack…», «Iniciando StudyTrack…» o «Deteniendo StudyTrack…») y, si el arranque termina
  rápido, se mantiene visible al menos dos segundos para que se pueda ver.
- **Confirmación al detener**: el diálogo indica el puerto en marcha y tiene **No** como opción
  predeterminada. Si se cancela, no se toca el servidor.
- **Un solo lanzamiento a la vez**: un mutex de Windows impide que un segundo doble clic durante
  un inicio o una parada ejecute otro proceso. Muestra un aviso breve en la esquina inferior
  derecha que se cierra solo para no tapar el indicador en curso y no modifica el estado ni
  arranca un segundo servidor.
- **Arrancar** (`start.ps1`): comprueba Node y el build, busca servidores de StudyTrack ya
  activos (solo consulta la salud en puertos ocupados, no en los libres), elige un puerto libre,
  arranca `backend\src\server.js` oculto, espera la salud y abre el navegador en
  `http://127.0.0.1:<puerto>`. Sin consola.
- **Detener** (`stop.ps1`): detiene el servidor comprobando antes que el proceso guardado es
  realmente StudyTrack, libera el puerto y limpia el estado. Si no está en marcha, lo registra y
  termina sin hacer nada. La parada se pide desde `studytrack.vbs` confirmando la detención; no
  hay un acceso directo aparte para forzarla.
- Los `.vbs` muestran un aviso visible si el arranque, la detención, la instalación o la
  desinstalación fallan, además de escribir el motivo en el registro. El indicador visual usa
  Windows Forms incluido en Windows; no añade dependencias.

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
- El servidor se lanza con `--max-old-space-size=192` para acotar el heap de V8 en equipos con
  poca memoria.
- Para cambiar de datos, copia o restaura los JSON de esa carpeta con la aplicación detenida.

### Desinstalación

`scripts\local\uninstall.vbs` elimina StudyTrack de forma definitiva. No necesita Node ni npm y
está pensado solo para cuando vayas a dejar de usar la aplicación en ese equipo:

- Comprueba si StudyTrack está en marcha (estado guardado y `/api/health`) y pide confirmación
  con **No** como opción predeterminada, avisando de que se borrarán también los datos locales.
  Si se pulsa **No**, no detiene ni elimina nada.
- Si está en marcha y se confirma, la detiene con las mismas comprobaciones de seguridad que
  `stop.ps1`; si no puede detenerla, no borra nada e informa del fallo.
- Elimina `node_modules\`, `frontend\dist\` y la carpeta completa `%LOCALAPPDATA%\StudyTrack\`
  (estado, registros, datos locales y logs temporales de npm).
- Se puede ejecutar dos veces sin error: si una ruta ya no existe, la ignora. Si algún archivo
  está bloqueado o no se puede borrar, muestra las rutas que permanecen y termina con error sin
  dar la desinstalación por completada.
- No borra el código fuente, los accesos directos ni las cachés compartidas de npm o Playwright.
  Al terminar bien, borra a mano el acceso directo `StudyTrack` del Escritorio y la carpeta del
  proyecto (que incluye `Instalar StudyTrack` y `Desinstalar StudyTrack`).

### Estado, registro y problemas

En `%LOCALAPPDATA%\StudyTrack\`:

- `state.json`: `{ "pid", "port", "startedAt" }` del servidor local. `startedAt` es la hora de
  inicio del proceso en UTC y sirve para detectar un PID reutilizado.
- `studytrack.log`: registro de cada arranque con versión de Node, puerto elegido, salida del
  servidor, resultado de la salud y errores claros.
- `studytrack.prev.log`: copia del registro de la ejecución anterior, si tenía contenido.
- `server.stdout.log` y `server.stderr.log`: salida del proceso `node`; se rotan a
  `server.stdout.prev.log` y `server.stderr.prev.log` al arrancar.
- `install.log` e `install.prev.log`: salida de `install.vbs` (`npm ci --include=dev`,
  `npm run build` y `npm prune --omit=dev`).
- `install.npm.*.log`, `install.build.*.log` e `install.prune.*.log`: salida temporal de cada
  fase de instalación.
- `uninstall.log`: motivo de un fallo o de una cancelación de la desinstalación; se borra con la
  carpeta cuando la desinstalación termina bien.
- `data\`: los JSON de la aplicación.

Los registros se rotan al iniciar (se conserva como `.prev.log` la última ejecución), así que no
crecen indefinidamente entre arranques. Durante una ejecución muy larga el tamaño depende de las
peticiones registradas por el servidor.

`stop.ps1` solo detiene el proceso si el PID existe, es `node.exe`, su línea de comandos contiene
`backend\src\server.js`, la hora de inicio coincide con `startedAt` (tolerancia de 5 s), el puerto
guardado le pertenece y `/api/health` responde `{ status: 'ok', app: 'StudyTrack' }`. La
comprobación de salud se reintenta hasta 3 veces con espera de 3 s por intento para tolerar
equipos saturados. Si algo no coincide, **no** mata el proceso, informa, limpia el estado
caducado y muestra un aviso visible.

Problemas frecuentes:

- **Node no disponible o antiguo:** aparece un aviso y el motivo en `studytrack.log` o
  `install.log`. Instala Node 22.12.0 o superior y comprueba `node -v`.
- **Falta el build:** ejecuta `install.vbs` (o `npm ci --include=dev`, `npm run build` y
  `npm prune --omit=dev` en la raíz).
- **No aparecen los accesos directos con icono:** se crean al final de `install.vbs`; si el
  Escritorio o el icono no están disponibles, la instalación termina con error y el motivo queda
  en `install.log`. Los `.vbs` sueltos no llevan icono personalizado; úsalo desde un acceso
  directo.
- **La desinstalación deja archivos:** cierra los programas que los estén usando y vuelve a
  ejecutar `uninstall.vbs`; el aviso indica las rutas que permanecen y el motivo queda en
  `uninstall.log` mientras la carpeta siga existiendo.
- **Todos los puertos ocupados (27431–27435):** cierra el proceso que los esté usando; el lanzador
  no lo mata.
- **Estado caducado o PID ajeno:** `stop.ps1` no detiene ese proceso, avisa y borra `state.json`.
  La siguiente ejecución de `start.ps1` puede sobrescribir el estado si arranca.
- **El arranque falla sin ventana:** el aviso del `.vbs` y `studytrack.log` indican la causa; las
  salidas del servidor también se guardan en `server.stdout.log` y `server.stderr.log`.
- **Cambios en el código no aparecen:** ejecuta `install.vbs` y vuelve a alternar con
  `studytrack.vbs`.
- **Segundo doble clic durante el inicio o la parada:** aparece un aviso breve que se cierra solo
  para esperar; no se lanza otro servidor ni se modifica el estado. Espera a que termine la
  operación en curso.
- **Cancelar la detención:** si se pulsa **No** en la confirmación, el servidor sigue en marcha
  y no se modifica nada.
- **No aparece el indicador de progreso:** Windows Forms podría no estar disponible en el equipo;
  el lanzador lo registra en `studytrack.log`, `install.log` o `uninstall.log` y la operación
  continúa igualmente. El aviso final de error, de instalación completada o de desinstalación
  completada sigue apareciendo.

Nota de mantenimiento: los `.vbs` lanzan PowerShell con `WshShell.Run(..., 0)` (ventana oculta).
Windows aplica ese `SW_HIDE` al primer `ShowWindow` del proceso, así que el primer `Show()` de un
formulario no llega a verse aunque no dé error. Por eso `New-StatusForm` y `New-DialogOwner`
(usado por `Confirm-Stop`, `Confirm-Uninstall` y `Show-ErrorDialog`) hacen `Show()`, `Hide()` y
`Show()`; no quitar ese segundo `Show()`.
