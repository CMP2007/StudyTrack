# Spec 014 — Meta diaria configurable, días libres y descansos indicados

> Origen: petición
> Estado: implementada (2026-12-11; ajuste de tarjetas 2026-12-13)

## Contexto y objetivo

Hoy la meta diaria es fija: 180 minutos (3 horas) para todo el mundo y para todo el histórico. La
tarjeta «Meta de hoy» de Inicio solo la muestra; no se puede ajustar. Además, la racha y el
calendario castigan cualquier día por debajo de la meta, aunque el estudiante haya decidido
descansar.

Se quiere que el estudiante fije su propia meta diaria desde la tarjeta «Meta de hoy» de Inicio
(con un control de ajustes), que reciba un aviso cuando la meta sea muy exigente y que pueda
reservar días libres por semana sin romper la racha. La meta y los días libres solo se aplican
desde la fecha en que se guardan: los días anteriores conservan la configuración que tenían y no
se recalculan. Los días libres se indican siempre en la tarjeta y en el calendario, y la tarjeta
de actividad separa los días libres estudiados para que no penalicen el porcentaje de
cumplimiento. Por último, Inicio muestra una tarjeta con los días libres de la semana cuando hay
días libres configurados.

## Usuarios / actores

- Estudiante que consulta Inicio y Estadísticas y quiere ajustar su meta y sus descansos.
- Mantenedor que revisa la coherencia de los cálculos, la conservación del histórico y la
  accesibilidad del formulario.

## Historias de usuario

- H1: Como estudiante quiero cambiar mi meta diaria desde Inicio para adaptarla a mi plan real de estudio.
- H2: Como estudiante quiero que la app me avise si fijo una meta excesiva para no poner en riesgo mi salud.
- H3: Como estudiante quiero definir días libres por semana (fijos o sueltos) para que un descanso no rompa mi racha.
- H4: Como estudiante quiero ver cuántos días libres sueltos me quedan esta semana para administrarlos.
- H5: Como estudiante quiero que la tarjeta, la racha, los días con meta y el calendario usen la meta vigente de cada día para no ver cifras contradictorias.
- H6: Como estudiante quiero que los días libres se identifiquen en la tarjeta y en el calendario para saber cuándo estoy descansando.
- H7: Como estudiante quiero que los días libres estudiados cuenten como algo positivo y no bajen mi porcentaje de cumplimiento.

## Definiciones

- **Meta diaria**: minutos de estudio que un día debe alcanzar para contar como día con meta cumplida. La configuración inicial es 180.
- **Día con meta cumplida**: día cuyos minutos de estudio igualan o superan la meta vigente ese día.
- **Día libre**: día que no rompe la racha aunque no alcance la meta. Puede ser fijo o suelto.
- **Cupo semanal**: número máximo de días libres por semana natural. Se expresa entre 0 y 6 e incluye los días fijos.
- **Día libre fijo**: día de la semana (lunes a domingo) marcado para descansar todas las semanas; cuenta dentro del cupo.
- **Día libre suelto**: día libre del cupo no asignado a un día de la semana. El sistema lo aplica automáticamente.
- **Día suelto disponible**: día libre suelto que aún no se ha consumido en la semana natural en curso.
- **Día libre estudiado**: día libre con clases cuyos minutos no alcanzan la meta de ese día.
- **Semana natural**: de lunes a domingo.
- **Semana en curso**: semana natural que contiene el día de hoy.
- **Configuración vigente**: versión de la meta y de los días libres aplicable a una fecha concreta.
- **Versión de configuración**: conjunto de meta, cupo y días fijos con una fecha de vigencia; se aplica desde esa fecha hasta la siguiente versión. La última guardada con la misma fecha prevalece.
- **Umbrales de intensidad del calendario**: 1/3, 2/3 y 100 % de la meta vigente de cada día, redondeados al minuto entero (0,5 sube). Se conservan los cinco niveles actuales (0 a 4).
- **Indicación de día libre**: marca visible y texto accesible que identifica un día libre en la tarjeta y en el calendario.

## Requisitos funcionales (EARS)

