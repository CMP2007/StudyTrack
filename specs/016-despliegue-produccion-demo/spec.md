# Spec 016 — Modo producción, demo pública y uso local sin entorno de desarrollo

> Origen: petición del mantenedor (portafolio y uso diario)
> Estado: implementada (2026-12-18)

## Contexto y objetivo

StudyTrack solo se ejecuta hoy en modo desarrollo: la interfaz y la API viven en procesos separados y hace falta terminal, un entorno Linux y herramientas de desarrollo. El mantenedor necesita dos cosas. Primero, una demo pública enlazable desde GitHub que cualquier persona pueda abrir y usar sin instalar nada. Segundo, abrir la aplicación en su equipo con una acción del sistema operativo, sin levantar WSL, el editor ni ejecutar comandos.

La demo se aloja en un servicio que ejecuta Node, se duerme tras un periodo de inactividad y usa un almacenamiento efímero. Por eso debe arrancar siempre con datos de ejemplo y se acepta que los cambios de los visitantes se pierdan al reiniciarse la instancia. El demo es de escritura compartida: no hay cuentas ni sesiones de usuario.

Los datos locales existentes del mantenedor no se migran, no se modifican por el modo demo y no se envían al alojamiento: el demo tiene su propio almacén, separado y efímero, con datos sintéticos.

## Usuarios / actores

- **Mantenedor**: publica la demo y usa la aplicación a diario en su equipo.
- **Visitante**: reclutador, entrevistador o cliente que abre la demo desde un enlace.
- **Usuario local**: el mantenedor usando la aplicación en su equipo sin entorno de desarrollo.

## Historias de usuario

- H1: Como mantenedor quiero una URL pública con la aplicación funcionando para enseñarla en mi portafolio.
- H2: Como visitante quiero abrir la demo y encontrarla poblada y usable para probar la herramienta sin registrarme ni instalar nada.
- H3: Como usuario local quiero abrir la aplicación desde una acción del sistema operativo para usarla sin arrancar WSL, el editor ni comandos de desarrollo.

## Definiciones

