# Spec 016 — Modo producción, demo pública y uso local sin entorno de desarrollo

> Origen: petición del mantenedor (portafolio y uso diario)
> Estado: aprobada (2026-12-15)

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
- **Puerto local preferido**: 27431. Es el primer puerto que intenta el lanzador local.
- **Lista de puertos locales**: 27431–27435, en ese orden. Se usan para evitar choques con herramientas y proyectos habituales.
- **Respuesta de StudyTrack**: HTTP 200 con el cuerpo `{ status: 'ok', app: 'StudyTrack' }` en la comprobación de salud.
- **Siembra automática**: carga de datos de ejemplo al arrancar, solo con el modo demo activo y sin clases. No incluye la carga manual de datos de ejemplo.
- **Estado del lanzador**: PID, puerto y hora de inicio guardados en `%LOCALAPPDATA%\StudyTrack\` para reconocer el servidor local y detenerlo con seguridad.
- **Escritura**: alta, edición o borrado de clases, temáticas o configuración.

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
- RF-11: SI un visitante supera 60 escrituras en 5 minutos desde la misma IP real del visitante, ENTONCES EL SISTEMA responde con un error explícito de límite y no modifica los datos.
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

## Requisitos no funcionales

- NFR-1: Sin dependencias nuevas; se mantienen las versiones exactas y el stack actual.
- NFR-2: El demo y el uso local usan la misma interfaz construida; no hay dos implementaciones.
- NFR-3: El servidor local escucha solo en la interfaz de loopback; el alojado escucha en la interfaz pública que exige el proveedor.
- NFR-4: El demo público solo contiene datos sintéticos, sin datos personales ni secretos, y aplica un límite de escrituras.
- NFR-5: Antes de aceptar peticiones, el arranque valida los datos guardados y, si corresponde, carga la semilla del demo.
- NFR-6: Los mensajes nuevos están en español y no se alteran la accesibilidad ni el comportamiento responsive existentes.
- NFR-7: Se acepta y documenta que el demo puede tardar hasta un minuto en despertar tras un periodo de inactividad.
- NFR-8: Los datos locales existentes no se migran ni se envían al demo; el modo demo solo actúa sobre el almacén efímero del alojamiento.
- NFR-9: Los datos de ejemplo ocupan entre 15 y 20 clases en total, no crecen con el tiempo y se distribuyen con pocos registros por periodo en lugar de cientos.
- NFR-10: El arranque de producción se cubre con un test de humo automatizado que usa un almacén temporal, un directorio estático temporal y un puerto libre, sin depender de `frontend/dist` ni de servicios externos.
- NFR-11: La CI ejecuta `npm run build` además de lint, tests y E2E; no se añaden runners ni dependencias nuevas.
- NFR-12: El límite de escrituras solo confía en `X-Forwarded-For` cuando el modo demo está activo y se configura exactamente un proxy; en desarrollo y en local no se confía en esa cabecera.
- NFR-13: El demo usa almacenamiento efímero: cada reinicio, redeploy o spin-down pierde los JSON y la semilla vuelve a poblar. Las escrituras usan archivos temporales y renombrado atómico para no dejar un JSON a medias.

## Casos límite

- La interfaz construida no existe o está incompleta.
- Se pide una ruta desconocida de la API y una ruta desconocida que no es de la API.
- El demo arranca sin clases, con clases, o con temáticas pero sin clases.
- La semilla del demo falla al escribir.
- Falla la escritura de la configuración inicial y queda pendiente reintentar la siembra.
- Se alcanza el límite de escrituras y se vuelve a intentar dentro de la ventana.
- Se envía `X-Forwarded-For` falso en local o en el demo.
- El servidor local ya está en marcha en el puerto preferido.
- El servidor local ya está en marcha en un puerto de reserva por un choque anterior.
- El puerto preferido está libre.
- El puerto preferido está ocupado por otro proceso o servicio.
- Todos los puertos de la lista local están ocupados.
- El fichero que guarda el puerto elegido no existe, está corrupto o apunta a un servidor que ya no responde.
- El PID guardado fue reutilizado por otro proceso.
- El arranque local falla antes de escribir el log o durante la espera de la salud.
- Se intenta detener la aplicación local cuando no está en marcha.
- Node no está disponible en el equipo local.
- La ruta del proyecto local contiene espacios.
- El demo se reinicia, se redespliega o se duerme y pierde los cambios de los visitantes.
- Varios visitantes escriben a la vez en el demo.
- La versión de Node del alojamiento no coincide con la local.
- Se abre un enlace profundo a una pestaña.
- La semilla se carga en enero, en un cambio de año o en un año bisiesto.
- La semilla se carga cuando ya hay configuración guardada pero no clases.
- La semilla se carga en un día que ya es día libre fijo.

## Fuera de alcance

- Autenticación, cuentas de usuario y modo de solo lectura.
- Persistencia real en el demo: disco persistente, base de datos, copias de seguridad o varias instancias.
- Aviso visible de «demo» o botón para restablecer los datos.
- Dominio propio, PWA, funcionamiento sin conexión y configuración manual de HTTPS.
- Empaquetado de escritorio con Electron, Tauri o contenedores.
- Cambios en la integración continua más allá de añadir el paso de build; no se añaden runners ni dependencias nuevas.
- Cambios en la interfaz, en las reglas de negocio o en los datos existentes.
- Concurrencia optimista entre visitantes: se mantiene el comportamiento actual de última escritura gana.

## Criterios de finalización

- RF-1 a RF-11, RF-18 y RF-19 a RF-22 cubiertos por tests automatizados, incluido un test de humo del arranque de producción.
- La semilla contiene entre 15 y 20 clases en total y sigue cubriendo todos los periodos.
- RF-12 a RF-17 y RF-23 a RF-24 comprobados con una lista manual en el equipo local.
- `npm test`, `npm run lint`, `npm run build` y `npm run test:e2e` en verde desde la raíz y en la CI.
- La demo pública abre poblada salvo que falle la semilla (RF-10), permite interactuar y conserva el comportamiento de la aplicación.
- El modo de desarrollo actual sigue funcionando sin cambios.
- Cada test nuevo falla sin el cambio (rojo → verde); la mutación se comprueba en la verificación de cierre.
- La enmienda de la constitución necesaria para el demo público está aprobada y registrada.

## Dudas abiertas

- [NO BLOQUEANTE] ¿Se añade más adelante un aviso visible de demo y un botón de restablecer? Queda fuera de esta iteración.
- [NO BLOQUEANTE] ¿La acción local debe reconstruir la interfaz si el código cambió? Propuesta: no; se construye a mano y la acción avisa si falta.

## Decisiones resueltas

- Constitución: enmienda aprobada el 2026-12-15 (versión 1.3.1). El demo público solo contiene datos sintéticos y efímeros, sin datos personales, con límite de escritura. La línea «Sin CI» se actualizó para reflejar la CI existente.
- La demo abre poblada salvo fallo de la semilla (RF-10).
- La regla de siembra se actualiza: los datos de ejemplo solo se cargan automáticamente al arrancar con el modo demo activo y sin clases registradas; en desarrollo y en local nunca se siembra automáticamente. La carga manual de datos de ejemplo sigue disponible como acción manual.
- La semilla escribe primero la configuración (solo si no existe), después las temáticas y por último las clases, para que un fallo no deje clases sin configuración y el siguiente arranque pueda reintentar.
- El límite de escrituras es de 60 cada 5 minutos por IP real del visitante.
- `trust proxy` se activa solo en modo demo, con valor `1`; en desarrollo y en local queda desactivado. El limitador usa `req.ip`, no lee `X-Forwarded-For` directamente.
- Para considerar disponible la interfaz basta con que exista `index.html`; si falta un asset se responde 404.
- La concurrencia entre visitantes queda documentada como «última escritura gana»; el lanzador comprueba también la versión mínima de Node.
- La comprobación de salud del lanzador valida el cuerpo `{ status: 'ok', app: 'StudyTrack' }` y comprueba si el puerto está ocupado antes de arrancar.
- Verificación: test de humo automatizado del arranque de producción en `npm test` (sin navegador, build real ni red externa), `npm run build` añadido a la CI, y Render y el lanzador de Windows con lista manual.
- El lanzador local usa 27431 como puerto preferido y 27432–27435 como reserva; guarda PID, puerto y hora de inicio en `%LOCALAPPDATA%\StudyTrack\` y los limpia al detener. Si usa un puerto distinto, el `localStorage` del navegador (cronómetro y periodo) empieza de cero en ese origen, pero los datos de la aplicación se conservan.
- El lanzador escribe un log claro y muestra un aviso visible si falla; antes de detener un proceso verifica que sea `node.exe`, que ejecute `backend\src\server.js`, que sea el mismo proceso por su hora de inicio y que el puerto le pertenezca.
- Render free es efímero: cada reinicio, redeploy o spin-down borra `backend/data/*.json` y la semilla vuelve a poblar. No se usa para datos reales; la escritura atómica existente evita JSON a medias.
