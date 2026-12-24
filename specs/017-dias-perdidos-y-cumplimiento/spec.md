# Spec 017 — Días perdidos y cumplimiento con días sin clases

> Origen: petición del mantenedor (2026-12-24)
> Estado: implementada (2026-12-24)

## Contexto y objetivo

Hoy la tarjeta «Días con actividad» de Inicio solo contabiliza días con clases. Un día no libre, ya
terminado y posterior al primer registro que no tiene clases ni alcanza la meta rompe la racha,
pero no aparece en «Sin meta» ni afecta al porcentaje de cumplimiento. Además, la tarjeta «Días
que alcanzaron su meta» de Estadísticas mezcla el número de días con meta, el porcentaje de
cumplimiento y la mejor racha sin desglosar de dónde sale el porcentaje.

Se quiere reconocer ese tipo de día con un concepto propio, «día perdido», y una tarjeta en Inicio
y en Estadísticas. El porcentaje de cumplimiento pasa a incluir los días perdidos y los días con
actividad que no alcanzaron la meta. En Estadísticas, la tarjeta de días con meta se queda solo con
los días que cumplieron y la racha, y el porcentaje pasa a una tarjeta propia con el detalle de
días sin meta y días perdidos. Además, la aplicación deja de permitir registrar o editar clases
con fecha futura.

## Usuarios / actores

- Estudiante que consulta Inicio y Estadísticas para saber si cumple su meta diaria, cómo evoluciona
  su constancia y cómo se desglosa su porcentaje de cumplimiento.

## Historias de usuario

- H1: Como estudiante quiero ver los días en los que no estudié ni alcancé la meta para ser
  consciente de los huecos de mi constancia sin ensuciar la tarjeta de actividad.
- H2: Como estudiante quiero que el porcentaje de cumplimiento refleje todos los días en los que
  debía cumplir la meta, incluidos los días perdidos, para que sea coherente con la racha.
- H3: Como estudiante quiero que la tarjeta de días con meta de Estadísticas muestre los días que
  cumplieron y mi mejor racha, sin mezclar el porcentaje.
- H4: Como estudiante quiero una tarjeta propia de cumplimiento en Estadísticas que muestre el
  porcentaje y cuántos días sin meta y cuántos perdidos lo componen.
- H5: Como estudiante quiero que Inicio y Estadísticas usen el mismo criterio para llamar día
  perdido y calcular el cumplimiento, para no ver cifras contradictorias.
- H6: Como estudiante quiero que la aplicación no me deje guardar clases con fechas futuras para
  no ensuciar mi historial ni mis estadísticas.

## Definiciones

- **Primer registro**: fecha de la clase más antigua registrada cuya fecha no sea futura. Los días
  anteriores al primer registro quedan fuera de todos los cálculos de esta spec. Si no hay clases
  con fecha pasada o de hoy, no hay histórico que evaluar.
- **Día con actividad**: fecha con al menos una clase registrada.
- **Día sin meta (con actividad)**: día con actividad, no libre, que no alcanzó la meta. Es la
  categoría «Sin meta» de la tarjeta «Días con actividad» y una de las dos categorías de detalle de
  la nueva tarjeta de cumplimiento de Estadísticas.
- **Día perdido**: día no libre, ya terminado y posterior al primer registro que no tiene clases y
  no alcanzó la meta. No incluye días libres, días futuros, días anteriores al primer registro ni
  el día de hoy sin clases.
- **Día computable para el cumplimiento**: día posterior al primer registro y ya considerado que
  no es un día libre sin meta. Incluye exactamente los días con meta cumplida, los días sin meta
  (con actividad, no libres) y los días perdidos.
- **Porcentaje de cumplimiento**: días con meta cumplida divididos entre días computables,
  expresado de 0 % a 100 % y redondeado al entero más cercano.
