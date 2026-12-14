---
created: 2026-12-12
last_updated: 2026-12-13
---

# tessellae — diseño concreto del arrastre

Paso 3 del orden de construcción (`diseno.md`, 6): arrastre con puntero y con dedo, y traer desde fuera con su orden «abrir aquí». «mykl»: aceptado por mykl el 2026-12-12.

## 1. Lo que ya fijan PRD y spec

- Destinos solo los que da el núcleo; sin arrastre, «Mover…» con los mismos (`spec-dom.md`, 6; `prd.md`, Arrastre)
- Separador con puntero (`spec-dom.md`, 3; `prd.md`, Separadores):
  - Zona de agarre: 24 px CSS con puntero grueso, 8 px con fino
  - En vivo o al soltar según la preferencia `resize`; al soltar, raya discontinua que sigue al puntero, y Escape lo deja como estaba
  - Un arrastre, un paso del historial (`size.set` con `merge`)
- Pestañas y grupos (`prd.md`, Pestañas; Arrastre):
  - Copia que sigue al puntero: la pestaña, o el grupo con su nombre y sus pestañas; marcada con borde, no solo con sombra
  - Raya que marca dónde caerá la pestaña al reordenar
  - Brújula con solo los destinos posibles
  - Escape cancela
  - Cada movimiento se anuncia, como su orden (`spec.md`, 4)
- Dedo (`spec-dom.md`, 6; `pruebas.md`, 8 y 15):
  - Arrastre al moverse 8 px CSS tras 350 ms quieto; antes, el dock desplaza la tira si desborda en modo desplazamiento
  - Menú con el `contextmenu` del navegador (unos 500 ms); moverse con el menú abierto lo cierra y empieza el arrastre
  - `touch-action: none` y `user-select: none` en pestañas, separadores y asas
- Movimiento reducido: la vuelta de lo arrastrado y la vista previa, instantáneas (`spec-dom.md`, 8)
- Traer de fuera: arrastre nativo del navegador; la función de entrada de `mountDock` convierte lo soltado en un panel nuevo o lo rechaza. Con dedo o lápiz no llega desde fuera de la página (`prd.md`, Arrastre; `diseno.md`, 7)
- Durante el arrastre, los paneles sin eventos de puntero: la captura no sigue sobre iframes en Firefox con Fission ni en Safari 17.2 y posteriores (Mozilla 1695574, WebKit 266883)
- Guías e imán de las flotantes, y Ctrl o Cmd para soltar el imán, con las flotantes en el paso 4 (`diseno.md`, 6)

## 2. Decisiones

- Separador con el dedo: arrastra al instante, sin los 350 ms (mykl)
- Ratón y lápiz: el arrastre de pestañas y grupos empieza al moverse 4 px CSS (mykl)
- Un grupo entero se arrastra desde la parte vacía de su cabecera; sin cabecera, desde su botón de menú (mykl)
- Brújula (mykl):
  - Sobre el grupo bajo el puntero, hasta cinco botones: dentro y sus cuatro lados
  - En los bordes de la raíz, hasta cuatro, al lado de toda la disposición
  - Solo los destinos posibles; al pasar por encima, la vista previa de soltar
  - Sobre la tira de pestañas de un grupo, insertar en esa posición, con la raya
- Insertar en otro grupo en una posición: el arrastre usa la variante con `index` de un destino `group` de la lista, validada con `checkTarget`; «Mover…» no lista posiciones de otros grupos (mykl)
- «Abrir aquí» sin arrastre (mykl):
  - El núcleo da destinos también para un tipo sin abrir, con `{ panelType }` (mykl); con el tipo `Placeable` (4)
  - `MountedDock.openIn(ancla, elemento)` abre el mismo menú que «Mover…» y, al elegir, pasa el elemento y el destino a la función de entrada
- Pruebas (mykl):
  - Ratón y teclado en Chromium, Firefox y WebKit
  - Dedo en Chromium, con toques inyectados por CDP (`pruebas.md`, 8: llegan como los reales)
  - `[PENDIENTE: dedo real en el Xiaomi]`

## 3. Archivos

- `drag/`: reconocimiento del gesto, brújula, copia que sigue al puntero y entrada desde fuera (mykl)
- El arrastre del separador, en su propio archivo (mykl)

## 4. Decisiones al construir

Surgidas al construir el paso 3 el 2026-12-12 y aceptadas todas por mykl el 2026-12-13.

- Núcleo:
  - Tipo nuevo `Placeable = Movable | { panelType }` para `targets` y `checkTarget`, en vez de ensanchar `Movable`: las órdenes de mover siguen pidiendo algo ya abierto (Claude)
  - Al cerrar un paso abierto del historial (los de `merge`), si la disposición quedó igual que al empezar, el paso se descarta: un arrastre cancelado con Escape, o devuelto a su sitio, no deja un deshacer vacío (Claude)
- Entrada desde fuera: la opción `entry` de `mountDock` con dos funciones (Claude):
  - `typeOf(elemento)`: el tipo de panel, o null para rechazar. Durante el arrastre nativo solo se leen `types` y la clase de cada `item`
  - `open(elemento, destino)`: estado y título del panel nuevo, o null; puede ser asíncrona, y el `DataTransfer` solo se lee antes del primer `await`
  - El dock abre el panel en el destino y enfoca su pestaña; un rechazo se anuncia
- Brújula: botones de 36 px; la copia que sigue al puntero va 12 px abajo y al final del puntero (Claude)
- El gesto no captura el puntero al pulsar, solo al empezar el arrastre: capturar al pulsar desvía el clic en Firefox (Claude)
- Un grupo sin pestañas visibles se llama «Grupo vacío», o «Zona de documentos vacía» si es la de documentos; antes salía sin nombre en «Mover…» y en «Abrir aquí» (Claude)
- Arreglo hallado en WebKit: repintar el texto de una pestaña al enfocarla sustituía su nodo de texto, y WebKit no daba el clic. Ahora el texto y el icono solo se escriben si cambian (Claude)
- Pruebas (Claude):
  - Ratón real de Playwright y toques por CDP, con un comando propio de Vitest (`test/commands.ts`); ventana de prueba de 1280 × 800
  - Soltar desde fuera, real en Chromium y Firefox. El WebKit que Playwright usa en Windows cambia los tipos de datos y nunca suelta: ahí los eventos se fabrican a mano
- Arrastre nativo que entra en el dock por encima de un iframe: el iframe se quedaba el arrastre y el dock no lo veía hasta pasar por otra parte. Arreglado el 2026-12-14, con el diseño aprobado por mykl ese día (`drag/entry.ts`):
  - Un arrastre que la app aceptaría y que entra en la página fuera del dock lo arma: los paneles dejan pasar el puntero, como durante un arrastre del dock
  - Uno que empieza o entra dentro del dock no lo arma: es del dock, o texto movido dentro de un panel
  - Se desarma al salir de la página, al soltar, al acabar el arrastre, o con el primer evento de puntero, que no llega durante un arrastre
  - No cubre el arrastre que entra en la ventana del navegador justo por encima del iframe: la página no recibe nada
  - Prueba con ratón real que entra desde el lado del dock directamente al iframe, en Chromium y Firefox; sin la regla de CSS, falla en los dos. Otra prueba, con eventos hechos a mano, en los tres navegadores
