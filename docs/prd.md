---
created: 2026-11-26
last_updated: 2026-12-18
---

# tessellae — PRD

Nombre: `tessellae`, elegido por mykl el 2026-12-11 (las teselas de un mosaico; en matemáticas, teselar es cubrir un plano sin huecos ni solapes). Libre en npm sin ámbito. Hasta entonces, provisional `dock-v0`.

Decisiones del 2026-11-27 tomadas con mykl sobre las investigaciones de `docs/investigacion.md`.

## Qué es

- Sistema de disposición común para las apps de mykl y para cualquiera: el usuario elige qué ver y cómo, como en VS Code
- Sustituye a que cada app use una biblioteca distinta o algo hecho a mano
- Nace porque dockview pasó funciones a un paquete de pago
- No es un clon de dockview: núcleo común y presentaciones encima

## Para quién

- Las apps de mykl:
  - React: Spectra-visio, nona, sadhana, titulus
  - Preact: Simulacrum, scaena, compositio
  - HTML sin marco: lumina
- Cualquier desarrollador, use el marco que use: cuanto más inclusivo, más útil para otros
- Ninguna app lo usa por ahora: se construye y se prueba antes. Simulacrum sigue con dockview-core

## Principios

- Licencia GPL-3.0-or-later
- Libre y gratuito entero, sin parte de pago. Nada de lo que dockview cobra queda fuera por ser «avanzado»
- Sin recogida de datos ni telemetría
- Accesible y con idiomas desde el núcleo: todos los textos y anuncios traducibles, uso completo con teclado y con lector de pantalla
- Inclusión:
  - Escritura de derecha a izquierda: zonas, separadores, orden de pestañas y flechas espejados
  - Lectores de pantalla: NVDA, JAWS, Narrador, VoiceOver en macOS e iOS, TalkBack, Orca
  - Navegadores: Chrome, Edge, Firefox, Safari
  - Teclado completo, sin trampas de foco, foco siempre visible, alternativa a todo arrastre
  - Anillo de foco que cumple WCAG 2.4.13 (mykl, 2026-12-12)
  - Alto contraste del sistema, reducir movimiento, zoom y ampliación de texto sin que se rompa la disposición
  - Objetivos táctiles amplios, puntero grueso, control por voz y por conmutador
  - Tooltip en los botones de solo icono según WCAG 1.4.13: sale también con el foco, no tapa el botón, el puntero puede pasar por encima y Escape lo quita (mykl, 2026-12-11)
- Obligaciones que ninguna herramienta revisada cumple:
  - Cambiar el tamaño sin arrastrar, con un solo puntero (WCAG 2.5.7); el teclado no cuenta como alternativa
  - Separador con las teclas y los valores de la APG: valor y nombre del panel principal, `aria-valuetext`, Intro pliega, Inicio y Fin, `aria-controls` al panel principal. Con papel `slider` en lugar de `separator`, para que las flechas lleguen con NVDA (mykl, 2026-12-16; `pruebas.md`, 20)
  - Alto contraste: ningún estado marcado solo con color de fondo o sombra (pestaña activa, zonas de soltar, separador)
  - Botones de solo icono con nombre que se pueda decir
  - Región con nombre en zonas, ventanas flotantes y docks anidados, no en cada panel (docks anidados: mykl, 2026-12-17)
  - En una ventana flotante, las flechas la mueven solo con el foco en su marco o título
  - Arrastre por teclado: la misma orden que el menú de mover, con anuncios
  - Umbrales del arrastre táctil y de la pulsación larga, fijados juntos
  - La vista de móvil y la reorganización mantienen visible el elemento con foco (WCAG 2.4.11 y 1.4.10)
- Toda acción de puntero tiene orden con nombre, por menú y por teclado, y se anuncia
- El punto de extensión se diseña desde el principio, aunque no se construyan todas las presentaciones a la vez

## Núcleo

- Registro de paneles, cada uno montado una sola vez
- Estado
- Disposiciones de fábrica y propias, con versión y migraciones
- Guardar y restaurar
- Órdenes con nombre compartidas por teclado, menú y arrastre
- Ventana aparte
- Accesibilidad e idiomas