- **Día de hoy considerado**: hoy entra en los cálculos si ya tiene al menos una clase; si no
  tiene clases, se espera a que termine el día para considerarlo. Si hoy tiene clases pero no
  alcanza la meta, cuenta como día sin meta (con actividad); si no tiene clases ni meta, todavía
  no cuenta como día perdido.
- **Periodo seleccionado en Estadísticas**: rango de fechas elegido mediante los periodos y la
  fecha de referencia. Los cálculos de días perdidos y cumplimiento solo consideran los días del
  periodo que cumplen las reglas de primer registro, día terminado y día de hoy considerado.

## Requisitos funcionales (EARS)

- RF-1: EL SISTEMA muestra en Inicio una tarjeta propia titulada «Días perdidos», con subtítulo
  «Histórico completo», situada después de «Días con actividad» y antes de «Días libres» (si
  aparece) y de «Cumplimiento de la meta».
- RF-2: EL SISTEMA muestra en la tarjeta «Días perdidos» el número de días perdidos con su unidad
  «día» o «días» y la nota «Sin clases ni meta, no libres».
- RF-3: EL SISTEMA calcula los días perdidos como los días no libres, ya terminados y posteriores
  al primer registro que no tienen clases ni alcanzaron la meta.
- RF-4: EL SISTEMA mantiene la tarjeta «Días con actividad» con el mismo significado: su número
  principal son los días con clases y su desglose «Meta cumplida», «Sin meta» y «Días libres
  estudiados» sigue sumando los días con actividad. Un día perdido no aparece en esa tarjeta.
- RF-5: EL SISTEMA muestra en Estadísticas una tarjeta propia titulada «Días perdidos», con el
  nombre del periodo seleccionado como descripción, el número de días perdidos del periodo con su
  unidad y la nota «Sin clases ni meta, no libres». Se sitúa después de «Días que alcanzaron su
  meta» y antes de «Cumplimiento de la meta» y «Clase más larga».
- RF-6: EL SISTEMA muestra «Días perdidos» con cero cuando no hay días perdidos, tanto en Inicio
  como en Estadísticas, sin ocultar la tarjeta.
- RF-7: EL SISTEMA calcula el porcentaje de cumplimiento como días con meta cumplida divididos
  entre días computables, incluyendo en el denominador los días sin meta y los días perdidos, y
  excluyendo los días libres sin meta y los días anteriores al primer registro.
- RF-8: EL SISTEMA muestra el porcentaje de cumplimiento en la tarjeta «Cumplimiento de la meta»
  de Inicio, que sigue siendo la última tarjeta de Inicio, con el criterio de RF-7.
- RF-9: EL SISTEMA muestra en Estadísticas una tarjeta propia titulada «Cumplimiento de la meta»,
  con el nombre del periodo seleccionado como descripción, situada después de «Días perdidos» y
  antes de «Clase más larga».
- RF-10: LA TARJETA «Cumplimiento de la meta» de Estadísticas muestra como dato principal el
  porcentaje de cumplimiento del periodo y, como detalle, dos filas: «Sin meta» con la cantidad de
  días sin meta (con actividad) y su porcentaje, y «Días perdidos» con la cantidad de días perdidos
  y su porcentaje. No muestra fila de días con meta.
- RF-11: EL SISTEMA calcula los porcentajes de detalle «Sin meta» y «Días perdidos» dividiendo su
  cantidad entre los días computables del periodo, de modo que ambos porcentajes más el porcentaje
  principal corresponden a las tres categorías que forman los días computables. Los porcentajes de
  detalle se redondean al entero más cercano y muestran «<1 %» cuando la cantidad es mayor que 0 y
  el redondeo da 0.
- RF-12: SI un ámbito no tiene días computables, ENTONCES el porcentaje de cumplimiento y los
  porcentajes de detalle muestran 0 %.
- RF-13: EL SISTEMA muestra en la tarjeta «Días que alcanzaron su meta» de Estadísticas solo la
  cantidad de días con meta cumplida y la mejor racha, sin subtítulo, sin porcentaje de
  cumplimiento y sin añadir la cantidad de días sin meta.