- **Modo producción**: un único proceso sirve la interfaz ya construida y la API en el mismo origen.
- **Modo demo**: modo producción que carga datos de ejemplo automáticamente al arrancar si no hay clases.
- **Datos de ejemplo**: conjunto sintético de temáticas, clases y una configuración inicial con días libres, con fechas relativas al día en que se cargan y repartidas por todos los periodos de estadísticas y del calendario.
- **Datos locales**: almacén del equipo del mantenedor, independiente del demo público.
- **Dependencias de producción**: las necesarias para ejecutar la aplicación local; excluyen las usadas solo para construir, probar o analizar el código.
- **Puerto local preferido**: 27431. Es el primer puerto que intenta el lanzador local.
- **Lista de puertos locales**: 27431–27435, en ese orden. Se usan para evitar choques con herramientas y proyectos habituales.
- **Respuesta de StudyTrack**: HTTP 200 con el cuerpo `{ status: 'ok', app: 'StudyTrack' }` en la comprobación de salud.
- **Siembra automática**: carga de datos de ejemplo al arrancar, solo con el modo demo activo y sin clases. No incluye la carga manual de datos de ejemplo.
- **Estado del lanzador**: PID, puerto y hora de inicio guardados en `%LOCALAPPDATA%\StudyTrack\` para reconocer el servidor local y detenerlo con seguridad.
- **Residuos de la instalación local**: las dependencias instaladas (`node_modules\`), la interfaz construida (`frontend\dist\`) y la carpeta `%LOCALAPPDATA%\StudyTrack\`, que contiene estado, registros y datos locales.
- **Desinstalación local**: eliminación definitiva de los residuos de la instalación local y de los datos locales, sin tocar el código fuente ni las cachés compartidas del sistema.

## Requisitos funcionales (EARS)

- RF-1: CUANDO la aplicación arranca en modo producción, EL SISTEMA sirve la interfaz construida y la API desde el mismo origen y puerto.
- RF-2: CUANDO un visitante abre la dirección raíz, EL SISTEMA muestra la interfaz con la pestaña Inicio.
- RF-3: CUANDO un visitante abre una dirección que identifica otra pestaña, EL SISTEMA muestra esa pestaña y conserva el comportamiento actual de navegación.
- RF-4: SI una petición solicita una ruta de la API que no existe, ENTONCES EL SISTEMA responde el error JSON habitual y no entrega la interfaz.
- RF-5: SI una petición GET o HEAD solicita una ruta de navegación sin extensión de archivo que no pertenece a la API y no existe como recurso estático, ENTONCES EL SISTEMA entrega la interfaz para que el cliente resuelva la navegación. SI la ruta tiene extensión de archivo y el recurso no existe, ENTONCES EL SISTEMA responde 404.
- RF-6: SI la interfaz construida no está disponible, ENTONCES EL SISTEMA responde con un mensaje explícito que indica que hay que construirla y mantiene la API operativa.
- RF-7: CUANDO la aplicación arranca en modo demo y no hay clases registradas, EL SISTEMA carga los datos de ejemplo antes de aceptar peticiones.
- RF-8: SI la aplicación arranca en modo demo y ya hay clases registradas, ENTONCES EL SISTEMA no modifica ni duplica datos.
- RF-9: MIENTRAS el modo demo no está activo, EL SISTEMA no carga datos de ejemplo automáticamente al arrancar; la carga manual de datos de ejemplo conserva su comportamiento.
- RF-10: SI la carga automática de datos de ejemplo falla, ENTONCES EL SISTEMA registra el fallo y sigue sirviendo la aplicación, que queda sin datos de ejemplo.
- RF-12: CUANDO el mantenedor activa la aplicación local desde una acción del sistema operativo, EL SISTEMA inicia el servidor y abre el navegador en la dirección local sin exigir terminal ni entorno de desarrollo.
- RF-13: SI el servidor local ya está en marcha en el puerto preferido o en otro de la lista de puertos locales, ENTONCES la acción solo abre el navegador en ese puerto y no inicia un segundo servidor.
- RF-14: CUANDO el mantenedor detiene la aplicación local, EL SISTEMA cierra el servidor y libera el puerto.
- RF-15: MIENTRAS la aplicación se usa localmente, EL SISTEMA guarda los datos en el equipo del mantenedor y no en el demo público.
- RF-16: SI el equipo local no tiene Node disponible o su versión no es soportada, ENTONCES la acción informa y no inicia el servidor.
- RF-17: SI el puerto preferido local está ocupado por otro proceso o por un servicio que no responde como StudyTrack, ENTONCES la acción prueba los siguientes puertos de la lista local; si encuentra StudyTrack, abre el navegador en ese puerto; si encuentra uno libre, arranca allí el servidor y abre el navegador; y si todos están ocupados, informa del conflicto y no abre el navegador.
- RF-18: MIENTRAS la aplicación se usa en el modo de desarrollo actual, EL SISTEMA conserva su comportamiento y sus comandos.
- RF-19: CUANDO se cargan datos de ejemplo, EL SISTEMA genera las fechas relativas al día actual, sin fechas futuras, de modo que haya clases en todos los periodos de estadísticas y del calendario.
- RF-20: CUANDO se cargan datos de ejemplo, EL SISTEMA incluye una configuración inicial con días libres y al menos una clase en un día libre, para que las tarjetas y secciones de días libres tengan datos.
- RF-21: SI ya existe configuración guardada al cargar datos de ejemplo, ENTONCES EL SISTEMA conserva la configuración existente y no la sobrescribe.
- RF-22: SI falla la escritura de la configuración inicial de los datos de ejemplo, ENTONCES EL SISTEMA no deja clases escritas sin esa configuración y permite reintentar la siembra en el siguiente arranque.
- RF-23: SI el estado guardado del lanzador apunta a un proceso que ya no es StudyTrack, ENTONCES la acción no detiene ese proceso, informa del estado caducado y limpia el estado guardado.
- RF-24: SI el arranque local falla, ENTONCES la acción deja un registro claro del motivo y muestra un aviso visible, sin fallar en silencio.
- RF-25: CUANDO el mantenedor ejecuta el acceso directo único (`studytrack.vbs`), EL SISTEMA alterna: si hay un servidor local en marcha reconocido por el estado guardado y `/api/health`, pide confirmación antes de detenerlo y solo lo detiene si se confirma (con «No» como opción predeterminada); en caso contrario, lo inicia.
- RF-26: CUANDO el mantenedor ejecuta el script de instalación (`install.vbs`), EL SISTEMA comprueba Node y npm, instala las dependencias necesarias para construir la interfaz, construye el frontend y retira después las dependencias de desarrollo para dejar solo las de producción, muestra un indicador visual de cada fase, registra la salida y avisa del resultado o del fallo.
- RF-31: CUANDO termina la instalación local, EL SISTEMA deja instaladas solo las dependencias de producción y conserva la interfaz construida, de modo que el arranque local no necesita las dependencias de desarrollo.
- RF-32: SI la retirada de dependencias de desarrollo falla, ENTONCES EL SISTEMA registra el motivo, informa del fallo y no da la instalación por completada.
- RF-27: BAJO carga alta de CPU o memoria, EL SISTEMA reintenta las comprobaciones de salud con márgenes amplios, tolera hasta 5 s de diferencia en la hora de inicio y espera hasta 15 s a que el proceso detenido libere el puerto.
- RF-28: AL iniciar el servidor local, EL SISTEMA rota los logs a `.prev.log` y arranca Node con `--max-old-space-size=192`.
- RF-29: MIENTRAS el lanzador local inicia, detiene o instala StudyTrack, EL SISTEMA muestra un indicador visual de progreso desde el inicio de la operación hasta que termina (al menos 2 s al iniciar aunque sea rápido), sin añadir dependencias.
- RF-30: SI se ejecuta el lanzador local mientras otra operación de inicio o parada sigue en curso, ENTONCES EL SISTEMA muestra un aviso breve en la esquina inferior derecha que se cierra solo, sin tapar el indicador en curso, sin iniciar otro servidor, sin detener el proceso en curso y sin modificar el estado guardado.
- RF-33: CUANDO el mantenedor ejecuta el script de desinstalación (`uninstall.vbs`), EL SISTEMA comprueba si StudyTrack está en marcha según el estado guardado y `/api/health` y pide una confirmación con «No» por defecto que indica que se eliminarán las dependencias instaladas, el build y la carpeta local de estado, registros y datos; si se cancela, no detiene la aplicación ni elimina nada.
- RF-34: SI la aplicación está en marcha cuando se confirma la desinstalación, ENTONCES EL SISTEMA la detiene con las mismas comprobaciones de seguridad que la parada normal antes de eliminar archivos; si no puede detenerla, no elimina nada e informa del fallo.
- RF-35: CUANDO se confirma la desinstalación y la aplicación no está en marcha, EL SISTEMA elimina `node_modules\` y `frontend\dist\` del proyecto y el directorio completo `%LOCALAPPDATA%\StudyTrack\` (estado, registros y datos locales), sin modificar el código fuente ni las cachés compartidas de npm o Playwright.
- RF-36: SI algún archivo o directorio no se puede eliminar durante la desinstalación, ENTONCES EL SISTEMA informa de las rutas que permanecen, registra el motivo y no da la desinstalación por completada.
- RF-37: CUANDO termina la desinstalación, EL SISTEMA muestra un aviso con el resultado e indica que el acceso directo del escritorio y la carpeta del proyecto se borran a mano.
- RF-38: CUANDO termina una instalación local correcta, EL SISTEMA crea o actualiza con el icono de StudyTrack los accesos directos `StudyTrack` en el Escritorio (apunta a `studytrack.vbs`), e `Instalar StudyTrack` y `Desinstalar StudyTrack` en la raíz del proyecto (apuntan a `install.vbs` y `uninstall.vbs`); los archivos `.vbs` sueltos conservan el icono genérico del sistema.
- RF-39: CUANDO se abre StudyTrack en el navegador, la pestaña muestra como icono el logotipo de StudyTrack (cuaderno con reloj) en los colores de la aplicación.

## Requisitos no funcionales

- NFR-1: Sin dependencias nuevas; se mantienen las versiones exactas y el stack actual.
- NFR-2: El demo y el uso local usan la misma interfaz construida; no hay dos implementaciones.
- NFR-3: El servidor local escucha solo en la interfaz de loopback; el alojado escucha en la interfaz pública que exige el proveedor.
- NFR-4: El demo público solo contiene datos sintéticos, sin datos personales ni secretos.
- NFR-5: Antes de aceptar peticiones, el arranque valida los datos guardados y, si corresponde, carga la semilla del demo.
- NFR-6: Los mensajes nuevos están en español y no se alteran la accesibilidad ni el comportamiento responsive existentes.
- NFR-7: Se acepta y documenta que el demo puede tardar hasta un minuto en despertar tras un periodo de inactividad.
- NFR-8: Los datos locales existentes no se migran ni se envían al demo; el modo demo solo actúa sobre el almacén efímero del alojamiento.
- NFR-9: Los datos de ejemplo ocupan entre 15 y 20 clases en total, no crecen con el tiempo y se distribuyen con pocos registros por periodo en lugar de cientos.
- NFR-10: El arranque de producción se cubre con un test de humo automatizado que usa un almacén temporal, un directorio estático temporal y un puerto libre, sin depender de `frontend/dist` ni de servicios externos.
- NFR-11: La CI ejecuta `npm run build` además de lint, tests y E2E; no se añaden runners ni dependencias nuevas.
- NFR-13: El demo usa almacenamiento efímero: cada reinicio, redeploy o spin-down pierde los JSON y la semilla vuelve a poblar. Las escrituras usan archivos temporales y renombrado atómico para no dejar un JSON a medias.

## Casos límite

- La interfaz construida no existe o está incompleta.
- Se pide una ruta desconocida de la API y una ruta desconocida que no es de la API.
- El demo arranca sin clases, con clases, o con temáticas pero sin clases.
- La semilla del demo falla al escribir.
- Falla la escritura de la configuración inicial y queda pendiente reintentar la siembra.
- El servidor local ya está en marcha en el puerto preferido.
- El servidor local ya está en marcha en un puerto de reserva por un choque anterior.
- El puerto preferido está libre.
- El puerto preferido está ocupado por otro proceso o servicio.
- Todos los puertos de la lista local están ocupados.
- El fichero que guarda el puerto elegido no existe, está corrupto o apunta a un servidor que ya no responde.
- El PID guardado fue reutilizado por otro proceso.
- El arranque local falla antes de escribir el log o durante la espera de la salud.
- Se intenta detener la aplicación local cuando no está en marcha.
- Se cancela la confirmación de detener la aplicación local.
- Se ejecuta el lanzador una segunda vez mientras la primera operación de inicio o parada sigue en curso.
- Se ejecuta la instalación local sobre una copia ya instalada o con un build previo.
- La retirada de dependencias de desarrollo falla.
- El equipo local no tiene Node disponible.
- Se ejecuta la desinstalación con StudyTrack en marcha y se confirma o se cancela.
- Se ejecuta la desinstalación cuando falta `node_modules` o `frontend\dist`, o cuando ya no existe `%LOCALAPPDATA%\StudyTrack\`.
- Un archivo o directorio está en uso o sin permisos y no se puede eliminar durante la desinstalación.
- La ruta del proyecto local contiene espacios.
- El demo se reinicia, se redespliega o se duerme y pierde los cambios de los visitantes.
- Varios visitantes escriben a la vez en el demo.
- La versión de Node del alojamiento no coincide con la local.
- Se abre un enlace profundo a una pestaña.
- La semilla se carga en enero, en un cambio de año o en un año bisiesto.
- La semilla se carga cuando ya hay configuración guardada pero no clases.
- La semilla se carga en un día que ya es día libre fijo.

## Fuera de alcance

- Autenticación, cuentas de usuario, modo de solo lectura y límite de escrituras.
- Persistencia real en el demo: disco persistente, base de datos, copias de seguridad o varias instancias.
- Aviso visible de «demo» o botón para restablecer los datos.
- Dominio propio, PWA, funcionamiento sin conexión y configuración manual de HTTPS.
- Empaquetado de escritorio con Electron, Tauri o contenedores.
- Cambios en la integración continua más allá de añadir el paso de build; no se añaden runners ni dependencias nuevas.
- Cambios en la interfaz distintos del icono de la pestaña, en las reglas de negocio o en los datos existentes.
- Concurrencia optimista entre visitantes: se mantiene el comportamiento actual de última escritura gana.

## Criterios de finalización

- RF-1 a RF-10, RF-18 y RF-19 a RF-22 cubiertos por tests automatizados, incluido un test de humo del arranque de producción.
- La semilla contiene entre 15 y 20 clases en total y sigue cubriendo todos los periodos.
- RF-12 a RF-17 y RF-23 a RF-24 comprobados con una lista manual en el equipo local.
- RF-25 a RF-37 comprobados con la lista manual del lanzador en Windows: alternancia, confirmación al detener, cancelación, indicador de inicio, parada e instalación, aviso breve ante un segundo lanzamiento, fin de la instalación solo con dependencias de producción y desinstalación completa con confirmación, detención previa y aviso de fallos.
- RF-38 comprobado en Windows (accesos directos creados o actualizados con icono, destino correcto y rutas con espacios) y RF-39 con test de assets y comprobación en navegador.
- `npm test`, `npm run lint`, `npm run build` y `npm run test:e2e` en verde desde la raíz y en la CI.
- La demo pública abre poblada salvo que falle la semilla (RF-10), permite interactuar y conserva el comportamiento de la aplicación.
- El modo de desarrollo actual sigue funcionando sin cambios.
- Cada test nuevo falla sin el cambio (rojo → verde); la mutación se comprueba en la verificación de cierre.
- La enmienda de la constitución necesaria para el demo público está aprobada y registrada.

## Dudas abiertas

- [NO BLOQUEANTE] ¿Se añade más adelante un aviso visible de demo y un botón de restablecer? Queda fuera de esta iteración.
- [NO BLOQUEANTE] ¿La acción local debe reconstruir la interfaz si el código cambió? Propuesta: no; se construye a mano y la acción avisa si falta.

## Decisiones resueltas

- Constitución: enmienda aprobada el 2026-12-15 (versión 1.3.1). El demo público solo contiene datos sintéticos y efímeros, sin datos personales. La línea «Sin CI» se actualizó para reflejar la CI existente. La versión 1.4.0 (2026-12-17) retiró el límite de escritura.
- La demo abre poblada salvo fallo de la semilla (RF-10).
- La regla de siembra se actualiza: los datos de ejemplo solo se cargan automáticamente al arrancar con el modo demo activo y sin clases registradas; en desarrollo y en local nunca se siembra automáticamente. La carga manual de datos de ejemplo sigue disponible como acción manual.
- La semilla escribe primero la configuración (solo si no existe), después las temáticas y por último las clases, para que un fallo no deje clases sin configuración y el siguiente arranque pueda reintentar.
- El demo no limita escrituras (revisión del 2026-12-17). Se retiraron RF-11 y NFR-12, el limitador en memoria y el `trust proxy` del modo demo: el límite solo cubría disponibilidad, no confidencialidad ni integridad (los datos son sintéticos, sin secretos, y el almacén es efímero, así que el daño se cura al reiniciar); el contador se reiniciaba con la instancia y el límite por IP no era fiable detrás de Cloudflare y Render, porque `trust proxy = 1` no identificaba al visitante. Se acepta el riesgo residual de disponibilidad y se conserva la numeración del resto de requisitos para no invalidar referencias anteriores.
- Para considerar disponible la interfaz basta con que exista `index.html`; si falta un asset se responde 404.
- La concurrencia entre visitantes queda documentada como «última escritura gana»; el lanzador comprueba también la versión mínima de Node.
- La comprobación de salud del lanzador valida el cuerpo `{ status: 'ok', app: 'StudyTrack' }` y comprueba si el puerto está ocupado antes de arrancar.
- Ajuste del 2026-12-17: `studytrack.vbs` pasa a alternar inicio y parada mediante `toggle.ps1`; se añade `install.vbs` con `install.ps1` para `npm ci` y `npm run build`; `start.ps1`/`stop.ps1` amplían timeouts, reintentos y espera de parada, toleran 5 s en `startedAt`; los logs se rotan a `.prev.log` y Node arranca con `--max-old-space-size=192`. `stop.vbs` se mantiene como parada explícita opcional.
- Ajuste del 2026-12-17 (indicadores): `statusUi.ps1` centraliza la ventana de progreso y los diálogos; el indicador de inicio se muestra antes de comprobar el estado y se mantiene al menos 2 s para que no pase desapercibido; un segundo lanzamiento muestra un aviso breve en la esquina inferior derecha que se cierra solo en vez de un diálogo que tape el indicador; `install.ps1` muestra la fase de instalación (`npm ci` y `npm run build`); `start.ps1` omite las comprobaciones de salud en puertos libres para reducir el arranque de ~20 s a ~1 s. La confirmación de parada usa una ventana propietaria superior para no quedar detrás del navegador y `toggle.ps1` decide si la aplicación está en marcha con la salud de `/api/health`.
- Ajuste del 2026-12-18 (ventanas visibles): los `.vbs` lanzan PowerShell con `WshShell.Run(..., 0, True)` y Windows aplica `SW_HIDE` al primer `ShowWindow` del proceso; el primer `Form.Show()` no se ve aunque la ventana exista. `New-StatusForm` y el propietario de `Confirm-Stop` encadenan `Show()`, `Hide()` y `Show()` para mostrarse de verdad. El aviso breve se coloca en la esquina inferior derecha, la confirmación de parada usa un propietario `TopMost` y `Test-PortFree` consulta los listeners TCP activos (`GetActiveTcpListeners()`) además de probar el bind en `127.0.0.1`.
- Ajuste del 2026-12-18 (instalación local de producción): tras construir el frontend, la instalación retira del proyecto las dependencias de desarrollo para dejar solo las de producción (`npm ci --include=dev`, `npm run build` y `npm prune --omit=dev`). El pico de descarga y la caché de npm se conservan fuera del proyecto; el mantenedor prioriza un flujo de instalación simple desde el zip sobre un empaquetado con build previo. Si la poda falla, la instalación no se da por completada.
- Ajuste del 2026-12-18 (desinstalación y retirada de `stop.vbs`): se retiran `stop.vbs` y la opción `-StopOnly` de `toggle.ps1` porque el acceso directo único ya alterna inicio y parada y pide confirmación antes de detener. Se añade `uninstall.vbs` con `uninstall.ps1` para eliminar de forma definitiva e idempotente los residuos de la instalación local (`node_modules\`, `frontend\dist\` y `%LOCALAPPDATA%\StudyTrack\` con estado, registros y datos), con confirmación destructiva de «No» por defecto, detención segura previa si StudyTrack está en marcha y aviso de fallos. No borra el código fuente, el acceso directo ni las cachés compartidas de npm o Playwright; el mantenedor borra a mano la carpeta del proyecto y el acceso directo. La desinstalación no requiere Node ni npm porque solo elimina archivos.
- Verificación: test de humo automatizado del arranque de producción en `npm test` (sin navegador, build real ni red externa), `npm run build` añadido a la CI, y Render y el lanzador de Windows con lista manual.
- Ajuste del 2026-12-18 (logo e iconos): se adopta un logotipo SVG de cuaderno y reloj con los colores de los tokens (índigo, fondo suave y verde de meta cumplida), en `frontend/public/favicon.svg` con respaldo `favicon.ico` multimesura (16/32/48/256) enlazados en `frontend/index.html`. `install.ps1` crea o actualiza al terminar la instalación los accesos directos con `frontend\public\favicon.ico`: `StudyTrack.lnk` en el Escritorio (alterna inicio y parada) e `Instalar StudyTrack.lnk` y `Desinstalar StudyTrack.lnk` en la raíz del proyecto; los `.lnk` se ignoran en git. Los `.vbs` sueltos conservan el icono genérico del sistema y los accesos directos apuntan a `wscript.exe` con el `.vbs` entre comillas para tolerar rutas con espacios. Si falla la creación de los accesos directos, la instalación no se da por completada y lo registra.
- El lanzador local usa 27431 como puerto preferido y 27432–27435 como reserva; guarda PID, puerto y hora de inicio en `%LOCALAPPDATA%\StudyTrack\` y los limpia al detener. Si usa un puerto distinto, el `localStorage` del navegador (cronómetro y periodo) empieza de cero en ese origen, pero los datos de la aplicación se conservan.
- El lanzador escribe un log claro y muestra un aviso visible si falla; antes de detener un proceso verifica que sea `node.exe`, que ejecute `backend\src\server.js`, que sea el mismo proceso por su hora de inicio y que el puerto le pertenezca.
- Render free es efímero: cada reinicio, redeploy o spin-down borra `backend/data/*.json` y la semilla vuelve a poblar. No se usa para datos reales; la escritura atómica existente evita JSON a medias.