## Modelo

- Un solo árbol de contenedores con tipo; cada presentación son restricciones y un renderizador sobre ese árbol
- Grupos con id estable en el modelo (egui_tiles `TileId`)
- «Inicio» y «fin» en lugar de izquierda y derecha en lo guardado: un diseño sirve en las dos direcciones de escritura; los píxeles se traducen en la frontera con el DOM
- Vecinos y orden de lectura calculados desde el modelo, sin medir el DOM (VS Code `getNeighborViews`)
- Por vista: tamaño de serie, mínimo, máximo, prioridad y plegado al llegar al mínimo (VS Code `preferredWidth`, `snap`)
- Reparto del espacio al añadir o quitar una vista: repartir entre todas, quitárselo a una, automático, o entrar oculta con su tamaño guardado (VS Code `Sizing`)
- Sitio de un panel oculto recordado en el modelo (Graphite, GDevelop, egui_tiles, Blockbench)
- Aviso a cada panel de cuándo está visible u oculto y de cambio de ventana: los ocultos siguen montados y el panel decide qué hacer
- Versión del estado de cada tipo de panel, aparte de la versión del diseño
- Hueco en la cabecera de cada pila para las acciones del panel (Spectra-visio `dock-actions-<id>`)
- Cada panel declara en qué contenedores puede vivir (Godot) y si es documento (se cierra) o no (se oculta)
- Reglas entre paneles: qué paneles pueden compartir grupo, ventana o zona (rc-dock `group`, afinidades de KDDockWidgets) y permisos por panel de cerrar, fijar, acoplar y flotar. El menú de mover solo ofrece destinos válidos
- Ventana flotante con su propio árbol (Qt ADS, KDDockWidgets)
- Docks anidados: un panel puede contener otro dock; F6 y los anuncios saben en qué nivel están. F6 recorre en orden de documento los grupos de todos los niveles, sin encerrar el foco en uno (mykl, 2026-12-11)
- El contenido de un panel se crea la primera vez que se muestra y desde ahí sigue montado (rc-dock `loadTab`)
- Si la app falla al crear el contenido, el panel no queda en blanco: muestra qué pasó, con nombre y enfocable, con «reintentar» y «cerrar», y la pestaña lleva la marca de aviso (mykl, 2026-12-11)

## Empaquetado

- Núcleo en TypeScript sin marco y sin DOM; no toca `window` ni `document` al importarse
- Capa DOM sin marco: presentaciones, teclado, accesibilidad y arrastre, hechos una vez para todos
- Contrato con cualquier marco: el dock da un nodo anfitrión por panel y la app monta ahí con su marco. Los paneles nunca son hijos que el marco pinte dentro del dock
- Adaptadores oficiales: React, Preact, Vue, Svelte, Solid y Angular. HTML sin marco usa la API directa
- Solid 1 y Solid 2, cada uno en su paquete (mykl, 2026-12-18; `docs/diseno-adaptadores.md`, Q)
- Elemento personalizado sin sombra como forma más de usarlo desde HTML, con `connectedMoveCallback`: así sobrevive al movimiento con `moveBefore()` y los id de ARIA se resuelven (`docs/pruebas.md`, 12)
- Archivos sueltos para apps sin compilación ni gestor de paquetes (mykl, 2026-12-25): módulo ES sin imports, script clásico con la global `tessellae` y la hoja de estilos, con núcleo, capa DOM y elemento juntos; sirven con `script-src 'self'` y desde `file://`. Commiteados para que jsDelivr los sirva desde una etiqueta (`docs/diseno.md`, 3; `docs/guias/no-build.md`)

## Presentaciones

Reglas sobre qué contenedores y órdenes se permiten, más un renderizador.

- Fija, con paneles plegables
- Zonas con pilas de pestañas
- Árbol libre de divisiones
- Vista de móvil, con pestañas y hojas
- Tablero libre: widgets en una rejilla con imán, sin pestañas (gridstack); mover y cambiar el tamaño también por menú y teclado
- Prioridad de las zonas en la presentación por zonas: cada esquina es de una de sus dos zonas vecinas, a elección de la app (Qt `QMainWindow::setCorner`); panel inferior a todo lo ancho y laterales a toda la altura son dos combinaciones (mykl, 2026-12-11; antes «o clásico, AvalonDock»)
- Cualquier presentación puede permitir ventanas flotantes y paneles en el borde

