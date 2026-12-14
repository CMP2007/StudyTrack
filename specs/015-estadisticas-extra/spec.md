# Spec 015 — Estadísticas extra, días libres y periodo «Todos los registros»

> Origen: petición del mantenedor (2026-12-13)
> Estado: implementada (2026-12-13)

## Contexto y objetivo

La pestaña Estadísticas muestra las horas del periodo, los días con meta cumplida, la clase más
larga, las horas por temática y unos totales históricos en una tarjeta «Global». No permite
comparar el ritmo diario, no dice qué porcentaje del tiempo ocupa cada temática y el histórico solo
se ve como un total, sin desglose por temática. Tampoco explica cómo se están usando los días
libres: cuántos se han tomado, si se estudia en ellos, si se alcanza la meta y qué temáticas ocupan
ese tiempo.

Se quiere añadir el promedio diario (en dos variantes), el porcentaje de cada temática dentro del
periodo, un periodo «Todos los registros» que muestre todos los datos existentes y una sección
propia dedicada a los días libres. El periodo «Todos los registros» sustituye la tarjeta «Global» y
permite ver las horas históricas de cada temática. La mejor racha deja de vivir en «Global» y pasa a
la tarjeta de días con meta.

## Usuarios / actores

- Estudiante que registra sus clases y consulta la pestaña Estadísticas para entender su ritmo de
  estudio, el peso de cada temática y cómo usa sus días libres.

## Historias de usuario

- H1: Como estudiante quiero saber cuánto estudio de media al día para valorar la constancia de mi
  rutina.
- H2: Como estudiante quiero saber qué porcentaje de mi tiempo dedico a cada temática para
  equilibrar mis materias.
- H3: Como estudiante quiero un periodo con todos mis registros para comparar las horas históricas
  de cada temática.
- H4: Como estudiante quiero que la tarjeta de días con meta sea más clara y siga mostrando mi
  mejor racha aunque desaparezca la tarjeta global.
- H5: Como estudiante quiero saber cómo estoy usando mis días libres para decidir si descanso de
  verdad o si los convierto en días de estudio.

## Definiciones

- **Temática**: materia a la que pertenece una clase (por ejemplo, Matemáticas o Física). Es la
  unidad que el usuario llama «clase» al pedir el porcentaje y el histórico por clase.
- **Periodo seleccionado**: rango de fechas elegido en Estadísticas mediante los botones de
  periodo y la fecha de referencia.
- **Día activo**: fecha del periodo con al menos una clase registrada.
- **Día libre**: fecha marcada como descanso por la configuración vigente en esa fecha, sea fija o
  suelta, que no es posterior a hoy. Los días fijos se conocen de antemano; los sueltos se consumen
  en días pasados.
- **Día total (activos + libres)**: unión de los días activos y los días libres del periodo. Un día
  que sea a la vez activo y libre cuenta una sola vez.
- **Promedio por día activo**: tiempo total del periodo dividido entre sus días activos.
- **Promedio por día total**: tiempo total del periodo dividido entre sus días totales.
- **Porcentaje de una temática**: parte del tiempo total del periodo que aporta esa temática,
  expresada de 0 % a 100 %.
- **Porcentaje de una temática en días libres**: parte del tiempo total estudiado en días libres
  que aporta esa temática, expresada de 0 % a 100 %.
- **Todos los registros**: periodo que abarca todas las clases existentes, desde la más antigua
  hasta la más reciente.
- **Día libre con actividad**: día libre tomado con al menos una clase registrada.
- **Día libre con meta**: día libre tomado en el que se alcanzó la meta diaria.
- **Día computable para el cumplimiento**: día del periodo con la meta cumplida o día activo que
  no sea un día libre sin meta. Coincide con el criterio de la tarjeta de Inicio.
- **Porcentaje de cumplimiento de la meta**: días con meta cumplida divididos entre los días
  computables del periodo, expresado de 0 % a 100 %.
- **Temática más estudiada en días libres**: temática con más minutos en clases registradas en días
  libres tomados. El top 3 son hasta tres temáticas ordenadas de mayor a menor tiempo.
- **Herramienta de registro**: no hay agenda ni recordatorios; solo cuentan las clases registradas,
  con la fecha que tengan.

## Requisitos funcionales (EARS)

- RF-1: CUANDO el usuario consulta Estadísticas, EL SISTEMA muestra la tarjeta «Horas promedio» con
  dos valores etiquetados «Días activos» y «Días totales (activos + libres)», correspondientes al
  promedio por día activo y al promedio por día total del periodo seleccionado.
- RF-2: EL SISTEMA calcula el promedio por día activo como el tiempo total del periodo dividido
  entre sus días activos.
- RF-3: EL SISTEMA calcula el promedio por día total como el tiempo total del periodo dividido
  entre sus días totales, contando una sola vez los días activos que además sean libres.
