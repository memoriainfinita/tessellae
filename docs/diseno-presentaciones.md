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
21. Docks anidados (ronda 6): un panel con un dock dentro lo lleva consigo a la ventana aparte. Esa ronda hereda la escucha por documento y los temporizadores de la ventana del punto 5. Recomendación: así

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
