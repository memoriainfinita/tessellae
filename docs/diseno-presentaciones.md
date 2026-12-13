---
created: 2026-12-13
last_updated: 2026-12-13
---

# tessellae — diseño concreto de las presentaciones

Paso 4 del orden de construcción (`diseno.md`, 6), por tandas. Esta es la primera: fija y zonas. «mykl»: aceptado por mykl el 2026-12-13.

## 1. Lo que ya fijan PRD, spec y lienzo

- Interfaz (`spec.md`, 1; `diseno.md`, 7):
  - Cada presentación son reglas del núcleo y un renderizador de la capa DOM con el mismo id
  - Las de serie usan la misma interfaz pública que cualquiera de fuera
  - En el núcleo ya existe `PresentationRules`: contenedores, órdenes y destinos permitidos, y limpieza extra. Cada raíz declara su presentación
- Fija (`prd.md`, Presentaciones; lienzo, Fija):
  - Las posiciones las da la app; el usuario pliega y cambia tamaños. Nada se mueve ni se acopla, sin brújula
  - Paneles apilados que se pliegan con el patrón de acordeón de la APG: cada cabecera, un botón con `aria-expanded` dentro de un encabezado (`spec-dom.md`, 3)
  - Plegado a un lado, el panel queda en una tira vertical con su nombre
  - Flotantes y paneles en el borde solo si la app los activa (`prd.md`, Presentaciones)
- Zonas (`prd.md`, Presentaciones; `spec.md`, 1; lienzo, Zonas):
  - Pilas de pestañas en zonas con nombre, alrededor de la zona de documentos. Cada zona, región con nombre (`prd.md`, Principios)
  - Destinos: las zonas, dentro de una pila o como pila nueva en su zona. Dentro de cada zona, división libre
  - Cada esquina es de una de sus dos zonas vecinas, a elección de la app (`setCorner` de Qt); inferior a todo lo ancho y laterales a toda la altura son dos combinaciones
- Ya en el núcleo: destino `zone`, nombre de zona en la pila, «A la zona» en «Mover…», pilas de acordeón con `expanded`, y `size.collapse` y `size.expand` sobre ellas

## 2. Decisiones

- Lados de zona: inicio, fin, arriba y abajo, y documentos en medio. La app elige cuáles hay y de quién es cada esquina (mykl)
- Una zona que se vacía sigue en el árbol, sin pintarse y sin ocupar espacio, y vuelve al mover algo a ella: «A la zona X» siempre se ofrece (mykl)
- Constructor nuevo `build.zones({ start, end, top, bottom, documents, corners })`, que produce el árbol de divisiones según las esquinas. La estructura de fuera es fija: el usuario no mueve zonas enteras ni divide fuera de ellas (mykl)
- Órdenes (mykl):
  - En zonas, las de la libre, con destinos «al lado» solo dentro de la misma zona
  - En fija, tamaño, plegar, mostrar, ocultar y activar; sin mover
  - «Mover…» no sale en fija
- Panel que no se pliega: opción `collapse: false` en el tamaño del tipo; su cabecera va sin botón (mykl)
- Pestañas en fija: contenedor que la app puede poner, sin mover pestañas entre grupos (mykl)
- Tira: todo hijo plegado de una división, en cualquier presentación; su botón lo despliega. En una división en línea, tira vertical de 32 px; en una de bloque, barra horizontal con el nombre (mykl; la barra, mykl, 2026-12-13, al revisar contra el PRD)
- Renderizadores de la capa DOM (mykl):
  - Interfaz `Renderer` por id de presentación, con `free`, `fixed` y `zones` de serie
  - La app añade los suyos con la opción nueva `renderers` de `mountDock`
  - Comparten las vistas de contenedor que ya hay (grupo, división, separador) y una nueva de acordeón
- Nombres de zona traducibles («Start zone», «Bottom zone», «Documents»), para la región y en «Mover…»; la app puede cambiarlos (mykl)
- Ensayo: dos disposiciones de fábrica más, fija y zonas, con un selector para cambiar entre ellas. El menú «Layout» completo, en el paso 5 (mykl)
- Pruebas, como hasta ahora, en los tres navegadores con axe-core: acordeón con teclado, plegar a tira, zona vacía que vuelve, destinos no válidos ausentes, esquinas en derecha a izquierda y 320 px (mykl)

### Huecos cerrados al revisar contra el PRD

Revisión del diseño contra el PRD entero, pedida por mykl el 2026-12-13; todo aceptado por mykl ese día.