## Contenedores

Nodos del árbol.

- Pestañas
- División
- Rejilla: columnas y filas comunes a todos sus grupos, que cambian de tamaño juntas; columnas fijas o automáticas según el espacio (mykl, 2026-12-16; `diseno-presentaciones.md`, 9, B)
- Paneles apilados que se pliegan, con el patrón de acordeón de la APG (mykl, 2026-12-12)
- Ventana flotante
- Panel en el borde
- Hoja de móvil
- Zona de documentos: central, no desaparece; recibe los paneles declarados documento (Qt ADS, Infragistics, AvalonDock)

## Funciones

### Pestañas

- Desbordamiento en tres formas, elegibles por la app y por el usuario:
  - Por defecto: botón «Más» fuera de la lista de pestañas, que abre un buscador (`listbox`) con las recientes primero
  - Varias filas: la cabecera crece; las flechas siguen el orden de lectura; la cabecera no tapa el foco
  - Desplazamiento horizontal
- Pestañas fijadas, siempre delante:
  - En la misma fila, dentro de la misma lista de pestañas
  - En fila aparte, como lista propia con nombre («Fijadas»)
- Menú de pestaña con Mayús F10, tecla de menú, clic derecho y pulsación larga
- Mover paneles desde un menú, sin arrastrar
- Grupos de pestañas con nombre y color; el color solo como ayuda, también en alto contraste; plegar desde un botón con `aria-expanded`; desagrupar desde el menú de ese botón (decidido por mykl el 2026-12-11)
- Renombrar una pestaña con F2 y desde el menú, si el panel lo permite
- Al reordenar, una raya marca dónde caerá la pestaña (mykl, 2026-12-11)
- Nombres largos recortados con puntos suspensivos según la dirección del texto; el nombre entero sigue en el nombre accesible y en el tooltip (mykl, 2026-12-11)
- Decoraciones (icono, modificado, aviso) también en el nombre o la descripción accesible
- Cerrar con el botón central del ratón
- Cabecera arriba, abajo, al inicio o al fin, por grupo; sin cabecera o con pestaña única. Sin cabecera, el menú del grupo sigue alcanzable con teclado y con un botón

### Separadores

- Flechas; Intro pliega; Inicio y Fin; doble clic al tamaño de serie
- Menú del separador, con clic derecho, pulsación larga o un botón al enfocarlo: más, menos, tamaño de serie, repartir igual, plegar
- Cambio de tamaño en vivo o al soltar, para contenido pesado (Qt ADS `OpaqueSplitterResize`). Al soltar, una raya discontinua sigue al puntero y Escape lo deja como estaba (mykl, 2026-12-11)

### Arrastre

- Brújula al arrastrar: solo los destinos posibles
- Guías de alineación e imán al arrastrar ventanas flotantes
- Equivalente sin puntero: el menú de mover, con los mismos destinos
- Escape cancela el arrastre
- Una copia de lo que se arrastra sigue al puntero: la pestaña, o el grupo con su nombre y sus pestañas; marcada con borde, no solo con sombra (mykl, 2026-12-11)
- Mover un grupo entero con todas sus pestañas, también por menú y teclado
- Traer algo de fuera (un archivo, un elemento de la app) para crear un panel; equivalente sin arrastre: la orden «abrir aquí». Con dedo o lápiz no llega desde fuera de la página

### Grupos

- Maximizar un grupo y modo enfoque (VS Code, Graphite)
- Bloquear un grupo: no se abre nada nuevo en él
- Atenuar los grupos sin foco, como opción del usuario (VS Code `accessibility.dimUnfocused`)
- Estado vacío: sin paneles o con un grupo vacío se ve contenido con nombre y enfocable, con la orden de abrir paneles; la app puede poner el suyo

### Paneles en el borde

