# Referencia técnica de StudyTrack

Documentación oficial de funcionalidades, reglas de dominio, modelo y API de StudyTrack.
Para la presentación del proyecto, capturas y puesta en marcha, consulta el [README](../README.md).

## Entorno y ejecución

El arranque local (requisitos, desarrollo, build de producción y tests) se explica paso a paso
en el [README](../README.md#cómo-ejecutarlo-en-local). Variables de entorno soportadas:

| Variable | Ámbito | Por defecto | Uso |
| --- | --- | --- | --- |
| `PORT` | Backend | `3001` | Puerto HTTP del servidor. |
| `HOST` | Backend | `127.0.0.1` | Interfaz de escucha; `0.0.0.0` lo expone en la red. |
| `STUDYTRACK_DATA_DIR` | Backend | `backend/data` | Directorio de los JSON de datos. La suite E2E usa `e2e/.data`. |
| `STUDYTRACK_DEMO` | Backend | desactivado | Con `true` o `1` siembra datos de ejemplo al arrancar si no hay clases. |
| `VITE_PROXY_TARGET` | Frontend (dev) | `http://localhost:3001` | Destino del proxy de Vite para `/api`; también se lee del `.env` de la raíz. |

En desarrollo `STUDYTRACK_DEMO` no se define (o queda en `false`): no hay siembra automática. El modo
demo solo se activa con `STUDYTRACK_DEMO=true` o `1` y está pensado para el despliegue público.

## Funcionalidades

- **Catálogo de temáticas**: cada temática tiene un identificador estable y un nombre único; se crea,
  renombra y elimina desde la gestión de temáticas (botón «Temáticas» en la cabecera).
- Registrar clases eligiendo la temática del catálogo, con fecha (no posterior a hoy), duración (horas y minutos, o solo
  una parte) y observaciones. La temática se puede crear sin salir del formulario con el botón «+».
  Antes de guardar, el formulario comprueba la duración con las mismas reglas del servidor (entre
  15 minutos y 23:59) y anuncia el error asociado al campo que hay que corregir, sin perder el
  resto de lo escrito.
- **Cronómetro de clases en vivo**: desde «Registrar clase en vivo» se elige la temática y una nota
  opcional; un panel flotante junto a la cabecera cuenta el tiempo, se puede pausar, reanudar,
  descartar con confirmación o finalizar para revisar y guardar la clase. Sigue contando al cambiar
  de pestaña y se restaura en pausa al recargar. No crea ninguna clase hasta confirmar el formulario
  final y no envía el cronómetro al servidor.
- Al eliminar una temática con clases se pregunta si reasignarlas a otra temática o eliminarlas junto
  con ella.
- **Inicio**: selector de fecha de referencia alineado a la derecha, que enfoca «Meta del día» y el calendario; meta diaria configurable, racha actual y récord, horas de la semana con la materia más estudiada, días con meta cumplida, días perdidos, tarjeta de días libres (cuando hay cupo) y porcentaje global de cumplimiento de la meta, siempre en la última tarjeta. Las tarjetas comparten tamaño por fila y, al elegir una fecha, solo «Meta del día» usa los datos de ese día mientras el resto se atenúa. Incluye calendario de actividad (heatmap). El calendario adapta el tamaño de sus recuadros al periodo elegido (semana, 2 semanas, mes, 3/6/12 meses y año), aprovecha el ancho del panel sin desbordar (2 semanas usa el 78 % y el mes tiene un tope de 36 px) y resalta el día de hoy con un borde propio. Rotula los días de la semana (cabecera de columnas en semana, 2 semanas y mes; columna a la izquierda en los periodos agrupados por mes) y, en el mes, reparte las semanas en dos por fila; en los periodos de varios meses cada día se queda en su mes aunque la columna semanal quede incompleta. El rango elegido se recuerda entre visitas.
- **Meta y días libres configurables**: la rueda de «Meta de hoy» abre un formulario emergente para fijar la meta (horas y minutos), el cupo semanal de días libres (0–6) y los días fijos, que se eligen con botones conmutables. Al guardar se crea una versión con vigencia del día actual y se aplica al instante en Inicio y Estadísticas; el pasado no se recalcula. Un día libre con meta suma a la racha y, sin meta, no la rompe; los días libres se indican siempre en la tarjeta y en el calendario.
- **Historial**: listado completo con filtros por fecha, por temática y búsqueda en las observaciones; editar y eliminar (con confirmación). Las observaciones se muestran en una línea con desvanecido y el control «Mostrar más»/«Mostrar menos» debajo cuando no caben; la vista expandida conserva los saltos de línea y el control solo aparece si el texto no cabe.
- **Estadísticas**: horas por periodo (día, semana, 2 semanas, mes, 3/6/12 meses, año natural y «Todos los registros»), horas promedio por día activo y por día total, días que alcanzaron su meta con la mejor racha, días perdidos, cumplimiento de la meta con el desglose de días sin meta y días perdidos, horas por temática con su porcentaje, clase más larga y días libres del periodo. El selector distingue «Últimos 12 meses» de «Año natural»; con «Todos los registros» se oculta la fecha de referencia, el calendario no ofrece ese periodo y todas las tarjetas abarcan el histórico. El periodo elegido se recuerda entre visitas.
- **Direcciones de pestaña**: cada pestaña tiene una URL propia (`#/inicio`, `#/historial` y `#/estadisticas`).
  Se puede recargar o compartir el enlace de una pestaña y Atrás/Adelante recorren las pestañas
  visitadas; una dirección vacía o desconocida abre Inicio sin dejar una entrada inútil. Los filtros y
  la fecha de referencia no se guardan en la URL ni se recuerdan; el periodo elegido en Inicio y
  Estadísticas se recuerda en el navegador (localStorage).
- **Datos de ejemplo**: si la aplicación está vacía, se ofrece cargarlos; no se escriben hasta que el
  usuario los acepta y nunca se mezclan con clases existentes. En el modo demo público se cargan
  automáticamente al arrancar sin clases (ver «Datos de ejemplo»).
- **Accesibilidad y móvil**: los controles tienen un anillo de foco visible solo al navegar con
  teclado (los campos, selects y áreas de texto lo muestran siempre); en la nota reducida el lector
  de pantalla anuncia solo el texto visible; y ninguna vista ni diálogo genera scroll horizontal a
  375 px.
- **Icono**: la pestaña del navegador muestra el logotipo de StudyTrack (cuaderno con reloj) y los
  accesos directos locales de Windows usan el mismo icono.

## Reglas de negocio

- La **meta diaria** es configurable entre 15 y 1439 minutos (23:59); sin configuración guardada vale 180 minutos (3 h). Se guarda como versiones con fecha de vigencia: cada día usa la meta vigente en su fecha y el pasado no se recalcula. Una meta de 600 minutos o más muestra un aviso no bloqueante de salud.
- Un **día con meta cumplida** es el que alcanza la meta vigente en su fecha (aunque sean varias clases). El **calendario** alcanza su máxima intensidad al llegar a la meta; los niveles intermedios son 1/3 y 2/3 de esa meta, redondeados al minuto.
- La **racha** son días consecutivos en los que se **cumplió la meta diaria**. Si hoy aún no se llega a la meta, la racha sigue viva hasta fin del día. Un día libre no cumplido se salta: no suma ni rompe. La **mejor racha** usa la misma regla y es el máximo histórico.
- **Días libres**: el cupo semanal va de 0 a 6 e incluye los fijos y los sueltos. Los fijos se marcan por día de la semana; los sueltos se consumen automáticamente cada semana natural (lunes–domingo), en orden cronológico, entre los días no fijos anteriores a hoy que no alcanzaron su meta. Hoy y el futuro no consumen; el cupo se reinicia cada lunes. Un día libre con meta cuenta como meta cumplida; sin meta, no rompe la racha.
- **Primer registro** es la fecha de la clase más antigua cuya fecha no sea futura. Si no hay clases con fecha pasada o de hoy, no hay histórico que evaluar y días perdidos y cumplimiento quedan a cero.
- Un **día perdido** es un día no libre, ya terminado y posterior al primer registro que no tiene clases ni alcanzó la meta. No cuentan los días libres, los futuros, los anteriores al primer registro ni hoy sin clases. Un **día sin meta** es un día con actividad no libre que no alcanzó la meta.
- Son **días computables** para el cumplimiento los días con meta cumplida, los días sin meta y los días perdidos. Quedan fuera los días libres sin meta, los anteriores al primer registro y los futuros. El **porcentaje de cumplimiento** es días con meta cumplida dividido entre días computables, de 0 % a 100 % y redondeado al entero más cercano; el de detalle de Estadísticas se redondea igual y muestra «<1 %» cuando hay días pero el entero redondeado es 0.
- **Hoy** entra en días perdidos y cumplimiento solo si ya tiene al menos una clase: con clases y sin meta cuenta como día sin meta; sin clases se espera a que termine el día. Un día libre sin meta no cuenta como perdido ni como sin meta; un día libre con meta cuenta como computable.
- Las **clases con fecha futura preexistentes** se conservan y se listan en `/api/sessions`, pero no se cuentan como primer registro ni en ninguna métrica histórica o de periodo (días con actividad, perdidos, cumplimiento, horas, promedios, temáticas, clase más larga, días libres, racha ni calendario). Al crear o editar una clase, la fecha no puede ser posterior a hoy.
- En **«Todos los registros»** los días perdidos y el cumplimiento abarcan desde el primer registro hasta hoy, incluidos los días transcurridos posteriores a la última clase, igual que en Inicio; las horas, promedios, temáticas, clase más larga y días libres del periodo mantienen su cálculo entre la primera y la última clase elegible.
- Un día libre se indica siempre: en la tarjeta «Meta de hoy» («Día libre» o «Día libre con meta cumplida») y en el calendario (texto accesible «día libre» e indicación visual).
- Cada clase dura como **mínimo 15 minutos** y como **máximo 23:59** (`durationMinutes`, 1439).
- La duración se puede enviar como **horas + minutos**, **solo horas** o **solo minutos**; la parte
  ausente (no enviada, `null` o cadena vacía) vale `0`.
- Al **editar sin enviar horas ni minutos**, se conserva la duración actual; si está fuera del rango
  válido se ajusta al límite más cercano (15 o 1439), sin aviso.
- Enviar `durationMinutes` directamente no se acepta: se ignora; si también llegan horas o minutos,
  mandan horas y minutos.
- El **nombre de la temática** es obligatorio, se recorta en los extremos y admite de 1 a 80
  caracteres; se conserva tal como lo escribe el usuario. Dos nombres que coinciden al recortar
  espacios y al ignorar mayúsculas y tildes son la misma temática: no se permite duplicarlos.
- Cada clase **debe** asociarse a una temática del catálogo por su `themeId`; el nombre que se muestra
  se toma siempre del catálogo, así que un renombrado se refleja en historial y estadísticas.
- La **fecha** debe ser una fecha real en formato `YYYY-MM-DD`, entre `1990-01-01` y
  `9999-12-31`; se rechaza con `400` si no lo es (no se recorta la entrada del usuario). Al crear o
  editar una clase, además, no puede ser posterior a la fecha local de hoy (`400` con un mensaje en
  español). Los filtros de sesiones, la fecha de referencia y las consultas de estadísticas siguen
  admitiendo fechas futuras.
- `notes` es opcional, máx. 500.

### Cronómetro de clases en vivo

- Mide **tiempo real acumulado**: las pausas no cuentan y el tiempo se recalcula desde la hora del
  sistema, así que el frenado de una pestaña oculta no provoca deriva.
- La **duración propuesta** es el tiempo acumulado **redondeado al minuto más cercano** (14:29 → 14;
  14:30 → 15). Para finalizar hacen falta **15 minutos o más**; el máximo es **23:59** (1439 min), y
  al alcanzarlo el cronómetro se detiene, avisa y solo permite finalizar o descartar.
- Mientras hay un cronómetro activo solo puede haber uno; el botón de inicio desaparece y no se
  guarda ninguna clase hasta confirmar el formulario final. La temática, la fecha (la del inicio,
  aunque la clase cruce la medianoche) y la nota son editables; la duración no.
- La tarjeta es un **panel flotante apaisado**: en escritorio (desde 800 px) ocupa el mismo hueco
  que el botón de inicio (borde superior y derecho alineados), pero fuera del flujo y anclada a esa
  posición del documento, así que se desplaza con la página al hacer scroll en vez de acompañar al
  usuario. En ventanas estrechas (601–799 px) pasa a una barra fija al pie del viewport, a todo lo
  ancho, que acompaña al scroll. En móvil (600 px o menos) se coloca justo debajo de los botones de
  la cabecera, dentro del flujo, ocupando todo el ancho y empujando el contenido. Entre 760 y
  799 px la cabecera mantiene una fila compacta, con las pestañas a la izquierda algo más
  estrechas y los botones a su tamaño natural a la derecha; a 759 px o menos la cabecera se apila
  y pestañas y botones pasan juntos a ancho completo. Usa una **sombra
  propia más suave** que la de los modales. Su aparición, expansión y cierre no mueven la cabecera,
  las pestañas ni el contenido en escritorio (≥ 800 px) ni en la fila compacta (760–799 px), donde
  el hueco del botón de inicio conserva su tamaño; en la cabecera apilada (≤ 759 px) el botón de
  inicio desaparece y la tarjeta se coloca como barra fija al pie (601–759 px) o en el flujo bajo
  los botones (≤ 600 px).
  Contraída muestra el estado a la izquierda y el tema con el reloj a la derecha; al expandirse
  conserva esa distribución y añade los botones en una fila al pie.
- Se expande y contrae al pulsar cualquier zona de la tarjeta salvo sus controles, y se recoge sola
  cuando el foco sale de ella o cuando se pulsa fuera, también si se ha expandido automáticamente
  tras recargar y no tenía el foco (salvo mientras el formulario final o la confirmación de descarte
  están abiertos). El botón de expansión mantiene el teclado y `aria-expanded`.
- El **umbral** se comunica así: con menos de 15 minutos se muestra «Menos de 15 min» encima del
  estado; con duración válida no hay texto ni símbolo, solo el **color verde** de la tarjeta.
- El estado (temática, nota, fecha de inicio, tiempo acumulado y si estaba en marcha o en pausa) se
  guarda **solo en `localStorage` del navegador de ese equipo**, nunca en la API. Se actualiza cada
  segundo con la página visible y se intenta cada minuto con la página oculta; también al iniciar,
  pausar, reanudar, detenerse, abrir sus diálogos y al ocultar, congelar o cerrar la página. El
  navegador puede espaciar el guardado en segundo plano, así que la pérdida esperada es como máximo
  el último segundo visible o el último minuto oculto.
- Al recargar se restaura **siempre en pausa** (nunca se reanuda solo) con el último tiempo guardado.
  Si estaba en marcha, muestra el aviso de restauración y lo retira al pulsar **Continuar**. Un estado
  corrupto o inválido se descarta y no muestra tarjeta. No hay servidor, sincronización entre
  dispositivos ni entre pestañas del mismo navegador.

## Modelo (resumen)

### Temática

| Campo          | Tipo   | Regla                                                        |
| -------------- | ------ | ------------------------------------------------------------ |
| `id`           | string | UUID estable                                                 |
| `name`         | string | Obligatorio, 1–80, único sin distinguir mayúsculas ni tildes |
| `sessionCount` | int    | Solo en la API: número de clases asociadas                   |

### Clase

| Campo             | Tipo   | Regla                                        |
| ----------------- | ------ | -------------------------------------------- |
| `id`              | string | UUID estable                                 |
| `themeId`         | string | Obligatorio; debe existir en el catálogo     |
| `themeName`       | string | Solo en la API: nombre actual de la temática |
| `date`            | string | `YYYY-MM-DD` real, 1990–9999; al crear/editar, no posterior a hoy |
| `durationMinutes` | int    | 15 – 1439 (23:59)                            |
| `notes`           | string | Opcional, max 500                            |

### Configuración diaria

| Campo           | Tipo   | Regla                                                     |
| --------------- | ------ | --------------------------------------------------------- |
| `goalMinutes`   | int    | 15 – 1439; por defecto 180                                |
| `quota`         | int    | 0 – 6 días libres por semana                              |
| `fixedDays`     | int[]  | Días fijos (lunes = 0), sin repetir y sin superar `quota` |
| `effectiveDate` | string | Solo en el archivo: fecha desde la que aplica la versión  |

## API (resumen)

- `GET /api/health`
- `GET /api/themes` (listado con `sessionCount`), `POST /api/themes` (`{ name }`),
  `PUT /api/themes/:id` (`{ name }`) y `DELETE /api/themes/:id`
  (sin cuerpo si no tiene clases; con clases, `{ strategy: 'reassign', targetThemeId }` o
  `{ strategy: 'delete' }`)
- `GET /api/sessions` (filtros `from`/`to`/`themeId`; `q` busca solo en las observaciones),
  `POST /api/sessions`, `PUT /api/sessions/:id`, `DELETE /api/sessions/:id`
- `GET /api/stats` (params `period`, `date`, `heatmap`, `heatmapDate`)
- `GET /api/settings` devuelve la configuración vigente hoy; `PUT /api/settings`
  (`{ goalMinutes, quota, fixedDays }`) guarda o sustituye la versión del día local actual.
- `POST /api/seed` carga los datos de ejemplo; responde `204` y `409` si ya hay clases.

Los errores de validación responden `400` (incluidos `period` y `heatmap` inválidos en `/api/stats`,
fechas inválidas o futuras al crear o editar clases en `POST`/`PUT /api/sessions`, y fechas
inválidas en los filtros `from`/`to`/`themeId`, y rangos invertidos); los recursos inexistentes, `404`; los datos de ejemplo con clases existentes, `409`. Si la
configuración guardada incumple las reglas, `GET /api/settings` y `/api/stats` responden `422` con un
mensaje explícito; guardar desde Inicio descarta las versiones inválidas y conserva las válidas.

### Duración de las clases

- `POST /api/sessions` acepta `hours` y `minutes` juntos o por separado; si no llega ninguno, responde
  `400` con el mínimo de 15 minutos.
- `PUT /api/sessions/:id` sigue las mismas reglas, pero si no llega ninguna parte conserva la duración
  guardada y la ajusta a 15–1439 si estaba fuera de rango.
- Una duración guardada no numérica o no entera queda fuera de alcance: se asume un entero.

### Fechas y rangos

- Toda fecha de la API (`date`, `from`, `to`, `date` y `heatmapDate` de estadísticas) debe ser una
  fecha **real** `YYYY-MM-DD` (sin espacios ni ceros omitidos) entre `1990-01-01` y
  `9999-12-31`; si no, la respuesta es `400`.
- Al crear o editar una clase, una fecha posterior a la fecha local de hoy responde `400` con
  `La fecha de la clase no puede ser posterior a hoy.` y no guarda cambios. Los filtros `from`/`to`,
  la fecha de referencia y las consultas de estadísticas siguen admitiendo fechas futuras.
- En `GET /api/sessions`, un `from` posterior a `to` responde `400`; el historial muestra un aviso
  visible y no llega a consultar.
- Los rangos **derivados** de un periodo (`week`, `2w`, `month`, `3m`, `6m`, `12m`, `year`) y del
  calendario se recortan a `1990-01-01`–`9999-12-31`. Cuando hay recorte, `/api/stats` incluye
  `notice` con el aviso; un rango interior devuelve `notice: null`.
- `2w` abarca dos semanas naturales consecutivas de lunes a domingo: la anterior y la que contiene
  la fecha de referencia.
- La enumeración de días (`enumerateDays`) rechaza con error los rangos de **más de 4000 días**
  en lugar de truncarlos en silencio.

### Respuesta de `/api/stats`

`date` es el **día de referencia** (define el periodo y el campo `today`); `heatmapDate` ancla el calendario (por defecto, `date`).

```jsonc
{
  "period":  { "key": "week", "label": "…", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" },
  "summary": { "totalMinutes", "totalSessions",
               "activeDays",   // días con clases en el periodo
               "goalDays",     // días con meta cumplida en el periodo
               "lostDays",     // días perdidos en el periodo
               "withoutGoalDays", // días con actividad no libres sin meta en el periodo
               "computableDays",  // días con meta + sin meta + perdidos en el periodo
               "totalDays",    // días activos + libres tomados (cada uno una vez)
               "averageActiveDayMinutes",  // totalMinutes / activeDays, o null
               "averageTotalDayMinutes",   // totalMinutes / totalDays, o null
               "compliancePercent",        // meta cumplida / días computables, 0 sin denominador
               "longestClass": { "id", "themeId", "name", "date", "durationMinutes" },
               "subjects": [ { "themeId", "name", "minutes", "sessions" } ] },
  "global":  { "totalMinutes", "totalSessions",
               "activeDays", "goalDays", "restDays",    // históricos (todos los días)
               "lostDays", "computableDays", "compliancePercent", // histórico hasta hoy
               "streak": { "current", "best" } },      // global hasta hoy
  "restPeriod": { "takenDays",   // días libres ya transcurridos dentro del periodo
                  "activeDays", "goalDays", "totalMinutes",
                  "topSubjects": [ { "themeId", "name", "minutes", "sessions" } ] }, // máx. 3
  "today":   { "date", "minutes", "goalMinutes", "goalMet", "restDay" },  // día de referencia
  "heatmap": { "range", "label", "from", "to",
               "days": [ { "date", "minutes", "goalMinutes", "goalMet", "restDay" } ] },
  "rest":    { "quota", "fixedDays", "looseTotal", "looseAvailable" },
  "notice":  null  // aviso de recorte del rango, o null si no hubo recorte
}
```

Cada día del calendario lleva su propia `goalMinutes` (la meta vigente en esa fecha) y `restDay`. Los
umbrales de intensidad son 1/3, 2/3 y la meta redondeados al minuto. `rest` resume la semana en curso
(fijos, sueltos totales y disponibles) con independencia de la fecha de referencia; `restDays` cuenta
los días libres con clases que no alcanzaron su meta.

`restPeriod` resume los días libres **ya transcurridos** dentro del periodo (un día fijo futuro no
cuenta como tomado). `summary.compliancePercent` y `global.compliancePercent` son días con meta
cumplida divididos entre días computables (meta cumplida + días sin meta + días perdidos),
redondeados al entero; excluyen días libres sin meta, días anteriores al primer registro y fechas
futuras, y hoy solo entra si ya tiene al menos una clase. `summary.withoutGoalDays`,
`summary.lostDays` y `summary.computableDays` desglosan y dan el denominador del periodo;
`global.lostDays`, `global.computableDays` y `global.compliancePercent` cubren el histórico
completo. El periodo `all` calcula días perdidos y cumplimiento con el mismo ámbito que Inicio
(desde el primer registro hasta hoy, incluidos los días transcurridos posteriores a la última
clase), mientras que horas, promedios, temáticas, clase más larga y días libres mantienen el rango
de la primera a la última clase elegible. Las clases futuras preexistentes se conservan y las
devuelve `/api/sessions`, pero no entran en ninguna métrica ni como primer registro. `all` ignora
`date`; sin clases deja los promedios en `null` y las métricas a cero. El calendario (`heatmap`) no
acepta `all` y responde `400` si llega.

Las horas se agrupan por `themeId` del catálogo y el nombre mostrado es el actual: renombrar una
temática cambia `name` en `longestClass` y `subjects` sin recalcular las horas. Una clase que
referencie una temática inexistente hace fallar la respuesta con un error explícito.

## Modo producción y demo pública

`npm run build && npm start` sirve la interfaz construida y la API desde el mismo origen y puerto
(`http://127.0.0.1:3001` por defecto; `PORT`, `HOST`, `STUDYTRACK_DEMO` y `STUDYTRACK_DATA_DIR`
se pueden sobrescribir por entorno). La interfaz se considera disponible si existe
`frontend/dist/index.html`:

- Las rutas de navegación sin extensión (`/`, `/historial`, `/estadisticas`…) entregan la interfaz.
- Si la interfaz no está construida, esas rutas responden `503` con un mensaje que pide ejecutar
  `npm run build`, mientras la API sigue operativa.
- Los recursos estáticos inexistentes (con extensión) y las rutas desconocidas de la API responden
  `404`; la API conserva sus errores JSON y nunca entrega la interfaz.

`STUDYTRACK_DEMO=true` (o `1`) activa el modo demo público: al arrancar, después de validar los
datos guardados y antes de aceptar peticiones, carga la semilla si no hay clases. Sin la variable
(o con cualquier otro valor) no se siembra automáticamente. El demo no limita las escrituras: los
datos son sintéticos y el almacén es efímero (ver limitaciones).

El despliegue público usa Render (plan free) con el Blueprint [`render.yaml`](../render.yaml):
despliega desde `main`, construye con `npm ci --include=dev && npm run build`, arranca con
`npm start`, comprueba la salud en `/api/health` y fija `HOST=0.0.0.0` y `STUDYTRACK_DEMO=true`.
La versión de Node se fija en [`.node-version`](../.node-version) (22.22.2).

- **Arranque en frío:** el plan free duerme el servicio tras un periodo de inactividad y puede
  tardar hasta un minuto en despertar en la siguiente visita.
- **Almacenamiento efímero:** Render free borra el sistema de archivos en cada reinicio, redeploy o
  spin-down, así que se pierden los JSON de `backend/data/` (incluidos los cambios de los
  visitantes). En el siguiente arranque, el modo demo detecta que no hay clases y vuelve a cargar
  automáticamente los datos de ejemplo sintéticos antes de aceptar peticiones; si ya hay clases, no
  modifica ni duplica datos.
- **Escritura atómica:** `fileStore.writeData()` escribe primero un archivo temporal único y lo
  renombra sobre el JSON final, de modo que un corte a mitad de escritura no deja el archivo
  original a medias. Los `.tmp` huérfanos no se leen al arrancar.
- **Limitaciones del demo:** es una demo pública de escritura compartida, sin cuentas ni sesiones
  de usuario; cualquier visitante puede crear, editar y borrar datos. No hay persistencia real ni
  copias de seguridad: los datos se pierden al reiniciar, redesplegar o dormir la instancia. Varios
  visitantes que editan a la vez siguen la regla de «última escritura gana». Usa solo datos
  sintéticos: no introduzcas datos personales. No hay límite de escrituras; se acepta el riesgo de
  abuso porque el almacén es efímero y solo contiene datos sintéticos.

## Uso local en Windows (sin entorno de desarrollo)

El lanzador nativo está en [`scripts/local/`](../scripts/local/README.md) (PowerShell + VBScript, sin
dependencias ni WSL):

- `scripts/local/install.vbs` ejecuta `npm ci --include=dev`, `npm run build` y
  `npm prune --omit=dev` con una ventana de progreso mientras instala dependencias, construye la
  interfaz y retira las dependencias de desarrollo para dejar solo las de producción, y avisa al
  terminar o si falla. Al terminar crea o actualiza los accesos directos con el icono del logo:
  `StudyTrack` en el Escritorio (apunta a `studytrack.vbs`) e `Instalar StudyTrack` y
  `Desinstalar StudyTrack` en la raíz del proyecto. Requiere Node.js 22.12.0 o superior en el
  `PATH`. Si cambias el código, vuelve a ejecutarlo y reinicia; el lanzador no reconstruye solo.
- **Acceso directo `StudyTrack`** (Escritorio → `scripts/local/studytrack.vbs`): alterna entre
  iniciar y detener StudyTrack. Al iniciar muestra el indicador de progreso desde el primer
  momento; si ya está en marcha, pide confirmación antes de detenerla (con **No** por defecto) y
  muestra otro indicador mientras se cierra. Un segundo clic durante una operación en curso solo
  muestra un aviso breve en la esquina inferior derecha que se cierra solo. La confirmación de
  parada se muestra como ventana superior para no quedar detrás del navegador. El inicio oculto
  arranca el servidor y abre el navegador; la detención verifica antes que el proceso sea
  StudyTrack, lo cierra y libera el puerto. Los `.vbs` sueltos conservan el icono genérico de
  Windows; el icono de StudyTrack se ve en los accesos directos.
- `scripts/local/uninstall.vbs` elimina StudyTrack de forma definitiva: pide confirmación (con
  **No** por defecto), detiene la aplicación con las comprobaciones de seguridad si está en
  marcha, y borra `node_modules\`, `frontend\dist\` y `%LOCALAPPDATA%\StudyTrack\` completo
  (estado, registros y datos locales). No toca el código fuente, los accesos directos ni las
  cachés compartidas de npm o Playwright; el acceso directo del Escritorio y la carpeta del
  proyecto (con `Instalar StudyTrack` y `Desinstalar StudyTrack`) se borran a mano. Es idempotente
  y, si algún archivo está bloqueado, avisa de las rutas que permanecen sin dar éxito.
- El servidor local se lanza con `--max-old-space-size=192`. Los logs se rotan al iniciar a
  `.prev.log`, las comprobaciones de salud reintentan con márgenes más amplios para tolerar
  equipos saturados y el arranque omite las comprobaciones en puertos libres para ser más rápido.
- Puertos locales en orden: **27431** preferido y **27432–27435** de reserva. Si StudyTrack ya
  está en marcha en uno de ellos, solo abre el navegador; si el preferido está ocupado por otro
  servicio, prueba los siguientes; si todos están ocupados, avisa sin abrir el navegador.
- Datos locales en **`%LOCALAPPDATA%\StudyTrack\data`** (fijado con `STUDYTRACK_DATA_DIR`), fuera
  del repositorio para que sobrevivan a cambios de rama y a `git pull`. El lanzador fuerza
  `HOST=127.0.0.1` y `STUDYTRACK_DEMO=false`: nunca siembra automáticamente en local. Si vienes de
  WSL, copia a mano los JSON de `backend/data/` a esa carpeta antes de usar el acceso directo.
- `%LOCALAPPDATA%\StudyTrack\` guarda también `state.json` (PID, puerto y hora de inicio),
  `studytrack.log`, los logs de instalación y las salidas del servidor. Los `.vbs` muestran un
  aviso visible si el arranque, la detención, la instalación o la desinstalación fallan. Si se usa
  un puerto de reserva, el `localStorage` del navegador (cronómetro y periodo recordado) empieza
  vacío en ese origen; los datos de la aplicación se conservan.
- Detalles de instalación, problemas frecuentes y comprobaciones en
  [`scripts/local/README.md`](../scripts/local/README.md).

> **Actualización desde una versión anterior:** los datos de `backend/data/` son de muestra y
> no se migran. Borra esa carpeta antes de arrancar esta versión. Si queda una clase con el
> formato antiguo (`title`), sin `themeId` o con una temática inexistente, el arranque falla con
> un mensaje explícito y no sobrescribe nada.

## Datos de ejemplo

- En desarrollo y en uso local nunca se siembra automáticamente. Si no hay clases, la aplicación
  pregunta si cargar datos de ejemplo; solo se escriben si el usuario los acepta (`POST /api/seed`).
- En modo demo (`STUDYTRACK_DEMO=true` o `1`) y sin clases, la semilla se carga automáticamente al
  arrancar, antes de aceptar peticiones. Si la carga falla, se registra el error y la aplicación
  sigue sirviendo sin datos de ejemplo. Si ya hay clases, no modifica ni duplica datos.
- La semilla son 15–20 clases (17 en la actual) con fechas relativas al día de carga, sin fechas
  futuras, repartidas por todos los periodos de estadísticas y del calendario, una configuración
  inicial con días libres y una clase en un domingo. Escribe primero la configuración (solo si no
  existe), después las temáticas y al final las clases; si ya hay configuración guardada la
  conserva. Un fallo de escritura no deja clases sin configuración y el siguiente arranque
  reintenta la siembra.
- Rechazar, cerrar el diálogo o pulsar Escape no escribe nada y se vuelve a preguntar en la
  siguiente carga mientras no exista ninguna clase.
- Si ya hay clases, el diálogo no aparece y la API rechaza la carga manual con `409`.
- Al aceptar se reutilizan las temáticas existentes cuyo nombre coincide (sin distinguir
  mayúsculas ni tildes) y solo se crean las que faltan.

## Scripts

| Comando            | Acción                                                             |
| ------------------ | ------------------------------------------------------------------ |
| `npm run dev`      | Frontend + backend a la vez                                        |
| `npm run frontend` | Solo frontend                                                      |
| `npm run backend`  | Solo backend                                                       |
| `npm run build`    | Build de producción del frontend                                   |
| `npm start`        | Sirve el frontend construido y la API en el mismo origen           |
| `npm test`         | Tests de backend, frontend y contrato                              |
| `npm run test:e2e` | Suite E2E en Chromium (requiere `npx playwright install chromium`) |
| `npm run lint`     | ESLint sobre todo el monorepo                                      |

### Pruebas de extremo a extremo

La suite E2E cruza frontend, backend y persistencia en Chromium. Antes de la primera ejecución,
instala el navegador:

```bash
npx playwright install chromium
npm run test:e2e
```

Usa un almacén desechable en `e2e/.data` y los puertos 3101/5174; no lee ni escribe
`backend/data`. No forma parte de `npm test`.

Esta referencia es la fuente oficial de funcionalidades, reglas, modelo y API. La guía operativa para agentes (capas, convenciones de código, flujo SDD, tests) está en [`AGENTS.md`](../AGENTS.md); el diario del proyecto en [`MEMORY.md`](../MEMORY.md); la presentación y el arranque local en el [`README.md`](../README.md). Ver [`DEUDA_TECNICA.md`](../DEUDA_TECNICA.md) para el registro histórico de la deuda técnica resuelta antes de SDD.