- RF-1: EL SISTEMA muestra en la tarjeta «Meta de hoy» de Inicio un control de ajustes con un icono de rueda, situado en la cabecera a la derecha y a la altura del título, y un nombre accesible que indica que cambia la meta.
- RF-2: CUANDO el estudiante activa el control de ajustes, EL SISTEMA abre un formulario emergente con la configuración vigente hoy (meta, cupo semanal y días fijos ya guardados) y coloca el foco en el primer campo.
- RF-3: EL SISTEMA permite introducir la meta como horas (0 a 23) y minutos (0 a 59), con un total de 15 a 1439 minutos; un campo vacío cuenta como 0.
- RF-4: SI la meta introducida no es un número entero de minutos o queda fuera de 15–1439, ENTONCES EL SISTEMA muestra un error asociado al campo de la meta y no guarda.
- RF-5: MIENTRAS la meta introducida es de 600 minutos (10 horas) o más, EL SISTEMA muestra un aviso no bloqueante sobre el riesgo de mantener horarios muy exigentes durante periodos largos. El aviso aparece y desaparece al editar el valor, no impide escribir ni guardar.
- RF-6: EL SISTEMA permite fijar un cupo semanal de días libres de 0 a 6 y marcar como fijos los días de la semana que se quieran, sin superar el cupo.
- RF-7: SI el estudiante marca más días fijos que el cupo o repite un día, ENTONCES EL SISTEMA muestra un error asociado a la selección de días y no guarda.
- RF-8: CUANDO el cupo es 0, EL SISTEMA no ofrece días fijos y trata la semana sin días libres.
- RF-9: CUANDO el estudiante guarda una configuración válida, EL SISTEMA la persiste como versión con vigencia del día local actual, la aplica al instante en Inicio y en Estadísticas, cierra el formulario y devuelve el foco al control de ajustes.
- RF-10: CUANDO el estudiante cancela o pulsa Escape, EL SISTEMA descarta los cambios, cierra el formulario y devuelve el foco al control de ajustes.
- RF-11: SI el guardado falla, ENTONCES EL SISTEMA muestra el error en español, mantiene el formulario abierto con los valores introducidos y permite reintentar.
- RF-12: SI no hay ninguna versión guardada, ENTONCES EL SISTEMA usa una meta de 180 minutos, cupo 0 y ningún día fijo.
- RF-13: SI la configuración guardada es inválida, ENTONCES EL SISTEMA muestra un error explícito en Inicio y Estadísticas, no calcula métricas con ella y no la sustituye en silencio por la predeterminada. El estudiante puede sustituirla guardando una configuración válida desde Inicio; la sustitución es explícita, avisada y descarta la configuración inválida.
- RF-14: EL SISTEMA aplica cada versión de configuración desde su fecha de vigencia hasta la siguiente. Los días anteriores conservan la configuración vigente en su fecha y no se recalculan al guardar una versión nueva.
- RF-15: EL SISTEMA usa la meta vigente de cada fecha en la tarjeta «Meta de hoy», en los días con meta cumplida, en la racha, en los umbrales del calendario de actividad y en cualquier texto que mencione la meta, tanto en Inicio como en Estadísticas.
- RF-16: CUANDO se guarda más de una configuración el mismo día, prevalece la última; el guardado de hoy no altera ningún día anterior.
- RF-17: EL SISTEMA no modifica las clases, las temáticas ni las estadísticas históricas al guardar una configuración; solo añade o actualiza la versión del día actual.
- RF-18: EL SISTEMA alcanza el nivel máximo de intensidad del calendario cuando un día iguala o supera su meta vigente; los niveles intermedios son 1/3 y 2/3 de esa meta, redondeados al minuto.
- RF-19: EL SISTEMA indica siempre un día libre: la tarjeta «Meta de hoy» muestra una indicación visible de «Día libre» cuando la fecha de referencia es libre, y cada celda libre del calendario se distingue visualmente y lo comunica en su texto accesible. Si la celda no tiene clases, dice «día libre» en vez de «sin clases»; si tiene clases, muestra sus minutos y mantiene la indicación de día libre. La indicación de día libre convive con la marca de meta cumplida, la selección y el día actual sin ocultarlas, describe el estado del mismo día y no crea registros duplicados.
- RF-20: CUANDO un día libre alcanza la meta, EL SISTEMA lo cuenta como día con meta cumplida y suma a la racha; si registra clases por debajo de la meta, no rompe la racha.
- RF-21: EL SISTEMA calcula la racha como días consecutivos con meta cumplida, saltando los días libres que no la alcanzaron sin contarlos como cumplidos; si hoy aún no se ha alcanzado la meta, la racha sigue viva hasta el final del día. La mejor racha aplica la misma regla y es el máximo de la racha a lo largo del histórico.
- RF-22: EL SISTEMA consume los días sueltos automáticamente en cada semana natural, en orden cronológico, entre los días no fijos anteriores a hoy que no alcanzaron su meta, hasta agotar los disponibles. Un día no fijo que alcanza su meta no consume cupo suelto ni se indica como día libre; un día fijo que la alcanza sí es libre y cuenta como meta cumplida.
- RF-23: CUANDO la configuración de días libres cambia a mitad de semana, EL SISTEMA aplica la nueva regla desde el día del cambio; los días anteriores conservan la regla que tenían y los sueltos ya consumidos se descuentan del nuevo cupo sin bajar de 0. Los días ya perdonados no se revocan aunque superen el nuevo cupo. Un cambio que solo modifica la meta no altera el cupo, los días fijos ni los sueltos consumidos.
- RF-24: EL SISTEMA reinicia el cupo suelto disponible cada lunes y lo calcula de forma independiente para cada semana natural.
- RF-25: EL SISTEMA muestra en Inicio una tarjeta «Días libres» solo cuando el cupo de la configuración vigente es mayor que 0.
- RF-26: CUANDO todos los días libres del cupo son fijos, la tarjeta muestra los días fijos con un texto simple, por ejemplo «Días libres fijos: sábado».
- RF-27: CUANDO hay días sueltos, la tarjeta muestra los sueltos que quedan disponibles esta semana, por ejemplo «Días de descanso disponibles: 1»; si además hay días fijos, muestra también la lista de fijos en una línea aparte. La tarjeta se refiere siempre a la semana en curso, con independencia de la fecha de referencia seleccionada en Inicio.
- RF-28: MIENTRAS el cupo suelto sea mayor que 0, la tarjeta de días libres permanece visible aunque el estudiante haya consumido todos los sueltos, mostrando «Días de descanso disponibles: 0».
- RF-29: EL SISTEMA mantiene las tarjetas estándar de Inicio, incluidas «Meta de hoy» y «Días libres», con el mismo tamaño por fila y sin cambiar de tamaño según su contenido.
- RF-30: EL SISTEMA añade a la tarjeta «Días con actividad» un tercer campo «Días libres estudiados» con los días libres con clases que no alcanzaron su meta. «Sin meta» son los días con actividad que no son libres y no alcanzaron su meta. Esos días libres estudiados no se incluyen en el porcentaje de cumplimiento: el porcentaje es «meta cumplida» dividido entre «meta cumplida» más «sin meta» y se muestra en la tarjeta «Cumplimiento de la meta», la última de Inicio. Cada día aparece exactamente en una de las tres categorías y las tres suman los días con actividad.
- RF-31: EL SISTEMA conserva la accesibilidad del formulario: etiquetas asociadas a cada campo, errores anunciados y asociados al campo, aviso de salud legible por tecnologías de asistencia, cierre con Escape y sin scroll horizontal a 375 px.
- RF-32: EL SISTEMA rechaza y no persiste cualquier configuración inválida, venga del formulario o de otra vía, con los mismos criterios de validación en el origen que el resto de entradas del proyecto.