- Grupos acoplados al borde y grupos que se esconden en él
- En la tira del borde, cada grupo es un botón con `aria-expanded`; el panel asomado es un `<dialog popover="manual">` con su propio `CloseWatcher`: con `popover="auto"`, los menús del dock abiertos desde el panel lo cerraban (mykl, 2026-12-14; `docs/pruebas.md`, 19)
- Asoman con clic o al recibir el foco
- Asomar al pasar el ratón por encima: opción del usuario, con retardo configurable; la app decide si viene activada de serie. Cumple WCAG 1.4.13: Escape lo descarta, el puntero puede pasar al panel, y sigue abierto hasta que el usuario se va o lo descarta. Nunca es la única forma

### Hoja de móvil

- `<dialog popover="manual">` con su propio `CloseWatcher` y botón de cerrar visible (mykl, 2026-12-14; `docs/pruebas.md`, 19); el botón atrás de Android y Escape la cierran
- Sus alturas también como órdenes con nombre

### Cerrar y ocultar

- Por defecto, cerrar oculta el panel y recuerda su sitio; vuelve desde un menú de paneles
- Solo se cierran de verdad los paneles que la app declara documentos, avisando a la app
- Paneles ocultos sin pintar (`content-visibility: hidden`), sin desmontarlos

### Disposiciones

- De fábrica (las da la app, descritas por proporciones) y propias
- Las propias se renombran y se borran; borrar pide confirmación, porque no se deshace (mykl, 2026-12-11)
- Bloquear la disposición
- Restablecer
- Una disposición activa por anchura de pantalla. Con el zoom alto, el ancho CSS baja y lleva a la vista de móvil. Anchuras de serie, las clases de Material 3 medidas en el contenedor del dock (por debajo de 600 px CSS, vista de móvil; 840 entre media y ancha); la app las cambia (mykl, 2026-12-11)
- Historial: deshacer y rehacer propios de la disposición, separados del deshacer de la app; anuncia qué se deshizo. Un arrastre es un solo paso. Sin aviso propio en pantalla: la app lo recibe y lo muestra si quiere (mykl, 2026-12-11)
- Paneles registrados por otras apps o complementos
- Los diseños guardados conservan los paneles desconocidos hasta que se registran

### Guardado

- Por un adaptador: la app elige dónde
- Por defecto IndexedDB, pidiendo `navigator.storage.persist()`; tessellae dice a la app si se concedió, y avisar al usuario es cosa de la app (mykl, 2026-12-11)
- Exportar e importar la disposición como archivo. Safari borra lo guardado por scripts tras 7 días sin uso, salvo en apps instaladas
- El archivo lleva la disposición activa; importarla la añade como propia, sin tocar las demás (mykl, 2026-12-18)
- Guardar o restaurar solo algunos paneles (KDDockWidgets)

### Ventana aparte

- Base: `window.open`
- Donde exista: colocarla en otra pantalla (Window Management API, Chrome y Edge) y dejarla siempre encima (Document Picture-in-Picture; Chrome, Edge y Firefox)
- Paneles con iframe o vídeo que no se recargan al moverlos dentro de la misma ventana
  - En una ventana aparte se recargan siempre: cambian de documento. El panel recibe el aviso para recuperar su estado
  - Un `<video>` sigue reproduciéndose al pasar a otro documento y al volver, sin pausa ni eventos (`docs/pruebas.md`, 6)
- Al recargar la app, los paneles de ventanas aparte vuelven a la principal y se ofrece «Reabrir N ventanas»: cada clic abre una, porque el navegador exige un gesto por ventana
- Al cerrarla el usuario, desde el sistema o con «Back to main window», flota en la página o vuelve a su sitio, según una preferencia cuyo valor de serie elige la app; de serie, flota. Con la disposición bloqueada, flota (mykl, 2026-12-25, a raíz de titulus; `diseno-presentaciones.md`, 11)
  - Con «vuelve a su sitio», también vuelven a su sitio las ventanas que no pueden seguir abiertas: al recargar, al volver a una disposición o tras un deshacer que no puede abrirlas. Se sigue ofreciendo «Reabrir N ventanas», que las abre como estaban; si alguno de sus paneles se cierra o sale del dock al que volvió (a una flotante, otra ventana o un borde), deja de ofrecerse; movido dentro de ese dock, también a un dock anidado en él, se sigue ofreciendo (mykl, 2026-12-25, a raíz de titulus; `diseno-presentaciones.md`, 12)