- Esquinas en molinete (cada lado dueño de una esquina): las divisiones anidadas no las pintan; `build.zones` las rechaza con un error claro (mykl)
- La fija nunca crea estructura: sin pila donde quepa, `panel.open` se rechaza; la app reserva el sitio poniendo el panel oculto en su disposición de fábrica (mykl)
- Menú del panel en el acordeón, como el de la pestaña (Mayús F10, tecla de menú, clic derecho, pulsación larga): ocultar o cerrar, plegar o desplegar, renombrar con F2 (mykl; `prd.md`, Principios)
- Hueco de acciones de la app también en cada cabecera del acordeón (mykl; `prd.md`, Modelo)
- Foco al plegar: si estaba dentro, pasa a su cabecera o a su tira (WCAG 2.4.11). F6 llega a cada panel abierto del acordeón por su cabecera (mykl)
- Plegado es oculto: el panel recibe el aviso de oculto, su contenido se crea la primera vez que se abre y no se imprime. Los paneles ocultos no salen en la pila; una pila con todos ocultos no se pinta (mykl; `prd.md`, Modelo; Impresión)
- Panel que no se pudo crear o desconocido: en el acordeón, su panel de fallo con «reintentar» y «cerrar»; la cabecera lleva la marca de aviso (mykl; `prd.md`, Modelo)
- Las entradas de menú cuya orden no permite la presentación no salen («Mover…», flotar, mover grupo); un atajo de una orden no permitida se anuncia como no disponible en esta disposición (mykl)
- Una zona que vuelve recupera el tamaño que tenía antes de vaciarse, o el de serie del tipo (mykl)
- Mover a una zona se anuncia con el nombre de la zona (mykl; `prd.md`, Principios)
- Nivel del encabezado del acordeón: opción de `mountDock`, 3 de serie (mykl)
- Piezas nuevas (mykl; `prd.md`, Principios):
  - Estado desplegado con chevrón y bordes en alto contraste, no solo color
  - Objetivos de tamaño táctil con puntero grueso
  - Nombre largo de la tira recortado, con tooltip
  - El nombre accesible de la tira es el visible (control por voz)
  - Atributo estable para pruebas
- El destino de serie de los paneles nuevos pasa por el mismo filtro de la presentación: en zonas no se crea nada fuera de ellas (mykl)
- Renderizadores de fuera: un contexto con `node(id)`, que pinta cualquier hijo con las vistas de serie (mykl)

## 3. Archivos

- Núcleo: reglas de `fixed` y `zones` en `presentation.ts`; `build.zones` en `model/build.ts`; zona heredada y zona vacía en las órdenes y la limpieza
- Capa DOM: `render/renderers.ts` con la interfaz y los de serie; `views/stack.ts`, el acordeón; la tira lateral en `render/tree.ts`

## 4. Construido

Primera ronda del paso 4 (fija y zonas), construida el 2026-12-13 según las secciones 2 y 3.

- Núcleo (`packages/core`):
  - `fixedPresentation` y `zonesPresentation` en `presentation.ts`, registradas de serie
  - `build.zones` en `model/zones.ts`
  - Zona vacía que no se va (`cleanup.ts`, `lastOfZone`) y zona heredada al poner una pila al lado (`commands/ops.ts`)
  - Destinos `zone`, también para una zona vacía
  - `size.collapse: false` en el tipo
  - `Dock.permits(tipo)`: si la presentación admite una orden
  - Zona en el anuncio de mover
  - 90 pruebas
- Capa DOM (`packages/dom`):
  - Interfaz `Renderer` y `RenderCtx` (`node`, `region`), con `free`, `fixed` y `zones` de serie; opción `renderers` de `mountDock`
  - Acordeón en `views/stack.ts`:
    - `<h3>` de serie con un botón dentro, como en el lienzo; el nivel, con la opción `stackHeadingLevel`
    - Opción `entryActions` e icono `chevron`
    - Menú con plegar, renombrar, ocultar o cerrar y «Open panel»
  - Tira y barra en `render/tree.ts`; F6 por las cabeceras en `view.ts`
  - Nombre de cada zona: `messages.zoneName`, puesto con `aria-labelledby` en un texto oculto del dock que lleva su idioma. La región no lleva `lang`, porque contiene los paneles de la app
  - «Open panel» en la fija: un panel oculto vuelve a su sitio; uno que no está en la disposición se abre con `panel.open`, que no mueve nada
  - 51 pruebas nuevas en `test/presentations.test.ts`, 17 por navegador. La batería entera: 303 en verde y 6 saltadas, las de dedo fuera de Chromium
- App de ensayo: disposiciones «Fixed» y «Zones», con selector de disposición y un panel «Arrange» que no se pliega

### Decisiones al construir