## Requisitos no funcionales

- Accesibilidad: el control de ajustes tiene nombre accesible; el formulario se puede usar solo con teclado; el foco entra al abrir y vuelve al control al cerrar; los errores se anuncian una sola vez; el aviso de salud y la indicación de día libre son texto visible y no solo un color.
- Consistencia: Inicio y Estadísticas usan la misma configuración por fecha y muestran cifras coherentes tras guardar.
- Conservación del histórico: guardar una configuración no reescribe ni recalcula días pasados; las versiones nuevas solo afectan a su fecha de vigencia en adelante.
- Persistencia: las versiones de configuración sobreviven a la recarga y se comparten entre navegadores que usen el mismo servidor.
- Integridad: un fallo de lectura o escritura nunca deja una configuración a medias ni sobrescribe datos inválidos.
- Idioma: todos los textos, etiquetas, errores, avisos y nombres de días en español; identificadores y código en inglés.
- Rendimiento: guardar la configuración no bloquea la interfaz y no introduce dependencias nuevas.
- Responsive: el formulario, el aviso y la tarjeta de días libres se adaptan a 375 px sin scroll horizontal y sin cambiar el tamaño de la tarjeta por su contenido.

## Casos límite

- Meta de 15 minutos (mínimo válido) y de 1439 minutos (máximo válido); 14 y 1440 se rechazan.
- Meta vacía, con decimales, negativa o no numérica: error asociado y sin guardar.
- Horas fuera de 0–23 o minutos fuera de 0–59: error asociado y sin guardar.
- Meta de 599 minutos: sin aviso de salud. Meta de 600 minutos o más: aviso visible, editable y guardable.
- El aviso aparece al superar el umbral y desaparece al bajarlo, sin borrar lo escrito.
- Cupo 0: sin días fijos, sin tarjeta de días libres y racha como hasta ahora.
- Cupo 6 con 6 días fijos: un único día de la semana queda obligado a cumplir la meta.
- Cupo reducido por debajo de los días fijos ya marcados: no se guarda hasta desmarcar los sobrantes.
- Al reducir el cupo a 0, se desmarcan los días fijos.
- La tarjeta de días libres aparece al pasar de cupo 0 a mayor que 0 y desaparece al volver a 0.
- Día repetido en los días fijos: error y sin guardar.
- Día fijo que alcanza la meta: cuenta una sola vez, en «Meta cumplida»; la tarjeta y la celda muestran un estado combinado de «día libre con meta cumplida», sin crear un registro aparte.
- Día no fijo que alcanza la meta: cuenta como meta cumplida, no consume cupo suelto y no se indica como día libre.
- Un día aparece exactamente en una de las tres categorías de «Días con actividad»: meta cumplida, sin meta o días libres estudiados.
- La indicación de día libre convive con la meta cumplida, la selección y el día actual sin ocultar ninguna.
- Celda libre sin clases: su texto accesible dice «día libre» en vez de «sin clases»; con clases, muestra los minutos y «día libre».
- Día libre estudiado por debajo de la meta: no rompe la racha, aparece en «Días libres estudiados» y no baja el porcentaje.
- Día libre con cero clases: no aparece en «Días con actividad» ni en «Días libres estudiados», pero se indica como libre en la tarjeta y en el calendario.
- Día no fijo con clases por debajo de la meta: consume un suelto si queda; al agotarse, rompe la racha y cuenta como «sin meta».
- Día no fijo sin clases: mismo criterio que un día con clases por debajo de la meta.
- Semana sin días con meta: la racha no se prolonga; los sueltos no se acumulan para la semana siguiente.
- Cambio de meta a mitad de semana: los días anteriores conservan su meta; el día del cambio y los posteriores usan la nueva.
- Cambio solo de meta a mitad de semana: el cupo suelto, los días fijos y lo ya consumido no se recalculan.
- Cambio de días libres a mitad de semana: los días anteriores conservan su regla; los sueltos ya consumidos se descuentan del nuevo cupo.
- Cupo suelto ya consumido y cambio a días fijos a mitad de semana: los días pasados siguen siendo libres y no se revocan; los fijos nuevos cuentan desde el cambio; el cupo suelto nuevo se descuenta de lo ya consumido.
- Varios cambios de configuración en la misma semana: se aplican en orden; cada día conserva la regla vigente en su fecha.
- Varios guardados el mismo día: prevalece el último y hoy se evalúa con él.
- Hoy todavía sin meta: no se consume ningún suelto por hoy ni se rompe la racha hasta que termine el día. Si hoy es fijo, ya se indica como día libre.
- Día de hoy no fijo y con un suelto disponible: no se indica como libre hasta que termine el día sin alcanzar la meta.
- Cambio de semana: el lunes el cupo suelto vuelve a estar completo.
- Fecha de referencia futura: un día fijo se indica como libre; un día no fijo no consume suelto ni se indica como libre hasta que llegue.
- Editar o borrar una clase de un día pasado recalcula su meta, su consumo de suelto y su indicación de día libre, sin alterar la configuración histórica.
- Formulario abierto al seleccionar otra fecha de referencia en Inicio: muestra la configuración vigente hoy (no la de la fecha consultada), los ajustes siguen siendo globales y el guardado afecta desde hoy.
- Sin configuración guardada: se muestra la meta de 180 minutos y no aparece la tarjeta de días libres.
- Configuración guardada inválida: error explícito al cargar; no se aplican valores por defecto en silencio; guardar una configuración válida desde Inicio la sustituye con un aviso previo.
- Fallo de red o del servidor al guardar: el formulario permanece abierto con los valores y se puede reintentar.
- Dos pestañas abiertas: la última configuración guardada es la vigente; la otra pestaña la toma al recargar o al volver a pedir datos.
- Porcentaje de cumplimiento sin días computables: se muestra 0 % sin dividir por cero.
- Periodo con varias metas vigentes: los textos no fijan una cifra y cada día se evalúa con su meta.
- 375 px: el formulario, el aviso, la indicación de día libre y la tarjeta de días libres no generan scroll horizontal.