- RF-14: EL SISTEMA aumenta el tamaño de fuente de la línea de mejor racha de la tarjeta «Días que
  alcanzaron su meta» respecto al tamaño actual para ocupar el espacio que deja el porcentaje
  retirado, manteniendo el texto «🔥 Mejor racha: N días».
- RF-15: EL SISTEMA considera hoy en los cálculos de días perdidos y cumplimiento si y solo si hoy
  tiene al menos una clase. Si hoy tiene clases y no alcanza la meta, cuenta como día sin meta y
  suma en el denominador del cumplimiento; si hoy no tiene clases, no cuenta como día perdido
  hasta que termine el día.
- RF-16: EL SISTEMA no cuenta como día perdido ni como día sin meta un día libre sin meta. Un día
  libre con meta cuenta como día con meta cumplida y como día computable; un día libre con clases
  por debajo de la meta sigue contando como «Día libre estudiado» o su equivalente en Estadísticas
  de días libres.
- RF-17: EL SISTEMA excluye de días perdidos y del cumplimiento los días anteriores al primer
  registro, los días futuros y los días del periodo fuera del rango seleccionado.
- RF-18: EL SISTEMA aplica en el periodo «Todos los registros» el mismo ámbito histórico que en
  Inicio para días perdidos y cumplimiento: desde el primer registro hasta el último día
  considerado, incluidos los días transcurridos posteriores al último registro, para que ambas
  vistas coincidan. Las horas, promedios, temáticas, clase más larga y días libres del periodo no
  cambian su cálculo.
- RF-19: SI no hay ninguna clase válida registrada, ENTONCES los días perdidos son cero, el
  porcentaje de cumplimiento y los porcentajes de detalle son 0 % y las tarjetas muestran su estado
  vacío sin errores.
- RF-20: EL SISTEMA rechaza registrar o editar una clase con fecha posterior a la fecha de hoy,
  tanto desde la interfaz como por la API, mostrando un error claro en español y sin guardar
  cambios. Esta regla solo afecta al alta y la edición de clases: los filtros, la fecha de
  referencia y las consultas de estadísticas siguen admitiendo las fechas que ya admitían.
- RF-21: SI existiera una clase con fecha futura guardada antes de este cambio, EL SISTEMA la
  conserva sin borrarla, pero no la cuenta como primer registro ni la incluye en días perdidos,
  cumplimiento, días con actividad u otras métricas históricas.
- RF-22: EL SISTEMA no altera el resto de métricas de Inicio y Estadísticas (días con actividad,
  promedios, horas, temáticas, días libres, clase más larga y racha) salvo lo necesario para que
  el porcentaje y los días computables usen el criterio nuevo.

## Requisitos no funcionales

- Consistencia: Inicio y Estadísticas calculan días perdidos y cumplimiento con las mismas reglas
  para los mismos días; en «Todos los registros» ambas vistas muestran las mismas cifras.
- Accesibilidad: las nuevas tarjetas y las filas de detalle de la tarjeta de cumplimiento tienen
  etiquetas accesibles que distinguen «Sin meta» y «Días perdidos» sin depender del color; la
  racha conserva su texto comprensible.
- Idioma: todos los textos nuevos y el error de fecha futura están en español.
- Responsive: las nuevas tarjetas y la tarjeta de cumplimiento con detalle se adaptan a 375 px sin
  scroll horizontal ni desbordamiento.
- Contrato: las respuestas nuevas mantienen la validación del contrato y un dato inválido se
  muestra como error visible, no como una cifra falsa.
- Fechas: la comprobación de fecha futura usa la fecha local del día, en coherencia con el resto de
  reglas de fechas de la aplicación.

## Casos límite

- Sin clases registradas: días perdidos 0, cumplimiento 0 % y detalle 0 días.
- Un periodo completamente anterior al primer registro: días perdidos 0 y cumplimiento 0 %.
- Un periodo que empieza antes del primer registro: los días previos no cuentan.
- El día de la primera clase alcanza o no la meta: cuenta como día con actividad con o sin meta,
  nunca como perdido.
