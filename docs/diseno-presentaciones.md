---
created: 2026-12-13
last_updated: 2026-12-14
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
19. Ventana aparte: no está en ninguna ronda del paso 4. Recomendación: una ronda propia justo después de esta, porque una ventana aparte vuelve como flotante. Las demás se corren: borde, hoja y móvil, 4; tablero, 5; anidados, 6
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
19. Flotantes en la vista de móvil (por debajo de 600 px): con la ronda 3, junto a la hoja. Recomendación: así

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
