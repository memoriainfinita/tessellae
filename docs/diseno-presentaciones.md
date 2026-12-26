---
created: 2026-12-13
last_updated: 2026-12-21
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
   - Por debajo de 600 px manda la disposición de móvil del PRD, que llega en la cuarta ronda (sección 7)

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

## 5. Segunda ronda: flotantes

Diseño propuesto el 2026-12-14 y aprobado entero por mykl ese día, con los huecos de la revisión. Construido el 2026-12-14 (más abajo, «Construido»).

### Lo que ya fijan PRD, spec, lienzo y núcleo

- PRD (Modelo; Principios; Presentaciones; Arrastre):
  - Ventana flotante con su propio árbol
  - Región con nombre
  - Las flechas la mueven solo con el foco en su marco o título
  - Guías de alineación e imán al arrastrarla
  - Cualquier presentación puede permitirlas
- `spec-dom.md`:
  - `region`, no `dialog` (3)
  - Mayús con las flechas cambia su tamaño (3)
  - Su posición inicial no tapa lo que tiene el foco (3)
  - Al cerrarla, el foco vuelve al grupo que lo tenía antes; si no queda, al primero (4)
  - Ctrl o Cmd suelta el imán (6)
  - Fuera de la pantalla, se recoloca con la barra de título entera dentro del dock y, si no cabe, se achica (9)
- Lienzo, tabla «Flotantes y móvil»:
  - Dos formas de cabecera. Una es la lista de pestañas con el menú de la ventana. La otra, para un panel solo, lleva título y los botones «Dock», «Maximize», menú y «Close»
  - Asa de tamaño en la esquina final
  - Menú de la ventana: «Position ▸», «Size ▸», «Dock to ▸», «Open in new window» y «Close window»
  - Guías discontinuas con etiqueta («Aligned with Scope»)
- Ya en el núcleo:
  - `window.float`, `window.setRect` y `window.raise`, y el destino `float`
  - El rectángulo de la ventana, en ejes lógicos, y su orden de apilado `z`
  - Las raíces flotantes vacías se quitan solas
  - Las flotantes van en el orden de lectura detrás de la principal, de atrás adelante
  - Una raíz flotante usa la presentación de la principal, y su bandera `floating` decide si se puede flotar
- Atajo de serie: flotar, Alt+Mayús+F; Ctrl+Mayús+F en Mac (`spec-dom.md`, 11)

### Decisiones que cambian algo ya aceptado

A. Volver a acoplar en la fija:
   - La fija con `floating: true` deja flotar (decisión 2 de la sección 4), pero rechaza `panel.move` y `group.move`. Así, lo flotado no tendría orden para volver
   - Orden nueva del núcleo, `window.dock { root }`, que devuelve lo que hay en la ventana a su sitio de origen, guardado en la raíz al flotar. Si ese sitio ya no existe, va al destino de serie de los paneles nuevos; en la fija, a una pila donde quepa, como `panel.open`
   - La fija la permite, porque solo devuelve lo que puso la app. Entra en el catálogo de `spec.md`, 4
   - Donde no se puede mover pero sí flotar (la fija con `floating: true`), «Float» sale como entrada propia en el menú de la pestaña y en el de la cabecera del acordeón, porque «Move…» no sale. Por lo mismo, en la fija el menú de la ventana no tiene «Dock to ▸»: solo «Dock»

   Recomendación: así
B. En una flotante con un solo grupo, la parte vacía de su cabecera mueve la ventana, y no arrastra el grupo con brújula como dice `spec-dom.md`, 6:
   - El grupo sale de la ventana con «Dock», con «Dock to ▸» o arrastrando sus pestañas
   - Alternativa: que la cabecera siga arrastrando el grupo con brújula y la ventana se mueva solo desde el asa (punto 3). Es más coherente con el resto del dock, pero deja una sola zona pequeña para mover la ventana con el puntero

   Recomendación: la cabecera mueve la ventana, y `spec-dom.md`, 6 lo dice como excepción

### Decisiones

1. Pintado:
   - Cada raíz flotante es un `section.tsl-float` dentro del dock, situado con propiedades lógicas (`inset-inline-start`, `inset-block-start`), así que se espeja sola en derecha a izquierda. `z-index` por su `z`
   - Región con nombre («Floating window: Scope, Phase»), por `aria-labelledby` a un texto oculto con el idioma del dock, como las zonas
   - La pinta el renderizador de su presentación

   Recomendación: así
2. Cabecera, según lo que contiene:
   - Un grupo: su cabecera hace de barra de título, como en el lienzo, y su botón de menú es el de la ventana, con las órdenes del grupo y las de la ventana
   - Un grupo con pestaña única: título con el nombre y los botones «Dock», «Maximize», menú y «Close», como en el lienzo
   - Varios grupos (una división dentro): barra de título propia, con el nombre de la ventana y su menú; cada grupo, con su cabecera

   Recomendación: así
3. El «marco» de la spec es un botón asa al inicio de la barra de título, «Move Scope window», con su descripción de teclas:
   - Flechas: mueven 10 px
   - Mayús con las flechas: cambia el tamaño 10 px
   - Intro o Espacio: abre «Position ▸»

   Las flechas no pueden ir en la cabecera: ahí ya cambian de pestaña. El lienzo no tiene el asa; se le añade. Una ráfaga de flechas es un solo paso del historial, como el separador.

   Alternativa: hacer enfocable el propio marco, con una parada más de F6 en cada ventana. Recomendación: el asa
4. Mover con puntero:
   - Se arrastra el asa o la parte vacía de la barra de título
   - La ventana se mueve en vivo y, al soltar, se da una sola orden `window.setRect`
   - Escape la devuelve a su sitio
   - Sin brújula al mover. Se acopla con «Dock», con «Dock to ▸» o arrastrando una pestaña

   Alternativa: brújula mientras se mueve la ventana, como Visual Studio y Qt ADS. Como las flotantes están siempre sobre el dock, la brújula saldría siempre y acoplaría sin querer. Recomendación: sin brújula
5. Guías e imán:
   - Alineación con los bordes de las demás flotantes y con los del dock, y ventanas que se tocan
   - Imán a 8 px; Ctrl o Cmd mientras se arrastra, sin imán
   - Rayas discontinuas con etiqueta, `aria-hidden`
   - Al soltar, un anuncio de una línea («Scope window moved, aligned with Meters»)

   Recomendación: así
6. Cambiar el tamaño con puntero:
   - Desde los bordes y las esquinas, con una franja de agarre de 8 px, o de 44 px con puntero grueso, y con el asa visible de la esquina final
   - Mínimo: el que piden los tipos de su contenido en los dos ejes (`constraintOf`), más la cabecera
   - Máximo: el dock

   Recomendación: así
7. Sin arrastrar (WCAG 2.5.7), en el menú de la ventana:
   - «Position ▸»: nueve posiciones con nombre, las esquinas, el centro de cada lado y el centro
   - «Size ▸»: «Smaller», «Larger» y «Default size»
   - «Dock to ▸»: los destinos del menú de mover
   - «Close window»
   - «Open in new window» no sale hasta que haya ventanas aparte (punto 19)

   Recomendación: así
8. El botón «Dock» da `window.dock` (punto A). Recomendación: así
9. «Maximize» en una flotante usa `group.maximize`: el grupo llena el dock y tapa la principal y las demás flotantes, que quedan `inert`. Cambio en el núcleo: hoy un grupo maximizado solo tapa su propia raíz. Recomendación: así
10. Al frente: pulsar o enfocar dentro de una ventana la sube (`window.raise`). En el núcleo ya no es un paso del historial y se permite con la disposición bloqueada (`COMMANDS`). Al deshacer otro paso, vuelve el orden de apilado de ese paso. Recomendación: así
11. Posición inicial, cuando la orden no trae rectángulo:
   - Tamaño: 480 × 320, agrandado hasta los mínimos de su contenido (`constraintOf` en los dos ejes). El tamaño de serie del tipo es un solo número, de un eje, y no da los dos
   - Sitio: centrada en el dock y desplazada 24 px por cada flotante que ya haya
   - Si así tapa el grupo del que sale, va a la esquina con más sitio libre

   La calcula la capa DOM y la pasa en la orden. Recomendación: así
12. Fuera de la pantalla:
   - La capa DOM la pinta recolocada sin tocar lo guardado. Cuando el dock vuelve a crecer, recupera su sitio. Sin paso del historial ni guardado
   - Los tamaños de dentro se calculan con el rectángulo pintado (`dock.sizes(raíz, espacio pintado)`), no con el guardado, para que el contenido no se salga
   - Si el dock es más pequeño que los mínimos de su contenido, manda el dock: la barra de título queda entera y el contenido se recorta

   Recomendación: así
13. Foco:
   - Al flotar, el foco sigue al panel
   - Al cerrar la ventana, vuelve al grupo que tenía el foco antes de entrar en ella; si no queda, al primero
   - F6 sigue el orden de lectura del núcleo

   Recomendación: así
14. Flotar con puntero:
   - Soltar una pestaña o un grupo con Mayús pulsada lo deja flotando en ese punto. Mayús no se usa hoy en el arrastre
   - Sin Mayús, la brújula de siempre
   - Y «Floating window» en «Move…», que ya existe

   Recomendación: así
15. Atajo Alt+Mayús+F (Ctrl+Mayús+F en Mac), en el hueco que `runShortcut` deja para las flotantes:
   - Desde una pestaña o la cabecera del acordeón, flota su panel
   - El foco sigue al panel y se anuncia
   - Donde la presentación no lo permite, se anuncia «Not available in this layout», como los demás

   Recomendación: así
16. «Close window» cierra los paneles que se cierran y oculta los demás, cada uno con su aviso. Los documentos modificados pasan por la pregunta de la app (`spec.md`, 4). Recomendación: así
17. Con un grupo de la principal maximizado, las flotantes siguen encima. Son herramientas, como las paletas de un editor. Recomendación: así
18. Piezas:
   - Táctil: asa y barra de título con `touch-action: none`. Con el dedo, la barra mueve tras 350 ms quieto, como un grupo; el asa, en cuanto se mueve
   - Alto contraste: marco con borde; guías con `CanvasText`; la ventana activa, con borde más grueso, no solo con sombra
   - Movimiento reducido: sin animaciones
   - Impresión: los paneles de las flotantes, tras los de la principal
   - Atributo estable para pruebas

   Recomendación: así
19. Ventana aparte: no está en ninguna ronda del paso 4. Recomendación: una ronda propia justo después de esta, porque una ventana aparte vuelve como flotante. Las demás se corren: borde, hoja y móvil, 4; tablero, 5; anidados, 6 (7 desde el 2026-12-16; sección 9, D)
20. Ensayo: una flotante de fábrica en la disposición de escritorio, con dos paneles en pestañas. Recomendación: así
21. Pruebas, en los tres navegadores con axe-core:
   - Región con nombre
   - Mover y cambiar el tamaño con teclado y con puntero; guías, imán y Ctrl
   - «Position ▸» y «Size ▸»
   - «Dock» de vuelta a su sitio, también en la fija con `floating: true`
   - El atajo de flotar, con foco y anuncio
   - «Maximize»
   - Subir sin paso del historial
   - Recolocar al encoger y recuperar al crecer
   - Derecha a izquierda
   - Foco al cerrar y F6
   - Mayús al soltar, que flota

   Recomendación: así

### Huecos cerrados al revisar contra el PRD

Revisión del diseño contra el PRD entero, `spec.md` y `spec-dom.md`, pedida por mykl el 2026-12-14. Aprobados por mykl ese día.

1. Permisos y afinidades del tipo (`prd.md`, Modelo; `spec.md`, 2):
   - Flotar solo sale para los tipos que permiten flotar; el núcleo ya filtra el destino `float`
   - `window.dock` comprueba cada panel como cualquier movimiento: acoplar, afinidades y `canMove`. Si no hay sitio válido, se rechaza con su motivo
   - «Dock» queda con `aria-disabled` y dice por qué; un panel que no se acopla nunca no lleva «Dock»

   Recomendación: así
2. Disposición bloqueada (`spec.md`, 4; `spec-dom.md`, 3):
   - Mover, cambiar el tamaño, acoplar y cerrar la ventana se rechazan
   - El asa y las entradas del menú siguen enfocables con `aria-disabled`; el arrastre no empieza y se anuncia que está bloqueada
   - Subir al frente sigue permitido

   Recomendación: así
3. El contenido no se vuelve a crear al flotar ni al acoplar: el anfitrión se mueve con `moveBefore()`, como entre grupos. Sin él (Safari), los iframes se recargan, como ya pasa al mover (`prd.md`, No va; `spec-dom.md`, 1). Una ventana tapada por otra no recibe el aviso de oculto: sigue visible. Recomendación: así
4. Una flotante con todos sus paneles ocultos no se pinta, como una pila. Vuelve en su sitio y con su tamaño cuando se muestra uno, desde «Open panel». Recomendación: así
5. Cabecera que no está arriba: si el único grupo tiene la cabecera en un lateral, abajo o sin cabecera, la ventana lleva su barra de título propia, como con varios grupos (punto 2). Recomendación: así
6. Nombre de la región: `aria-labelledby` con dos piezas, el texto oculto «Floating window» con el idioma del dock y los nombres visibles de sus paneles, que llevan el suyo (`prd.md`, Anuncios e idiomas). Se actualiza al cambiar sus pestañas. Recomendación: así
7. En «Move…» y en «Dock to ▸», los grupos de una flotante salen con su ventana («Into Scope, in a floating window»), para distinguirlos de los de la principal. Recomendación: así
8. La brújula funciona también sobre los grupos de una flotante, y sus destinos de borde son los de la raíz bajo el puntero, la ventana o la principal (`spec-dom.md`, 6). Recomendación: así
9. Mientras se mueve o se cambia el tamaño de una ventana, los paneles van sin eventos de puntero, para que un iframe no se quede el arrastre (`spec-dom.md`, 6). Recomendación: así
10. Anuncios (`prd.md`, Principios):
   - Las flechas del asa no anuncian cada paso; al llegar al borde del dock se dice «At the edge of the dock»
   - «Position ▸» dice dónde ha quedado; «Size ▸», el tamaño nuevo, con `Intl.NumberFormat`
   - «Dock» dice adónde ha vuelto

   Recomendación: así
11. Botones de solo icono de la barra de título y el asa: nombre que se puede decir, con el del panel o la ventana («Dock Meters»), y tooltip según WCAG 1.4.13. Objetivos de 24 px como mínimo y de 44 px con puntero grueso. Recomendación: así
12. Doble clic en la barra de título: maximiza y restaura, como en las ventanas del sistema. Su equivalente es «Maximize» en el menú. Recomendación: así
13. Texto ampliado y zoom: la barra de título crece con el texto, y al recolocar se mide su altura real, no una fija. Recomendación: así
14. Destino de serie de los paneles nuevos: la regla del núcleo no cambia. Va al grupo activo aunque esté en una flotante; los documentos, a la zona de documentos. Recomendación: así
15. Con la principal vacía y flotantes a la vista, la principal muestra el estado vacío del dock y las flotantes siguen encima. Recomendación: así
16. Atajos: `window.dock` entra en el mapa de atajos sin combinación de serie, para que el usuario le ponga una en el editor (`prd.md`, Teclado). Recomendación: así
17. Dentro de una flotante manda su presentación: en zonas, división libre dentro de la ventana; en la fija, nada se mueve dentro. Recomendación: así
18. Ensayo: la flotante de fábrica lleva el panel de vídeo o el iframe, y una prueba comprueba que no se recarga al flotar ni al acoplar donde hay `moveBefore()` (`prd.md`, App de ensayo). Recomendación: así
19. Flotantes en la vista de móvil (por debajo de 600 px): con la ronda 4, junto a la hoja (sección 7, punto 11). Recomendación: así

### Archivos

- Núcleo:
  - Sitio de origen en la raíz flotante y orden `window.dock` (`commands/window.ts`, `model/types.ts` y comprobaciones del documento; campo opcional, sin migración)
  - La fija admite `window.dock`
  - Maximizar que tapa todas las raíces (`queries/view.ts`, `coveringGroup`)
- Capa DOM:
  - `views/float.ts`: marco, barra de título, asa y menú de la ventana
  - `drag/window.ts`: mover y cambiar el tamaño, con guías e imán
  - Las raíces flotantes en `render/tree.ts` y en `view.ts` (`places`)
  - El atajo de flotar en `view.ts`; «Float» propio en `views/menus.ts`
  - Textos en `messages.ts`; estilos en `styles.css`
- Docs: `window.dock` en `spec.md`, 4; la excepción del punto B en `spec-dom.md`, 6

### Construido

Segunda ronda del paso 4, construida el 2026-12-14.

- Núcleo (`packages/core`):
  - `FloatOrigin` en la raíz flotante (`model/types.ts`); `window.float` lo guarda y sobrevive a exportar y cargar
  - `window.dock` (`commands/window.ts`): a la pila de origen en su sitio, al origen, o al destino de serie; varios grupos se juntan en el primero
  - `detachGroup` sacado de `group.move` (`commands/group.ts`)
  - `coveredBy` en `queries/view.ts`: un grupo maximizado en una flotante tapa todas las raíces
  - `window.dock` en el mapa de atajos, sin combinación (`shortcuts.ts`)
  - `Dock.minSpace(nodo)` y `Dock.check(orden)` (`dock.ts`)
  - Opción `ignoreFilter` de `checkTarget` (`queries/targets.ts`)
  - En zonas, «al lado de» dentro de una flotante (`presentation.ts`)
  - 102 pruebas
- Capa DOM (`packages/dom`):
  - `views/float.ts`: marco, barra de título, asa, botones, asas de tamaño, menú de la ventana, posición inicial, cerrar y acoplar
  - `drag/window.ts`: mover y cambiar el tamaño con el puntero, guías e imán
  - Ranuras de la ventana en la cabecera del grupo, y la parte vacía que mueve la ventana (`views/group.ts`)
  - Mayús al soltar, brújula de la raíz bajo el puntero y grupo de delante (`drag/move.ts`)
  - «Floating window» en «Move…», «Float» propio en la fija, grupos de una flotante con su ventana y menú de la ventana en el del grupo (`views/menus.ts`)
  - Flotantes en `view.ts`: pintado, atajos, F6 y foco
  - Textos en `messages.window`; iconos `move`, `dock`, `maximize`, `restore` y `resize`
  - Movimientos a un padre recién creado, al final del pintado (`render/reconcile.ts`; decisión 4 de abajo)
  - 23 pruebas nuevas por navegador en `test/floating.test.ts`. La batería entera: 375 en verde y 6 saltadas
- App de ensayo: la disposición «Desktop» (versión 2) trae una flotante con el vídeo y el iframe. Comprobado a mano el 2026-12-14 en el navegador integrado: se pinta con su asa y su menú, y acoplada desde el menú, el vídeo sigue en marcha sin reiniciarse

### Decisiones al construir

Aceptadas por mykl el 2026-12-14, todas con su recomendación.

1. Dos consultas nuevas del núcleo, porque `constraintOf` necesita el entorno, que la capa DOM no ve:
   - `Dock.minSpace(nodo)`: el mínimo de su contenido en los dos ejes, para el tamaño mínimo (6) y la posición inicial (11)
   - `Dock.check(orden)`: por qué se rechazaría, sin aplicarla, para el «Dock» con `aria-disabled` y su motivo (hueco 1)
   - Al probar una orden que crea nodos, `check` gasta ids del generador de la app, aunque no cambie el estado

   Recomendación: así
2. En la fija, un grupo entero flotado no podía volver: su origen es «al lado de» y la fija quita todos esos destinos. `window.dock` comprueba el origen sin el filtro de la presentación (`ignoreFilter`), porque solo devuelve lo que puso la app; el destino de serie sí pasa por el filtro. Recomendación: así
3. El punto A decía que, en la fija, sin origen va «a una pila donde quepa, como `panel.open`», pero `panel.open` nunca abre en una pila: el destino de serie solo usa grupos de pestañas. Construido igual que `panel.open`. Si no hay ningún sitio, «Dock» queda con `aria-disabled` y dice «It cannot go there». Recomendación: así; la app puede tener siempre un grupo de pestañas
4. Fallo anterior a esta ronda, de todas las presentaciones: mover a un grupo recién creado (al lado de otro, o a una ventana nueva) recargaba los iframes aunque hubiera `moveBefore()`. `moveBefore()` pide los dos extremos en el documento, y el grupo nuevo aún no lo estaba. Ahora esos movimientos esperan al final del pintado (`render/reconcile.ts`). La prueba del iframe falla sin el cambio en Chromium y Firefox. Recomendación: así
5. Ventana con un solo grupo de una sola pestaña: la cabecera sigue mostrando la pestaña, que hace de título, con «Dock», «Maximize», menú y «Close». El lienzo pone un título en lugar de la pestaña. Con la pestaña siguen valiendo arrastrarla, renombrarla y su menú. Recomendación: así
6. El punto 14 daba por hecho «Floating window» en «Move…», pero no existía. Construido: pasa por `window.float`, así que la ventana guarda su origen y la capa DOM le da sitio y tamaño. Recomendación: así
7. «Close window» oculta los paneles que no son documentos; la ventana, con todo oculto, no se pinta pero sigue (hueco 4), y vuelve a su sitio al mostrar uno. Recomendación: así
8. Una flotante de fábrica no tiene origen: «Dock» la lleva adonde van los paneles nuevos. En el ensayo, al grupo activo. Recomendación: así
9. Fuera de la pantalla, la ventana entera queda dentro del dock, no solo su barra de título; al arrastrarla tampoco sale. Recomendación: así
10. Ventana con varios grupos: sin botón «Maximize», porque no hay un solo grupo que llenar; cada grupo lo tiene en su menú. Recomendación: así
11. «Dock to ▸» con varios grupos: el primero va al destino y los demás se juntan con él, en un solo paso del historial. Recomendación: así
12. «Smaller» y «Larger» cambian el tamaño un 20 % y un 25 % alrededor del centro, dentro del dock y sin bajar del mínimo; «Default size», 480 × 320 o el mínimo del contenido. Recomendación: así
13. Cambio del núcleo hecho en esta ronda: una pila con zona que se mueve sin ser la última de su zona pierde la zona, como ya la perdía la última. Antes la conservaba. Recomendación: así
14. Hueco 17 pedía un cambio del núcleo: el filtro de zonas solo dejaba «al lado de» una pila con zona, así que dentro de una flotante no se podía dividir. Ahora deja pasar «al lado de» todo lo que está en una flotante. Recomendación: así
15. Cerrar un panel se permite con la disposición bloqueada (`panel.close`), pero «Close window» no, como pide el hueco 2: lo comprueba la capa DOM con el bloqueo de la disposición. Recomendación: así
16. Modo enfoque con el grupo activo en una flotante: la ventana llena el dock y tapa las demás raíces, como al maximizar (punto 9). Recomendación: así

## 6. Tercera ronda: ventana aparte

Diseño propuesto el 2026-12-14, revisado dos veces contra el PRD y aprobado entero por mykl ese día. Cada decisión lleva su recomendación.

### Lo que ya fijan PRD, spec, lienzo, pruebas y núcleo

- PRD (Ventana aparte):
  - Base `window.open`
  - Donde exista, otra pantalla (Window Management API) y siempre encima (Document Picture-in-Picture)
  - En una ventana aparte los iframes se recargan siempre y el panel recibe el aviso
  - Al recargar la app, sus paneles vuelven a la principal y se ofrece «Reabrir N ventanas», una por clic
- `spec.md`:
  - Cada ventana aparte es una raíz con su árbol (1)
  - Avisos de antes y después de cambiar de ventana (2)
  - Se guarda la raíz; al recargar vuelve como flotante, y «Reopen N windows» la reabre (3)
  - En el catálogo: pasar a ventana aparte, traer de vuelta, reabrir, otra pantalla y siempre encima (4)
- `spec-dom.md`:
  - Al traer de vuelta una ventana, el foco va a la pestaña de su panel (4)
  - Barra «Reopen N windows», un clic por ventana (9)
  - Teclas y menús se escuchan en cada ventana; los elementos se comparan por `tagName` (9)
- `diseno-nucleo.md`, 5:
  - Deshacer dentro de un gesto reabre como ventana aparte una sola ventana; las demás, flotantes
  - El permiso `float` del tipo cubre también la ventana aparte
- Lienzo, tabla «Ventanas aparte y docks anidados»:
  - Cabecera con las pestañas del grupo, el botón «Back to main window» y el menú de la ventana
  - Menú de la ventana: «Back to main window», «Move to screen ▸» con una opción por pantalla, «Always on top» como casilla y «Close window»
  - «Back to main window» la devuelve flotante a donde estaba
  - «Move to screen» pide el permiso de gestión de ventanas; sin él, sale desactivada con el motivo
  - «Always on top» usa la ventana flotante del navegador: una sola a la vez, y solo donde exista
- Lienzo, tabla «Flotantes y móvil»: «Separate window» en el menú de mover; «Open in new window» en el menú de la flotante
- `pruebas.md`, 6:
  - `moveBefore()` a otro documento lanza `HierarchyRequestError`: entre ventanas solo queda adoptar el nodo
  - Los iframes se recargan al ir y al volver
  - El vídeo sigue sin pausa
  - Los seis marcos siguen respondiendo con su estado
- `pruebas.md`, 16, hecha para este diseño en Chrome y Firefox:
  - `window.open` gasta la activación de la principal
  - Un clic en la ventana aparte activa también la principal, y con él la principal abre la ventana encima
  - Esa ventana encima sobrevive a cerrar la ventana aparte, y un clic dentro de ella deja a la principal abrir una ventana normal
  - Solo en el contexto de nivel superior: no desde un iframe