Aceptadas por mykl el 2026-12-13, todas con su recomendación. Los puntos 10, 11 y 12, como cambios aparte, hechos el 2026-12-14 con sus pruebas:
- 10: `sizesFor` lleva cada parte a su mínimo y máximo antes de repartir, y `materializeSizes` guarda esa medida para los hijos visibles. Prueba en el núcleo (1:9 a 800 px da 100 y 700) y en la de 320 px
- 11: `tabindex="-1"` en las dos listas de pestañas. La prueba de 320 px falla sin él solo en Firefox
- 12: la raíz principal sin nada que mostrar pinta el estado vacío del dock (`data-tsl="dock-empty"`), el mismo del grupo, ahora en `views/empty.ts`. Recibe el foco al ocultar el último panel, y la opción `empty` de la app lo recibe con el id de la raíz
- Batería entera: núcleo con 91; capa DOM con 306 en verde y 6 saltadas

1. Una pila con un panel que nunca se pliega tampoco se pliega entera en su división: plegarla escondería ese panel. Recomendación: así
2. En la fija, las órdenes que mueven por el árbol (`panel.move`, `group.move`, `grid.move`) se rechazan siempre. Flotar, borde y ventana aparte dependen solo de sus banderas, para que `{ ...fixedPresentation, floating: true }` funcione como dice la sección 2. Recomendación: así
3. Si se mueve la pila con el papel de documentos y su zona tiene otra pila, el papel pasa a esa otra. Así los documentos nuevos siguen abriéndose en la zona de documentos. Recomendación: así
4. En cualquier presentación, un hijo de una división sin nada que mostrar (una zona vacía, una pila con todo oculto) no ocupa sitio ni deja separador. Antes medía 0, pero su separador seguía siendo enfocable. Recomendación: así
5. El panel dentro del acordeón es `role="group"` con nombre por su cabecera: ni región (el PRD las quiere en zonas, no en cada panel) ni `tabpanel`. Recomendación: así
6. Un panel que nunca se pliega no tiene botón en su cabecera, así que F6 se detiene en su botón de menú, lo único enfocable de esa cabecera. Recomendación: así
7. En el menú «Move…», cada zona sale como «To Start zone», y así para las demás. El texto es `menu.zone(nombre)`, y el nombre sale de `messages.zoneName`; la app traduce los dos. Recomendación: así
8. A 320 px, medido en la prueba (el fallo de origen es el punto 10):
   - La zona inicial mide 80 px, aunque el Explorador pide un mínimo de 100
   - En ese ancho, el botón «2 more» ocupa 62 px, y la lista de pestañas se queda con 14
   - De la pestaña con foco se ven 14 de sus 110 px
   - La prueba comprueba que no hay desbordamiento horizontal y que la pestaña con foco se ve en parte
   - Por debajo de 600 px manda la disposición de móvil del PRD, que llega en la tercera ronda

   Recomendación: arreglar el punto 10 y, en zonas, nada más
9. Arreglado al medir el punto 8; fallo anterior a esta ronda y de todas las presentaciones:
   - La fila de fijadas, con `hidden`, seguía pintada: su `display: flex` anulaba `hidden` y dejaba su raya de 1 px en cada grupo
   - Con `.tsl-tablist[hidden] { display: none }` desaparece
   - La prueba de arrastrar un grupo desde la parte vacía de la cabecera pulsaba justo sobre esa raya. Ahora usa un dock más ancho, con sitio vacío de verdad tras las pestañas

   Recomendación: dejarlo así
10. Fallo del núcleo, anterior a esta ronda y de todas las presentaciones: en la primera medida, las proporciones se escalan sin aplicar los mínimos de los tipos (`sizing.ts`, `sizesFor`). Recomendación: aplicar los mínimos y máximos en esa primera medida y repartir lo que sobre o falte por prioridad, como ya se hace al cambiar el espacio. Es un cambio aparte, con sus pruebas
11. Fallo de Firefox, anterior a esta ronda: con pestañas que desbordan, la lista de pestañas es una parada propia de Tab, antes de la pestaña (Firefox hace enfocables los contenedores con desplazamiento). Recomendación: `tabindex="-1"` en las listas de pestañas. Siguen enfocables por código, pero no son una parada de Tab. Es un cambio aparte, con su prueba en Firefox
12. Si todos los paneles de una pila están ocultos, la pila no se pinta. Sus paneles vuelven desde cualquier «Open panel». Pero en una disposición hecha solo de pilas, con todo oculto, no queda nada en pantalla. Recomendación: mostrar entonces el estado vacío del dock, con su orden de abrir paneles (`prd.md`, Grupos: estado vacío)
13. Visto en la batería entera: la prueba de soltar desde fuera en Chromium falló una vez con carga y pasó dos veces sola. Es anterior a esta ronda; en la última pasada entera no falló. Recomendación: dejarla anotada y mirarla si vuelve