- Hoy con clases por debajo de la meta: cuenta como día sin meta, no como perdido.
- Hoy con clases que alcanzan la meta: cuenta como día con meta cumplida.
- Hoy sin clases: no cuenta como perdido hasta mañana; si es libre, tampoco cuenta mañana.
- Ayer sin clases y no libre: cuenta como día perdido.
- Día libre sin clases: no cuenta como perdido ni como computable.
- Día libre con clases y sin meta: cuenta como día libre estudiado, no como perdido ni como sin
  meta.
- Día libre con meta: cuenta como día con meta cumplida y computable.
- Varios días seguidos sin clases y sin meta: todos cuentan como días perdidos, salvo los libres y
  los anteriores al primer registro.
- Periodo semanal en curso con días futuros: los futuros no cuentan como perdidos ni como días sin
  meta.
- Periodo «Todos los registros» con última clase antigua y días posteriores sin actividad: los días
  transcurridos posteriores al último registro cuentan igual que en Inicio para días perdidos y
  cumplimiento, sin alterar el resto de métricas del periodo.
- Tarjeta de cumplimiento con un solo día perdido o un solo día sin meta: usa singular en la
  cantidad y «día».
- Porcentaje de detalle con cantidad mayor que 0 que redondea a 0: muestra «<1 %».
- Porcentajes redondeados: se acepta que el principal y los de detalle no sumen exactamente 100 %
  por redondeo; la suma de las cantidades sí coincide con los días computables.
- Periodo sin días computables por estar formado solo por días libres: 0 % y 0 días sin meta y
  perdidos.
- Intento de crear o editar una clase con fecha de mañana o posterior: error explícito y la clase
  no se crea ni se modifica.
- Editar una clase existente y ponerle una fecha futura: se rechaza y conserva la fecha anterior.
- Elegir una fecha futura en un filtro de Historial o en la fecha de referencia de Inicio o
  Estadísticas: sigue permitido como hasta ahora; la prohibición solo aplica a la fecha de la
  clase que se registra o edita.
- Clase futura preexistente antes del cambio: se conserva, pero no entra en los cálculos ni
  históricos ni del periodo.
- Cambio de meta o de días libres: cada fecha conserva la configuración vigente en su fecha.

## Fuera de alcance

- Un segundo porcentaje calculado solo con días con actividad.
- Cambiar el significado, el título o el desglose de «Días con actividad».
- Cambiar la regla de racha o la de días libres.
- Rediseñar las tarjetas existentes más allá de lo pedido.
- Nuevos periodos, filtros de días perdidos o listados de fechas concretas.
- Notificaciones o recomendaciones a partir de los días perdidos.
- Borrar automáticamente clases futuras que ya existieran antes del cambio.

## Criterios de finalización

- RF-1 a RF-22 cubiertos por tests de backend, contrato y frontend.
- `npm test` y `npm run lint` en verde desde la raíz.
- Cada test nuevo falla sin el cambio (rojo → verde); la reversión se comprueba en la verificación
  detallada o de cierre.
- Comprobación manual en Chrome a 375 px y 900 px de las nuevas tarjetas, la tarjeta de
  cumplimiento con detalle, la racha ampliada y la ausencia de scroll horizontal.

## Dudas abiertas

Ninguna bloqueante. Decisiones cerradas con el mantenedor: un único porcentaje de cumplimiento
mostrado en Inicio y en una tarjeta propia de Estadísticas; los días perdidos son solo días no
libres sin clases ni meta; «Sin meta» en la tarjeta de cumplimiento son solo días con actividad no
libres sin meta; hoy sin clases espera a mañana; los días anteriores al primer registro no se
cuentan; «Todos los registros» coincide con Inicio en días perdidos y cumplimiento; no se permiten
clases futuras.