### Teclado

- Siempre activas: F6 y Mayús F6 entre grupos, Mayús F10 y tecla de menú, flechas en pestañas y separadores
- Juego completo de serie y activo (mover, acoplar, fijar, deshacer disposición, ir a pestaña…). La app puede cambiar o quitar cualquiera
- Editor de atajos accesible para el usuario, con lista de ayuda
- Sin atajos de una sola letra (WCAG 2.1.4) ni combinaciones que se reservan el navegador o los lectores; aviso si dos chocan
- `aria-keyshortcuts` en pestañas y botones con atajo (FlexLayout)
- Deshacer la disposición con su propia combinación, distinta del deshacer de la app (mykl, 2026-12-12)
- El mapa de atajos admite acordes de dos pasos; ninguno de serie (mykl, 2026-12-12)
- Atajos mostrados con la distribución de teclado del usuario y con los nombres de tecla traducidos (mykl, 2026-12-12)

### Preferencias del usuario

- Una ventana de preferencias que reúne las opciones del usuario, abierta desde el menú de la disposición junto al editor de atajos; la app puede ocultar las que no use (mykl, 2026-12-11)

### Anuncios e idiomas

- Anuncios con `ariaNotify()`; región viva donde no se oye
- Dock en inglés, con catálogo de textos que completa la app. Trae también un catálogo español completo, en `@tessellae/dom/messages/es` y en los archivos sueltos (mykl, 2026-12-25, catálogo de titulus; `diseno-presentaciones.md`, 11)
- Textos traducidos más largos que el inglés: menús y botones con ancho mínimo y máximo; lo que no cabe salta de línea, no se corta (mykl, 2026-12-11)
- Idioma tomado del `lang` del documento, con inglés de respaldo (Infragistics)
- Plurales con `Intl.PluralRules`; números con `Intl.NumberFormat`, también en el valor del separador
- Nombres que vienen de la app aislados con `dir="auto"` en lo visible. Decidido por mykl el 2026-12-11 tras `docs/pruebas.md`, 13:
  - El nombre del panel va como contenido visible de la pestaña, en `<span dir="auto" lang="…">`, no en `aria-label`: así el lector cambia de idioma y el nombre accesible coincide con lo que se ve. La app da el idioma de cada nombre
  - Los anuncios no pueden llevar idioma con ninguna vía probada (`ariaNotify`, región viva): se acepta, y se anuncia sin FSI ni PDI, que no cambian lo que se oye

### Temas

- Variables CSS; claro, oscuro y el del sistema; alto contraste del sistema. El tema lo elige la app y tessellae lo sigue, sin preferencia propia (mykl, 2026-12-11)
- Iconos cambiables

### Impresión

- Hoja de estilo de impresión: los paneles visibles uno tras otro, sin cabeceras ni separadores; la app elige cuáles. El contenido de cada panel lo imprime la app

### Para la app

- Interceptar y cancelar órdenes antes de aplicarlas (FlexLayout `onAction`, dockview `onWillDrop`): la app puede preguntar antes de cerrar un documento modificado
- Atributo estable en cada elemento para pruebas automáticas (FlexLayout `data-layout-path`)

## App de ensayo

- Dentro del propio proyecto, con paneles de cada tipo difícil: iframe, vídeo, texto en edición, panel de terceros
- Paneles montados con cada marco que tiene adaptador oficial
- Para las pruebas con lectores, teclado, móvil y derecha a izquierda
- Muestra todas las presentaciones y contenedores sin depender de ninguna app real

## Reparto de responsabilidades

- tessellae coloca, mueve, oculta, guarda y restaura paneles
- La app es dueña del contenido de cada panel y de su estado

## No va

- Shadow DOM en las presentaciones: rompe las referencias ARIA entre árboles
- Atajos de una sola letra
- Volver a crear el contenido de un panel al moverlo (openDAW, Graphite)