## Fuera de alcance

- Días libres en fechas concretas, festivos o cupo manual marcado día a día.
- Programar cambios de configuración con fecha futura; solo se guardan con vigencia de hoy.
- Historial visible de versiones, edición de versiones pasadas o deshacer.
- Metas distintas por día de la semana, por temática o por periodo.
- Notificaciones, recordatorios o recomendaciones automáticas de descanso.
- Editar la configuración desde Estadísticas o desde otra vista que no sea Inicio.
- Perfiles de usuario, sincronización entre dispositivos o cuentas.
- Reescribir o recalcular los días pasados al cambiar la configuración.
- Rediseñar el calendario más allá de la escala proporcional y la indicación de día libre.
- Cambiar los límites de duración de las clases o de la meta más allá de 15–1439.
- Exportar o importar la configuración.

## Criterios de finalización

- RF-1 a RF-32 cubiertos por tests del dominio, del formulario, de la racha, del calendario y de las tarjetas de Inicio y Estadísticas.
- `npm test` y `npm run lint` en verde desde la raíz.
- Cada test nuevo falla sin el cambio (rojo → verde); la reversión se comprueba en la verificación detallada o de cierre.
- Comprobación manual en Chrome a 900 px y 375 px: el control abre y cierra el formulario, el aviso de 10 h aparece y desaparece, los días libres se indican en la tarjeta y el calendario, la tarjeta de días libres no cambia de tamaño y no hay scroll horizontal.
- La documentación de funcionalidades, reglas y estructura queda actualizada.