- RF-4: SI el periodo no tiene días activos, ENTONCES el promedio por día activo muestra «Sin
  datos».
- RF-5: SI el periodo no tiene días totales, ENTONCES el promedio por día total muestra «Sin
  datos».
- RF-6: EL SISTEMA presenta los promedios redondeados al minuto y con el mismo formato de duración
  que el resto de la aplicación.
- RF-7: CUANDO el usuario consulta las horas por temática, EL SISTEMA muestra en cada fila el
  porcentaje de esa temática sobre el total del periodo como último valor, a la derecha de las
  horas, con el mismo tamaño que el título de la tarjeta «Horas por temática» y en el tono más
  oscuro del degradado de la barra.
- RF-8: EL SISTEMA redondea el porcentaje de cada temática al entero más cercano y muestra «<1 %»
  cuando la temática tiene tiempo pero el entero redondeado es 0.
- RF-9: EL SISTEMA representa en la barra de cada temática su porcentaje sobre el total del
  periodo.
- RF-10: EL SISTEMA ofrece un periodo «Todos los registros» después de «Año natural».
- RF-11: EL SISTEMA muestra el periodo anual con la etiqueta «Año natural», sin el texto
  «(ene–dic)».
- RF-12: CUANDO el usuario selecciona «Todos los registros», EL SISTEMA calcula todas las métricas
  con todos los registros existentes y no usa la fecha de referencia.
- RF-13: MIENTRAS el periodo «Todos los registros» está seleccionado, EL SISTEMA oculta el control
  de fecha de referencia.
- RF-14: CUANDO el usuario selecciona «Todos los registros», las horas por temática muestran las
  horas históricas de cada temática y su porcentaje sobre el total histórico.
- RF-15: EL SISTEMA elimina la tarjeta «Global» de Estadísticas.
- RF-16: EL SISTEMA muestra la mejor racha dentro de la tarjeta de días con meta, con el icono de
  fuego de Inicio y el texto «Mejor racha: N días».
- RF-17: EL SISTEMA titula esa tarjeta «Días que alcanzaron su meta», elimina su subtítulo,
  conserva el número de días con meta cumplida y muestra el porcentaje de cumplimiento de la meta
  del periodo como dato destacado.
- RF-18: EL SISTEMA recuerda el periodo seleccionado en Estadísticas, incluido «Todos los
  registros», entre visitas; Inicio no ofrece ese periodo.
- RF-19: SI el periodo no tiene clases, ENTONCES las métricas muestran su estado vacío sin errores
  y los totales son cero.
- RF-20: CUANDO el periodo seleccionado no es «Todos los registros», EL SISTEMA mantiene visible y
  operativa la fecha de referencia como hasta ahora.
- RF-21: EL SISTEMA muestra en Estadísticas una sección propia titulada «Días libres», situada
  entre «Horas por temática» y «Registros del periodo», con tres tarjetas: «Días tomados»
  (cuántos se han tomado), «Actividad en días libres» (tiempo estudiado, días con actividad y días
  con meta) y «Temáticas en días libres» (las tres temáticas con más tiempo).
- RF-22: MIENTRAS el periodo seleccionado no tiene días libres tomados, EL SISTEMA no muestra la
  sección «Días libres».
- RF-23: EL SISTEMA muestra en la tarjeta «Días tomados» cuántos días libres se han tomado en el
  periodo.
- RF-24: EL SISTEMA muestra en la tarjeta «Actividad en días libres» la cantidad y el porcentaje de
  días libres con actividad sobre los días libres tomados.
- RF-25: EL SISTEMA muestra en la tarjeta «Actividad en días libres» la cantidad y el porcentaje de
  días libres que alcanzaron la meta sobre los días libres tomados.
- RF-26: EL SISTEMA muestra en la tarjeta «Actividad en días libres» el tiempo total estudiado en
  los días libres.
- RF-27: EL SISTEMA muestra en la tarjeta «Temáticas en días libres» hasta las tres temáticas más
  estudiadas en los días libres, con su tiempo y el porcentaje sobre el tiempo total estudiado en
  días libres.
- RF-28: SI no hay actividad en días libres, ENTONCES las métricas de actividad muestran cero, el
  tiempo muestra 0m y la lista de temáticas muestra su estado vacío.
- RF-29: SI no hay días libres tomados, ENTONCES los porcentajes no se calculan.
- RF-30: EL SISTEMA calcula los porcentajes de días libres con actividad y con meta dividiendo
  entre el total de días libres tomados.
- RF-31: EL SISTEMA mantiene la sección «Días libres» dentro de Estadísticas y la calcula con el
  periodo seleccionado, incluido «Todos los registros».
- RF-32: EL SISTEMA calcula el porcentaje de cumplimiento de la meta como los días con meta
  cumplida divididos entre los días computables del periodo, sin contar los días libres sin meta.