- `investigacion.md`:
  - `window.open` necesita y consume la activación del usuario: un gesto abre una ventana (Restaurar ventanas aparte)
  - Document Picture-in-Picture (Ventana aparte, MDN):
    - Una por pestaña, que la web no coloca y que se cierra con la principal
    - Solo HTTPS
    - Chrome y Edge 116, Firefox 151; Safari no
  - Window Management: solo Chrome y Edge 100, con permiso del usuario
  - Comprobado el 2026-12-14, sin cambios: Safari sigue sin Document Picture-in-Picture y Firefox sin Window Management (https://developer.chrome.com/docs/web-platform/document-picture-in-picture, https://caniuse.com/mdn-api_window_getscreendetails)
- Ya en el núcleo:
  - Las órdenes `window.detach`, `window.attach`, `window.reopen`, `window.screen` y `window.onTop`, con gesto obligatorio en `detach` y `reopen`
  - El destino `window`
  - La raíz `window` con `rect`, `screen` y `onTop`
  - Al cargar, las ventanas aparte pasan a flotantes con `wasWindow`, y `dock.reopenable()` las lista
  - Al deshacer en un gesto, una se queda ventana
  - Solo la presentación libre tiene `windows: true`
- Capa DOM: `beforeMove` y `afterMove` con `toWindow`; los menús, tooltips y gestos ya usan el `ownerDocument` de su elemento

### Decisiones que cambian algo ya aceptado

A. Dos rectángulos en la raíz de ventana aparte:
   - Hoy `window.attach` usa el `rect` de la ventana aparte como rectángulo de flotante, y `window.reopen` hace lo contrario. Pero uno está en coordenadas de la pantalla y el otro en las del dock
   - Propuesta: la raíz `window` guarda `rect` (en la pantalla, para reabrirla igual) y `floating` (donde estaba como flotante, para volver), además de `origin`, que pasa de la flotante a la ventana y vuelve con ella. Así «Dock» sigue sabiendo adónde volver
   - Sin `floating` (pasó a ventana aparte desde un grupo de la principal), la capa DOM le da sitio como a una flotante nueva (sección 5, punto 11)
   - Y lo contrario: toda flotante que fue ventana aparte guarda en `window` el `rect` de la pantalla, `screen` y `onTop`, vuelva por `window.attach`, al recargar o al deshacer. Así «Reopen» y «Open in new window» la reabren en su sitio y en su pantalla. Hoy la carga y el deshacer los pierden, y `window.reopen` usa el rectángulo del dock como si fuera de la pantalla
   - `wasWindow` sigue marcando solo las que eran ventana cuando se cerró la página o el paso: las que lista `dock.reopenable()` para la barra del punto 12. Las que volvieron por «Back to main window» o «Close window» guardan `window` sin `wasWindow`
   - Campos opcionales: no cambian la versión del formato

   Recomendación: así
B. El sitio de la ventana en la pantalla, fuera del historial:
   - El usuario la mueve y la redimensiona con el sistema, que no avisa de cada paso
   - `window.setRect` sobre una ventana aparte se guarda, pero no entra en el historial: deshacer no la movería

   Recomendación: así
C. Volver, también con la disposición bloqueada:
   - Cerrar la ventana con el sistema (×, Alt+F4) no se puede impedir. Si `window.attach` se rechazara, sus paneles se perderían de la vista
   - Propuesta: `window.attach` se permite con la disposición bloqueada, como subir al frente. Nada se pierde: vuelve flotante a su sitio

   Recomendación: así
D. Saber antes de deshacer si saldrá una ventana:
   - El navegador solo abre la ventana dentro del clic o de la tecla, antes de que el núcleo aplique el deshacer
   - Consulta nueva del núcleo, `dock.historyWindow('undo' | 'redo')`: la raíz que quedaría como ventana aparte, o `null`. La capa DOM abre la ventana antes de despachar

   Recomendación: así

### Decisiones

1. Abrir:
   - Primero `dock.check` de la orden: si se rechazaría, dice por qué y no abre nada
   - Después, `window.open` dentro del mismo clic o la misma tecla, antes de despachar, con `popup`, tamaño y posición
   - Si el navegador la bloquea (`null`), dice «The browser blocked the new window» y nada cambia
   - Si aun así la orden se rechaza (la app la intercepta), la ventana abierta se cierra
   - Tamaño: el del grupo o la flotante que se va, más su cabecera, sin bajar del mínimo del contenido (`dock.minSpace`)
   - Posición: sobre el sitio que ocupaba en la pantalla

   Recomendación: así
2. Documento de la ventana:
   - `about:blank` del mismo origen, con `lang` y `dir` del dock
   - Copia de las hojas de la principal, y de `class`, `style` y `data-*` de `<html>`, donde las apps suelen poner el tema:
     - Las del mismo origen (`<style>`, `<link>` y `adoptedStyleSheets`) se rehacen en la ventana como `CSSStyleSheet` a partir de sus `cssRules`, con los `@import` desplegados. Así llegan también las reglas que las bibliotecas de CSS en JS meten con `insertRule`, que no están en el texto del `<style>`, y no se crea ningún `<style>` que una CSP sin `unsafe-inline` bloquearía
     - Cada hoja rehecha lleva como `baseURL` la dirección de la hoja de origen (la de la hoja importada, en los `@import` desplegados). Si no, los `url()` relativos de fuentes e imágenes se resolverían contra `about:blank` y faltarían. Donde no se admita `baseURL`, los `url()` se pasan a absolutos al copiar
     - Las de otro origen, cuyas reglas no se pueden leer, se copian como `<link>` con su `nonce`
     - Comprobado en la prueba 17 (`pruebas.md`), en Chrome, Firefox y WebKit: con `style-src 'self'` las hojas construidas dan estilo a la ventana sin ninguna violación, y un `<style>` de control sí queda bloqueado; la fuente con `url()` relativo de una hoja enlazada carga en la ventana
   - Tema puesto por encima del dock: las apps suelen poner las variables `--tsl-*`, la tipografía, `color` y `color-scheme` en el contenedor del dock o en `<body>`, que no existen en la ventana. El dock copia en la raíz de la ventana los valores calculados en su contenedor de esas variables, de las propiedades de texto que se heredan y de `color-scheme`, y los pone al día con el `MutationObserver` del punto siguiente. Otro CSS de la app que dependa de antepasados de fuera del dock lo añade la app en `windowSetup`
   - Mientras está abierta, los sigue con un `MutationObserver`: un cambio de tema o una hoja nueva llegan también a la ventana. Como `insertRule` no se ve, las hojas se vuelven a copiar cada vez que un panel pasa a la ventana, y la app puede pedirlo con `dock.syncWindowStyles()`
   - Opción `windowSetup(win)` de `mountDock`, con la ventana entera, para lo que la app quiera añadir: entre otras cosas, definir sus elementos personalizados (hueco 14)
   - Título del documento: el nombre de la ventana y el de la página («Meters, Scope — Test app»), al día con sus pestañas

   Recomendación: así
3. Pintado:
   - Cada raíz `window` se pinta en el `<body>` de su ventana, con la presentación de la principal, como una flotante (sección 5, punto 17)
   - Región con nombre, «Separate window: Meters, Scope», con las mismas piezas que la flotante (sección 5, hueco 6)
   - Cabecera como en la flotante (sección 5, punto 2): con un grupo, su cabecera hace de barra, con el botón «Back to main window» y el menú de la ventana unido al del grupo; con varios grupos, barra propia con el nombre, el botón y el menú
   - Sin asa, asas de tamaño ni «Maximize»: los pone el sistema

   Recomendación: así
4. Contenido:
   - Los anfitriones se adoptan en el otro documento, porque `moveBefore()` no cruza documentos (`pruebas.md`, 6). Cada panel recibe `beforeMove` y `afterMove` con `toWindow: true`, al ir y al volver
   - Los paneles ocultos de la ventana se quedan montados en un aparcamiento de esa ventana, no en el de la principal: no se recargan dos veces

   Recomendación: así
5. Teclado, menús y anuncios en cada ventana:
   - Los atajos, F6, Mayús F10 y la tecla de menú se escuchan también en el documento de la ventana
   - Cada documento tiene su región viva; se anuncia en el de la ventana con el foco
   - F6 recorre los grupos de la ventana con el foco y no salta a otra: entre ventanas se pasa con el sistema. F6 en la principal no entra en las ventanas aparte
   - Fotogramas, temporizadores, `ResizeObserver` y `matchMedia` salen siempre de la ventana del elemento (`ownerDocument.defaultView`), nunca de la principal. Con la principal minimizada, sus `requestAnimationFrame` se paran, y el foco, el pintado y el arrastre dentro de la ventana aparte se quedarían esperando
   - Lo mismo para la espera que junta los guardados (`spec.md`, 3) y cualquier otro retardo: con la principal oculta más de 5 minutos, Chrome deja sus temporizadores encadenados en uno por minuto (https://developer.chrome.com/blog/timer-throttling-in-chrome-88). Además, se guarda sin esperar en el `pagehide` de cualquier ventana
   - Arreglo de paso: `tooltip.ts` compara con `instanceof Node` de la principal, que falla con nodos de otra ventana (`spec-dom.md`, 9)

   Recomendación: así
6. Arrastre:
   - Dentro de la ventana, como en la principal: brújula y destinos de esa ventana
   - Entre ventanas, por «Move…»: los eventos de puntero no cruzan ventanas
   - Soltar archivos de fuera dentro de la ventana, como en la principal

   Recomendación: así
7. Llegar a una ventana aparte, sin arrastrar:
   - «Separate window» en «Move…» de la pestaña y del grupo, con el destino `window` del núcleo
   - «Open in new window» en el menú de la flotante, que pasa la ventana entera
   - En «Move…», los grupos de una ventana aparte salen con su ventana («Into Scope, in a separate window»), como los de la flotante (sección 5, hueco 7)
   - `window.detach` entra en el mapa de atajos sin combinación de serie, como `window.dock` (sección 5, hueco 16)

   Recomendación: así
8. Al abrir, el foco pasa a la ventana nueva, a la pestaña activa de su primer grupo, y se anuncia allí «Meters in a separate window». Recomendación: así
9. Volver:
   - «Back to main window», en la cabecera y en el menú: `window.attach`. Vuelve flotante a donde estaba (punto A) y la ventana se cierra
   - Cerrar la ventana con el sistema, o recargarla, hace lo mismo (`pagehide`). Ahí, sin esperar, sus anfitriones y los de su aparcamiento vuelven a la principal antes de que el documento desaparezca
   - El foco va a la pestaña de su panel en la principal (`spec-dom.md`, 4). Antes, la principal se pide al frente con `focus()`; si no sale, vale el hueco 16

   Recomendación: así
10. «Close window» del menú:
   - Como en la flotante, oculta los paneles y cierra los documentos, con la confirmación de la app
   - Después vuelve a la principal como flotante, toda oculta, y la ventana se cierra. Esa flotante no se pinta (sección 5, hueco 4): al mostrar un panel desde «Open panel» vuelve en su sitio, y «Open in new window» la reabre en su pantalla (punto A)
   - Sin `wasWindow` (punto A): la barra del punto 12 no ofrece reabrir una ventana que el usuario cerró
   - Así nunca queda una raíz de ventana aparte sin su ventana. Si se quedara, mostrar un panel desde la API, sin gesto, no podría abrirla
   - El foco va al grupo de la principal que lo tenía antes, como al cerrar una flotante (`spec-dom.md`, 4)
   - No choca con el hueco 3: ese es el de una ventana abierta cuyos paneles se ocultan uno a uno

   Recomendación: así
11. Al cerrar o recargar la principal:
   - Las ventanas de `window.open` no se cierran solas con la principal (solo la ventana encima lo hace): el dock las cierra en el `pagehide` de la principal
   - Ese cierre no despacha `window.attach`: lo guardado las conserva como ventanas, y al cargar vuelven como flotantes reabribles con la barra del punto 12 (`spec.md`, 3). El `pagehide` de cada ventana mira si la principal se está cerrando

   Recomendación: así
12. Barra «Reopen N windows»:
   - Arriba del dock, con el botón «Reopen 2 windows» y «Dismiss»
   - Cada clic reabre la primera con `window.reopen`, en su sitio de la pantalla; el número baja. Con la última, la barra se va
   - Se anuncia una vez al aparecer, sin robar el foco, como el aviso de fallo al cargar
   - «Dismiss» la quita hasta la próxima carga; esas flotantes siguen pudiendo pasar a ventana con «Open in new window»
   - Con la disposición bloqueada, el botón queda con `aria-disabled` y su motivo

   Recomendación: así
13. Deshacer y rehacer:
   - Si el paso deja una raíz como ventana aparte, la capa DOM abre antes su ventana (punto D)
   - Si el navegador la bloquea, el paso se aplica sin gesto: todas quedan flotantes reabribles, y la barra del punto 12 lo ofrece

   Recomendación: así
14. «Move to screen ▸»:
   - Al abrir el submenú, que ya es un gesto, se llama a `getScreenDetails()`, que pide el permiso la primera vez. Se llama en la ventana del menú, no en la principal, para que la pregunta del navegador salga donde está el usuario. `[PENDIENTE: comprobar a mano, con dos pantallas, que la pregunta sale en la ventana aparte. En la prueba 17, con una sola pantalla, isExtended es falso y la opción sale desactivada antes de preguntar]`
   - Una opción por pantalla, con su `label`; sin `label`, «Screen 1», «Screen 2»; la principal, con «(main)»
   - Elegir una la mueve con `moveTo` al mismo sitio relativo de esa pantalla y guarda su `label` con `window.screen`
   - Al reabrir, si el permiso ya está concedido y la pantalla sigue, vuelve a ella; si no, a la de la principal
   - Desactivada con su motivo: sin la API, «Not available in this browser»; sin permiso, «Not allowed by the browser»; con una sola pantalla, «Only one screen»

   Recomendación: así
15. «Always on top»:
   - Activarla: con el clic en la ventana aparte, la principal pide la ventana encima (`documentPictureInPicture.requestWindow()` de la principal), del mismo tamaño; el contenido pasa a ella y la ventana normal se cierra. La ventana encima es de la principal, así que sobrevive a ese cierre (`pruebas.md`, 16)
   - Desactivarla: con el clic dentro de la ventana encima, la principal abre una ventana normal con `window.open`, el contenido pasa a ella y la ventana encima se cierra (`pruebas.md`, 16)
   - Guarda `onTop` con `window.onTop`
   - Una sola por página: en las demás ventanas, desactivada con «Another window is always on top»
   - Mientras está encima, «Move to screen» queda desactivada con «Not possible while always on top», porque esa ventana no se coloca
   - Sin la API (Safari) o con el dock dentro de un iframe (solo funciona en el nivel superior), desactivada con «Not available in this browser»
   - Cerrarla con el sistema es «Back to main window», como en el punto 9; se cierra sola con la principal
   - Al reabrirla desde la barra del punto 12, el mismo clic pide la ventana encima. Si ya hay otra encima, o falta la API, se abre como ventana normal, se guarda `onTop` en falso y se anuncia

   Recomendación: así
16. Dónde existe:
   - Solo donde la presentación tiene `windows: true`: de serie, la libre
   - La capa DOM añade `window` a sus sitios si existe `window.open`
   - En la vista de móvil (por debajo de 600 px), con la ronda 4

   Recomendación: así
17. Impresión: cada ventana imprime lo suyo, con los mismos estilos de impresión; la principal no imprime los paneles de sus ventanas aparte. Recomendación: así
18. Ensayo: sin ventana aparte de fábrica, porque al cargar no hay gesto para abrirla. Se prueba con «Open in new window» en la flotante del vídeo y el iframe. Recomendación: así
19. Pruebas, en los tres navegadores con axe-core, inyectado también en el documento de cada ventana y pasado allí:
   - Abrir desde «Move…» y desde «Open in new window», con región, título, idioma y estilos
   - Ventana bloqueada: aviso y nada cambia
   - `beforeMove` y `afterMove` con `toWindow`; el vídeo sigue sin pausa
   - Atajos, F6 dentro de la ventana y menús en su documento
   - Volver con el botón y cerrando la ventana, con el foco en la pestaña de su panel
   - «Close window»
   - Recarga: flotantes reabribles y la barra
   - Deshacer en un gesto: una ventana
   - Disposición bloqueada
   - «Move to screen» y «Always on top»: los motivos de desactivado donde falta la API
   - Paneles creados por primera vez dentro de la ventana, con los seis marcos, y un elemento personalizado definido en `windowSetup` (huecos 13 y 14)
   - Cada caso de la regla del hueco 11: deshacer la salida, restablecer, importar, sacar su último panel con «Move…», cerrar su último documento y cambiar de disposición
   - Vuelta desde la caché del navegador (hueco 12)
   - Estilos metidos con `insertRule` y página con CSP sin `unsafe-inline` (punto 2)
   - «Always on top» de verdad no se prueba en la batería: las pruebas de Vitest corren dentro de un iframe, donde la API no funciona. Se comprueba aparte, como la prueba 16, con el ensayo y Playwright con ventana visible en Chrome y Firefox
   - «Move to screen» de verdad pide dos pantallas: a mano, si hay una
   - Comprobado a mano en el ensayo, con el vídeo y el iframe

   Recomendación: así

### Huecos cerrados al revisar contra el PRD

Revisión del diseño contra el PRD entero, `spec.md` y `spec-dom.md`, hecha el 2026-12-14 al escribirlo.

1. Cambiar de disposición, a mano o por la anchura (`prd.md`, Disposiciones), con ventanas aparte abiertas:
   - La raíz de ventana es de la disposición que se deja: sus ventanas se cierran sin `window.attach` y en esa disposición quedan como flotantes reabribles, como al recargar
   - Las ventanas aparte guardadas en la disposición que llega también entran como flotantes reabribles, con la barra del punto 12, porque el cambio no siempre viene de un gesto
   - Cambio del núcleo: activar una disposición pasa sus raíces `window` a flotantes con `wasWindow`, como la carga

   Recomendación: así
2. Maximizar y modo enfoque (`prd.md`, Grupos):
   - En la principal no tapan las ventanas aparte, que son otras ventanas del sistema
   - En una ventana aparte, el grupo llena esa ventana y no tapa la principal
   - En el núcleo, `coveredBy` no cruza entre la principal y una ventana aparte

   Recomendación: así
3. Ventana aparte con todos sus paneles ocultos: sigue abierta y muestra el estado vacío del dock con su orden de abrir paneles (`prd.md`, Grupos: estado vacío). No se cierra sola, porque reabrirla pediría otro gesto y perdería su sitio en la pantalla. Es distinto de la flotante (sección 5, hueco 4), que se recupera sin gesto. Recomendación: así
4. Permisos y afinidades del tipo (`prd.md`, Modelo): el permiso `float` y las etiquetas `tags.window` ya se aplican a las raíces de ventana aparte en el núcleo (`queries/targets.ts`). «Separate window» solo sale donde se permiten. Recomendación: así
5. Ventanas propias del dock (guardar como, preferencias, editor de atajos) pedidas desde una ventana aparte: se abren en esa ventana y el foco vuelve allí al cerrarlas (`spec-dom.md`, 4). Recomendación: así
6. Idioma (`prd.md`, Anuncios e idiomas): si la app cambia el idioma con ventanas abiertas, cada ventana pone al día `lang`, `dir`, título y textos. «Reopen 2 windows» lleva el plural con `Intl.PluralRules`. Recomendación: así
7. Atenuar los grupos sin foco (`prd.md`, Grupos): el grupo activo es uno para todas las ventanas, así que en las demás todos se atenúan. Recomendación: así
8. Atajos (`prd.md`, Teclado): `window.attach`, como `window.detach`, entra en el mapa sin combinación de serie, para que el usuario le ponga una. Recomendación: así
9. Atributo estable para pruebas (`prd.md`, Para la app): la raíz pintada en la ventana lleva `data-tsl="window"` y el id de su raíz. Recomendación: así
10. Mover y cambiar el tamaño de la ventana aparte: los hace el sistema, también con teclado (en Windows, Alt+Espacio). El dock no añade órdenes propias de posición ni de tamaño, salvo «Move to screen ▸». Recomendación: así

Segunda revisión, pedida por mykl el 2026-12-14 antes de aprobar:

11. Una sola regla entre las raíces de ventana del estado y las ventanas abiertas, en la capa DOM, tras cada cambio:
   - Una raíz `window` que desaparece con su ventana abierta: sus anfitriones van adonde los pone el estado y la ventana se cierra. Pasa al deshacer la salida, al restablecer, al importar, al restaurar algunos paneles, y cuando la limpieza quita la raíz porque su último panel se fue con «Move…» o se cerró su último documento. El foco sigue al panel movido; si no, va a la principal (hueco 16)
   - Una raíz `window` que aparece sin gesto: flotante con `wasWindow` y la barra del punto 12. Pasa al cambiar de disposición, al restablecer y al importar
   - El hueco 1 y los puntos 11 y 13 son casos de esta regla: no hay caminos aparte

   Recomendación: así
12. Vuelta desde la caché del navegador (`pageshow` con `persisted`): la principal cerró sus ventanas en el `pagehide` (punto 11), pero su estado sigue en memoria con las raíces `window`. Se tratan como al recargar: flotantes reabribles y la barra. Recomendación: así
13. Paneles que se crean por primera vez dentro de una ventana aparte: un panel oculto que se muestra allí, o uno nuevo que va al grupo activo cuando está en la ventana (sección 5, hueco 14):
   - `create` recibe un anfitrión que ya está en el documento de la ventana
   - La app monta con el documento del anfitrión (`host.ownerDocument`), no con el `document` global
   - Va en la documentación de `create` y en las pruebas, con los seis marcos (punto 19); `pruebas.md`, 6, solo probó paneles creados en la principal y movidos después

   Recomendación: así
14. Elementos personalizados: cada ventana tiene su propio registro (`customElements`). Los que la app crea con el documento de la ventana no se actualizan si su clase no está definida allí. Los ya creados en la principal sí siguen funcionando al pasar. La app los define en la ventana desde `windowSetup(win)` (punto 2). Recomendación: así
15. Sitio en la pantalla al día:
   - El navegador no avisa cuando se mueve una ventana
   - El dock lee `screenX`, `screenY`, `innerWidth` e `innerHeight` en su `resize` (corregido al construir, decisión 2), al perder el foco y antes de cerrarla, y lo guarda con `window.setRect` (punto B)
   - En el `pagehide` de la principal, los lee antes de cerrar cada ventana (punto 11)

   Recomendación: así
16. Foco entre ventanas: los navegadores limitan que `focus()` traiga al frente otra ventana.
   - En los puntos 8 y 9, y al mover con «Move…» a otra ventana, el foco se pone en el documento de destino y se anuncia allí
   - Si esa ventana no sale al frente, se anuncia también en la de origen («Meters moved to the main window»)
   - Comprobado a mano en la prueba 18 (`pruebas.md`), en Chrome y Firefox: `focus()` de la ventana aparte desde la principal la trae al frente, dentro del clic y 3 s después; `opener.focus()` desde la ventana aparte no trae la principal en ningún caso. Al volver con «Back to main window» o «Close window» la ventana aparte se cierra; al mover con «Move…» de una ventana aparte a la principal, vale el anuncio en la de origen

   Recomendación: así
17. Ventana aparte estrecha:
   - Su disposición no cambia con su anchura: la disposición activa la elige la anchura del dock principal (`spec.md`, 3)
   - Por debajo del mínimo de sus grupos (`dock.minSpace`), los grupos conservan el mínimo y la ventana se desplaza
   - La vista de móvil dentro de una ventana aparte se revisa en la ronda 4

   Recomendación: así
18. Flotar y bordes desde una ventana aparte:
   - Las flotantes y los bordes son de la principal. «Float» sobre un panel de una ventana aparte lo lleva a una flotante de la principal y lo anuncia («Meters floating in the main window»). Los bordes funcionarán igual, en la ronda 4
   - «Separate window» sobre un panel que ya está en una le da una ventana propia

   Recomendación: así
19. Tableta y móvil: Chrome de Android y Safari de iPad abren `window.open` como pestaña, no como ventana. Se ofrece igual: sigue siendo aparte, y «Back to main window» funciona. `[PENDIENTE: comprobar en el Xiaomi en la ronda 4, con la vista de móvil]` Recomendación: así
20. Nombre de cada ventana en `window.open`: `tsl-` y el id de su raíz. Si queda abierta una de antes (la principal se cerró sin `pagehide`), «Reopen» la reutiliza y rehace su documento, sin duplicarla. Recomendación: así
21. Docks anidados (ronda 7; sección 9, D): un panel con un dock dentro lo lleva consigo a la ventana aparte. Esa ronda hereda la escucha por documento y los temporizadores de la ventana del punto 5. Recomendación: así

### Archivos

- Núcleo:
  - Activar una disposición pasa sus ventanas aparte a flotantes reabribles (hueco 1); `coveredBy` sin cruzar a las ventanas aparte (hueco 2)
  - `floating` y `origin` en la raíz `window`, y `window` en toda flotante que fue ventana aparte, con `wasWindow` o sin él (`model/types.ts`, comprobaciones del documento)
  - «Close window» de la ventana aparte: vuelve como flotante oculta, sin `wasWindow` (punto 10); los usan `window.attach`, `window.reopen`, la carga y el deshacer (`commands/window.ts`, `document/load.ts`, `history.ts`)
  - `window.setRect` sobre una ventana aparte, fuera del historial; `window.attach` con la disposición bloqueada
  - `dock.historyWindow`
- Capa DOM:
  - `views/separate.ts`: abrir, documento, estilos, título, volver, pantalla, siempre encima, sitio en la pantalla y la regla del hueco 11, también tras `pageshow`
  - `dock.syncWindowStyles()` y `windowSetup(win)` en `mount.ts`
  - Raíces `window` en `view.ts` (`places`, pintado, escucha por documento, F6) y en `render/tree.ts`
  - Aparcamiento por ventana en `views/hosts.ts`
  - Fotogramas y temporizadores de la ventana del elemento; `instanceof` en `tooltip.ts`
  - Barra «Reopen N windows»
  - «Separate window» y «Open in new window» en `views/menus.ts` y `views/float.ts`
  - Textos en `messages.ts`; estilos en `styles.css`
- Docs: lo que cambie de `spec.md`, 1 y 3, y de `spec-dom.md`, 4 y 9

### Construido

Tercera ronda del paso 4, construida el 2026-12-14.

- Núcleo (`packages/core`):
  - `model/windows.ts`: paso de flotante a ventana aparte y vuelta, sitio de una ventana nueva y `windowsToFloating`, que usan la carga, el deshacer y activar una disposición (punto A, hueco 1)
  - `WindowSpot` (`rect`, `screen`, `onTop`) en la raíz `window` y en `floating.window`, con `floating` y `origin` en la raíz `window` (`model/types.ts`)
  - `window.detach`, `window.attach` y `window.reopen` en `commands/window.ts`; `window.attach` con la disposición bloqueada (punto C); `window.setRect` sobre una ventana aparte, fuera del historial (punto B, `commands/apply.ts`)
  - `dock.historyWindow` (punto D, `history.ts`), `dock.closeWindows` y `dock.reopenable` (`dock.ts`)
  - `coveredBy` sin cruzar a las ventanas aparte (hueco 2)
  - `window.detach` y `window.attach` en el mapa de atajos, sin combinación (`shortcuts.ts`)
  - 114 pruebas, con `test/windows.test.ts`
- Capa DOM (`packages/dom`):
  - `views/separate.ts`: abrir, documento de la ventana, copia de hojas y tema, título, volver, «Close window», pantalla, siempre encima, sitio en la pantalla, barra «Reopen N windows», la regla del hueco 11, `pagehide` y `pageshow`
  - Superficies en `view.ts`: cada ventana con su contenedor, aparcamiento y región de anuncios; escucha por documento, F6 dentro de la ventana, foco tras el pintado por ventana
  - Fotogramas, `ResizeObserver` y capas de la ventana del elemento (`views/group.ts`, `drag/move.ts`, `views/separator-drag.ts`, `views/float.ts`); `isNode` en `tooltip.ts` en lugar de `instanceof`
  - Menús creados en el documento de su botón (`menu/menu.ts`), con submenú que puede esperar una promesa
  - «Separate window» en «Move…», «Open in new window» en el menú de la flotante, menú de la ventana unido al del grupo (`views/menus.ts`, `views/float.ts`)
  - `windowSetup(win)` y `syncWindowStyles()` en `mount.ts`; impresión por ventana (`print.ts`)
  - Textos en `messages.separate`; estilos en `styles.css`
  - 28 pruebas nuevas por navegador en `test/separate.test.ts`, con axe-core dentro de cada ventana. La batería entera: 459 en verde y 6 saltadas
- Prueba aislada 17 (`pruebas.md`), para lo que la batería no alcanza: CSP, fuente, los seis marcos creados dentro de la ventana, siempre encima de verdad en Chrome y Firefox, y el ensayo con «Open in new window»

### Decisiones al construir

Aceptadas por mykl el 2026-12-14, todas con su recomendación.

1. Distinto de lo aprobado en el punto 5, que dice «se guarda sin esperar en el `pagehide` de cualquier ventana»:
   - No hay orden de guardar ya en el núcleo
   - El guardado ya va en una microtarea, no en un temporizador (`dock.ts`). En el `pagehide`, la lectura del sitio (`window.setRect`) lo pone en marcha antes de que la página se vaya
   - No guarda con un gesto abierto, y un adaptador asíncrono puede no terminar antes de que se cierre la página

   Recomendación: así. Un guardado forzoso con un gesto abierto guardaría un estado a medias
2. El hueco 15 dice `outerWidth` y `outerHeight`. Se guardan `innerWidth` e `innerHeight`, porque `window.open` toma el tamaño interior: con el exterior, la ventana crecería en cada reapertura. Recomendación: así, y corregir el hueco 15
3. Las hojas de otro origen copiadas como `<link>` quedan en la cascada antes que todas las hojas construidas, que el navegador aplica después de las del documento. Si la app mezcla hojas de otro origen con propias que se pisan, en la ventana puede ganar otra regla. Recomendación: así; la app lo corrige en `windowSetup`
4. `render/reconcile.ts`: todo movimiento a un padre aún sin conectar espera al final del pintado, exista o no `moveBefore()`. Antes solo con `moveBefore()`. En WebKit el panel se adoptaba desconectado en la ventana y no llegaban los avisos. Ahora también dentro de la principal, en los navegadores sin `moveBefore()`, esos movimientos esperan al final del pintado. Recomendación: así
5. `MenuItem.submenu` puede devolver una promesa, con `aria-busy` mientras espera: «Move to screen ▸» llama a `getScreenDetails()` al abrirse. Recomendación: así
6. El botón «Back to main window» se nombra por su texto visible, sin `aria-label`: con él, axe daba `label-content-name-mismatch`. Recomendación: así
7. «Open in…» con algo de fuera (`openIn`) no ofrece «Separate window»: abrirlo puede esperar a la app (`entry.open`), más allá del clic que abriría la ventana. Recomendación: así
8. `dock.closeWindows(raíces?)`, nuevo en la API pública del núcleo: pasa las ventanas aparte a flotantes reabribles, fuera del historial, con el cambio `{ type: 'system', reason: 'windows' }`. Lo usa la capa DOM en el `pagehide` y el `pageshow` de la principal y cuando una raíz se queda sin ventana. Recomendación: así
9. «Close window» espera las respuestas de la app sobre documentos modificados antes de volver. Si alguno sigue a la vista, la ventana se queda abierta. Recomendación: así
10. Un panel que se crea por primera vez dentro de una ventana aparte espera una microtarea, para que su anfitrión ya esté en el documento de la ventana (hueco 13). Recomendación: así
11. Ventana en la que se anuncia y a la que van los atajos: la del menú abierto; si no hay, la que tiene el foco; si no, la última en la que se actuó. Recomendación: así
12. De la regla del hueco 11, importar no tiene prueba propia en la capa DOM: va por el mismo camino que restablecer y cambiar de disposición, que sí la tienen, y el núcleo la prueba. Recomendación: así

## 7. Cuarta ronda: borde, hoja y móvil

Diseño propuesto el 2026-12-14, revisado dos veces contra el PRD (46 huecos) y aprobado entero por mykl ese día, con el cambio E en el PRD. Cada decisión lleva su recomendación.

### Lo que ya fijan PRD, spec, lienzo, pruebas y núcleo

- PRD:
  - Presentaciones: «Vista de móvil, con pestañas y hojas»; cualquier presentación puede permitir flotantes y paneles en el borde
  - Paneles en el borde: grupos acoplados y grupos que se esconden; en la tira, cada grupo es un botón con `aria-expanded`; el asomado es un `<dialog popover>`; asoman con clic o con el foco; asomar al pasar el ratón es opción del usuario con retardo, cumple WCAG 1.4.13 y nunca es la única forma
  - Hoja de móvil: `<dialog popover>` con botón de cerrar visible; atrás de Android y Escape la cierran; sus alturas también como órdenes con nombre
  - Disposiciones: una activa por anchura; por debajo de 600 px CSS, vista de móvil; con el zoom alto se llega a ella
  - Principios: objetivos táctiles amplios; la vista de móvil mantiene visible el elemento con foco (WCAG 2.4.11 y 1.4.10)
- `spec.md`:
  - Anchuras de serie medidas en el contenedor del dock: compacta por debajo de 600 (vista de móvil), media hasta 839, ancha desde 840 (3)
  - Órdenes: acoplar al borde, esconder en el borde, asomar; hoja: cambiar de altura (4)
- `spec-dom.md`, Panel en el borde y hoja de móvil:
  - Al recibir el foco, el panel asoma y el foco se queda en el botón; Tab o Intro entran en el panel
  - Escape y atrás llegan por CloseWatcher; atrás no llega como tecla
  - Solo un `<dialog>` puede impedir el cierre, y solo si se abrió con un gesto
- Lienzo, tabla «Flotantes y móvil»:
  - Panel en el borde: tira con un botón por grupo (texto vertical en los lados); el asomado con su nombre, «Keep … docked» y «Hide …»
  - Menú de mover, sección «Layout»: «Left edge of the layout», «Bottom of the layout», «Hide in the edge»
  - Hoja: asa que es un botón («Sheet height: half»); arrastrarla cambia la altura; activarla abre «Full», «Half», «Peek» como `menuitemradio`; título y cerrar de 44 × 44. La hoja dibujada tapa la barra de pestañas
- Lienzo, tabla «Vista de móvil»:
  - Barra arriba con el título del panel (`h2`) y su menú; un panel por pantalla; abajo, pestañas de 56 px de alto y «More (4)»
  - «More» abre una hoja «All panels» con buscador y lista (`listbox`), con marcas «Recent» y «Hidden». Esa hoja deja a la vista la barra de pestañas
- `pruebas.md`:
  - 8 y 15: umbrales táctiles (pulsación larga por `contextmenu`, arrastre tras 350 ms quieto)
  - 11: en Chrome 157 de Android, atrás cierra las cuatro hojas probadas sin pedir activación; el popover no da `cancel`; los `<dialog>` meten el foco al abrir; el foco devuelto a `body` TalkBack lo lee «Unlabelled»; las hojas que no mueven el foco se abren y cierran en silencio
- `investigacion.md`, Panel en el borde y hoja de móvil: `popover="auto"` se cierra al pulsar fuera; un arrastre que empieza en una lista desplazada mueve la lista; nada publicado sobre anunciar las alturas
- `pruebas.md`, 19, hecha para este diseño en escritorio (Chrome 158, Firefox 155 y WebKit 26.6 de Playwright, que no es Safari):
  - Panel `popover="auto"` y menú `popover="manual"` fuera de él, como los del dock (`menu/menu.ts`): pulsar en el menú cierra el panel
  - Menú `popover="auto"` sin `source`: abrirlo cierra el panel; con `showPopover({ source })` sigue abierto
  - Panel `popover="manual"` con un `CloseWatcher` propio: el menú no lo cierra y Escape sí
  - Android no está medido con esta combinación
- Lienzo, tabla «Preferencias del usuario»: «Show edge panels on hover» y su retardo en segundos, en la ventana de preferencias, que se construye en el paso 5 (`diseno.md`, 6). Su nota dice que con teclado el panel del borde se abre con Intro; `spec-dom.md` fijó después que asome con el foco
- Ya en el núcleo:
  - Raíz `edge` con `side`, una por lado (`r:edge.<side>`), con división o pestañas dentro; `autoHide` en el grupo; `view.peek`, que no se guarda
  - `edge.dock`, `edge.autoHide`, `edge.peek`; `dock.measure` para las raíces del borde
  - Nodo `sheet` con `height` (`closed`, `peek`, `half`, `full`) y `sheet.height`; la matriz de serie solo admite `sheet` bajo una raíz, y no hay sitio de raíz para hojas
  - `visiblePanels` no cuenta una hoja cerrada ni un grupo escondido sin asomar
  - Preferencias `peekOnHover` (falsa) y `peekDelay` (500 ms)
  - `edge.dock` con Alt+Mayús+B (`Dock+KeyB`)
  - Sin presentación de móvil: con ninguna disposición declarada para `compact`, se usa la primera; el ensayo declara su disposición libre para las tres anchuras
- Capa DOM: los destinos `edge` solo se pintan si la vista tiene el sitio `edge`, que hoy no se da

### Decisiones que cambian algo ya aceptado

A. Hojas como raíces:
   - Sitio de raíz nuevo, `{ type: 'sheet' }`, con un nodo `sheet` dentro y un grupo de pestañas en él. En la disposición de fábrica, `sheets: [{ node, height? }]`, con id `r:sheet.<n>`
   - Destino nuevo `{ kind: 'sheet' }`: lleva un panel o un grupo a una hoja nueva
   - Una sola hoja abierta: `sheet.height` a otra altura que `closed` cierra las demás en el mismo paso
   - La limpieza quita la hoja que se queda sin paneles, como hoy
   - Solo en presentaciones con `sheets: true` (bandera nueva, como `edges`); de serie, la de móvil
   - La matriz de serie sigue admitiendo `sheet` bajo una raíz, pero solo bajo una raíz `sheet`: deja de poder ser lo de arriba de la principal o de una flotante
   - Campo opcional: no cambia la versión del formato

   Recomendación: así
B. Grosor del borde:
   - El núcleo no guarda cuánto mide un borde acoplado. Sitio `edge` con `size` opcional, en px CSS; sin él, un cuarto del dock en ese eje, sin bajar de `dock.minSpace` de lo que tiene
   - `size.grow`, `size.shrink` y `size.reset` aceptan la raíz del borde; orden nueva `edge.size` para el arrastre de su separador, en el historial
   - El asomado de los grupos escondidos usa el mismo `size`

   Recomendación: así
C. Esconder en un paso: `edge.dock` con `autoHide` opcional, para que «Hide in the edge» desde fuera del borde sea un solo paso del historial. Recomendación: así
D. Disposición de móvil de serie:
   - `WidthClass` con `mobile` opcional; de serie, `compact` la lleva
   - En una anchura `mobile` sin disposición de fábrica declarada, el dock crea una de fábrica, `tsl:mobile`, a partir de la disposición de serie de la anchura siguiente: todos sus paneles, en orden de lectura (`readingOrder`), en las pestañas de la principal, con presentación `mobile`. Los de flotantes, bordes y ventanas aparte entran también; los docks anidados siguen en su panel
   - Un tipo cuyos `containers` no admiten pestañas no puede ir ahí: queda oculto, y «All panels» lo lista desactivado, con el motivo «Not available in this layout»
   - Versión: la de la disposición de la que sale, para que «Restablecer» y las migraciones funcionen igual que con las de la app
   - Si la app declara una disposición para esa anchura, manda la de la app, sea de la presentación que sea
   - Hoy `defaultLayoutFor` cae en la primera disposición: deja de pasar en las anchuras `mobile`

   Recomendación: así. Alternativa real: obligar a la app a dar la de móvil; se pierde que una app sin ella funcione en un móvil
E. `popover="manual"` en lugar de `<dialog popover>` a secas:
   - El PRD (Paneles en el borde; Hoja de móvil), `spec-dom.md` e `investigacion.md` dicen `<dialog popover>`, que es `popover="auto"`
   - Con `auto`, pulsar en un menú del dock abierto desde el panel lo cierra, y abrir un `popover="auto"` de la app colgado de `body` también (`pruebas.md`, 19)
   - Propuesta: `<dialog popover="manual">` con un `CloseWatcher` propio, para el asomado y para la hoja. Escape y atrás llegan por el `CloseWatcher`; el clic fuera lo mira el dock, que no cuenta como fuera lo que salió del panel (menús, globos). Sin `CloseWatcher`, Escape por teclado
   - Cambia el texto del PRD y de `spec-dom.md` en esos dos sitios
   - En `spec-dom.md` se corrige además «Solo un `<dialog>` puede impedir el cierre»: en la prueba 11, el `<div>` con `CloseWatcher` también da `cancel` cancelable tras un toque. Queda: solo un `<dialog>` o un `CloseWatcher`, y solo si se abrió con un gesto

   Recomendación: así
F. Arreglos de referencias: la sección 2, decisión 8, dice que la vista de móvil «llega en la tercera ronda», y la sección 5, punto 19, «con la ronda 3»: pasan a la cuarta. Recomendación: así

### Decisiones

1. Presentación `mobilePresentation` (`id: 'mobile'`):
   - Contenedores: la principal, un grupo de pestañas; las hojas, un grupo de pestañas. Sin división, rejilla ni acordeón; sin `beside`
   - `floating`, `edges` y `windows` falsos de serie; la app puede darle reglas propias con ellos (PRD, Presentaciones)
   - Sin maximizar ni modo enfoque: el panel ya ocupa la pantalla. Sin órdenes de tamaño
   - La app la usa también en sus disposiciones de fábrica para `compact`

   Recomendación: así
2. Pintado de la vista de móvil (lienzo, «Vista de móvil»):
   - Arriba, barra con el título del panel activo (`h2`) y su botón de menú de 44 × 44, que es el menú de pestaña de siempre, con lo que la presentación permite
   - Abajo, la barra de pestañas (cabecera `block-end`), de 56 px, con `tablist`, flechas, Inicio y Fin como en las demás
   - Caben tantas pestañas como permite un ancho mínimo de 72 px cada una, y una casilla más para «More (N)». La activa siempre se ve: si va más allá, ocupa la última casilla
   - Pulsación larga en una pestaña: su menú, con los umbrales de `spec-dom.md`, 6. Arrastrar una pestaña la reordena en la barra; a una hoja se pasa por el menú
   - Clase de anchura `mobile` también en el atributo del contenedor (`data-tsl-width`), para el CSS de la app

   Recomendación: así
3. «More (N)», hoja «All panels» (lienzo, «Vista de móvil»):
   - Hoja propia del dock, no de la disposición, con buscador y `listbox`. Se pone encima de la hoja abierta sin cambiar su altura; no cuenta para la regla de una sola hoja (decisión A)
   - Lista los paneles que no están en la barra: los de la barra que no caben, los de las hojas y los ocultos, marcados «Recent» y «Hidden» como en el lienzo
   - Elegir uno lo activa donde está, abriendo su hoja, o lo muestra si estaba oculto
   - N cuenta esos paneles

   Recomendación: así
4. Hoja (decisión A):
   - `<dialog popover="manual">` con un `CloseWatcher` propio (decisión E)
   - Cerrar es `sheet.height` a `closed`: los paneles se quedan en la hoja. Como nada se pierde, el dock no impide el cierre; solo lo hace si la app rechaza la orden (hueco 15)
   - Encima de la barra de pestañas, como la hoja «All panels» del lienzo y no como la hoja dibujada en «Flotantes y móvil»: las pestañas siguen a la vista y se puede cambiar de panel sin cerrarla
   - Alturas: `peek`, el asa y la fila del título; `half`, la mitad del espacio entre la barra de arriba y la de abajo; `full`, todo ese espacio
   - Con `peek` y `half`, el panel de la principal se encoge al espacio que queda, para que lo que tiene el foco no quede tapado (WCAG 2.4.11). Con `full`, solo el panel de la principal queda `inert`: la barra de arriba y la de pestañas siguen a la vista y se usan
   - Asa: botón con su altura en el nombre («Sheet height: half») que abre «Full», «Half», «Peek» como `menuitemradio`. Arrastrarla, con `touch-action: none`, cambia la altura y al soltar se queda en la más cercana; por debajo de `peek`, se cierra. Solo el asa arrastra: el contenido se desplaza sin mover la hoja
   - Fila de título: nombre del panel activo y cerrar, de 44 × 44. Con varios paneles, su tira de pestañas debajo
   - Abrir una hoja cerrada (desde «All panels», o mostrando uno de sus paneles): a `half`
   - Con reducir movimiento, los cambios de altura sin transición; en colores forzados, borde de la hoja y del asa

   Recomendación: así
5. Foco y anuncios de la hoja (`pruebas.md`, 11):
   - Al abrir, el foco va al asa, cuyo nombre dice la altura, y se anuncia «Notes sheet, half height». El `<dialog>` lleva el nombre de su panel
   - Al cerrar, el foco vuelve a lo que la abrió (la pestaña, «More», el menú); si ya no existe, a la pestaña activa de la principal. Nunca a `body`
   - Cada cambio de altura se anuncia («Sheet height: full»)

   Recomendación: así
6. Borde acoplado (decisiones B y C):
   - Cuatro áreas alrededor de la principal. Los lados `inline` van de arriba abajo; los `block`, solo a lo ancho del centro, entre los dos laterales
   - Un borde sin grupos no ocupa nada. Con grupos acoplados, su área mide `size`, con un separador hacia el centro que se mueve como los demás (flechas, Inicio, Fin, arrastre)
   - Dentro, la presentación de la principal, como en las flotantes (sección 5, punto 17). Varios grupos en el mismo borde, en división a lo largo del borde
   - Cada área es una región con nombre («Left edge», con el lado según `dir`)

   Recomendación: así
7. Tira y asomado de los grupos escondidos:
   - La tira sale en el borde solo si tiene grupos escondidos: `toolbar` con nombre («Bottom edge») y `aria-orientation` vertical en los laterales, con texto vertical (lienzo)
   - Un botón por grupo, con `aria-expanded`, con el nombre de su panel activo; si el grupo tiene más, «Outline and 2 more»
   - Asomado: `<dialog popover="manual">` con `CloseWatcher` (decisión E), pegado a la tira y encima de la principal, sin mover nada. Cabecera con el nombre, «Keep Outline docked» (`edge.autoHide` falso) y «Hide Outline» (`edge.peek` a nada)
   - Abre con clic o con el foco en el botón: el foco se queda en el botón, y Tab o Intro entran en el panel (`spec-dom.md`). Pasar a otro botón de la tira cambia el asomado
   - Se cierra con Escape (el foco vuelve a su botón), con un clic fuera de él y de lo que salió de él (menús, globos), o cuando el foco sale del botón y del panel
   - Al pasar el ratón, solo con `peekOnHover`, tras `peekDelay`. Cumple 1.4.13: el puntero puede entrar en el panel, que sigue abierto hasta que el puntero sale de los dos o se descarta
   - Con reducir movimiento, sin transición; en colores forzados, el botón asomado con borde

   Recomendación: así
8. Llegar al borde, sin arrastrar:
   - En «Move…», sección «Edge»: «Dock to the left edge» y los demás lados permitidos (`edge.dock`), y «Hide in the left edge» y los demás (`edge.dock` con `autoHide`). Las entradas de lado de toda la disposición («Left of the layout») siguen como están: son otra cosa, una división en la principal
   - En el menú de un grupo que ya está en un borde: «Hide in the edge» como casilla (`edge.autoHide`)
   - Alt+Mayús+B abre esos lados como submenú, porque la orden necesita un lado
   - `edge.autoHide` entra en el mapa de atajos sin combinación, como `window.dock`

   Recomendación: así
9. Arrastre al borde:
   - Mientras se arrastra en una presentación con `edges: true`, una franja de 8 px en cada lado permitido del dock, como dockview (`investigacion.md`, Funciones de dockview-enterprise); soltar ahí es `edge.dock`
   - La brújula de los bordes de la raíz no cambia: sigue dando los lados de la disposición

   Recomendación: así
10. Borde desde una ventana aparte (sección 6, hueco 18): los bordes son de la principal. «Dock to…» o «Hide in…» sobre un grupo de una ventana aparte lo lleva al borde de la principal y lo anuncia («Meters in the left edge of the main window»). Recomendación: así
11. Flotantes y ventana aparte en la vista de móvil (sección 5, punto 19; sección 6, punto 16): con las banderas de la presentación, falsas de serie (punto 1). Si la app las activa, funcionan como en las demás presentaciones. Recomendación: así
12. Ventana aparte estrecha (sección 6, hueco 17): sin cambios. Su disposición la sigue eligiendo la anchura del dock principal; la vista de móvil no se aplica dentro de ella. Recomendación: así
13. Ensayo:
   - Disposición de fábrica para `compact` con la presentación de móvil y una hoja, y la libre solo para `medium` y `expanded`
   - En la libre, un grupo acoplado abajo y uno escondido a la derecha

   Recomendación: así
14. Pruebas en la batería, en los tres navegadores con axe-core:
   - Borde: acoplar, esconder, asomar por clic, foco y ratón con la preferencia, 1.4.13, Escape, clic fuera y menús desde el asomado sin cerrarlo; tamaño por separador y teclado; anuncios
   - Hoja: abrir, alturas por menú y por arrastre, cerrar con el botón y Escape, foco devuelto con nombre, una sola abierta, `inert` con `full`, principal encogida con `half`
   - Vista de móvil: disposición creada (decisión D), barra, «More» y «All panels», paso por la anchura con el zoom
   - Reducir movimiento y colores forzados

   Recomendación: así
15. Pruebas aisladas en el Xiaomi, que piden el visto bueno de mykl antes, por el móvil y el sonido de TalkBack:
   - `<dialog popover="manual">` con `CloseWatcher` propio (decisión E), que la prueba 11 no midió: atrás la cierra, el foco va al asa y vuelve con nombre, y lo que dice TalkBack al abrir y al cerrar
   - La app rechaza el cierre y se pulsa atrás otra vez, abierta con gesto y sin él (hueco 15)
   - Arrastre real con el dedo: asa de la hoja y pestañas de la barra
   - Abrir la hoja con el doble toque de TalkBack, foco devuelto al botón de abrir, y el gesto atrás de TalkBack (`pruebas.md`, 11, falta)
   - `CloseWatcher` y atrás en Firefox de Android
   - Si la pulsación larga sigue el ajuste «retardo de mantener pulsado» (`spec-dom.md`, 6)
   - `window.open` como pestaña en Chrome de Android, con la ventana aparte activada en la vista de móvil (sección 6, hueco 19)

   Recomendación: así

### Huecos cerrados al revisar contra el PRD

Revisión del diseño contra el PRD entero, `spec.md` y `spec-dom.md`, hecha el 2026-12-14 al escribirlo.

1. Estado vacío (`prd.md`, Grupos): la vista de móvil sin paneles muestra el estado vacío del dock con su orden de abrir paneles, y la barra sin pestañas. Recomendación: así
2. Cambiar de anchura con una hoja abierta o un asomado: el asomado se cierra (`view.peek` no se guarda); la altura de la hoja es de su disposición y vuelve con ella. Recomendación: así
3. Permisos del tipo (`prd.md`, Modelo): el permiso `edge` ya se aplica (`dock.test.ts`). Para las hojas vale `containers`: un destino dentro de una hoja pide `tabs` y `sheet` (`queries/targets.ts`, `wheres`), así que un tipo que declara `containers` sin `sheet` no entra en hojas y «Move…» no se lo ofrece; un tipo sin `containers` entra. Recomendación: así
4. Paneles en el borde con la disposición bloqueada: asomar sigue (`edge.peek` se permite bloqueada); acoplar, esconder y cambiar el grosor no. Cambiar la altura de una hoja sí, como asomar. Recomendación: así
5. F6 (`spec-dom.md`, 11): recorre las áreas acopladas del borde como grupos, la tira como una parada y, si hay hoja abierta, su grupo después de la principal. Con un asomado abierto, entra en él. Recomendación: así
6. Impresión (`prd.md`, Impresión): los paneles de los bordes acoplados y de las hojas abiertas se imprimen; los escondidos y las hojas cerradas, no, como los ocultos. Recomendación: así
7. Derecha a izquierda (`spec-dom.md`, 7): los lados `inline` siguen `dir`; la tira lateral con texto vertical gira según el lado; el nombre de las regiones dice el lado que se ve. Recomendación: así
8. Atributo estable para pruebas (`prd.md`, Para la app): `data-tsl="edge"` con el lado, `data-tsl="sheet"` y `data-tsl="edge-strip"` (decisión al construir 1; `strip` ya es la franja de una división plegada). Recomendación: así
9. Idioma: textos nuevos en `messages.ts` («More (N)» con `Intl.PluralRules`), en el catálogo inglés. Recomendación: así
10. Asomar al pasar el ratón (`prd.md`, Paneles en el borde; Preferencias del usuario): funciona en esta ronda con `peekOnHover` y `peekDelay`, que la app pone de serie y cambia con `prefs.set`. La casilla y el retardo para el usuario llegan con la ventana de preferencias del paso 5 (`diseno.md`, 6), como en el lienzo. Recomendación: así
11. Nota del lienzo «Preferencias del usuario» («con teclado, el panel del borde se abre siempre con Intro»): manda `spec-dom.md`, que es posterior (asoma con el foco; Intro entra). Recomendación: corregir la nota del lienzo al construir
12. Control por voz (`prd.md`, Principios; WCAG 2.5.3): los botones de la tira, las pestañas de la barra y «More (N)» tienen como nombre su texto visible, sin `aria-label` distinto. Recomendación: así
13. Botones de solo icono (`prd.md`, Principios): asa, cerrar de la hoja, menú de la barra de arriba, «Keep … docked» y «Hide …» del asomado, con nombre que se puede decir y el tooltip de 1.4.13, como los demás. Recomendación: así
14. Tamaño sin arrastrar, con un solo puntero (WCAG 2.5.7): el grosor del borde, con «Size» del menú del grupo (decisión B); la altura de la hoja, con el menú del asa. Recomendación: así
15. Interceptar órdenes (`prd.md`, Para la app), con `sheet.height` a `closed` y `edge.peek` a nada:
   - En el `cancel` del `CloseWatcher`, el dock comprueba la orden con `dock.check`. Si la app la rechazaría y el evento es cancelable (hubo activación, `pruebas.md`, 11), `preventDefault()` y el `CloseWatcher` sigue
   - Si no es cancelable, el cierre sigue, la orden se rechaza, la hoja o el asomado siguen abiertos y el dock crea un `CloseWatcher` nuevo. Uno creado sin activación puede no recoger el siguiente atrás, que entonces saldría de la página: se comprueba en el Xiaomi (punto 15)

   Recomendación: así
16. Atajos (`prd.md`, Teclado): `aria-keyshortcuts` en los botones de la tira y en las pestañas de la barra cuando tengan atajo, como en las demás pestañas. Recomendación: así
17. Zoom y texto ampliado (`prd.md`, Principios): las barras de arriba y de abajo, la fila de título de la hoja y la tira crecen con el texto, sin alturas fijas; las alturas de la hoja se miden en cada cambio. Recomendación: así
18. Atajo propio por panel en el borde (`investigacion.md`, Valoración: «tecla propia por panel, como Alt+número»): ya lo da «ir a la pestaña N» y el editor de atajos; nada nuevo. Recomendación: así
19. Avisos de visible y oculto (`prd.md`, Modelo): los paneles de una hoja cerrada y de un grupo escondido sin asomar reciben el aviso de oculto y quedan sin pintar (`content-visibility: hidden`), montados; al abrir o asomar, el de visible. Sale de `visiblePanels`, que ya no los cuenta. Recomendación: así
20. Desbordamiento de pestañas (`prd.md`, Pestañas): la barra de abajo usa siempre «More», porque varias filas o el desplazamiento no caben al alcance del pulgar; la preferencia del usuario vale para las tiras de las hojas y del borde. Recomendación: así
21. Pestañas fijadas y grupos de pestañas en la barra de abajo: las fijadas, primero en la misma fila; los grupos de pestañas se conservan en el modelo y en la barra salen sus pestañas sin el grupo, con su nombre en la descripción accesible. Recomendación: así
22. Separador del borde acoplado (`prd.md`, Separadores): el mismo de siempre, con su menú (más, menos, tamaño de serie y plegar), en vivo o al soltar según la preferencia. Plegar, con Intro o desde el menú, es esconder en el borde (`edge.autoHide`); con el puntero grueso, zona de agarre de 24 px (`spec-dom.md`, Separador). Recomendación: así
23. Docks anidados en la vista de móvil: con la ronda 7 (sección 9, D), como en la sección 6, hueco 21. Recomendación: así

Segunda revisión, pedida por mykl el 2026-12-14 antes de aprobar, con el PRD leído línea a línea:

24. Orden de lectura y F6 en el núcleo (`prd.md`, Modelo: vecinos y orden de lectura desde el modelo):
   - `readingOrder` ya pone los bordes alrededor de la principal (`ROOT_ORDER` en `queries/view.ts`), pero cuenta los grupos escondidos sin asomar y no conoce las hojas
   - Cambio del núcleo: los grupos escondidos solo cuentan si están asomados; las hojas abiertas van justo después de la principal; las cerradas no cuentan
   - La tira es una parada de F6 de la capa DOM, no un grupo (hueco 5)

   Recomendación: así
25. Tamaño del borde y espacio de la principal (`prd.md`, Modelo: tamaño de serie, mínimo y máximo; reparto del espacio):
   - `size` nunca deja a la principal por debajo de su mínimo (`dock.minSpace`) ni al borde por debajo del suyo; si no caben los dos, manda el mínimo de la principal y el borde mide lo que queda
   - Arrastrar el separador por debajo del mínimo del borde se para en el mínimo; esconderlo es plegar (hueco 22)
   - Acoplar un grupo a un borde quita el espacio a la principal, no a los otros bordes

   Recomendación: así
26. Mostrar o activar un panel de un grupo escondido (`prd.md`, Modelo: sitio del oculto recordado): `panel.show` y `panel.activate` lo asoman (`view.peek`), igual que mostrar uno de una hoja cerrada la abre (punto 4). Si no, «Open panel» lo dejaría sin ver. Recomendación: así
27. Hoja o grupo escondido con todos sus paneles ocultos (`prd.md`, Cerrar y ocultar):
   - La hoja pasa a `closed`, y el foco va según el punto 5
   - El botón del grupo escondido sale de la tira; el área acoplada sin nada que mostrar no ocupa sitio, como en la sección 2, decisión 4
   - Los dos conservan su sitio y vuelven al mostrar un panel

   Recomendación: así
28. Cabeceras con lo de la app (`prd.md`, Modelo: hueco en la cabecera de cada pila): la barra de arriba de la vista de móvil, la fila de título de la hoja y la cabecera del asomado llevan el hueco de `headerActions` de su grupo. El asomado muestra la cabecera de su grupo, con sus pestañas si tiene varias, y añade «Keep … docked» y «Hide …» (corrige el punto 7, que solo nombraba el nombre). Recomendación: así
29. Contenido creado la primera vez que se muestra (`prd.md`, Modelo): el de un grupo escondido se crea al asomar por primera vez; el de una hoja cerrada, al abrirla. Recomendación: así
30. Abrir, cerrar y asomar no mueven anfitriones: el `<dialog>` está en su sitio y solo cambia su `popover`. Lo único que mueve es pasar un panel a una hoja o a un borde, con `moveBefore()` donde exista, sin recargar iframes (`prd.md`, Ventana aparte: no se recargan dentro de la misma ventana). Recomendación: así
31. Orden del foco con el asomado abierto (`prd.md`, Principios: teclado sin trampas): el `<dialog>` del asomado va en el DOM justo después de su botón, para que Tab pase del botón al panel y del panel al botón siguiente de la tira. La capa superior no cambia el orden del DOM. Recomendación: así
32. Menú del botón de la tira (`prd.md`, Pestañas: menú con Mayús F10, tecla de menú, clic derecho y pulsación larga): abre el menú de su grupo. Arrastrar el botón mueve el grupo entero, como su cabecera (`prd.md`, Arrastre: mover un grupo entero). Recomendación: así
33. Nombres en la tira, en la barra de arriba y en las listas (`prd.md`, Pestañas; Anuncios e idiomas):
   - Nombres largos recortados según la dirección del texto, con el nombre entero en el nombre accesible y en el tooltip; el título de la barra de arriba salta de línea en lugar de cortarse
   - Nombres de la app en `<span dir="auto" lang="…">`, también en la tira, la fila de título de la hoja y «All panels»
   - Decoraciones (icono, modificado, aviso) en la tira y en la barra de abajo, también en el nombre o la descripción accesible; el botón de un grupo escondido lleva la marca si la lleva alguno de sus paneles

   Recomendación: así
34. Anuncios (`prd.md`, Principios: toda acción de puntero se anuncia): acoplar, esconder, cambiar el grosor y la altura se anuncian con sus claves de `messages.ts`. Asomar no se anuncia: lo dice `aria-expanded` del botón y el foco, y anunciarlo en cada paso de foco por la tira sería ruido. Recomendación: así
35. Colores forzados (`spec-dom.md`, 8): la pestaña activa de la barra de abajo, que el lienzo marca con sombra, va con borde; también «More» abierto y el botón asomado. Anillo de foco de 2.4.13 en la tira, el asa y las dos barras (`spec-dom.md`, 4). Recomendación: así
36. Puntero grueso (`prd.md`, Principios: objetivos táctiles amplios): con `pointer: coarse`, la tira mide 44 px de grosor y sus botones 44 de largo como mínimo; las barras de la vista de móvil ya lo cumplen (56 y 44). Recomendación: así
37. Asa de la hoja y umbrales táctiles (`spec-dom.md`, 6): el asa no espera los 350 ms quieta, porque no compite con el desplazamiento (tiene `touch-action: none`); arrastra al moverse 8 px con el dedo y 4 con ratón o lápiz, como los separadores. Recomendación: así
38. Cabecera del grupo en la vista de móvil (`prd.md`, Pestañas: cabecera arriba, abajo, al inicio o al fin): la de la principal es siempre la barra de abajo y la de las hojas va arriba; `group.header` y `group.singleTab` se rechazan en la presentación de móvil, con su motivo en el menú. Recomendación: así
39. Maximizar con bordes (`prd.md`, Grupos): sin cambios en el núcleo. `coveredBy` tapa los otros grupos de la raíz del maximizado; los bordes, que son otras raíces, siguen a la vista y sus grupos escondidos pueden asomar encima. Recomendación: así
40. Atenuar los grupos sin foco (`prd.md`, Grupos): también los de los bordes y las hojas. Recomendación: así
41. Disposición creada para móvil (decisión D) y disposiciones (`prd.md`, Disposiciones):
   - Su nombre visible, «Mobile», sale de `messages.ts`
   - Los paneles desconocidos de la disposición de origen entran conservados, como en cualquier disposición
   - El guardado parcial que no encaja (una hoja o un borde que ya no existe) sigue la regla de `spec.md`, 3: a su grupo, al antepasado más cercano o adonde van los nuevos

   Recomendación: así
42. Historial (`prd.md`, Disposiciones): asomar y la altura de la hoja no entran en el historial (`edge.peek` y `sheet.height`, ya así en el núcleo); la altura sí se guarda. Acoplar, esconder, el grosor y pasar a una hoja sí entran. Recomendación: así
43. Atajos (`prd.md`, Teclado): `sheet.height` y abrir «All panels» entran en el mapa de atajos sin combinación, como `edge.autoHide`. Recomendación: así
44. «Open in…» con algo de fuera (`prd.md`, Arrastre: «abrir aquí»): ofrece también los bordes y una hoja nueva, donde la presentación los permite; las franjas de 8 px del punto 9 también reciben lo que se arrastra desde fuera. Recomendación: así
45. Temas e iconos (`prd.md`, Temas; `spec-dom.md`, 8): las piezas nuevas con variables `--tsl-*`; el asa, «More», «Keep … docked» y «Hide …» entran en `dockIcons`. Recomendación: así
46. iOS y Safari (`prd.md`, Principios: VoiceOver de iOS, Safari): Safari sin probar. `CloseWatcher` recoge también el gesto de escape de VoiceOver en iOS (`investigacion.md`, Panel en el borde y hoja de móvil). WebKit 26.6 de Playwright lo tiene (`pruebas.md`, 19), pero eso no es Safari. Sin `CloseWatcher`, Escape por teclado; el gesto de VoiceOver quedaría sin efecto. `[PENDIENTE: CloseWatcher y el gesto de escape de VoiceOver en un iPhone; no hay dispositivo]` Recomendación: así

### Archivos

- Núcleo:
  - Sitio `sheet`, `sheets` en la disposición de fábrica, destino `sheet`, una sola hoja abierta, bandera `sheets` (decisión A; `model/types.ts`, `model/build.ts`, `queries/targets.ts`, `commands/window.ts`, `presentation.ts`, comprobaciones del documento)
  - `size` en el sitio `edge`, `edge.size`, tamaño de la raíz del borde en `size.*` (decisión B); `autoHide` en `edge.dock` (decisión C)
  - `mobile` en `WidthClass` y disposición `tsl:mobile` (decisión D; `env.ts`, `commands/layout.ts`, `dock.ts`)
  - `mobilePresentation` (`presentation.ts`); `edge.autoHide`, `sheet.height` y «All panels» en el mapa de atajos (`shortcuts.ts`, hueco 43)
  - `readingOrder` sin los grupos escondidos sin asomar y con las hojas abiertas (`queries/view.ts`, hueco 24); límites del grosor (hueco 25); `panel.show` y `panel.activate` que asoman (hueco 26)
- Capa DOM:
  - `views/edge.ts`: áreas acopladas, tira, asomado, ratón con retardo, franjas al arrastrar
  - `views/sheet.ts`: hojas, asa, alturas, `CloseWatcher`, foco
  - `views/mobile.ts`: barras de arriba y abajo, «More» y «All panels»
  - Sitios `edge` y `sheet` en `view.ts` y `render/tree.ts`; F6; «Edge» en `views/menus.ts`
  - Textos en `messages.ts`; estilos en `styles.css`
- Ensayo: disposiciones del punto 13
- Docs: `prd.md`, Paneles en el borde y Hoja de móvil (decisión E, con el visto bueno de mykl); `spec.md`, 3 y 4; `spec-dom.md`, Panel en el borde y hoja de móvil; `pruebas.md`, 19 hecha y las del punto 15 cuando se hagan
- Lienzo: la nota de la tabla «Preferencias del usuario» (hueco 11)

### Construido

Cuarta ronda del paso 4, construida el 2026-12-14.

- Núcleo (`packages/core`):
  - Sitio `sheet` y nodo `sheet`, destino `{kind:'sheet'}`, una sola hoja abierta (`openSheet`), bandera `sheets` de la presentación, comprobación de que solo una raíz `sheet` lleva hoja (`model/types.ts`, `queries/targets.ts`, `commands/ops.ts`, `checks.ts`)
  - `sheets` en la disposición de fábrica: raíz `r:sheet.<n>`, cerrada si no se dice, y solo la primera abierta sigue abierta (`model/build.ts`)
  - `size` en el sitio `edge`, `edge.size` con su mínimo, y `size.grow`, `size.shrink` y `size.reset` sobre la raíz del borde (`commands/window.ts`, `commands/size.ts`); `autoHide` en `edge.dock`
  - `mobile` en `WidthClass`, `tsl:mobile` hecha por el dock (`model/mobile.ts`, `dock.ts`); `mobilePresentation` (`presentation.ts`)
  - `readingOrder` sin los grupos escondidos sin asomar y con las hojas abiertas tras la principal (`queries/view.ts`); `panel.show` y `panel.activate` asoman o abren la hoja (`reveal`, `commands/panel.ts`)
  - `edge.autoHide`, `sheet.height` y `panels.all` en el mapa de atajos, sin combinación (`shortcuts.ts`)
  - `dock.widths()`, nuevo (decisión al construir 14)
  - 128 pruebas, con `test/edges-sheets.test.ts` (14)
- Capa DOM (`packages/dom`):
  - `views/edge.ts`: marco siempre pintado alrededor de la principal, áreas acopladas con su separador (teclas, arrastre en vivo o al soltar, menú), tira `toolbar`, asomado `<dialog popover="manual">` con `CloseWatcher`, foco, clic fuera, ratón con retardo, medida de la principal y de los bordes con `dock.measure`
  - `views/sheet.ts`: hojas con asa (menú `menuitemradio` y arrastre), fila de título con menú y cerrar, alturas medidas entre las barras, foco al abrir y al cerrar, anuncios, `CloseWatcher`
  - `views/mobile.ts`: barra de arriba, barra de pestañas en la cabecera `block-end` del grupo principal con casillas de 72 px y «More (N)», hoja «All panels» con buscador y `listbox`, principal encogida o `inert` según la hoja
  - `render/tree.ts`: `Pass.concealed` (grupos pintados sin verse) y `hiddenInEdge`; `views/group.ts`: cabecera que fija la vista de móvil, modo barra, `placeActions` (hueco 28)
  - F6 con la tira como parada y las raíces en el orden del núcleo (`view.ts`); «Edge» y «New sheet» en «Move…», Alt+Mayús+B, «Hide in the edge» y «Size» en el menú del grupo, órdenes que la presentación rechaza apagadas con su motivo (`views/menus.ts`); franjas de 8 px al arrastrar (`drag/move.ts`)
  - `data-tsl-width`, nombre «Mobile» de `tsl:mobile`, textos en `messages.edge`, `messages.sheet` y `messages.mobile`, iconos `keep`, `hide`, `sheetHandle` y `more` en `dockIcons`, estilos con colores forzados, reducir movimiento y puntero grueso
  - Pruebas nuevas por navegador: `test/edges.test.ts` (14), `test/sheets.test.ts` (11), 2 en `test/media/media.test.ts`, «Open in…» hacia un borde en `test/entry.test.ts` (hueco 44) y el borde desde una ventana aparte con su anuncio en `test/separate.test.ts` (decisión 10), con axe-core. La batería entera: 551 en verde y 7 saltadas
- Ensayo: la libre para `medium` y `expanded`, versión 3, con Terminal y Slow panel acoplados abajo y Widget escondido a la derecha; «Phone» para `compact` con la presentación de móvil y una hoja; «Phone (mobile)» en el selector
- Docs: `spec.md`, 1, 3 y catálogo; `spec-dom.md`, Panel en el borde y hoja de móvil; lienzo, nota de «Preferencias» (hueco 11)
- Sin hacer aquí: las pruebas del punto 15 en el Xiaomi, que piden el visto bueno de mykl

### Decisiones al construir

Aceptadas por mykl el 2026-12-14, todas con su recomendación.

1. Atributo de la tira: `data-tsl="edge-strip"`, no `strip` como dice el hueco 8, que ya es la franja de una división plegada (`render/tree.ts`). Los demás: `edge-button`, `peek`, `edge-separator`, `sheet-handle`, `sheet-menu`, `sheet-close`, `mobile-top`, `all-panels`. Recomendación: así, y corregir el hueco 8
2. Escape por teclado en el documento mientras hay un asomado o una hoja abiertos, además del `CloseWatcher`: uno creado sin gesto del usuario (al abrir con `panel.activate` o desde el núcleo) no recibió Escape en Chromium ni en WebKit en la batería. Cede a lo que ya tomó la tecla (un menú, un globo). El `CloseWatcher` sigue para el gesto atrás. Recomendación: así; el Xiaomi dirá si atrás llega en ese caso (punto 15)
3. Un `<dialog>` mostrado con `showPopover()` aplica los pasos de enfoque del diálogo y se lleva el foco a su primer control. El dock lo muestra con `inert` puesto y, si aun así el foco cambia, lo devuelve (`showWithoutFocus`). Recomendación: así; comprobar con NVDA y TalkBack que no se anuncia un salto
4. El grosor del borde desde la capa DOM va siempre con `edge.size` y el valor pintado: `size.grow` sobre un borde sin `size` se rechaza en el núcleo, que no conoce el dock. El tope que deja a la principal su mínimo (hueco 25) lo pone la capa DOM. Recomendación: así
5. «Hide in the left edge» sobre un panel suelto: `panel.move` al borde y `edge.autoHide` del grupo nuevo, unidos en un paso del historial con la misma clave. Recomendación: así, que es la decisión C para un panel
6. Anuncios de la hoja dichos por la vista: al abrir «Notes sheet, half height», al cambiar «Sheet height: full», al cerrar «Notes sheet closed» (texto nuevo `sheet.closed`). La clave `sheet.height` del núcleo queda callada en el catálogo inglés, porque no sabe si abre o cambia. Recomendación: así
7. El clic fuera cierra el asomado y «All panels», no la hoja: con `peek` y `half` la principal se usa a su lado, y con `full` solo queda fuera la barra de pestañas. Recomendación: así
8. «All panels» marca «Hidden» también los paneles del documento que esta disposición no coloca (los de otra disposición), como «Open panel». «In a sheet» para los de una hoja. Recomendación: así
9. Hoja con un solo panel: sin tira de pestañas, y su menú de pestaña en un botón de 44 × 44 de la fila de título; sin él, ese panel no podría salir de la hoja. Recomendación: así
10. Barra de abajo sin el × de cada pestaña: se cierra desde su menú (pulsación larga, Mayús F10 o el menú de arriba), para que quepan las casillas de 72 px. Recomendación: así
11. `data-tsl-width` lleva la clase y `mobile` separados por espacio (`compact mobile`), para `[data-tsl-width~=mobile]` en el CSS de la app. Recomendación: así
12. El marco se pinta siempre, también sin bordes, y la regla de aislamiento de la decisión 17 de la sección 5 pasa a `.tsl-roots > .tsl-frame` y a la principal dentro de él. Recomendación: así
13. Asomar al pasar el ratón: se cierra 300 ms después de que el puntero salga del botón y del panel (WCAG 1.4.13, se puede pasar de uno a otro). Un clic sobre un asomado abierto por el ratón lo deja fijo en lugar de cerrarlo. Recomendación: así
14. `dock.widths()` en la API pública del núcleo, para pintar `data-tsl-width`. Recomendación: así
15. Las hojas de fábrica nacen cerradas si no dicen altura (el constructor `build.sheet` sigue con `peek` por omisión). Recomendación: así
16. «Open in…» con algo de fuera ofrece solo «Dock to …» en «Edge»: esconder necesita el grupo, que no existe hasta que se abre. Recomendación: así
17. La pulsación larga en la barra de abajo usa el `contextmenu` del navegador, como las demás pestañas. Recomendación: así; el Xiaomi lo confirma (punto 15)

## 8. Quinta ronda: tablero

Aprobado entero por mykl el 2026-12-14, con sus recomendaciones.

### Lo que ya fijan PRD, spec, lienzo y núcleo

- PRD (Presentaciones): tablero libre, widgets en una rejilla con imán, sin pestañas (gridstack); mover y cambiar el tamaño también por menú y teclado
- PRD (Principios): alternativa a todo arrastre; cambiar el tamaño con un solo puntero sin arrastrar (WCAG 2.5.7); arrastre por teclado con anuncios; foco visible al reorganizar (WCAG 2.4.11); toda acción de puntero con orden con nombre
- Spec (`spec.md`, 4, catálogo): tablero y rejilla, mover y cambiar el tamaño de un widget
- Lienzo, tabla «Tablero libre»:
  - Rejilla de 12 columnas con guías de columna
  - Cada widget, `role="group"` con su nombre; cabecera con asa «Move Meters» (`aria-pressed`, modo mover), nombre y botón de menú «Meters menu»
  - Menú del widget: Move left, Move right, Move up, Move down; Wider, Narrower, Taller, Shorter; Remove from board
  - Con el asa pulsada, las flechas mueven; Escape devuelve el widget a su sitio; cada paso se anuncia con posición y tamaño («Meters, column 5, row 2, 4 by 1»)
  - Hueco de destino con borde discontinuo y trama
- `state.md`: widgets del tablero como `group`, no como región (lienzo, 2026-12-11)
- `diseno-nucleo.md`, 5: al mover o agrandar un widget, los que se solapan bajan (mykl, 2026-12-12)
- Núcleo, ya construido:
  - Nodo `grid` con `columns` y una celda por hijo (`col`, `row`, `cols`, `rows`); admite grupos de pestañas (`presentation.ts`)
  - `grid.move` y `grid.resize` sobre el grupo, con el recorte a las columnas y el empuje hacia abajo (`commands/window.ts`, `placeCell`)
  - `build.grid(columns, ...cells)` en el constructor de fábrica; `grid` como sitio (`Where`) en los destinos
  - `tsl:mobile` ya recoge los widgets de un tablero como pestañas (`model/mobile.ts`)
- Capa DOM: no pinta el nodo `grid`; solo tiene los nombres de orden «move widget» y «resize widget» (`messages.ts`)

### Decisiones que cambian algo ya aceptado

A. Lienzo: «Move down» lleva al «hueco libre más cercano en esa dirección». Propuesta: cada paso, de menú o de flecha, mueve una celda, y lo que se solapa baja, como decidió mykl el 2026-12-12 para el núcleo. Un mismo paso da siempre el mismo resultado y se anuncia; saltar al hueco libre puede llevar el widget lejos sin aviso. Recomendación: así, y corregir la nota del lienzo
B. `grid.move` se permite hoy con la disposición bloqueada (`commands/types.ts`). Propuesta: bloqueada, el tablero no deja mover widgets, ni abrir uno nuevo en una celda, como no deja mover paneles; sí cambiar su tamaño, como los separadores. Recomendación: así (corregido al construir, decisión 1: tampoco cambia el tamaño)
C. La limpieza quita un `grid` sin hijos (`cleanup.ts`) y, al quitar un hijo, no quita su celda, que deja `cells` descuadrado (`checks.ts` lo da como fallo). Propuesta: quitar un widget quita su celda, y el `grid` que es la raíz de un tablero no se quita aunque se vacíe: enseña el estado vacío y recibe los paneles nuevos. Recomendación: así

### Decisiones

1. Presentación `board`, del núcleo y de la capa DOM con el mismo id (`spec.md`, 1):
   - Contenedores: `grid` y `tabs`. La raíz principal, un `grid`; cada widget, un grupo de pestañas con un solo panel
   - Destinos: los de dentro de un widget (`group`) y `beside` no se ofrecen dentro del tablero; sí las celdas (punto 2), y flotantes, bordes y ventanas aparte según sus banderas, como en las demás
   - Órdenes que rechaza, con su motivo en el menú (sección 7, `refused`): `group.header` y `group.singleTab`, porque la cabecera del widget es fija; fijar pestañas y grupos de pestañas, porque no hay pestañas
   - Maximizar y modo enfoque sí: el widget llena el tablero
2. Destino nuevo `{ kind: 'cell', grid, cell? }`: un widget nuevo en el tablero, en la celda dada o en el primer hueco donde quepa con el tamaño del tipo, de arriba abajo y del inicio al fin; si no cabe, debajo de todo. Pasa por `canMove`, `containers` (sitio `grid`) y las reglas entre paneles, como cualquier destino. Es el destino de serie de los paneles nuevos en un tablero, y el de «Move…» como «To the board» desde fuera de él
3. Tamaño del widget, en el tipo: `board: { cols, rows, minCols, minRows, maxCols, maxRows }`, todo opcional. De serie: 4 × 2, mínimo 1 × 1, máximo el ancho del tablero. `grid.move` y `grid.resize` recortan a esos límites
4. Nodo `grid`, campos nuevos, guardados con la disposición:
   - `rowHeight`: alto mínimo de fila en px CSS, 80 de serie
   - `compact`: si es `true`, tras cada cambio los widgets suben mientras haya hueco (como gridstack sin `float`). De serie `false`: un widget no se mueve si nadie lo mueve, salvo para dejar sitio. La app elige
   - Constructor `build.board({ columns, rowHeight, compact }, ...celdas)`; `build.grid` sigue
5. Orden de lectura y vecinos en el tablero, desde el modelo (`queries/view.ts`):
   - `readingOrder` recorre los widgets por fila y, en la misma fila, del inicio al fin, no en el orden de `children`. F6 sigue ese orden
   - `neighbor` dentro de un tablero, por las celdas: el widget más cercano en esa dirección que se solape en el otro eje
6. Ocultar un widget: no se pinta, y su celda se recuerda como el sitio de un panel oculto (`prd.md`, Modelo). Los demás no la ocupan solos; al mostrarlo vuelve a su celda y lo que se solape baja. Cerrar un documento quita el widget y su celda
7. Renderizador `board` (capa DOM, `views/board.ts`):
   - El tablero, rejilla CSS con `grid-template-columns: repeat(N, minmax(0, 1fr))`, `grid-auto-rows: minmax(rowHeight, auto)` y 8 px de separación, con desplazamiento en bloque. Las filas crecen con el texto ampliado (WCAG 1.4.4) y la rejilla se espeja sola en derecha a izquierda (`pruebas.md`, 10)
   - Guías de columna de fondo, decorativas; sin ellas con colores forzados
   - Cada widget, `role="group"` con `aria-labelledby` a su nombre, colocado con `grid-column` y `grid-row`
   - Cabecera del widget: asa, nombre en `<span dir="auto" lang>`, hueco de acciones de la app (`placeActions`) y botón de menú. Sin tira de pestañas; el contenido, el del panel, como en cualquier grupo
8. Asa «Move Meters», botón con `aria-pressed` (modo mover) y tooltip (WCAG 1.4.13):
   - Clic, Intro o Espacio la pulsan o la sueltan. Pulsada, las flechas mueven una celda y Mayús con flechas cambian el tamaño por el lado del fin (Mayús+→ más ancho, Mayús+↓ más alto), con las flechas espejadas en derecha a izquierda como los separadores
   - Cada paso, una orden `grid.move` o `grid.resize`; todos los de una vez, un solo paso del historial (misma clave de unión, como el arrastre)
   - Escape: devuelve el widget y los que bajaron a donde estaban (deshace la tanda) y suelta el asa. Tab, clic fuera o perder el foco: suelta el asa y deja lo hecho
   - Anuncio por paso: «Meters, column 5, row 2, 4 by 1», con números de `Intl.NumberFormat` y desde 1; si baja otro, «, Notes moved down» (con plural si son varios)
   - F6 llega al widget por su asa; Tab entra en el contenido
9. Menú del widget, desde su botón, Mayús F10 o tecla de menú sobre el asa o el nombre, clic derecho y pulsación larga sobre la cabecera:
   - Move left, Move right, Move up, Move down; Wider, Narrower, Taller, Shorter: un paso cada uno, con el mismo anuncio. Apagados con su motivo en el borde del tablero o en el límite del tipo. Son la alternativa de un solo puntero sin arrastrar (WCAG 2.5.7)
   - Lo del menú de la pestaña que tenga sentido: Rename, Move… (flotar, borde, ventana aparte), Maximize, Focus mode
   - «Remove from board»: oculta el panel, o lo cierra si es documento («Close», como en la pestaña)
10. Puntero:
    - Arrastrar el asa o la cabecera mueve el widget dentro del tablero: el hueco de destino (borde discontinuo y trama, como el lienzo) salta de celda en celda y se suelta con un solo paso del historial. Umbral de 4 px con ratón y 8 con dedo, y el de arrastre táctil fijado en la prueba 15 (`spec-dom.md`, 6)
    - Esquina de cambiar el tamaño en el fin de los dos ejes (16 px; 44 con puntero grueso), solo para el puntero (`aria-hidden`): su alternativa es el menú
    - Escape durante el arrastre lo cancela
    - Arrastrar una pestaña de fuera (un borde, una flotante) sobre el tablero enseña el mismo hueco y suelta en `{ kind: 'cell' }`; fuera del tablero, ver hueco 9
11. Tablero estrecho: si una columna queda por debajo de 40 px CSS, los widgets se pintan uno debajo de otro, en orden de lectura y a todo lo ancho, sin tocar el modelo (WCAG 1.4.10). Mover y cambiar el tamaño siguen en el menú, apagados con su motivo. En la anchura de móvil sigue `tsl:mobile` (sección 7, D)
12. Foco al reorganizar: el widget con el foco se mantiene a la vista con `scrollIntoView({ block: 'nearest' })` tras cada paso (WCAG 2.4.11)
13. Textos nuevos en `messages.board`: nombres del asa, del menú y sus entradas, el anuncio de posición, el de los que bajan y los motivos de apagado. Iconos `move` y `resize` en `dockIcons`
14. Estilos: borde del widget y del asa pulsada que no dependan del color con colores forzados; sin transición con movimiento reducido; impresión, los widgets visibles uno tras otro (`prd.md`, Impresión)
15. Atributos estables: `data-tsl="board"`, `widget`, `widget-handle`, `widget-menu`, `widget-resize` y `board-drop`
16. Atajos: ninguno nuevo de serie. `grid.move` y `grid.resize` ya están en el mapa sin combinación; el modo mover va por el asa, siempre activa como las flechas de los separadores
17. Ensayo: disposición «Board» con contador, vídeo, notas, terminal y el widget de terceros, y la opción en el selector
18. Pruebas (`test/board.test.ts`, en los tres navegadores, con axe-core): pintado y nombres; modo mover con flechas y Mayús, anuncios, empuje, Escape que devuelve todo, un paso del historial; menú con sus apagados; disposición bloqueada; arrastre del asa y de la esquina con ratón y dedo; pestaña de fuera soltada en una celda; ocultar y volver a su celda; F6 por orden de lectura; derecha a izquierda; 320 px y texto al 200 %; colores forzados y movimiento reducido. Núcleo: destino `cell`, primer hueco, límites del tipo, `compact`, orden de lectura y vecinos, limpieza de celdas

### Huecos cerrados al revisar contra el PRD

Dos pasadas contra el PRD entero, la spec, la spec de la capa DOM y el lienzo, el 2026-12-14 (la segunda, pedida por mykl); aceptados por mykl con lo demás.

1. Posición sin anuncio (`prd.md`, Principios, lector de pantalla): quien llega al widget no oye dónde está. El asa lleva `aria-description` con la posición y el tamaño («column 5, row 2, 4 by 1»), al día tras cada paso. Recomendación: así
2. Preferencia «Resizing: live / on release» (`prd.md`, Preferencias; lienzo, Preferencias): vale también para la esquina del widget. En vivo, el widget cambia y los demás bajan mientras se arrastra; al soltar, solo se mueve el hueco de destino. Mover con el asa va siempre con el hueco de destino. Recomendación: así
3. Panel que no se pudo crear o desconocido (`prd.md`, Modelo): dentro del widget, su panel de fallo con «reintentar» y «cerrar», y la marca de aviso en la cabecera del widget. El contenido se crea la primera vez que el widget se ve, y los avisos de visible u oculto llegan como en cualquier grupo. Recomendación: así
4. Grupos (`prd.md`, Grupos): atenuar los grupos sin foco vale para los widgets; bloquear un widget no cambia nada, porque ya no admite más paneles, y no sale en su menú. Recomendación: así
5. Dedo (`prd.md`, Principios; `spec-dom.md`, 6): en la cabecera, la pulsación larga abre el menú y el arrastre empieza al moverse tras estar quieto el tiempo fijado en la prueba 15, como en las pestañas. El asa arrastra sin esperar, porque no tiene menú propio. Recomendación: así; el Xiaomi lo confirma con lo de la ronda 4
6. Un panel anfitrión de un dock anidado puede ser widget: F6 entra en sus grupos tras el widget (`prd.md`, Modelo). Recomendación: así, construido en la ronda 7 (sección 9, D)
7. Orden del DOM (WCAG 1.3.2 y 2.4.3): con `grid-row` y `grid-column` el orden visual puede no ser el del DOM, y el lector y Tab seguirían el de `children`. Los widgets se colocan en el DOM en orden de lectura (punto 5), movidos con `moveBefore()` como cualquier nodo (`spec-dom.md`, 2). Sin `moveBefore()` (Safari), mover un widget que cambia de orden recarga sus iframes, como ya pasa al mover paneles; el panel recibe el aviso. Recomendación: así
8. Volver de una flotante o de una ventana aparte (`spec.md`, 4: acoplar de vuelta a su sitio de origen): el sitio de origen de un widget es su celda en el tablero. «Dock» lo devuelve a esa celda, y lo que se solape baja; si el tablero ya no existe, adonde van los paneles nuevos. Lo mismo al salir de un borde con «Move…» y volver. Recomendación: así
9. Arrastrar un widget fuera del tablero (`prd.md`, Arrastre, mover un grupo entero): dentro del tablero, el hueco de celda; al salir de él, los destinos de siempre (franjas de los bordes, flotar), con la copia que sigue al puntero (nombre del widget, con borde). Corrige el punto 10, que lo dejaba solo en «Move…». Recomendación: así
10. Copia al arrastrar (`prd.md`, Arrastre): dentro del tablero, el widget se queda en su sitio hasta soltar, el hueco marca adónde va y una copia con su nombre y borde sigue al puntero, como al mover un grupo. Recomendación: así
11. Sobre un widget no hay brújula (`spec-dom.md`, 6): no admite pestañas ni división; sobre el tablero, solo el hueco de celda. Recomendación: así
12. Traer algo de fuera (`prd.md`, Arrastre): soltar un archivo o un elemento de la app sobre el tablero abre el panel en esa celda; «Open in…» (`openIn`) ofrece «To the board», que va al primer hueco. Recomendación: así
13. Volver a sacar un panel oculto (`prd.md`, Cerrar y ocultar, «vuelve desde un menú de paneles»): no hay «More» ni tira de pestañas. El menú de cada widget lleva «Open panel on the board…», con el buscador de paneles de siempre, que lo abre en su celda recordada o en el primer hueco; el estado vacío del tablero lleva la misma orden. Recomendación: así
14. Cabecera del widget como la de una pestaña (`prd.md`, Pestañas):
    - Decoraciones del panel (icono, modificado, aviso) en la cabecera y en su descripción accesible
    - Nombre largo recortado con puntos suspensivos según la dirección del texto, y entero en el nombre accesible y el tooltip
    - F2 sobre el asa o el nombre renombra, si el panel lo permite
    - Botón central del ratón sobre la cabecera: «Remove from board»
    Recomendación: así
15. Permisos por panel (`prd.md`, Modelo): «Remove from board» sale solo si el panel se puede cerrar u ocultar; un documento modificado espera la respuesta de la app sin que cambie nada (`spec-dom.md`, 9). Flotar, borde y ventana aparte en «Move…» según los permisos del tipo. Mover y cambiar el tamaño dentro del tablero no tienen permiso propio. Recomendación: así
16. Foco al quitar y al abrir (`spec-dom.md`, 4): al quitar un widget, el foco va al asa del siguiente en orden de lectura, o del anterior; si no queda ninguno, al estado vacío. Al abrir un panel en el tablero, a su asa, a la vista. Recomendación: así
17. Disposición bloqueada (`spec-dom.md`, Grupos): las entradas de mover siguen en el menú con `aria-disabled` y su motivo; pulsar el asa no entra en modo mover y anuncia que está bloqueada; arrastrar no empieza. Cambiar el tamaño tampoco (decisión al construir 1). Recomendación: así
18. Un paso que no se puede dar (en el borde, en el límite del tipo, o cancelado por la app desde `beforeCommand`): no cambia nada y se anuncia por qué («Meters is at the left edge»). Recomendación: así
19. Escape en modo mover con el tooltip del asa a la vista: el primer Escape quita el tooltip (WCAG 1.4.13), el segundo devuelve el widget. Deshacer la disposición en modo mover suelta antes el asa. Recomendación: así
20. Atajos de pestaña sin pestañas (ir a la pestaña N, siguiente y anterior): dentro de un widget no hacen nada y se anuncia que no hay pestañas, como las órdenes que la presentación no permite (sección 2). Recomendación: así
21. Lista de ayuda de atajos (lienzo, «Atajos»): grupo nuevo «Board» con el modo mover: asa, flechas, Mayús con flechas, Escape. Se pinta en el paso 5 con el editor; el texto va ya en el catálogo. Recomendación: así
22. Guardado (`spec.md`, 3): `rowHeight`, `compact` y las celdas son campos del documento; los nuevos son opcionales con valor de serie, así que el formato sigue en su versión y el documento de referencia del formato los incluye. Recomendación: así
23. Celdas que no encajan al cargar, importar o guardar en parte (`prd.md`, Guardado; Disposiciones): fuera de las columnas, se recortan; solapadas, las de después bajan. Lo hace la limpieza, y una disposición de fábrica con celdas solapadas falla en `checkLayout`. Restaurar solo algunos paneles los pone en su celda, empujando lo que haya. Recomendación: así
24. Panel desconocido (`prd.md`, Disposiciones): se conserva en su celda con su panel de desconocido y «Remove», como en un grupo. Recomendación: así
25. Durante un arrastre del tablero, los paneles sin eventos de puntero, para que un iframe no se quede el arrastre; asa y cabecera con `touch-action: none` y `user-select: none` (`spec-dom.md`, 6). Recomendación: así
26. Movimiento reducido (`spec-dom.md`, 8): sin transición ni en el widget ni en el hueco de destino ni en la vuelta de Escape. Recomendación: así

### Huecos abiertos

1. Rejilla (`prd.md`, Contenedores): el nodo `grid` dice «o una rejilla en mosaico, con las celdas puestas por la presentación», pero ninguna ronda la tiene y su patrón está sin investigar (`state.md`, Aparte; `investigacion.md`: «división anidada en dos ejes»). Recomendación: investigarla (egui_tiles y la APG) y diseñarla como ronda propia tras esta, antes de los anidados; si sale que es una división en dos ejes, se queda en el árbol libre sin nodo propio. Investigada el 2026-12-15 (`investigacion.md`, Rejilla en mosaico): no es una división en dos ejes; diseño propuesto en la sección 9, sin aprobar

### Archivos

- Núcleo (`packages/core`):
  - `presentation.ts`: `boardPresentation`
  - `queries/targets.ts`: destino `cell` y primer hueco; `commands/ops.ts`: `attach` a una celda, destino de serie en un tablero
  - `commands/window.ts`: límites del tipo y `compact` en `grid.move` y `grid.resize`; `commands/types.ts`: `grid.move` rechazado con la disposición bloqueada
  - `model/types.ts`: `rowHeight` y `compact` en el nodo `grid`; `board` en el tamaño del tipo (`registry.ts`)
  - `cleanup.ts` y `model/nodes.ts`: celdas al quitar un hijo; el `grid` raíz de un tablero no se quita
  - `queries/view.ts`: orden de lectura y vecinos por celdas
  - `model/build.ts`: `build.board`
  - `test/board.test.ts`
- Capa DOM (`packages/dom`):
  - `views/board.ts`: tablero, widget, asa, modo mover, menú, arrastre y esquina
  - `render/tree.ts` y `view.ts`: el renderizador `board` y su parada en F6
  - `drag/move.ts`: hueco de celda al arrastrar una pestaña de fuera
  - `views/menus.ts`: «To the board» en «Move…»
  - Textos en `messages.ts`; iconos en `mount.ts`; estilos en `styles.css`
  - `test/board.test.ts` y el tablero en `test/media/media.test.ts`
- Ensayo: disposición «Board»
- Docs: `spec.md`, 1 y 4; `spec-dom.md`, sección nueva «Tablero»; nota del lienzo (punto A)

### Construido

Quinta ronda del paso 4, construida el 2026-12-15.

- Núcleo (`packages/core`):
  - `model/board.ts`, nuevo: `DEFAULT_ROW_HEIGHT`, `boardSize`, `overlaps`, `readingIndices`, `clampCell`, `settle` (el que se pide primero, los demás en orden de lectura bajan o, con `compact`, suben), `settled`, `settleGrids`, `firstFree` y `hiddenWidgets`
  - `boardPresentation` (`presentation.ts`, `dock.ts`); `board` en el tipo (`BoardHints`, `registry.ts`); `rowHeight` y `compact` en el nodo `grid` y origen `{ kind: 'cell' }` de una flotante (`model/types.ts`)
  - Destino `{ kind: 'cell', grid, cell? }` en `queries/targets.ts` y `attach` (`commands/ops.ts`), destino de serie de un tablero en `defaultTarget`; `boardHintsOf` para el tamaño del tipo al llegar
  - `grid.move` y `grid.resize` con los límites del tipo (`widgetSize`) y rechazos `edge` y `limit` (`commands/window.ts`); órdenes de pestaña rechazadas en un widget con `reject('presentation', 'widget')` (`commands/apply.ts`)
  - Limpieza: el `grid` raíz de un tablero se queda vacío; celdas recolocadas si se solapan (`cleanup.ts`); tableros recolocados al cargar, importar, restablecer y en las disposiciones de fábrica (`document/load.ts`, `commands/layout.ts`)
  - Widget oculto con su celda guardada, sin ocupar sitio: nadie sube ni baja a ella solo, y el usuario sí puede poner otro encima; `panel.show` lo vuelve a poner primero y lo de encima baja (`commands/panel.ts`); `checks.ts` da por fallo las celdas fuera del tablero y las solapadas que no son de un widget oculto
  - `readingOrder` y `neighbor` por celdas (`queries/view.ts`); `build.board` (`model/build.ts`); `dock.boardLimits(widget)`, nuevo (decisión al construir 8)
  - 145 pruebas, con `test/board.test.ts` (17)
- Capa DOM (`packages/dom`):
  - `views/board.ts`, nuevo: rejilla CSS con guías, widgets en el DOM en orden de lectura, estrecho apilado con `ResizeObserver`, modo mover con flechas y Mayús, pasos con clave de unión y Escape que deshace la tanda, anuncios de posición y de los que bajan, `aria-description` del asa, arrastre del asa y de la cabecera con hueco de destino y copia, paso a los destinos de siempre al salir del tablero, esquina en vivo o al soltar, hueco de destino para lo que llega de fuera, foco al siguiente al quitar
  - `views/group.ts`: modo widget (asa, nombre con decoraciones en la descripción, menú, esquina, `role="group"`, sin tira), F2, Mayús F10, clic derecho, botón central; `render/tree.ts`: caso `grid`
  - `views/menus.ts`: `openWidget` con sus pasos apagados con motivo, «Open panel on the board…», «To the board» en «Move…»; `drag/move.ts`: hueco de celda; `drag/gesture.ts`: opción `noHold`
  - `view.ts`: F6 por orden de lectura, anuncio «no tabs» de las órdenes de pestaña; `views/separate.ts`: deshacer suelta antes el asa
  - Textos en `messages.board`; estilos con colores forzados, puntero grueso e impresión
  - Pruebas nuevas por navegador: `test/board.test.ts` (17 y 1 táctil en Chromium) y 1 en `test/media/media.test.ts`, con axe-core. La batería entera: 606 en verde y 9 saltadas; en una pasada anterior, una de `separate.test.ts` agotó el tiempo (18,8 s) y pasó sola dos veces
- Ensayo: disposición «Board» con contador, vídeo, widget, terminal y explorador, y la opción en el selector
- Docs: `spec.md`, 1 y 4; `spec-dom.md`, «Tablero»; nota del lienzo de «Tablero» (punto A)
- Sin hacer aquí: las pruebas del dedo en el Xiaomi con lo de la ronda 4 (hueco 5)

### Decisiones al construir

Aceptadas por mykl el 2026-12-15, todas con su recomendación.

1. Bloqueada, el tablero tampoco cambia el tamaño: `grid.resize` ya se rechazaba con la disposición bloqueada, como `size.*`, y los separadores tampoco cambian con ella, así que el punto B y el hueco 17 partían de un dato mal leído. Wider, Narrower, Taller y Shorter salen apagados con el motivo de bloqueo. Recomendación: así, y corregir B y el hueco 17
2. Salir de un borde y volver (hueco 8, segunda frase): los bordes no guardan origen, así que un widget que pasó a un borde vuelve con «Move…» al primer hueco, no a su celda. Recomendación: así ahora; el origen de los bordes, si se quiere, es un cambio de todas las presentaciones
3. Las órdenes que rechaza un widget (decisión 1) se rechazan solo para un grupo dentro de un `grid`: un panel del tablero que flota recupera sus pestañas, su cabecera y sus grupos. Recomendación: así
4. Una disposición de fábrica con celdas solapadas: `checkLayout` sobre `buildLayout` lo da como fallo, para las pruebas de la app, pero el dock la recoloca al cargarla en lugar de negarse (hueco 23). Recomendación: así
5. `boardPresentation` con flotantes, bordes y ventanas aparte encendidos. Recomendación: así
6. Asa con la opción nueva `noHold` del gesto: con el dedo arrastra pasado el umbral, sin la espera (hueco 5); la esquina, con `immediate`, como los separadores. Recomendación: así
7. Atributos (decisión 15): el widget sigue siendo `.tsl-group` con `data-tsl-widget`, y su botón de menú sigue con `data-tsl="group-menu"`; son nuevos `board`, `board-drop`, `widget-handle` y `widget-resize`. Así valen los selectores de grupo que ya use la app. Recomendación: así
8. `dock.boardLimits(widget)`, nuevo en la API pública del núcleo: la capa DOM lo usa para apagar Wider y Narrower en el límite del tipo. Recomendación: así
9. Filas con `align-content: start`: sin ella, la rejilla estiraba las filas para llenar el tablero (288 px en vez de 80 en la batería) y el sitio bajo el último widget no existía para soltar. Recomendación: así
10. Los pasos del menú del widget lo dejan abierto, para dar varios seguidos con el mismo anuncio por paso. Recomendación: así
11. Arrastre del asa o de la cabecera: pasados 24 px fuera del tablero toma los destinos de siempre (hueco 9) y ya no vuelve al hueco de celda en ese arrastre. Recomendación: así
12. Estrecho (decisión 11): pulsar el asa o empezar a arrastrar se niega con el motivo general de la presentación; los pasos del menú salen apagados con ese mismo motivo. Recomendación: así; un texto propio («Board too narrow to move widgets») si mykl lo prefiere
13. Escape con el tooltip del asa a la vista: como dice el hueco 19, el primero quita el tooltip y el segundo devuelve el widget. Recomendación: así
14. Estado vacío del tablero (hueco 13): es el del dock, que ya sale cuando la raíz no tiene nada a la vista y lleva la orden de abrir paneles, que van al primer hueco. Recomendación: así
15. Pruebas no hechas del punto 18: la esquina con el dedo, 320 px (a esa anchura sale `tsl:mobile`, así que el apilado se prueba con 24 columnas a 700 px) y el texto al 200 %. Recomendación: la esquina con el dedo y el texto al 200 % en el Xiaomi con lo de la ronda 4

## 9. Sexta ronda: rejilla en mosaico

Diseño propuesto el 2026-12-15, aprobado entero por mykl el 2026-12-16 y construido ese día. Contenedor propio, elegido por mykl ese día tras la investigación (`investigacion.md`, Rejilla en mosaico).

### Lo que ya fijan PRD, spec, lienzo, investigación y núcleo

- PRD:
  - Contenedores: «Rejilla (sin patrón de referencia; solo egui_tiles)»
  - Separadores: flechas, Intro pliega, Inicio y Fin, doble clic al tamaño de serie, menú, en vivo o al soltar
  - Modelo: vecinos y orden de lectura sin medir el DOM; sitio del panel oculto recordado
  - Principios: cambiar el tamaño con un solo puntero sin arrastrar (WCAG 2.5.7); alternativa a todo arrastre
- Lienzo, tabla «Estructura», «Rejilla»:
  - Cuatro paneles en 2 × 2, con raya de 1 px
  - «Filas y columnas que cambian de tamaño juntas; el cruce mueve las dos»
  - El cruce, un botón redondo de 14 px, «Resize grid», dibujado con anillo de foco
  - Sin menús, sin columnas automáticas y sin última fila incompleta
- Investigación: columnas y filas comunes; `role="grid"` descartado; un separador de la APG por corte, oído con NVDA el 2026-12-15 (`pruebas.md`, 20)
- Núcleo, leído el 2026-12-15:
  - El nodo `grid` es hoy el del tablero: celdas explícitas, un panel por grupo, y `widgetRefuses` rechaza las órdenes de pestaña de todo grupo cuyo padre es un `grid`
  - `neighbor` recibe el estado, no el espacio; las medidas de cada raíz viven en `dock.ts` (`rootSpaces`), fuera del estado
  - `size.*` busca la división más cercana hacia arriba (`splitSlot`); `resolveSizes` y `materializeSizes` solo tratan divisiones
  - `beside` sobre un grupo se rechaza solo si su padre no admite divisiones (`checkTarget`)

### Decisiones que cambian algo ya aceptado

A. Nodo propio, `mosaic`, en lugar de los dos usos del nodo `grid` (`diseno-nucleo.md`, 3, «Tablero y rejilla»; comentario de `GridNode`):
   - `grid` queda solo para el tablero, con `grid.move` y `grid.resize`
   - Las órdenes del mosaico van en `mosaic.*`
   - Así sus grupos llevan pestañas sin tocar `widgetRefuses`
   - En la interfaz y en los textos se llama «Grid», como en el lienzo

   Recomendación: así
B. PRD, Contenedores: cambiar «Rejilla (sin patrón de referencia; solo egui_tiles)» por «Rejilla: columnas y filas comunes a todos sus grupos, que cambian de tamaño juntas; columnas fijas o automáticas según el espacio». Recomendación: así
C. Cruce del lienzo:
   - Se mantiene para el puntero y mueve los dos ejes
   - Deja de ser un botón enfocable: pasa a `aria-hidden`, como la esquina del tablero. No hay patrón de la APG para un control de dos ejes, y habría uno por cruce además de los separadores
   - Su alternativa son los dos separadores que se cruzan, con sus teclas y su menú

   Alternativa: dejarlo enfocable, con las cuatro flechas. Ahorra ir de un separador a otro, a cambio de una parada de Tab más por cruce y de un control sin papel que los lectores conozcan. Recomendación: solo puntero
D. Los docks anidados pasan a la ronda 7. Cambian la sección 5, punto 19; la 6, hueco 21; la 7, hueco 23, y la 8, hueco 6. Recomendación: así

### Decisiones

1. Qué guarda el nodo:
   - `children`: los grupos, por filas. La columna y la fila de cada uno salen de su posición
   - `columns`: un número o `auto`, de serie `auto`
   - `minColumn`: ancho mínimo de columna para el cálculo automático, en px CSS; 240 de serie
   - `cols` y `rows`: un peso por columna y otro por fila
   - `folded`: columnas y filas plegadas, con el número de columnas que había al plegarlas (punto 8)

   Son proporciones, no px como en las divisiones, porque el número de columnas cambia con el espacio. Recomendación: así
2. Qué cabe en una celda:
   - Un grupo de pestañas o, donde la presentación las admite (de serie, la fija), una pila de acordeón
   - Ni divisiones ni otro mosaico dentro de una celda: para cortes propios está la división
   - Un mosaico puede ser lo de arriba de una raíz o un hijo de una división
   - Para los `containers` de un tipo, una celda cuenta como `tabs` o `stack`, igual que en una división. No se añade otro sitio

   Recomendación: así
3. Dónde se admite:

   | Presentación | Mosaico | Qué puede hacer el usuario |
   |---|---|---|
   | Libre | sí | todo |
   | Fija | sí, si lo pone la app | cambiar tamaños y plegar |
   | Zonas | no | — |
   | Tablero | no | — |
   | Móvil | no | sus paneles entran en `tsl:mobile`, por orden |

   - En flotantes, bordes y ventanas aparte, según la presentación, como las divisiones

   Recomendación: así
4. Columnas automáticas:
   - Solo cuentan los grupos con algo que mostrar
   - Se prueban todos los números de columnas en los que cada una llega a `minColumn` y al mínimo de sus tipos. Entre los que caben también a lo alto (hueco 50), gana el que deja las celdas más cerca de 4:3; en empate, el de más columnas
   - Con 4 grupos o más, nunca una columna menos que grupos, para no dejar uno solo en la segunda fila (egui_tiles)
   - Una columna cabe siempre
   - El cálculo usa celdas iguales: mover un separador nunca cambia el número de columnas

   Recomendación: así
5. Columnas fijas que no caben: se pintan las que quepan (hueco 32), sin tocar el número guardado. Al volver el ancho, vuelven (WCAG 1.4.10). Recomendación: así
6. Última fila incompleta:
   - El último grupo se alarga hasta el final de la fila: no quedan huecos
   - Con 5 grupos en 3 columnas, el quinto ocupa la segunda y la tercera
   - El separador de un corte se pinta solo en las filas donde ese corte existe

   Alternativa: dejar el hueco vacío, como egui_tiles. Todas las celdas miden lo mismo, pero queda espacio sin usar. Recomendación: alargar el último
7. Tamaños:
   - Mínimo de una columna o fila: el mayor de sus grupos. Máximo: el menor. Lo que sobra o falta se reparte por prioridad, como en las divisiones
   - Al bajar el número de columnas se usan los primeros pesos y los demás se guardan. Al volver, vuelven. Un cambio hecho con menos columnas conserva la suma de los pesos que se usan
   - Una columna o fila nueva entra con el peso medio
   - Si las filas no caben con su mínimo, el mosaico se desplaza en bloque
   - Visto desde fuera (`dock.minSpace`), el mínimo del mosaico es el mayor mínimo de sus grupos en cada eje; sin máximo propio

   Recomendación: así
8. Plegar una columna o una fila (PRD: Intro pliega):
   - Queda una tira con su nombre: vertical en las columnas, barra horizontal en las filas, como en las divisiones. Su botón la despliega
   - No se pliega si algún tipo de dentro lleva `collapse: false`, ni si es la última abierta
   - El plegado vale para el número de columnas con que se hizo. Con otro número se ve todo abierto, porque en esa columna habría otros grupos; al volver, vuelve plegada
   - Añadir, quitar, mover, ocultar o mostrar grupos lo despliega todo, por lo mismo
   - Activar un panel de una columna o fila plegada la despliega

   Recomendación: así
9. Espacio medido, en la vista del estado (`view.spaces`, por mosaico):
   - Lo pone el núcleo a partir de `dock.measure`, que la capa DOM llamará también para la principal y las flotantes
   - No se guarda ni entra en el historial
   - Con él, `neighbor` y las órdenes de tamaño saben las columnas y los px sin medir el DOM
   - Sin medir aún, las columnas automáticas son la raíz cuadrada del número de grupos, hacia arriba; las órdenes en px se rechazan
   - Consulta nueva `dock.mosaics(raíz, espacio)`: columnas, filas, px y celda de cada grupo, para pintar

   Recomendación: así
10. Órdenes de tamaño:
   - Las mismas que en las divisiones, con `axis` opcional: `size.grow`, `size.shrink`, `size.reset`, `size.collapse` y `size.expand` sobre un grupo del mosaico cambian su columna (`inline`, de serie) o su fila (`block`)
   - `size.set` y `size.equalize` aceptan el id del mosaico. `size.set` pide entonces `axis`; `size.equalize`, sin él, iguala los dos ejes
   - Tamaño de serie: el mayor de los tipos de esa columna o fila; si ninguno lo da, partes iguales

   Recomendación: así
11. Separadores, uno por corte entre columnas y uno por corte entre filas:
   - Como los que ya hay: las mismas teclas, menú, botón al enfocarlo, doble clic y cambio en vivo o al soltar
   - `aria-controls`: los grupos de la columna o fila de delante, que es la que mide el valor. La investigación decía «todos los grupos que cambia»
   - Nombre: «Resize column 1, Meters and 1 more, and column 2, Scope and 1 more». Valor: «Column 1 40%»
   - En el DOM, el de columna va tras el grupo de la primera fila que tiene delante; el de fila, entre las dos filas. Así Tab sigue la lectura (WCAG 2.4.3)

   Recomendación: así. La prueba 20 (2026-12-15) apoya el nombre con número: NVDA no dice la orientación y, solo por paneles, no se distingue columna de fila. `aria-controls` con varios ids no cambia lo que se oye
   - Papel `slider`, como todos los separadores del dock desde el 2026-12-16 (mykl; `spec-dom.md`, 3): con `separator`, NVDA se queda las flechas (`pruebas.md`, 20)
12. Destino nuevo `{ kind: 'tile', mosaic, index }`: un grupo nuevo en esa posición; los siguientes se corren.
   - En «Move…», «In the grid»: «Before X» y «At the end»
   - En la brújula sobre una celda: el centro, dentro del grupo; los lados, delante o detrás. Con una sola columna, esos dos lados son arriba y abajo
   - «Al lado de» el mosaico entero: en los bordes de la raíz cuando el mosaico la llena, y en «Move…» siempre

   Recomendación: así
13. Cambiar de sitio dentro del mosaico:
   - Arrastrar un grupo lo inserta delante o detrás de otro
   - «Move left», «Move right», «Move up» y «Move down» lo intercambian con su vecino (`mosaic.swap`); los demás no se mueven. El menú sigue abierto para repetir

   Alternativa: que soltar sobre una celda también intercambie, como egui_tiles. Ahí el centro ya significa «añadir como pestaña». Recomendación: así
14. Paneles nuevos:
   - Si irían al grupo activo y este está en un mosaico, abren celda propia al final, salvo con la disposición bloqueada (hueco 24)
   - Los documentos siguen yendo a la zona de documentos
   - «Open panel» del menú de un grupo sigue abriendo en ese grupo

   Recomendación: así
15. Cómo entra y sale el usuario, en la libre:
   - «Arrange as grid», en el menú de un separador (esa división) y en el del grupo (toda su raíz): todos sus grupos, en orden de lectura, pasan a un mosaico automático (`mosaic.arrange`)
   - «Change grid to splits», en el menú del grupo: una división por filas con las columnas y tamaños que se ven (`mosaic.split`)
   - Un paso del historial cada uno. Los grupos conservan su id y nada se vuelve a montar

   Alternativa: solo la app lo pone en sus disposiciones de fábrica. Recomendación: también el usuario
16. Menú «Grid ▸» en el del grupo: «Columns ▸» («Automatic» y de 1 al número de grupos, como `menuitemradio`; `mosaic.columns`), «Equal sizes», los cuatro «Move …» y «Change grid to splits». Recomendación: así
17. Vacío y con un solo grupo:
   - Con un grupo sigue siendo mosaico, al revés que la división: el siguiente panel vuelve a hacer rejilla
   - Vacío, se queda si es lo de arriba de la principal, con el estado vacío del dock; si no, se va

   Recomendación: así
18. Prueba aislada 20, antes de construir la capa DOM, con NVDA en Firefox y Chrome:
   - Un mosaico de 2 × 3 con sus separadores: si se entiende qué columna o fila se mueve, y si `aria-controls` con varios ids estorba
   - Dos formas de nombre: por número y paneles (punto 11), o solo por paneles
   - Hecha el 2026-12-15, con el visto bueno de mykl (`pruebas.md`, 20). Resultado en el punto 11
19. Constructor `build.mosaic({ columns, minColumn, cols, rows }, ...grupos)`, todo opcional en el primero. Recomendación: así
20. Ensayo: disposición «Grid» con seis paneles y columnas automáticas, y la opción en el selector. Recomendación: así
21. Pruebas:
   - Núcleo: columnas automáticas y sus límites, última fila, pesos al cambiar de columnas, plegado, vecinos, destinos, intercambio, entrada y salida, limpieza, deshacer, guardar y cargar
   - Capa DOM, en los tres navegadores con axe-core: separadores con teclado y puntero, cruce, menús, brújula, anuncios, cambio de columnas con el ancho sin recargar un iframe, foco, derecha a izquierda, 320 px, colores forzados y movimiento reducido

   Recomendación: así

### Huecos cerrados al revisar contra el PRD

Revisión contra el PRD entero, `spec.md`, `spec-dom.md` y el lienzo, hecha el 2026-12-15 al escribirlo.

1. Cambio de columnas con el ancho (Ventana aparte, iframes; Principios, foco):
   - Los grupos no cambian de orden en el DOM, solo de celda en el CSS
   - Al recolocarse los separadores entre ellos, el pintado mueve solo los separadores y las tiras, nunca un grupo: así no se recarga un iframe sin `moveBefore()`. `setChildren` (`render/reconcile.ts`) no sirve tal cual: si en el sitio de un grupo hay un separador, mueve el grupo. Prueba con iframe en WebKit
   - El grupo con el foco se mantiene a la vista
   - Si el foco estaba en un separador que desaparece, va al separador anterior; si no hay, a la pestaña activa del primer grupo
   - No se anuncia: no lo pidió el usuario

   Recomendación: así
2. Panel oculto (Modelo): un grupo con todo oculto no ocupa celda y los siguientes se corren. Su sitio es su posición en la lista, y vuelve a ella. Recomendación: así
3. Orden de lectura, F6 y vecinos (Modelo): el orden es el de la lista. Vecinos, por celdas; el último grupo alargado cuenta en todas las columnas que ocupa. Recomendación: así
4. Anuncios (Principios):
   - Mover: «Meters, row 1, column 2»
   - Columnas: «Grid with 3 columns» o «Automatic columns, 3 now»
   - Entrar y salir: «6 groups in a grid» y «Grid changed to splits»
   - Con números y plurales de `Intl`

   Recomendación: así
5. Paso que no se puede dar: «Move left» en la primera columna queda con `aria-disabled` y su motivo, como en el tablero. Recomendación: así
6. Disposición bloqueada (Disposiciones): no cambia nada del mosaico y el menú dice por qué. El número automático de columnas sí sigue al ancho. Recomendación: así
7. En la fija se rechazan `mosaic.swap`, `mosaic.columns`, `mosaic.arrange` y `mosaic.split`, y sus entradas no salen. Recomendación: así
8. Maximizar y modo enfoque (Grupos): el grupo llena la raíz, como desde una división. Recomendación: así
9. Volver a su sitio (Ventana flotante): origen nuevo `tile`, con el mosaico y la posición. Si el mosaico ya no existe, adonde van los paneles nuevos. Recomendación: así
10. Restaurar algunos paneles (Guardado): si su grupo ya no está y su mosaico sí, celda nueva al final. Recomendación: así
11. Plegado y avisos (Modelo): los paneles de una columna o fila plegada reciben el aviso de oculto, su contenido no se crea hasta abrirla y no se imprimen. Recomendación: así
12. Foco al plegar (WCAG 2.4.11): si estaba dentro, pasa a la tira. Recomendación: así
13. Derecha a izquierda: la rejilla CSS se espeja sola; las flechas de los separadores de columna y el sentido del arrastre, también los del cruce, los invierte el dock. Recomendación: así
14. Puntero grueso (Principios): el separador, con 24 px de agarre, y el cruce, con los mismos (hueco 52). Recomendación: así
15. Colores forzados y movimiento reducido: el cruce va con borde; el cambio de columnas, sin transición en ningún caso. Recomendación: así
16. Nombres largos y traducidos (Anuncios e idiomas): en el nombre del separador, el primer panel y «and N more», con plural. La tira recorta el suyo y lo da entero en el tooltip. Recomendación: así
17. Atajos (Teclado): `mosaic.columns`, `mosaic.swap` y `mosaic.arrange` entran en el mapa sin combinación. Los dos primeros abren su submenú. Recomendación: así
18. Grupo escondido en un borde (Paneles en el borde): si está en un mosaico, sale de su celda a la tira del borde y los demás se corren. Recomendación: así
19. Guardado y versiones: es un tipo de nodo nuevo y lo ya guardado sigue valiendo. El formato sigue en la versión 1. Recomendación: así
20. Atributos para pruebas (Para la app): `data-tsl="mosaic"` y `mosaic-cross`; los separadores siguen con `separator`, más `data-tsl-track` con `column` o `row`. Recomendación: así
21. Docks anidados: un panel anfitrión puede estar en una celda; F6 entra en sus grupos tras el suyo. Recomendación: así, construido en la ronda 7
22. Traer algo de fuera (Arrastre): soltar un archivo o un elemento de la app sobre una celda usa la misma brújula, y «Open in…» ofrece «In the grid» con los mismos sitios que «Move…». Recomendación: así
23. Iconos (Temas): el del cruce entra en `dockIcons`. Recomendación: así

Segunda revisión, pedida por mykl el 2026-12-15 antes de aprobar, con el PRD leído línea a línea y lo que el diseño da por hecho comprobado en el código:

24. Paneles nuevos con la disposición bloqueada (Disposiciones; corrige el punto 14): bloqueada, el núcleo solo admite paneles nuevos en grupos que ya existen o en una raíz vacía (`checkTarget`). Entonces el panel va al grupo activo como pestaña, como hoy; y si el mosaico está vacío, a su primera celda, que `checkTarget` tendrá que admitir como admite la raíz vacía. Recomendación: así
25. Paneles nuevos, otros casos del punto 14 (Modelo; Grupos):
   - Documentos sin zona de documentos: como los demás, celda propia
   - Zona de documentos en una celda: la conserva aunque se vacíe, con su estado vacío, y cuenta para las columnas
   - Grupo activo bloqueado: no cambia nada, porque la celda es un grupo nuevo
   - Mosaico vacío en la principal: primera celda
   - En la fija no se abren celdas: nunca crea estructura (sección 2, huecos). Descarta `tile` como descarta `beside`, salvo en un mosaico vacío, y el panel va a un grupo que ya existe
   - Reparto al añadir (`insert` del tipo), que en el mosaico solo cuenta cuando el panel nuevo estrena columna o fila: `distribute` iguala ese eje; `take` se queda con la mitad de la columna o fila del grupo activo; `auto`, con la mitad de la mayor; sin él, el peso medio (punto 7). Si cabe en la última fila, los tamaños no cambian. `hidden` entra oculto, como en cualquier sitio

   Recomendación: así
26. Permisos y `canMove` (Modelo, Reglas entre paneles): `tile` los comprueba como los demás destinos. `mosaic.swap` los comprueba para los paneles de los dos grupos, cada uno en su celda nueva; si uno no puede, se rechaza con su motivo. Entrar y salir del mosaico no los consulta, porque ningún panel cambia de grupo. Recomendación: así
27. Índice de `tile` (Modelo, sitio del oculto): cuenta todos los demás grupos, también los ocultos. «Move…» ofrece una entrada por cada resultado que se ve distinto, y no la que deja todo igual. Mover el único panel de un grupo dentro de su mosaico mueve el grupo, con su id. Recomendación: así
28. Nombre del mosaico en «Move…» (Principios, nombres): `nodeName` daría el de su primer grupo, igual que ese grupo. Nombre propio: «Grid with Meters, Scope and 4 more». El elemento no lleva papel ni es región: el PRD las quiere en zonas y flotantes. Recomendación: así
29. Vista previa (Arrastre; `spec-dom.md`, 3): al recorrer «In the grid» y al arrastrar, la mitad de la celda por la que entrará el grupo, con borde; en los intercambios, la celda de destino. Recomendación: así
30. Mover lo mínimo (Ventana aparte, iframes; amplía el hueco 1): al insertar se mueve en el DOM solo el grupo movido; al intercambiar, solo los dos. `setChildren` movería también los de en medio, que sin `moveBefore()` recargarían sus iframes. Recomendación: así, con su prueba en WebKit
31. Mosaico que se desplaza (Principios: teclado, zoom, foco visible; amplía el punto 7):
   - El ancho disponible sale de la caja medida de la raíz, no del hueco que deja la barra de desplazamiento: así la barra no cambia el número de columnas, que a su vez la quitaría
   - `tabindex="-1"` en el contenedor, para que Firefox no lo haga parada de Tab, como en las listas de pestañas (sección 4, punto 11)
   - Al mover, intercambiar o cambiar columnas, el grupo con el foco se lleva a la vista
   - Al arrastrar cerca de su borde, se desplaza

   Recomendación: así
32. Columnas fijas que no caben (corrige el punto 5): para decidirlo cuentan los mínimos de los tipos y, como poco, la mitad de `minColumn`. Con `minColumn` entero, elegir 4 columnas a 800 px daría 3. El menú marca el número elegido y dice cuántas se ven: «4 columns, 3 fit now». Nunca se pintan más columnas que grupos. Recomendación: así
33. Pesos (precisa el punto 7): la regla de guardar los que no se usan vale también para las filas, que cambian con las columnas. Plegada, una columna o fila guarda su peso. Recomendación: así
34. Entrar por el lado más cercano (Modelo, vecinos): `neighbor` hacia un mosaico desde fuera lleva a la celda pegada a ese lado, no siempre a la primera; `descend` solo lo hace hoy en divisiones. Recomendación: así
35. F6 y plegados (Modelo; Teclado): los grupos de una columna o fila plegada no son parada; su tira sí, una por columna o fila. Recomendación: así
36. Espacio medido (precisa el punto 9; Disposiciones): `view.spaces` se recalcula en cada cambio del estado, también al crear un mosaico, al deshacer y al cambiar de disposición, porque sus ids se repiten entre disposiciones de fábrica. Para flotantes y ventanas aparte cuenta la caja medida, no el rectángulo guardado. Recomendación: así
37. Cruce (Separadores; Historial): mueve los dos ejes en un solo paso del historial. Con el cambio al soltar, dos rayas discontinuas; Escape deja los dos como estaban. Sale donde se tocan un corte de columna y uno de fila, aunque el de columna acabe ahí. Recomendación: así
38. Menú del separador de columna o fila (Separadores, WCAG 2.5.7): «Make column 1 larger», «Make column 1 smaller», tamaño de serie, plegar o desplegar, e igualar ese eje. En la fija es el único menú del mosaico, porque «Grid ▸» no sale. Recomendación: así
39. Tira de una columna o fila (Principios, control por voz): su nombre accesible es el texto visible, «Meters and 1 more», como en la tira del borde. El nombre de la app va en `<span dir="auto" lang="…">` (Anuncios e idiomas). Recomendación: así
40. Anuncios que faltaban en el hueco 4 (Principios): insertar dice la posición, como intercambiar; plegar y desplegar, «Column 1 collapsed» y «Column 1 expanded»; un paso que la app cancela desde `beforeCommand`, su motivo. Recomendación: así
41. Impresión: el mosaico se imprime como bloque, sin recorte ni desplazamiento, con sus paneles uno tras otro; tiras, separadores y cruce no se imprimen. Recomendación: así
42. Maximizar (precisa el hueco 8): el grupo se coloca contra el hijo directo de la raíz (`styles.css`, `data-tsl-maximized` y `data-tsl-max`), que será el propio mosaico cuando sea lo de arriba. Si está desplazado, el grupo saldría corrido con él: al maximizar, el mosaico vuelve al principio y deja de desplazarse; al restaurar, recupera su sitio. Con prueba. Recomendación: así
43. Paneles desconocidos (Disposiciones): un grupo solo con desconocidos se conserva en su sitio y no ocupa celda, como uno oculto. Recomendación: así
44. Comprobaciones al cargar (Guardado): columnas enteras desde 1 o `auto`, pesos finitos y mayores que 0, plegados dentro del número de columnas o filas. Lo que no encaje lo corrige la limpieza, no tumba la carga. Recomendación: así
45. Presentaciones de la app (Principios, punto de extensión): una presentación propia lo admite con `mosaic` en `containers`, y su renderizador lo pinta con `ctx.node(id)`. Recomendación: así
46. Entrar y salir (precisa el punto 15; Disposiciones): lo plegado en la división se despliega al entrar. «Arrange as grid» sale también con un solo grupo, para que los paneles siguientes hagan rejilla. Una flotante cuyo origen era «al lado de» un grupo que ahora está en un mosaico vuelve a una celda delante o detrás de él: hoy ese origen dejaría de valer y acabaría de pestaña en el grupo activo (`dockBack`). Al salir del mosaico, lo contrario: de `tile` a «al lado de» el grupo de esa posición. Recomendación: así
47. App de ensayo (precisa el punto 20): la disposición «Grid» lleva el iframe y el vídeo, para ver que no se recargan al mover ni al cambiar de columnas. Recomendación: así

Tercera revisión, pedida por mykl el 2026-12-16, tras pasar los separadores a `slider`:

48. Quién cede al mover un corte (Separadores; precisa los puntos 7 y 10): como en las divisiones (`resizeChild`, `sizing.ts`):
   - La columna o fila de delante crece a costa de las siguientes y, agotadas, de las anteriores. La última, por orden, a costa de las anteriores
   - Una columna o fila plegada ni da ni recibe. Lo que libera al plegarse se reparte entre las abiertas según su peso
   - Si el mosaico se desplaza, las filas ya están en su mínimo: no hay qué repartir, y las teclas y el menú no cambian nada
   - La última columna o fila no se pliega desde un separador, porque ninguno la tiene delante; sí con `size.collapse`. Es lo que pasa hoy con el último hijo de una división

   Recomendación: así
49. Último grupo alargado (precisa los puntos 6, 7 y 8 y el hueco 3), que ocupa varias columnas:
   - Es de la columna donde empieza: cuenta en el nombre, en `aria-controls` y en el tamaño de serie de esa, y de ninguna otra
   - Su mínimo lo tiene que cubrir la suma de las columnas que ocupa; si no llega, lo que falta lo pone la última de ellas. Su máximo no limita ninguna
   - Al plegar una de sus columnas, sigue a la vista en las demás, y la tira de esa columna acaba donde empieza su fila. Solo se oculta cuando están plegadas todas las suyas
   - «Move up» lo cambia con el grupo de encima de la columna donde empieza

   Recomendación: así
50. Columnas automáticas y alto (Principios, zoom; precisa el punto 4): solo se miraba el ancho, y podía ganar un número que obliga a desplazarse habiendo otro que cabe entero. Primero se eligen, de los que caben a lo ancho, los que caben también a lo alto con los mínimos de los tipos; entre ellos, el más cercano a 4:3. Si ninguno cabe a lo alto, el de menor alto total, que es el que menos se desplaza. Recomendación: así
51. Foco cuando la orden quita el control que la lanzó (Principios, foco; `spec-dom.md`, 4; amplía el hueco 1): «Arrange as grid» en el menú de un separador quita ese separador, y el menú devuelve el foco a quien lo abrió solo si sigue en la página (`menu.ts`); hoy acabaría en `body`. Va a la pestaña activa del grupo que tenía delante. Lo mismo al deshacer o salir del mosaico con el foco en uno de sus separadores o en una tira. Recomendación: así, con prueba
52. Cruce y botones de menú (Principios, objetivos táctiles; corrige el hueco 14):
   - Con puntero grueso, un cruce de 44 px taparía 22 de la cabecera de los grupos de debajo, donde están su primera pestaña y sus botones. Pasa a 24 px, como el agarre de los separadores (`--tsl-grip`); cumple WCAG 2.5.8
   - El botón de menú de un separador sale en su centro (`styles.css`, `.tsl-sep-menu`): con dos filas o dos columnas iguales, justo en el cruce, el de columna y el de fila en el mismo punto. En el mosaico sale en el centro del primer tramo: el de columna, en la primera fila; el de fila, en la primera columna. Si ese tramo está plegado, en el siguiente abierto

   Recomendación: así
53. Papel `slider` (Principios; precisa el punto 11 y los huecos 13 y 38): `aria-orientation` es `horizontal` en los de columna y `vertical` en los de fila, al revés que la raya que se ve. Entre filas, flecha abajo sube el valor, como en las divisiones (`spec-dom.md`, 3). Recomendación: así

Recorrido sin más huecos: Empaquetado, Pestañas, Hoja de móvil, Ventana aparte (abrir, pantalla y encima), Preferencias, Temas, Reparto de responsabilidades y No va.

### Fallos encontrados al escribirlo

Los cuatro, arreglados el 2026-12-16 con sus pruebas (`core/test/collapse.test.ts`, `dom/test/collapse.test.ts`, `dom/test/board.test.ts`).

Anteriores a esta ronda, leídos en el código el 2026-12-15. Del 1, el núcleo está reproducido ese día con una prueba temporal, ya borrada (`visiblePanels`, `readingOrder` y activar); lo demás, solo leído.

1. Un grupo de pestañas plegado en su división sigue contando como visible:
   - Sus paneles no reciben el aviso de oculto (`views/group.ts`: `setShown` no mira el plegado)
   - `visiblePanels` los devuelve (`queries/view.ts`), y la impresión los marca para imprimir (`print.ts`)
   - `readingOrder` lo incluye y F6 intenta enfocarlo (`view.ts`, `stops`), aunque está con `visibility: hidden` (`styles.css`)
   - Mostrar o activar uno de sus paneles no lo despliega (`commands/panel.ts`, `reveal` solo mira bordes y hojas)
2. Plegar al llegar al mínimo (`prd.md`, Modelo; `spec.md`, 1): el tipo tiene la opción `snap` y `constraintOf` la lee, pero nada la usa. En el mosaico valdrá para la columna o fila donde algún tipo la lleve, como ya hace `constraintOf`
3. La tira de una división plegada escribe el nombre del panel sin `<span dir="auto" lang="…">` (`render/tree.ts`, `strip`; `prd.md`, Anuncios e idiomas). La tira del borde sí lo lleva
4. El tablero no se desplaza al arrastrar cerca de su borde (`drag/`, `views/board.ts`): con el puntero no se llega a una celda fuera de la vista; con el menú, sí

Recomendación: arreglar 1, 2 y 3 como cambios aparte, con sus pruebas, antes de la ronda, porque el mosaico usa lo mismo; el 4, con el desplazamiento del hueco 31, que le sirve

### Archivos

- Núcleo (`packages/core`):
  - `model/mosaic.ts`, nuevo: columnas, celdas, pesos y plegado
  - `model/types.ts`, `model/nodes.ts`, `model/build.ts`, `model/mobile.ts`: nodo, hijos, constructor y vista de móvil
  - `sizing.ts`: límites y px del mosaico
  - `commands/mosaic.ts`, nuevo: `mosaic.columns`, `mosaic.swap`, `mosaic.arrange` y `mosaic.split`; `axis` en `commands/size.ts`; catálogo en `commands/types.ts`
  - `queries/targets.ts`, `commands/ops.ts`, `commands/window.ts`: destino `tile`, destino de serie y origen
  - `queries/view.ts`: vecinos y plegados que no cuentan como visibles
  - `presentation.ts`, `cleanup.ts`, `checks.ts`, `document/partial.ts`, `shortcuts.ts`, `dock.ts`
  - `test/mosaic.test.ts`
- Capa DOM (`packages/dom`):
  - `views/mosaic.ts`, nuevo: rejilla CSS, separadores, cruce y tiras
  - `views/separator.ts` y `views/separator-drag.ts`: columna o fila además de hijo de una división
  - `render/tree.ts`, `drag/move.ts`, `views/menus.ts`, `messages.ts`, `styles.css`
  - `test/mosaic.test.ts` y `test/media/media.test.ts`
- Prueba aislada: `pruebas/20-mosaico/` y `pruebas.md`, 20
- Ensayo: disposición «Grid»
- Docs: `prd.md`, Contenedores (B, con el visto bueno de mykl); `spec.md`, 1 y 4; `spec-dom.md`, sección nueva «Rejilla»; `diseno-nucleo.md`, 3; referencias de D
- Lienzo: en «Estructura», «Rejilla», el cruce sin foco, los separadores, la última fila alargada y el menú «Grid ▸»

### Decisiones al construir

Aceptadas por mykl el 2026-12-16, todas con su recomendación.

Del plegado, también en las divisiones:

1. Mostrar o activar un panel plegado lo despliega aunque la disposición esté bloqueada, y no entra en el historial. Recomendación: así; un panel activo que no se ve es peor que un cambio de tamaño
2. La tira de lo plegado es una parada de F6, en el sitio de sus grupos, y recibe el foco que estaba dentro. Recomendación: así
3. El último hijo abierto no se pliega. Recomendación: así; quedaría todo en tiras
4. `snap` pliega al llegar a la mitad del mínimo, solo el hijo de antes del separador; repartir igual no abre lo plegado. Recomendación: así
5. Maximizar un grupo plegado o ponerlo en modo enfoque lo despliega. Recomendación: así

Del núcleo de la rejilla:

6. `mosaic.split` abre lo plegado y deja los grupos ocultos junto al anterior. Recomendación: así
7. Sin grupo activo, un panel nuevo abre su propio sitio si el primer grupo en orden de lectura está en una rejilla. Recomendación: así
8. Un grupo plegado también cuenta como vecino al cambiar de sitio, y el cambio abre lo plegado. Recomendación: así
9. `mosaic.arrange` deshace las rejillas que haya dentro y pone todos sus grupos en la nueva. Recomendación: así
10. Consulta nueva, `dock.arrangeable(nodo)`: `dock.check` responde «bloqueada» antes de mirar lo demás, y el menú necesita saber si la entrada tiene sentido ahí. Recomendación: así

De la capa DOM:

11. Una sola columna más ancha que el espacio se estrecha; la rejilla nunca se desplaza a lo ancho (WCAG 1.4.10). Recomendación: así
12. Escape al arrastrar un separador o un cruce deshace el paso, dice «Undone: resize» y deja un rehacer. Recomendación: así
13. Tira por encima de los separadores que la cruzan: si no, el clic en el centro de una columna plegada caía en el separador de fila. Si hay a la vez una fila y una columna plegadas, manda la tira de la fila. Recomendación: así
14. Tras «Columns» o «Change grid to splits», el foco vuelve a donde estaba en el grupo, casi siempre el botón de menú; en Safari, que no da foco a los botones, a la pestaña. Recomendación: así
15. Con el puntero, la brújula ofrece «al lado de toda la rejilla» solo si la rejilla ocupa la raíz entera; si es una parte, desde «Move…». Recomendación: así
16. Una orden que la app impide (`intercept`) se anuncia: «The app did not allow it». Antes no se decía nada, en ninguna orden. Recomendación: así
17. El desplazamiento al arrastrar empieza a 40 px del borde, o a un cuarto del alto si es menos, hasta 14 px por fotograma; solo arriba y abajo. Recomendación: así

Fallos anteriores que salieron al construirla, arreglados con su prueba:

- Un grupo maximizado dentro de una división anidada llenaba solo esa división: 749 de 1000 px en la prueba
- En Safari, el clic en el botón de menú de un separador no abría nada: el separador perdía el foco y el botón se ocultaba antes
- Ese botón se quedaba en su sitio de antes al mover el separador con el teclado

## 10. Séptima ronda: docks anidados

Diseño propuesto el 2026-12-17 y aprobado entero por mykl ese día, con los cambios de la A a la F. Salvo donde se da una alternativa, la recomendación de cada punto es lo que el punto dice.

Nombres usados aquí: «panel anfitrión», el que lleva un dock dentro (tipo con `hostsDock`); «dock principal», el de fuera del todo; «cadena de anfitriones», los paneles anfitriones que hay entre un grupo y el dock principal.

### Lo que ya fijan PRD, spec, lienzo, núcleo y rondas anteriores

- PRD, Modelo: un panel puede contener otro dock; F6 y los anuncios saben el nivel; F6 recorre en orden de documento los grupos de todos los niveles, sin encerrar el foco
- `spec.md`, 1:
  - Subárbol del mismo estado: una tabla, un historial, una cadena de migraciones. Mover entre niveles es una orden más. El nivel sale del árbol
  - El anuncio dice el nivel al entrar y al salir
  - «Subir de nivel» puede existir como orden sin atajo de serie
  - Cada raíz declara su presentación
- `diseno-nucleo.md`:
  - 2: en un dock anidado, los mismos destinos dentro de su subárbol
  - 5: `dock.measure(raíz, espacio)` para las raíces anidadas
  - 5: `nested` en el constructor de fábrica; abrir un panel anfitrión crea su raíz anidada
- Lienzo, tabla «Ventanas aparte y docks anidados»:
  - El dock de dentro tiene marco y rótulo propios, «Inside Editor»; el rótulo va con `aria-hidden`
  - Es `role="region"` con nombre, «Editor layout»
  - Al pasar a un grupo de dentro se dice «Track 1, Tracks group, inside Editor»
  - F6: del último grupo de dentro se pasa al siguiente de fuera
- Heredado de otras rondas:
  - Sección 6, hueco 21: un panel anfitrión lleva su dock a la ventana aparte, con la escucha por documento y los temporizadores de esa ventana
  - Sección 7, hueco 23: en la vista de móvil, el dock sigue en su panel
  - Sección 8, hueco 6: un anfitrión puede ser widget del tablero; F6 entra en sus grupos tras el widget
  - Sección 9, hueco 21: puede estar en una celda de la rejilla; F6 entra en sus grupos tras el suyo
- Investigación (`investigacion.md`, Docks anidados): dockview deja el puente entre instancias a la app; FlexLayout lo tiene en el mismo modelo. Sin pauta encontrada para anunciar el nivel
- Hoy, leído en el código el 2026-12-17:
  - El núcleo guarda las raíces `nested`, calcula el nivel y ofrece sus grupos como destino. La capa DOM no las pinta
  - `maximized` es un solo grupo por disposición, no uno por raíz

### Decisiones que cambian algo ya aceptado

A. Región con nombre: el PRD la pide «en zonas y ventanas flotantes, no en cada panel»; el lienzo la dibuja también en el dock anidado.
   - Cambiar el PRD por «en zonas, ventanas flotantes y docks anidados, no en cada panel»

   Recomendación: así. Es un conjunto de grupos con límites propios, como una flotante. Alternativa: sin región; menos anuncios al entrar, pero se pierde el salto de región en región de los lectores
B. Texto del nivel: el catálogo tiene hoy «Nested dock, level 1» (`messages.ts`), y el lienzo dice «inside Editor».
   - Al entrar: «inside Editor». A partir del segundo nivel, también el número: «inside Track 1, level 2»
   - Al salir al dock principal: «in the main dock». Al salir a otro dock anidado, el de ese: «inside Editor»
   - Solo cuando cambia de dock, no en cada salto. Pasar de un dock anidado a otro del mismo nivel también cuenta como cambio

   Recomendación: así. El nombre sitúa mejor que el número, y cumple «al entrar y al salir»; hoy se repite en cada salto y no se dice al salir
C. Al cambiar de disposición (`spec.md`, 3): hoy los documentos que la nueva no tiene van a la zona de documentos o al grupo activo, y los demás paneles quedan ocultos. Cambiaría así:
   - Un documento que estaba dentro de un anfitrión va al dock de ese anfitrión, si la disposición nueva lo tiene
   - Un anfitrión que es documento llega con una copia de su dock: divisiones, documentos y demás paneles, salvo los que la nueva ya tenga colocados

   Recomendación: así; si no, al cambiar de disposición un proyecto abierto se queda vacío y su contenido, repartido por fuera. Detalle en el hueco 51
D. Al deshacer (`spec.md`, 4; `diseno-nucleo.md`, 3): hoy el paso repone la foto y solo recoloca los documentos abiertos después; los demás paneles quedan sin sitio. Cambiaría para los docks anidados: el de un anfitrión abierto después del paso se conserva entero. Recomendación: así; si no, deshacer cualquier movimiento vacía un proyecto abierto. Detalle en el hueco 49
E. Guardado parcial (`spec.md`, 3): «Nunca se rehace el árbol para hacerle sitio» se mantiene para el dock donde entra el panel. Un anfitrión que no está colocado trae su propio dock hecho, que es contenido suyo. Recomendación: así. Detalle en el hueco 17
F. Nodo de la app (`spec-dom.md`, 1): en un tipo con `hostsDock` y `create`, el nodo `host` deja de llenar el panel; tiene su alto natural y el resto es del dock. Recomendación: así. Detalle en el punto 1

### Decisiones

1. Dónde va el dock dentro del panel:
   - Sin `create` en el tipo: ocupa todo el panel
   - Con `create`: el contenido de la app va delante, con su alto natural, y el dock ocupa el resto. Sirve para una barra de herramientas o un transporte
   - Son dos elementos hermanos en un contenedor flexible. La app puede cambiar la dirección por CSS, por ejemplo para una barra lateral
   - El dock nunca va dentro del nodo que la app pinta con su marco

   Recomendación: así. Alternativa: que la app dé un hueco propio dentro de su contenido. Da más libertad, pero si su marco quita o rehace ese hueco, arrastra los paneles que hay dentro y recarga sus iframes
2. Aspecto: marco de 1 px y rótulo «Inside Editor» arriba, como en el lienzo. El rótulo sale con `aria-hidden`, porque la región ya lo dice. La app puede quitar marco y rótulo con una variable CSS
3. Presentación propia de cada dock anidado:
   - `nested: [{ host, node, presentation? }]` en la disposición de fábrica, y `nested?: { node, presentation? }` en el tipo para cuando se crea al abrirlo (hueco 48)
   - Se admiten libre, fija, zonas, tablero y las de la app. Móvil no: la elige el ancho del dock principal
   - De serie: fija si el dock principal es fija; libre en lo demás

   Recomendación: así. Hoy hereda la del principal: un tablero daría un tablero dentro de un widget
4. Reglas por dock:
   - Cada orden se comprueba con la presentación del dock donde está el nodo que toca, no con la del principal
   - Al mover entre docks tienen que permitirlo los dos: el de salida y el de llegada. Con uno fijo no se mueve nada, ni hacia fuera ni hacia dentro. Siguen valiendo en él abrir paneles en un grupo que ya existe y, si la app lo permite, flotar y volver a su sitio (sección 5, A)
   - Zona y zona de documentos se buscan en el dock de que se trate. El destino `zone` lleva la raíz; sin ella, el principal
   - Crear, deshacer, bloquear y restablecer siguen siendo de la disposición entera
5. Flotantes, bordes, hojas y ventanas aparte son solo del dock principal:
   - Un panel de dentro se puede sacar a una flotante, a un borde o a una ventana aparte, y «Dock back» lo devuelve a su sitio de dentro
   - Si su dock ya no existe, va adonde van los paneles nuevos

   Recomendación: así. Alternativa: bordes propios en cada dock anidado; el PRD no lo pide y no se ha mirado cómo cabrían con los del principal
6. Orden de lectura y F6:
   - Tras el grupo, la sección de acordeón o el widget del anfitrión, sus grupos de dentro, y luego el siguiente de fuera
   - Solo si el anfitrión se ve: pestaña activa, sección abierta, sin plegar, sin tapar y, en un borde u hoja, asomado o abierta
   - En una ventana aparte, F6 recorre los de dentro de los paneles de esa ventana
7. Subir de nivel: orden `focus.parentDock`, «Go to outer dock», sin combinación de serie. Lleva el foco a la pestaña del anfitrión, o a su título si está en acordeón, widget o sin cabecera. En el dock principal queda con `aria-disabled` y su motivo. También en el menú del grupo, solo dentro de un dock anidado
8. Vecinos: en el borde del dock anidado, `neighbor` sigue con el vecino del grupo anfitrión. Desde fuera se llega al grupo anfitrión, no a uno de dentro; para entrar, F6
9. Mostrar o activar un panel de dentro activa la pestaña de su anfitrión, abre su sección, despliega lo plegado y asoma su borde o su hoja, subiendo por toda la cadena. Si el anfitrión está oculto, lo muestra
10. Avisos de visible y oculto: un panel de dentro se ve si se ve su grupo y toda su cadena de anfitriones. Su contenido no se crea hasta entonces. Al ocultar, plegar o tapar el anfitrión, los de dentro reciben el aviso de oculto
11. Maximizar y modo enfoque, desde dentro:
    - «Maximize» llena su dock anidado; los demás grupos de fuera siguen a la vista
    - El modo enfoque llena el dock principal entero, con todos los niveles: las cabeceras, los rótulos y el contenido propio de los anfitriones no se pintan mientras dura
    - Maximizar un grupo de fuera tapa también los docks anidados de los demás grupos de su raíz
    - Cada dock tiene su propio grupo maximizado: con «Editor» maximizado fuera, maximizar «Tracks» dentro no encoge el de fuera. El del principal sigue en la disposición; el de un dock anidado, en su raíz. Hoy hay uno solo por disposición
    - Restaurar devuelve solo el de su dock. Los dos entran en el historial

    Recomendación: así; quedan las dos posibilidades. Alternativa: que «Maximize» llene siempre el principal, igual en todos los niveles, y entonces no habría forma de ampliar un grupo solo dentro de su panel
12. Dónde se abre un panel nuevo: en el grupo activo, también si es de un dock anidado, siempre que el tipo lo permita. Un documento busca su zona en el dock activo y, si no la hay, en el de fuera, hasta el principal
    - Recomendación: así; es donde está trabajando el usuario, y la regla es la misma en todos los niveles. Alternativa: siempre en el principal
13. Cerrar un anfitrión que es documento:
    - Antes se pregunta por los documentos de dentro, de más dentro a más fuera, y al final por él. Un «no» detiene todo y no se cierra nada
    - Después se cierran los documentos de dentro. Los que no lo son quedan ocultos y vuelven desde «Panels…»
    - Es una sola orden, con un solo anuncio: «Editor closed, 2 documents closed, 1 panel hidden». Como todo cierre de documentos, no entra en el historial (`spec.md`, 4)
    - Los ocultos pierden su sitio, porque su dock ya no existe: vuelven adonde van los paneles nuevos

    Recomendación: así, como «Close window» (sección 5, punto 16). Alternativa: pasar los de dentro al grupo del anfitrión; no se pierde nada de vista, pero cerrar uno abre varias pestañas
14. Ocultar un anfitrión no toca lo de dentro: vuelve como estaba
15. Arrastre:
    - Manda el grupo más interior bajo el puntero, con su brújula
    - Sobre la cabecera del grupo anfitrión, el rótulo, el marco o el contenido propio, el grupo anfitrión
    - Junto a los bordes del dock anidado, «al lado de todo», como en el principal
    - Al arrastrar un panel anfitrión, su propio dock no es destino: cuenta el grupo que lo contiene
    - Un dock anidado vacío es un destino entero
16. «Move…» y «Open in…»:
    - Los destinos de dentro llevan su sitio en el nombre: «Tracks, inside Editor»; con más niveles, solo el anfitrión más cercano, y la cadena entera si dos nombres coinciden
    - Salen también los de un anfitrión cuya pestaña no está activa, porque se llega sin abrirlo antes. No salen los de un anfitrión oculto
    - «Inside Editor, next to everything», que hoy falta
    - Mover enseña el panel en su sitio nuevo (punto 9)
17. Tamaños:
    - La capa DOM mide cada dock anidado con un `ResizeObserver` de su ventana y lo pasa con `dock.measure`
    - El mínimo del anfitrión es el mayor entre el de su tipo y lo que piden los grupos de dentro más el rótulo y el contenido propio. El máximo de dentro no limita al anfitrión
    - Si no cabe, se desplaza el dock anidado, no la página
18. Vista de móvil: el dock anidado sigue en su panel y se queda en un solo grupo con todos sus paneles, en orden de lectura, con sus pestañas arriba y «More». Sus paneles no entran en la barra de abajo del dock principal
    - Recomendación: así; en 375 px no caben divisiones dentro de un panel. Alternativa: sacar los paneles de dentro a la barra principal, que pierde a qué panel pertenecen
19. Cuántos niveles: los que la app ponga. Un anfitrión puede ir dentro de otro; nunca dentro de sí mismo

### Huecos cerrados al revisar contra el PRD

Revisión contra el PRD entero, `spec.md`, 1, y el lienzo, hecha el 2026-12-17 al escribirlo.

1. Grupo activo (Grupos): el activo es el de dentro. El grupo anfitrión lleva una marca propia, `data-tsl-within`, y «Dim unfocused groups» no atenúa ningún grupo de la cadena de anfitriones
2. Foco (Principios): si el anfitrión se oculta, se cierra o cambia de pestaña con el foco dentro, el foco pasa a la pestaña activa del grupo anfitrión más cercano que siga a la vista. También al deshacer y al cambiar de disposición
3. Tab (Principios, sin trampas): el panel anfitrión sin contenido propio no es parada de Tab; se entra directamente en las pestañas de dentro. Cada lista de pestañas es independiente, con su nombre
4. Nombres (Anuncios e idiomas): rótulo y nombre de la región llevan el nombre del anfitrión en `<span dir="auto" lang="…">`, y cambian al renombrarlo. Si es largo, se recorta con tooltip
5. Encabezados del acordeón (Contenedores): una pila dentro de otra usa un nivel más que la de fuera, hasta 6
6. Tipos y sitios (Modelo, Reglas entre paneles): para los `containers` de un tipo, un grupo de dentro cuenta como `nested` y también como el sitio del dock donde está el anfitrión: `floating`, `window`, `edge` o `sheet`
7. Afinidades (Modelo): «compartir ventana» cuenta los paneles de todos los niveles de esa ventana. «Compartir zona», solo los de su dock. Al mover un anfitrión a otra ventana, también se comprueban los de dentro
8. `canMove`, permisos e intercepción (Para la app): al mover un anfitrión se pregunta por él, no por cada panel de dentro, porque no cambian de grupo
9. Panel anfitrión en una ventana flotante o aparte (Modelo; Ventana aparte): las órdenes de ventana de un grupo de dentro actúan sobre la ventana que lo contiene: «Close window», F6, foco y paradas
10. Mover un anfitrión sin recargar (Ventana aparte, iframes): se mueve el panel con su dock en un solo movimiento. Donde no hay `moveBefore()`, o al cambiar de ventana, `beforeMove` y `afterMove` llegan también a los de dentro. Prueba con iframe en WebKit
11. Aviso de cambio de ventana (Modelo): llega a todos los paneles de dentro, no solo al anfitrión
12. Bloqueos (Grupos; Disposiciones): bloquear el grupo anfitrión no bloquea los de dentro. La disposición bloqueada vale en todos los niveles
13. Varias disposiciones (Disposiciones): cada una guarda su propio dock anidado para el mismo anfitrión. Si una no lo trae, nace con lo que dé el tipo (hueco 48) y, sin nada, vacío; los demás paneles de dentro quedan en «Panels…». Con un anfitrión que es documento vale el hueco 51
14. Crear la raíz anidada (Modelo): en cualquier vía por la que un anfitrión entra en una disposición, no solo al abrirlo: fábrica, restaurar algunos paneles y tipos que se registran tarde
15. Paneles desconocidos (Disposiciones): si el anfitrión es de un tipo sin registrar, su dock se guarda entero y no se pinta. Al registrarse, vuelve. Mientras tanto, mostrar desde «Panels…» un panel de dentro lo saca adonde van los nuevos, porque es una petición expresa del usuario. Quitar el anfitrión desconocido deja los de dentro en «Panels…». Si un tipo deja de llevar dock, sus paneles de dentro quedan en «Panels…»
16. Comprobaciones al cargar (Guardado; `spec.md`, 1 y 3):
    - Un anfitrión dentro de su propio dock, también a través de otros, es un ciclo: la carga falla como con los demás, con copia del original y la disposición de fábrica
    - Dos docks para el mismo anfitrión, o uno sin anfitrión: la limpieza se queda con el primero, suelta lo demás y deja sus paneles en «Panels…»
17. Guardado parcial (Guardado; `spec.md`, 3):
    - Guardar un anfitrión lleva su dock y los paneles de dentro que se elijan; de serie, todos. Hoy solo se guarda el grupo de cada panel, no la estructura
    - Al restaurar, primero los anfitriones. Si el anfitrión no está colocado, entra con su dock entero. Si ya lo está, su dock no se rehace y los de dentro siguen la regla de siempre: su grupo, el antepasado más cercano o adonde van los nuevos
    - Un panel que ya está en otro sitio pasa al sitio restaurado: nunca está dos veces
18. Formato guardado: la raíz `nested` ya existe. El formato sigue en la versión 1
19. «Panels…» (Cerrar y ocultar): los paneles de dentro salen con su sitio, «Track 1, inside Editor». Mostrar uno muestra su anfitrión
20. Historial (Disposiciones): uno solo, con los anuncios de siempre. Mostrar la cadena de anfitriones no añade pasos, igual que desplegar (sección 9, «Decisiones al construir», 1)
21. Estado vacío (Grupos): el dock anidado vacío enseña el suyo, enfocable, con «Open panel…», que abre dentro. La función `empty` de la app recibe la raíz anidada
22. Fallo al crear (Modelo): si falla el contenido propio del anfitrión, el aviso ocupa el sitio de ese contenido y el dock de dentro sigue en uso
23. Quitar el panel (Reparto de responsabilidades): al cerrar un anfitrión o desmontar el dock, `dispose` llega primero a los de dentro
24. Impresión: el contenido propio del anfitrión y, tras él, los paneles de dentro que se ven, uno tras otro y una sola vez; sin marco ni rótulo. La app elige cada panel por separado
25. Atajos (Teclado): actúan sobre el grupo más interior con el foco. `focus.parentDock` entra en el mapa y en la lista de ayuda
26. Menú con Mayús F10 y clic derecho (Pestañas): el del grupo más interior. Sobre el rótulo, el del panel anfitrión
27. Derecha a izquierda (Principios): el dock anidado hereda la dirección y se espeja igual que el principal
28. Alto contraste y movimiento reducido (Principios): marco con borde real, no con sombra; el grupo activo se distingue también dentro
29. Zoom (Principios, 1.4.10): por debajo del ancho de móvil vale el punto 18. Por encima, los mínimos de dentro empujan al anfitrión antes de desplazarse
30. Puntero grueso (Principios): los separadores de dentro y de fuera que queden juntos mantienen su agarre de 24 px. Donde se solapan, manda el de dentro; el de fuera queda accesible en el resto de su largo y por su menú
31. Arrastre por teclado y táctil: los mismos destinos que el puntero y «Move…»; la pulsación larga cuenta para el grupo más interior
32. Traer algo de fuera (Arrastre): soltar un archivo sobre un dock anidado usa los mismos destinos. El elemento de entrada es uno solo, el del dock principal
33. Anuncios (Principios): mover entre docks dice el destino con su sitio, «Track 1 moved to Tracks, inside Editor». El nivel se dice también cuando el salto pasa por tiras, plegados o ventanas
34. Entrar por otra vía (Anuncios): con Tab, clic o lector, el nivel lo da la región; el anuncio del dock es solo para F6 y `focus.parentDock`, para no oírlo dos veces
35. Estilos y búsquedas en el DOM: lo que hoy alcanza a cualquier descendiente se limita a su propio dock (fallos 16 y 17). Prueba: un anfitrión en un grupo sin cabecera sigue enseñando las pestañas de dentro
36. Atributos para pruebas (Para la app): `data-tsl="nested"`, con `data-tsl-host` y `data-tsl-level`
37. Presentaciones de la app (Principios, punto de extensión): su renderizador pinta un dock anidado igual que el principal, con `ctx.node(id)`. No tiene que saber en qué nivel está
38. Adaptadores y elemento personalizado (Empaquetado): el panel sigue recibiendo un nodo `host`. Cambia que, en un tipo con `hostsDock`, ese nodo ya no llena el panel: tiene su alto natural (punto 1)
39. Preferencias: ninguna nueva. Desbordamiento, atenuar y asomar valen en todos los niveles
40. App de ensayo: disposición «Nested», con un panel «Editor» que lleva barra propia, dos grupos dentro, el iframe y el vídeo, y un segundo anfitrión dentro del primero

Segunda revisión, el 2026-12-17, con el PRD leído línea a línea y parte de lo que el diseño da por hecho comprobado en el código:

41. Anchuras (Disposiciones): el dock anidado no tiene anchuras ni disposiciones propias. Cuenta el ancho del principal, aunque el panel anfitrión sea estrecho; si lo es, valen los mínimos y el desplazamiento del punto 17
42. Borde y hoja (Paneles en el borde; Hoja de móvil): con un anfitrión asomado, tener el foco, un menú o un arrastre en un grupo de dentro lo mantiene abierto. Escape cierra primero lo de dentro (menú, arrastre) y después el borde o la hoja
43. Grupo anfitrión sin cabecera (Pestañas): su menú sigue alcanzable con su botón, que no tapa el rótulo ni las pestañas de dentro
44. Acciones de la cabecera (Modelo): la función de la app se llama también para los grupos de dentro, con su id
45. «Move…» desde dentro (Principios, nombres): los destinos de fuera salen con su nombre de siempre, y con «in the main dock» solo si coincide con uno de dentro
46. Recarga con ventanas aparte (Ventana aparte): el anfitrión vuelve a la principal con su dock, y «Reabrir N ventanas» lo lleva de nuevo entero
47. Tablero (Presentaciones): el dock de dentro no cambia las celdas del widget; si no cabe, se desplaza por dentro. El asa del widget mueve el anfitrión; las pestañas de dentro, sus paneles

Tercera revisión, pedida por mykl el 2026-12-17 antes de aprobar, con el PRD, `spec.md` y `spec-dom.md` enteros y el código delante. Corrige además los puntos 3, 4 y 13 y los huecos 13, 15 y 17:

48. Segundo anfitrión del mismo tipo (Modelo; `spec.md`, 2): abrir otro documento con dock lo dejaba vacío, porque solo la disposición de fábrica dice qué lleva dentro.
    - El tipo puede dar el contenido de partida, `nested`, con el mismo constructor
    - Cada anfitrión recibe sus propias instancias. Su id sale del anfitrión y del que pone la plantilla, `<anfitrión>/<id>`, igual que el de los grupos: así no chocan dos anfitriones, y el mismo tiene los mismos paneles en todas las disposiciones
    - Un tipo `single` que ya está en otro sitio no se repite: ese hueco no se crea
    - Si la disposición de fábrica trae `nested` para ese anfitrión, manda la disposición
49. Deshacer con un anfitrión abierto después (Historial): el paso guardado no conoce su dock, y al deshacer cualquier otra cosa el dock se perdía, con sus paneles repartidos por fuera (fallo 18).
    - El dock de un anfitrión que sigue abierto y no está en el paso se conserva como está
    - Si el anfitrión está en el paso, vuelve como estaba entonces. Un documento abierto después dentro de él vuelve a ese dock, no al principal
    - Un panel de un anfitrión ya cerrado se queda donde esté ahora
    - Lo mismo al restablecer
50. Grupo activo que deja de verse (Grupos; Cerrar y ocultar): al ocultar, cerrar o tapar un anfitrión con el grupo activo dentro, el activo pasa al grupo anfitrión más cercano a la vista. Hoy sigue siendo el de dentro, y un panel nuevo se abre sin que se vea (fallo 19)
51. Cambio de disposición y de anchura (Disposiciones; `spec.md`, 3), también al pasar a móvil:
    - Un documento que estaba dentro de un anfitrión va al dock de ese anfitrión en la disposición nueva, si está allí. Si no, adonde van los documentos. Hoy va siempre fuera (fallo 20)
    - Un anfitrión que es documento y la disposición nueva no conoce llega con una copia de su dock (C). Desde ahí, cada disposición tiene la suya
    - Los sitios de serie se buscan en el dock principal, porque al cambiar no hay todavía grupo activo
52. Abrir desde la app en un dock concreto (Para la app): hoy haría falta saber el id de un grupo de dentro.
    - `panel.open` admite `within`, el id del anfitrión, y sigue en ese dock la regla del punto 12
    - Consultas `dock.hostOf(instancia)` y `dock.nestedIn(anfitrión)`, la raíz de su dock. Con la primera, `canMove` puede impedir que un panel pase de un proyecto a otro
53. Permiso de cerrar (Modelo): si un documento de dentro no se puede cerrar, su anfitrión tampoco. «Close» queda con `aria-disabled` y el motivo con el nombre del panel
54. Cierre pendiente (`spec.md`, 4; `spec-dom.md`, 9): mientras la app responde por varios documentos, nada cambia, y cerrar cualquiera de ellos se une a la misma pregunta. Al final se aplica sobre lo que haya entonces; si entre tanto se abrió otro documento dentro, se pregunta también por él
55. Interceptar el cierre (Para la app): la app recibe una sola orden, la del anfitrión. Para saber qué lleva dentro, las consultas del hueco 52
56. Cerrar varios a la vez (Ventana flotante; Ventana aparte): «Close window» con un anfitrión dentro sigue la misma regla, y sus documentos cuentan en la misma pregunta
57. Modo enfoque desde dentro (Grupos; `spec-dom.md`, 3; precisa el punto 11): los grupos de la cadena de anfitriones no llevan `inert`, porque dejaría sin uso también el de dentro. Lo llevan sus cabeceras, su contenido propio y los demás grupos
58. Medir lo que no se ve (Cerrar y ocultar): un dock anidado oculto, plegado o en una pestaña inactiva no manda medidas. Una medida de 0 px estropearía los tamaños guardados
59. Tipos a los que no afecta (Modelo): `containers` sin `nested` deja un tipo fuera de cualquier dock anidado; sin `containers`, entra en todos. Al mover un anfitrión dentro de otro, la regla se mira para él, no para los de dentro, que ya estaban en uno

Recorrido sin más huecos: Principios (licencia, datos), Para quién, Separadores, Temas, Reparto de responsabilidades y No va.

### Fallos encontrados al escribirlo

Reproducidos en el núcleo el 2026-12-17 con pruebas temporales, ya borradas. No se notan hoy, porque los docks anidados no se pintan. Se arreglan en esta ronda:

1. `readingOrder` entra en el dock de un anfitrión cuya pestaña no está activa, y también cuando otro grupo lo tapa por estar maximizado
2. No entra en el dock de un anfitrión que está en un acordeón: el orden sale vacío, aunque `visiblePanels` da sus paneles
3. Activar un panel de dentro no activa la pestaña de su anfitrión: el panel queda activo y sin verse
4. `foldedAt` no pasa de un nivel a otro: con el anfitrión plegado, los de dentro no constan como plegados
5. Los grupos de un anfitrión oculto salen como destino
6. «Al lado de todo» solo se ofrece en el dock principal, al contrario de `diseno-nucleo.md`, 2
7. Una disposición de fábrica sin `nested` deja al anfitrión sin raíz anidada
8. El dock anidado toma la presentación del principal
9. Cerrar un anfitrión que es documento solo pregunta por él; los documentos de dentro siguen en el estado, sin sitio
10. En la vista de móvil queda una división dentro de una raíz con presentación `mobile`
11. Un anfitrión dentro de su propio dock pasa las comprobaciones sin ningún error
12. `neighbor` desde el último grupo de dentro no da ninguno, aunque el grupo anfitrión tiene uno a su lado

Solo leídos, en la capa DOM:

13. `paint()`, las medidas y los destinos del puntero no cuentan con raíces anidadas (`view.ts`, `drag/move.ts`)
14. El recorrido de F6 con tiras o ventanas (`stops`, `view.ts`) no las visita ni anuncia el nivel
15. La regla de maximizado alcanza a cualquier división descendiente (`styles.css:555`)
16. Otras reglas de `styles.css` pasan del grupo anfitrión a los de dentro:
    - Sin cabecera (593 a 595): oculta las pestañas de dentro
    - Desbordamiento (634 y 637): impone el del grupo anfitrión
    - Barra de móvil (1200 a 1222, 1320 y 1325)
    - Fijadas con la cabecera de lado (626 y 627)
    - Atenuar (551): atenúa también el dock de dentro
    - Aviso del acordeón (1422 y 1490) y tablero en una columna (1635)
17. Dos búsquedas dentro de un grupo no se limitan a lo suyo y pueden dar con una pestaña de dentro: la pestaña activa al entrar (`views/group.ts:648`) y la lista de pestañas al arrastrar (`drag/move.ts:279`)

Reproducidos en el núcleo en la tercera revisión, igual que los primeros:

18. Con un documento abierto que lleva un dock, deshacer un movimiento anterior y ajeno a él vacía ese dock: sus documentos salen al principal y los demás paneles se quedan sin sitio. El anfitrión queda sin raíz anidada, como en el 7, porque `reconcile` no la crea (`history.ts`, `rebase`)
19. Con el anfitrión oculto, el grupo activo sigue siendo el de dentro, y un documento nuevo se abre ahí sin verse
20. Al cambiar de disposición, un documento de dentro sale al dock principal aunque su anfitrión esté en las dos (`commands/ops.ts`, `reconcile`)

### Archivos

- Núcleo (`packages/core`):
  - `queries/levels.ts`, nuevo: cadena de anfitriones, raíz de fuera y si un nodo se ve
  - `queries/view.ts`, `queries/fold.ts`, `queries/targets.ts`
  - `commands/panel.ts`, `commands/group.ts`, `commands/window.ts`, `commands/ops.ts`; `focus.parentDock` en el catálogo y en `shortcuts.ts`
  - `model/types.ts`, `model/build.ts`, `model/mobile.ts`, `registry.ts`, `presentation.ts`
  - `sizing.ts`, `cleanup.ts`, `history.ts`, la comprobación al cargar, `document/partial.ts` y `dock.ts`
  - `test/nested.test.ts`, nuevo
- Capa DOM (`packages/dom`):
  - `views/nested.ts`, nuevo: marco, rótulo, región y medida
  - `view.ts`, `render/tree.ts`, `views/hosts.ts`, `views/group.ts`, `views/stack.ts`, `views/separate.ts`, `views/float.ts`
  - `drag/move.ts`, `views/menus.ts`, `print.ts`, `messages.ts`, `styles.css`
  - `test/nested.test.ts`, nuevo, y `test/media/media.test.ts`
- Ensayo: disposición «Nested»
- Docs: `prd.md`, Principios (A); `spec.md`, 1, 3 (documentos al cambiar de disposición; guardado parcial) y 4 (historial); `spec-dom.md`, sección nueva, con el nodo `host` del hueco 38; `diseno-nucleo.md`, 2 y 5; `diseno.md`, lo nuevo de la API pública (`nested[].presentation`, `nested` en el tipo, `focus.parentDock`, `within`, `dock.hostOf` y `dock.nestedIn`)
- Lienzo: en «Docks anidados», el panel con contenido propio, el dock vacío, la vista de móvil y el anuncio al salir
- Pruebas: los tres navegadores con axe-core. Con lectores de pantalla, solo con el visto bueno de mykl: cómo se oyen la región y los textos de B

### Construido

Séptima ronda del paso 4, construida el 2026-12-17.

- Núcleo (`packages/core`), con 236 pruebas:
  - `queries/levels.ts` y `commands/nested.ts`, nuevos: cadena de anfitriones y raíz de fuera; crear, copiar y conservar el dock de un anfitrión
  - Grupo maximizado por dock, `root` en `group.maximize`, `focus.parentDock`, `within` en `panel.open`, destinos `zone` con raíz y `root`
  - Consultas `hostOf`, `nestedIn`, `closesWith` y `closeBlocker`; `measure` con lo que rodea al dock
  - `test/nested.test.ts`, nuevo
- Capa DOM (`packages/dom`), con 855 pruebas en verde y 9 saltadas:
  - `views/nested.ts`, nuevo: marco, rótulo, región y medida
  - `test/nested.test.ts`, nuevo: 39 por navegador, con axe-core y el iframe sin recargar donde hay `moveBefore()`; una en `test/media/media.test.ts` con colores forzados
- Ensayo: disposición «Nested». Comprobada en el navegador integrado y, con Playwright, en Chromium y Firefox: al arrastrar «Editor» a otro grupo, el iframe conserva lo escrito
- Lienzo, tabla «Ventanas aparte y docks anidados», de 740 a 940 px de alto: «Play» delante del dock, dock vacío con «Open panel…», vista de móvil y lo que se dice al pasar con F6. Textos cotejados con `messages.ts`. Visto con Playwright fuera del lienzo, con los valores de los cuatro temas; sin ver pintado en el lienzo
- `[PENDIENTE: lectores de pantalla y dedo real sobre los docks anidados]`

Fallos anteriores que salieron al construirla, arreglados con su prueba:

- Con el foco dentro de un panel asomado, Escape y su botón de esconder lo cerraban y se volvía a abrir
- Al esconderse un panel con el foco en su contenido, el foco se perdía en `body`
- Al cerrar un documento se anunciaba «Unknown panel closed» en vez de su nombre

Visto al construirla, anterior a esta ronda; arreglado el 2026-12-21 con su prueba, diseño aprobado por mykl ese día:

- Al pasar de una disposición con bordes a otra, el primer reparto parte de la medida de la anterior: en el ensayo, «Fixed» sale con 261 y 757 px en vez de 256 y 768
  - Causa: el área principal se llama `r:main` en todas las disposiciones, y el núcleo repartía con la medida que dejó la anterior antes de que la capa DOM volviera a medir; la diferencia se repartía después a partes iguales (1243 px de ancho en «Desktop», 249 + 12 = 261)
  - Arreglo: el núcleo guarda lo medido por disposición, y una con bordes espera a su medida; la capa DOM vuelve a dar sus medidas al cambiar de disposición, también las de ventanas flotantes, ventanas aparte y docks anidados (`dock.ts`, `views/edge.ts`, `float.ts`, `separate.ts`, `nested.ts`)
- «Close window» en una ventana con solo un acordeón no cierra nada
  - Causa: los paneles de la ventana se buscaban solo en grupos de pestañas. Fallaban igual «Dock to» y el nombre de la ventana, también en las ventanas aparte
  - Arreglo: se buscan también en los acordeones. «Dock to» lleva sus paneles al destino como pestañas de un grupo, en un paso del historial: el núcleo no mueve un acordeón entero (`views/float.ts`, `views/separate.ts`)
- Con el puntero no se puede soltar sobre un grupo acoplado en un borde
  - Causa: al arrastrar solo se buscaban grupos de la raíz bajo el puntero, la principal, y los de un borde cuelgan de la suya. El núcleo sí los daba como destino
  - Arreglo: sobre la ventana principal se buscan también los grupos de sus bordes (`drag/move.ts`)
  - Un grupo escondido en un borde se alcanza soltando sobre su botón: se marca al pasar, el panel entra como pestaña y el foco queda en el botón. No se abre lo que asoma: es un `<dialog popover>`, en la capa superior, y taparía la brújula y la copia (leído en `views/edge.ts`, no visto en pantalla). Por el menú «To group» sí se abre, con el foco en la pestaña movida, como en cualquier grupo. Decidido por mykl el 2026-12-21 (`drag/move.ts`, `views/edge.ts`). El menú también lo ofrece antes de haberse abierto nunca (`views/menus.ts`)

### Decisiones al construir

Aceptadas todas por mykl el 2026-12-17, como estaban recomendadas.

Del núcleo:

1. Al deshacer, un anfitrión abierto después del paso conserva su sitio; si lo colocó el propio paso que se deshace, se va con él. Recomendación: así
2. `panel.open` con `within` busca sitio solo en ese dock, y se rechaza si ninguno lo admite. Recomendación: así; la app ha pedido ese dock y no otro
3. Para restaurar un dock anidado con `group: null`, `group.maximize` necesita `root`; sin ella, restaura el principal. Recomendación: así
4. En modo enfoque, los anfitriones de camino siguen contando como paneles visibles: no reciben el aviso de oculto. Recomendación: así; ocultarlos pararía lo que hay dentro
5. En la vista de móvil, el dock anidado lleva por dentro la presentación `mobile`, aunque nadie puede pedirla. Recomendación: así
6. El dock de un anfitrión de tipo desconocido no admite nada hasta que se registre su tipo. Recomendación: así
7. Un documento cuyo anfitrión no está en la disposición nueva va al siguiente anfitrión de fuera que sí esté. Recomendación: así

De la capa DOM:

8. Un dock anidado no se pinta hasta que su anfitrión se ve por primera vez; después sigue en su sitio aunque se esconda. Recomendación: así
9. Al arrastrar sobre un dock anidado, las casillas «al lado de todo» son las suyas. Para ponerlo al lado de todo el principal: desde fuera de él o con «Move…». Recomendación: así
10. «Hide in edge» no sale en los grupos de dentro de un dock cuyo anfitrión está en un borde. Recomendación: así
11. Un panel de dentro, oculto, aparece en «Open panel» de cualquier grupo con su sitio en el nombre, y vuelve a su dock. Desde el menú de un dock anidado, uno que no puede estar ahí vuelve donde estaba o va adonde van los nuevos. Recomendación: así
12. Con la cabecera del anfitrión quitada, su botón de menú queda junto al rótulo «Inside Editor», que le deja sitio. Si la app quita el rótulo, esa fila se mantiene vacía para el botón. Recomendación: así; si no, taparía las pestañas de dentro

## 11. Informe de titulus (2026-12-25)

Titulus probó la 0.1.0 (`54ba1bc`) y mandó un fallo, dos mejoras y su catálogo español. Diseño aprobado por mykl el 2026-12-25.

1. Fallo: acoplar no respetaba el mínimo del vecino. Tres paneles en fila a 1440 px, pesos 22/48/30, mínimos 240/360/280 y el central con `priority: 1`. Al flotar el central y acoplarlo pasaban de 317/691/432 a 317/907/216, también al ensanchar y al recargar. Reproducido en el núcleo con esos números. Dos causas:
   - Al acoplar al lado de algo, se partía el vecino por la mitad sin mirar mínimos (`attach`, caso `beside`)
   - En una división ya medida, el reparto por prioridad no subía al mínimo a quien había quedado por debajo, y se llevaba todo el espacio quien tenía prioridad (`sizesFor`)
   - Arreglo: los tamaños medidos se ajustan a su mínimo y su máximo antes de repartir (`fitSizes`), y la división donde se acopla se guarda ya corregida (`settleDocked`)
2. Al acoplar, el panel recupera la parte de su fila que tenía, como las zonas. El origin `beside` guarda `share`, la parte de su división al salir. La toma de los vecinos sin bajar a ninguno de su mínimo; si no cabe entera, toma lo que puede. Opcional: lo guardado sin `share` se acopla partiendo al vecino, ya dentro de los mínimos
3. Ventana aparte cerrada por el usuario, desde el sistema o con «Back to main window»: preferencia `closedWindow`, `'float'` (de serie, como hasta ahora) o `'place'`, con valor de serie que elige la app y que el usuario cambia en Preferencias, grupo «When a separate window closes». `window.attach` acepta `back: 'place'` y acopla en el mismo paso del historial, anunciado como «Dock». Con la disposición bloqueada, o si no puede acoplar, flota. Al recargar la página siguen volviendo flotantes, para «Reopen N windows». «Close window», que cierra sus paneles, sigue dejándola como flotante oculta
4. Catálogo español completo, sin nada propio de titulus, en `@tessellae/dom/messages/es` y como `es` en los archivos sueltos (unos 28 KiB más en cada archivo JavaScript: `tessellae.js` pasa de 744 312 a 772 452 bytes). Pasado al estilo del repo: solo cambian comillas y punto y coma, comprobado comparando los símbolos de los dos archivos. Al estar tipado como `Messages` entero, un texto nuevo en inglés no compila hasta tenerlo en español

Decisiones al construir:

- El grupo de la preferencia sale donde el dock puede pintar ventanas aparte (`places` con `window`), aunque la presentación de la disposición activa no las ofrezca. Recomendación: así, como las demás preferencias, que no dependen de la disposición
- El anuncio y la etiqueta del historial al volver a su sitio son los de «Dock» («Docked in …», «dock window»), porque dicen dónde quedó. Recomendación: así

## 12. Ventana aparte que no puede seguir abierta, con «vuelve a su sitio» (2026-12-25)

Pedido desde titulus: con `closedWindow: 'place'`, al recargar con la vista previa en su ventana aparte, la vista previa volvía flotando (480 × 320) sobre Créditos, demasiado pequeña para trabajar hasta reabrirla. Diseño aprobado por mykl el 2026-12-25, tras preguntar al agente de titulus: allí cada ventana lleva un solo panel, y le basta con reabrirla en la misma posición, pantalla y tamaño.

- Cuándo: en todos los casos en que una ventana volvía flotante para «Reopen»: al cargar, al volver de la caché del navegador, al cambiar a una disposición o restablecerla, cuando una ventana se pierde y tras un deshacer o rehacer que no puede abrirla. Con la disposición bloqueada, o si un grupo no encuentra sitio, flota como antes. Con `'float'`, nada cambia
- Cómo: en `setState` del núcleo, las raíces flotantes con `wasWindow` que acaban de aparecer en la disposición activa se acoplan con el mismo camino de «Dock» (`placeClosed`), sin paso de historial ni anuncio propio. Vuelven con la parte de su fila que tenían y los vecinos dentro de sus mínimos
- El apunte: la disposición guarda en `closed` cada ventana acoplada así, con su raíz flotante (sitio en pantalla, rect flotante) y todos sus nodos, y la raíz donde quedaron sus paneles. Vale mientras su raíz no esté en la disposición y todos sus paneles sigan en esa raíz; la limpieza de cada orden quita los que no valen. Moverlo a otro grupo de esa misma raíz, también dentro de un dock anidado en ella, no lo quita: «Reopen» lo saca de donde esté. Llevarlo a una flotante, a otra ventana o a un borde, o cerrarlo, sí
- «Reopen»: `window.reopen` acepta la raíz de un apunte. Saca sus paneles de donde estén y rehace la ventana con sus divisiones y grupos, con los mismos ids si están libres, en su sitio de pantalla. Guarda de dónde salen ahora, con su parte de la fila, para que al cerrarla vuelvan ahí. Un paso del historial; el apunte entra en lo que guarda cada paso, así que deshacerlo vuelve a ofrecerla. `reopenable()` da los dos tipos y `reopenSpot(root)` el sitio en pantalla, así que la barra de la capa DOM no cambia
- Formato: `closed` es opcional, sin subir la versión del formato. La 0.2.0 lo conserva sin usarlo: su carga, sus comprobaciones y su limpieza son las de `f97730a` (diff vacío contra `v0.2.0`); la carga pasa `layouts` tal cual, las comprobaciones no miran campos que no conocen y la limpieza copia el resto de la disposición. Al cargar se descartan los apuntes que no pasan las comprobaciones de una disposición (salvo la de raíz principal). Exportar una disposición lo deja fuera
- Pruebas: `packages/core/test/closed-window.test.ts`, con los números de titulus (317/691/432 tras recargar, a 1440, 1920 y 1100 px), reabrir y cerrar, deshacer y rehacer, moverlo a otra parte, dos grupos, cambio de disposición, bloqueo, `'float'` y un apunte inválido; en la capa DOM, la barra y la vuelta al cerrarla, en los tres navegadores

Decisiones al construir, aceptadas las tres por mykl el 2026-12-25:

- Lo que entra de otra pestaña (`external`) no se acopla: lo guardado allí es de esa pestaña, que tiene sus ventanas abiertas. Aquí siguen saliendo flotantes, como antes. Recomendación: así, para no mover lo que otra pestaña tiene abierto
- Una ventana con varios grupos se acopla como ya hacía «Dock»: todos sus paneles en el grupo donde cae el primero. «Reopen» rehace sus grupos y divisiones desde el apunte. Recomendación: así, sin cambiar «Dock»
- Deshacer sin gesto el paso de volver a su sitio ya no deja la ventana flotante: vuelve a su sitio con el aviso, porque es un deshacer que no puede abrirla. Con gesto (teclado o menú), la capa DOM abre la ventana antes, como hasta ahora. Recomendación: así, por coherencia con la preferencia

## 13. Tablero para MODUS (2026-12-26)

Aprobado por mykl el 2026-12-26 con el diseño de la migración de MODUS a tessellae. Todo es opcional: un tablero que no lo pide sigue igual.

1. `compact: 'flow'` en el nodo `grid`: cada widget sube hasta el que tiene encima en sus columnas y nunca lo salta; el movido sube también cuando los demás han hecho sitio; un widget oculto no guarda hueco. `compact: true` sigue subiendo a cualquier hueco, saltando a otros, y guarda el del oculto. Un widget empujado hacia abajo mantiene debajo a los que tenía debajo, así que ocultar y volver a mostrar deja el tablero como estaba
2. `board: { fit: true }` en el tipo: se pinta con las filas que necesita su contenido, 3 como mínimo y las de su celda como máximo. La disposición no cambia. El panel que se desplaza da su alto con `contentHeight()`. Se vuelve a medir con un temporizador, no con un fotograma: una página que no se ve no los recibe
3. Mientras se arrastra algo sobre el tablero se pinta con sus celdas, y el tablero se desplaza lo justo para que el widget arrastrado siga bajo el puntero
4. Opción `board` de `mountDock`: `stackBelow` y `twoColumnsBelow`. En dos columnas, el widget de más de la mitad del ancho ocupa las dos y los demás van por parejas. Se lee en cada cambio de tamaño, así que la app puede darla con un `get`
5. `MountedDock.openPanelMenu(anchor, instance)` y `setBoardFit(on)`

Medido al construir: con `zoom` de CSS en un antecesor del dock, el arrastre del tablero falla en Chromium, Firefox y WebKit, y hay unos 40 sitios de la capa DOM que mezclan píxeles de la ventana y del elemento. No se ha arreglado: la guía (`guias/start.md`, «A board») dice que el `zoom` va en el contenido de los paneles, que es como lo hace MODUS.