## Dudas abiertas

- [Resuelta] Aviso de salud: «Una meta de 10 h o más es muy exigente. Mantener horarios así durante periodos largos sin el descanso adecuado puede ser perjudicial para la salud.»
- [Resuelta] Calendario: se conservan los cinco niveles actuales con cortes 1/3 y 2/3; es la opción más sencilla y no añade colores.
- [Resuelta] Error de configuración inválida: se muestra en Inicio y Estadísticas.
- [Resuelta] Marca de día libre: diagonal visible en la celda, negra sin clases y blanca cuando hay actividad, además del texto accesible, que convive con la meta, la selección y el día actual.
- [Resuelta] Copy de la tarjeta de días libres: se redacta en el plan.

## Ajustes posteriores

### 2026-12-13 — Tarjetas de Inicio

- «Meta de hoy» comparte altura por fila con el resto de tarjetas; sustituye la exclusión anterior de RF-29.
- El porcentaje global de cumplimiento sale de «Días con actividad» a la tarjeta «Cumplimiento de la meta», siempre la última; la fórmula de RF-30 no cambia.
- «Esta semana» muestra siempre las horas semanales y la materia más estudiada; deja de cambiar a «Horas del día».
- Al elegir una fecha, solo «Meta del día» usa sus datos y el resto de tarjetas se atenúan.