- RF-33: SI el periodo no tiene días computables, ENTONCES el porcentaje de cumplimiento muestra
  0 %.

## Requisitos no funcionales

- NFR-1: Todos los textos nuevos están en español y los promedios y porcentajes tienen etiquetas
  accesibles; el porcentaje no se comunica solo por color.
- NFR-2: Ningún promedio ni porcentaje puede mostrar `NaN`, `Infinity` ni una división por cero.
- NFR-3: El periodo «Todos los registros» funciona con cualquier cantidad de registros dentro de
  los límites de fecha existentes y no trunca datos en silencio.
- NFR-4: La respuesta de estadísticas sigue validándose contra el contrato; un dato inválido se
  muestra como error visible y no como una cifra falsa.
- NFR-5: El selector con nueve periodos se adapta a 375 px sin scroll horizontal y sin recortar
  etiquetas.
- NFR-6: La tarjeta de promedios y la fila de cada temática se adaptan a 375 px sin desbordar,
  incluidas la etiqueta «Días totales (activos + libres)» y el porcentaje a la derecha de las
  horas.
- NFR-7: La sección «Días libres» y sus tarjetas se adaptan a 375 px sin desbordar.
- NFR-8: Las métricas de días libres tienen etiquetas accesibles y no dependen solo del color.
- NFR-9: Los cálculos de días libres no muestran `NaN`, `Infinity` ni porcentajes fuera de 0–100.

## Casos límite

- Sin clases en el periodo: promedios y porcentajes en estado vacío, sin errores.
- Un solo día activo: el promedio por día activo coincide con el total del periodo.
- Solo días libres, sin clases: el promedio por día activo muestra «Sin datos» y el promedio por
  día total muestra 0m.
- Un día activo que además es libre: cuenta una sola vez en el promedio por día total.
- Clases con fecha futura: si existieran, cuentan como cualquier registro; no hay agenda ni
  recordatorios.
- Temática con tiempo pero porcentaje redondeado a 0: se muestra «<1 %».
- Porcentajes redondeados que no suman exactamente 100: se acepta; no se fuerza el ajuste.
- Periodo «Todos los registros» sin registros: estado vacío y fecha de referencia oculta.
- Cambiar de «Todos los registros» a otro periodo recupera la fecha de referencia anterior.
- Un periodo guardado como «Todos los registros» en Inicio se descarta y cae en el valor por
  defecto.
- Historial muy largo: la consulta no falla ni recorta registros por superar el tamaño del
  calendario.
- Días libres configurados pero ninguno tomado en el periodo: la sección no se muestra.
- Días libres tomados sin actividad: se muestran 0 con actividad, 0 % con meta, 0m de estudio y la
  lista de temáticas vacía.
- Día libre con actividad pero sin meta: suma en «con actividad», no en «con meta» y no entra en el
  denominador del cumplimiento.
- Día libre con meta: suma en «con actividad», en «con meta» y en los días computables del
  cumplimiento.
- Periodo sin días computables para el cumplimiento: el porcentaje muestra 0 %.
- Periodo «Todos los registros»: el porcentaje de cumplimiento es el histórico.
- Menos de tres temáticas con actividad en días libres: se muestran las disponibles.
- Empate de tiempo entre temáticas: el orden es estable y no cambia entre consultas.
- Cambios de configuración en el pasado: cada fecha usa la configuración vigente en esa fecha.

## Fuera de alcance

- Promedio de días libres por semana: se ha descartado.
- Estadísticas nuevas distintas de las pedidas: media de duración por clase, porcentaje de días
  estudiados, día de la semana más productivo, récord de horas en un día, comparación con el
  periodo anterior, evolución mensual, horas de fin de semana frente a entre semana y racha de días
  activos sin exigir meta.
- Gráficos de tendencia o comparativas visuales.
- Desglose por sesión individual.
- Cambiar las tarjetas de Inicio.
- Calendario de actividad para el periodo «Todos los registros».
- Recordatorios, agenda o planificación de clases futuras.
- Editar la configuración de días libres desde Estadísticas.
- Objetivos específicos para días libres.

## Criterios de finalización

- RF-1 a RF-33 cubiertos por tests de backend, contrato y frontend.
- `npm test` y `npm run lint` en verde desde la raíz.
- Cada test nuevo falla sin el cambio (rojo → verde); la reversión se comprueba en la verificación
  detallada.
- Comprobación manual en Chrome a 375 px y 900 px del selector de nueve periodos, de la tarjeta de
  promedios, del porcentaje por temática y de la sección «Días libres».
- Documentación actualizada: `README.md` con el nuevo periodo, la etiqueta «Año natural», las
  métricas nuevas y la sección de días libres; `MEMORY.md` con el cierre.

## Dudas abiertas

Ninguna.
