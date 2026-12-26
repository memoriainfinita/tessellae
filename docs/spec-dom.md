---
created: 2026-12-11
last_updated: 2026-12-18
---

# tessellae — spec de la capa DOM

Paso 3 del TODO de `state.md`, a partir de `docs/prd.md`, `docs/spec.md`, `docs/pruebas.md`, `docs/investigacion.md` y el lienzo. «mykl» sin fecha: decidido con mykl el 2026-12-11; «mykl, 2026-12-12»: decidido ese día.

## 1. Forma y montaje

- Capa DOM sin marco: presentaciones, teclado, accesibilidad y arrastre, hechos una vez para todos (`prd.md`, Empaquetado)
- Sin Shadow DOM (`state.md`, Preferences [empaquetado])
- El dock da un nodo anfitrión por instancia y la app monta ahí con su marco; los paneles nunca son hijos que el marco pinte dentro del dock (`prd.md`, Empaquetado)
- En un tipo con `hostsDock` y `create`, el nodo `host` no llena el panel: tiene su alto natural y el resto es del dock de dentro (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, F)
- El contenido se crea la primera vez que se muestra y desde ahí sigue montado (`prd.md`, Modelo)
- Mover un anfitrión con `moveBefore()` conserva estado, foco y cursor en los seis marcos (`pruebas.md`, 5)
- Sin `moveBefore()` (Safari): `appendChild` y el dock devuelve el foco; los iframes se recargan en cada movimiento (mykl; `pruebas.md`, 5)
- Reasignar `<slot>` no recarga (`pruebas.md`, 3), pero pide una raíz de sombra en el anfitrión del dock: mejora posible si Safari real lo confirma, con el ARIA fuera de la sombra (mykl)
- A otra ventana: `moveBefore()` lanza `HierarchyRequestError`; se adopta el nodo. Los iframes se recargan al ir y al volver; aviso al panel antes y después (`pruebas.md`, 6; `spec.md`, 2)

## 2. Renderizador

- Un elemento fijo por nodo del árbol, identificado por su id (mykl)
- Al cambiar el estado, se compara por id y se mueve con `moveBefore()`; sin DOM virtual (mykl)
- Una raíz del árbol, un renderizador según su presentación (`spec.md`, 1)
- Disposición con propiedades lógicas, `flex`, `grid` y anclaje: se espeja sola en derecha a izquierda (`pruebas.md`, 10)
- Paneles ocultos con `content-visibility: hidden`, sin desmontarlos (`prd.md`, Cerrar y ocultar)
- Vídeo arrancado con `play()`, no con el atributo `autoplay`: Firefox pausa en silencio el de `autoplay` al ocultarlo (`pruebas.md`, 4)
- Atributo estable en cada elemento para pruebas automáticas (`prd.md`, Para la app)

## 3. Contenedores

### Pestañas

- Patrón de pestañas de la APG: `tablist`, `tab`, `tabpanel`; `aria-controls` en la pestaña, `aria-labelledby` en el panel; `aria-selected`; lista con nombre; `tabindex="0"` en el panel sin nada enfocable (`investigacion.md`, Patrones accesibles)
- Activación manual: las flechas mueven el foco; Intro o Espacio activan. Con activación automática, recorrer la lista crearía el contenido de cada panel (mykl)
- Mayús F10 y tecla de menú abren el menú de la pestaña (`prd.md`, Pestañas). El menú se abre desde su `keydown`: con `preventDefault()`, Chrome y Edge no lanzan `contextmenu` y Firefox sí (`pruebas.md`, 14). Se escucha también `contextmenu`, sin abrir el menú dos veces (mykl, 2026-12-12). `[PENDIENTE: que VoiceOver lo lance con VO+Mayús+M, en un Mac sin tecla de menú; Mac aparcado]`
- Nombre del panel como contenido visible: `<span dir="auto" lang="…">`, no `aria-label` (`state.md`, Preferences [idiomas])
- Nombres largos recortados con puntos suspensivos según la dirección del texto; el nombre entero, en el nombre accesible y en el tooltip (`prd.md`, Pestañas)
- Decoraciones (icono, modificado, aviso) también en el nombre o la descripción accesible (`prd.md`, Pestañas)
- Renombrar con F2: campo de texto sobre la pestaña, fuera del `tablist` (`prd.md`, Pestañas; lienzo, «Pestañas: edición y arrastre»)
- Desbordamiento, en tres formas (`prd.md`, Pestañas):
  - Botón «More» fuera del `tablist`, que abre un buscador `listbox` con las recientes primero
  - Varias filas: las flechas siguen el orden de lectura y la cabecera no tapa el foco
  - Desplazamiento horizontal
- Fijadas, siempre delante, en dos formas que elige la preferencia `pinnedTabs`; la app decide la de serie (`prd.md`, Pestañas; mykl, 2026-12-12):
  - En fila aparte (de serie en la librería): dos listas, la de fijadas con nombre; F6 pasa de una a otra (mykl)
  - En la misma fila: una sola lista, las fijadas primero, cada una con «fijada» en su descripción y una marca que no es solo de color
- Pestaña única, por grupo: la cabecera muestra solo la activa; «More» siempre visible si hay más y lleva a las demás (`prd.md`, Pestañas; mykl, 2026-12-12)
- Reordenar sin arrastrar: «Mover…», «En este grupo», «Delante de X» o «Al final»; las fijadas no salen de su tramo (`prd.md`, Principios; mykl, 2026-12-12)
- Cabecera en un lateral: `aria-orientation="vertical"`; flechas arriba y abajo (mykl, 2026-12-12)
- Sin cabecera, el menú del grupo sigue alcanzable con teclado y con un botón (`prd.md`, Pestañas)
- Cerrar con el botón central del ratón (`prd.md`, Pestañas)
- Zona que activa y zona que cierra sin solaparse; objetivos de al menos 24×24 px CSS (`pruebas.md`, 8; WCAG 2.5.8)
- Hueco en la cabecera de cada pila para las acciones del panel (`prd.md`, Modelo)

### Separador

- Teclas y valores del separador de la APG: valor y nombre del panel principal, `aria-valuetext`, Intro pliega, Inicio y Fin, `aria-controls` al panel principal, sea grupo o división (`prd.md`, Principios)
- Papel `slider`, no `separator` (mykl, 2026-12-16):
  - Vale para los separadores de división, los de los bordes y los de la rejilla; los de los menús siguen siendo `separator`
  - Con `separator`, NVDA se queda en modo exploración y las flechas no llegan; `slider` activa solo el modo foco (`pruebas.md`, 20)
  - `aria-orientation` es el eje en que se mueve, al revés que con `separator`: `horizontal` entre columnas, `vertical` entre filas
  - Entre filas, flecha abajo sube el valor: sigue lo que se ve, aunque en un `slider` vertical lo habitual es lo contrario
  - `[PENDIENTE: oírlo en el dock con NVDA, en Chrome, y con otros lectores]`
- Número del valor con `Intl.NumberFormat` (`prd.md`, Anuncios e idiomas)
- El dock decide qué hace cada flecha; no delega en un `range` nativo, que no coincide entre navegadores en derecha a izquierda (`pruebas.md`, 10)
- Mayús con las flechas: paso grande (mykl, 2026-12-12)
- Zona de agarre: 24 px CSS con puntero grueso, 8 px con puntero fino; raya de 1 px (mykl)
- Doble clic: al tamaño de serie (`prd.md`, Separadores)
- Menú del separador con clic derecho, pulsación larga o un botón al enfocarlo (`prd.md`, Separadores). El botón sigue al separador cuando se mueve, y al pulsarlo toma el foco, que Safari no le da (`views/separator.ts`)
- Lo plegado deja una tira con el nombre de sus paneles, parada de F6; el foco que estaba dentro pasa a ella
- En el menú, «Agrandar X» y «Encoger X», un paso grande cada vez; el menú sigue abierto para repetir: cambiar el tamaño con un solo puntero, sin arrastrar (WCAG 2.5.7; `prd.md`, Principios; mykl, 2026-12-12)
- En vivo o al soltar; al soltar, una raya discontinua sigue al puntero y Escape lo deja como estaba (`prd.md`, Separadores)
- Con el dedo arrastra al instante, sin la espera de las pestañas (mykl, 2026-12-12; `diseno-arrastre.md`, 2)

### Paneles apilados que se pliegan

- Patrón de acordeón de la APG: cada cabecera, un botón con `aria-expanded` dentro de un encabezado (mykl, 2026-12-12; `prd.md`, Contenedores)

### Menús y botones

- Patrón de botón de menú de la APG: Intro, Espacio y flechas abren; Escape cierra y devuelve el foco; Tab sale y cierra; desactivados enfocables (`investigacion.md`, Patrones accesibles)
- Ancho mínimo y máximo; lo que no cabe salta de línea, no se corta (`prd.md`, Anuncios e idiomas)
- Tooltip de los botones de solo icono según WCAG 1.4.13: sale también con el foco, no tapa el botón, el puntero puede pasar por encima y Escape lo quita (`prd.md`, Principios)
- Mover con teclado: «Move…» abre un menú con los destinos válidos, en submenús como «Open in» del lienzo. Al recorrer un destino se pinta la vista previa de soltar; Intro mueve y Escape cancela (mykl, 2026-12-12; `prd.md`, Principios)

### Ventana flotante

- `region` con nombre, no `dialog`: con `dialog`, NVDA lee todo el contenido al entrar (mykl; `pruebas.md`, 7)
- El marco es un botón asa al inicio de la barra de título (mykl, 2026-12-14; `diseno-presentaciones.md`, 5, 3)
- Con el foco en su marco o título: las flechas la mueven (`prd.md`, Principios); Mayús con las flechas cambia su tamaño. Ctrl con las flechas no: en Mac es de Mission Control (mykl, 2026-12-12; `investigacion.md`, Atajos de teclado)
- Su posición inicial no tapa lo que tiene el foco; donde la ponga el usuario no cuenta (mykl, 2026-12-12; Understanding WCAG 2.4.11)

### Panel en el borde y hoja de móvil

- En la tira, cada grupo es un botón con `aria-expanded` (`prd.md`, Paneles en el borde)
- Al recibir el foco, el panel asoma y el foco se queda en el botón; Tab o Intro entran en el panel (mykl, 2026-12-12; `prd.md`, Paneles en el borde)
- Asomar al pasar el ratón, como opción del usuario con retardo (`prd.md`, Paneles en el borde)
- `<dialog popover="manual">` con su propio `CloseWatcher` y botón de cerrar visible; el clic fuera lo mira el dock, sin contar lo que salió del panel (menús, globos) (`prd.md`, Paneles en el borde; Hoja de móvil; `pruebas.md`, 19; `diseno-presentaciones.md`, 7, E)
- Escape y el botón atrás de Android llegan por CloseWatcher; atrás no llega como tecla (`pruebas.md`, 11)
- Escape por teclado también desde el documento, mientras hay un asomado o una hoja abiertos: un `CloseWatcher` creado sin gesto del usuario no recibió Escape en Chromium ni en WebKit (`test/sheets.test.ts`, 2026-12-14; `diseno-presentaciones.md`, 7, decisiones al construir)
- Un `<dialog>` mostrado como popover se enfoca a sí mismo; el dock lo muestra con `inert` puesto y deja el foco donde estaba (`views/edge.ts`, `showWithoutFocus`; `diseno-presentaciones.md`, 7, decisiones al construir)
- Solo un `<dialog>` o un `CloseWatcher` pueden impedir el cierre, y solo si se abrieron con un gesto del usuario (`pruebas.md`, 11)

### Tablero

- Rejilla CSS de N columnas, filas de `rowHeight` que crecen con el texto (WCAG 1.4.4), guías de columna decorativas; los widgets en el DOM en orden de lectura, movidos con `moveBefore()` (`diseno-presentaciones.md`, 8, 7 y hueco 7)
- Cada widget, `role="group"` con el nombre de su panel; cabecera con asa, nombre, acciones de la app y botón de menú, sin tira de pestañas (`diseno-presentaciones.md`, 8, 7)
- Asa «Move X», botón con `aria-pressed` y la posición en `aria-description`: pulsada, las flechas mueven una celda y Mayús con flechas cambian el tamaño por el fin, espejadas en derecha a izquierda; cada paso se anuncia con posición, tamaño y quién bajó; Escape deshace la tanda; perder el foco o deshacer sueltan el asa (`diseno-presentaciones.md`, 8, 8 y huecos 1 y 19)
- Menú del widget: un paso por entrada, apagado con su motivo en el borde, en el límite del tipo o con la disposición bloqueada (tamaño incluido; mykl, 2026-12-15); «Open panel on the board…» y «Remove from board» (`diseno-presentaciones.md`, 8, 9 y huecos 13 y 18)
- Puntero: asa y cabecera arrastran con hueco de destino y copia, y fuera del tablero toman los destinos de siempre; esquina de tamaño solo para el puntero (`aria-hidden`), en vivo o al soltar según la preferencia (`diseno-presentaciones.md`, 8, 10 y huecos 2 y 9)
- Estrecho, con columnas por debajo de 40 px CSS: los widgets uno debajo de otro, sin tocar el modelo (WCAG 1.4.10; `diseno-presentaciones.md`, 8, 11)
- Al quitar un widget, el foco va al asa del siguiente en orden de lectura, o del anterior (`diseno-presentaciones.md`, 8, hueco 16)
- Widgets del alto de su contenido, dos columnas y anchos de apilado elegidos por la app (`diseno-presentaciones.md`, 13)

### Rejilla

Aprobada por mykl el 2026-12-16 (`diseno-presentaciones.md`, 9). «Grid» en la interfaz.

- CSS grid con una pista de 1 px por separador; los grupos en el DOM en orden de lectura, con cada separador tras el grupo al que sigue
- Al cambiar columnas, insertar o intercambiar se mueve lo mínimo en el DOM: en WebKit, que no tiene `moveBefore()`, solo recargan los iframes de los grupos que cambian de orden (huecos 1 y 30)
- Un separador por corte, `slider`, que dice el número y los paneles: «Resize column 1, Meters and 1 more, and column 2, Scope and 1 more»; valor «Column 1 40%»
- El cruce mueve los dos ejes en un solo paso del historial; solo puntero, `aria-hidden`; su alternativa son los dos separadores (decisión C)
- Menú del separador: más grande, más pequeña, tamaño de serie, repartir igual esa dirección y plegar
- Columna o fila plegada: una sola tira, parada de F6; la tira queda por encima de los separadores que la cruzan
- Filas que no caben con su mínimo: la rejilla se desplaza entera; F6 y las órdenes traen el grupo a la vista. A lo ancho no se desplaza nunca (WCAG 1.4.10)
- Menú de grupo, «Grid ▸»: columnas, tamaños iguales, los cuatro movimientos con el menú abierto para repetir, y «Change grid to splits». Fuera de una rejilla, «Arrange as grid», también en el menú del separador de una división
- «Move…», «In the grid»: antes de cada grupo y al final, con vista previa de media celda
- Brújula sobre una celda: dentro, antes y después; con una sola columna, encima y debajo
- En la fija: se redimensiona y se pliega, sin «Grid ▸»
- Si desaparece el separador o la tira con el foco, pasa al separador anterior de ese eje o, si no hay, al primer grupo; nunca a `body` (huecos 1 y 51)
- Se imprime en bloques, sin lo plegado

### Dock anidado

Decidido en `diseno-presentaciones.md`, 10 (mykl, 2026-12-17).

- Dentro del panel de su anfitrión, después del contenido de la app y nunca dentro de él. Sin `create`, ocupa el panel entero
- `role="region"` con nombre, «Editor layout». Rótulo «Inside Editor» con `aria-hidden`
- Variables: `--tsl-nested-border`, `--tsl-nested-label`, `--tsl-nested-gap` y `--tsl-nested-min`. Con `none` en las dos primeras se quitan marco y rótulo
- F6 entra en sus grupos tras el del anfitrión y sigue con el siguiente de fuera. Solo si cambia de dock se dice «inside Editor», «inside Track 1, level 2» o «in the main dock»
- «Go to outer dock», en el menú de un grupo de dentro: foco en la pestaña o el título del anfitrión
- «Move…» nombra los sitios de dentro: «Tracks, inside Editor»; «Inside Editor, next to everything»
- Arrastre: el grupo más interior bajo el puntero; sobre la cabecera, el rótulo o el contenido del anfitrión, el grupo que lo contiene
- El grupo del anfitrión lleva `data-tsl-within` cuando el activo está dentro, y no se atenúa
- Modo enfoque desde dentro: sin cabeceras, rótulos ni contenido de los anfitriones de camino; sus grupos, sin `inert`
- Si no cabe, se desplaza el dock anidado, no la página
- Al esconderse el anfitrión con el foco dentro, el foco va a la pestaña activa de su grupo
- En la vista de móvil, un solo grupo con sus pestañas arriba, fuera de la barra de abajo
- Se imprime el contenido del anfitrión y después cada panel de dentro, sin marco ni rótulo

### Grupos

- Maximizar y modo enfoque: los demás grupos con `inert`; F6 recorre solo lo visible (mykl, 2026-12-12)
- Atenuar los grupos sin foco, como opción del usuario (`prd.md`, Grupos)
- Estado vacío: contenido con nombre y enfocable, con la orden de abrir paneles; la app puede poner el suyo (`prd.md`, Grupos)
- Panel cuyo contenido no se pudo crear: dice qué pasó, con nombre y enfocable, con «reintentar» y «cerrar»; la pestaña lleva la marca de aviso (`prd.md`, Modelo)
- Disposición bloqueada: las órdenes que la cambian siguen enfocables con `aria-disabled`; el arrastre no empieza; al intentarlo se anuncia que está bloqueada (mykl, 2026-12-12)

## 4. Foco

- Se devuelve tras un fotograma pintado (dos `requestAnimationFrame`); con un popover, interceptando su Escape (`pruebas.md`, 7)
- Siempre a algo con nombre, nunca a `body` (`pruebas.md`, 11)
- Adónde vuelve al cerrar (mykl):
  - Menú: a quien lo abrió
  - Panel asomado u hoja: a su botón o su pestaña
  - Ventana flotante: al grupo que tenía el foco antes; si no queda, al primero
  - Ventana aparte traída de vuelta: a la pestaña de su panel
  - Ventana aparte cerrada con «Close window»: al grupo de la principal que tenía el foco antes (`diseno-presentaciones.md`, 6, 10)
  - Al abrir una ventana aparte o mover a otra ventana: al documento de destino, con el anuncio allí; si a los 200 ms ese documento no tiene el foco, se anuncia también en el de origen (`diseno-presentaciones.md`, 6, 8 y hueco 16)
  - Ventanas de la capa (guardar como, preferencias): al botón que las abrió
- Anillo de foco propio que cumple WCAG 2.4.13, con variables `--tsl-focus-*` (mykl, 2026-12-12; `prd.md`, Principios)
- La vista de móvil y la reorganización mantienen visible el elemento con foco (`prd.md`, Principios; WCAG 2.4.11 y 1.4.10)

## 5. Anuncios e idiomas

- `ariaNotify()`; región viva donde no se oye (`prd.md`, Anuncios e idiomas)
- El núcleo da la clave del mensaje; la capa DOM la traduce y la anuncia (`spec.md`, 4)
- Anuncios sin idioma y sin FSI ni PDI (`state.md`, Preferences [idiomas])
- Varios seguidos se juntan en uno: puede leerse solo el último (`investigacion.md`, Patrones accesibles)
- Números y plurales de los textos con `Intl.NumberFormat` e `Intl.PluralRules`, también en el catálogo inglés (`prd.md`, Anuncios e idiomas)

## 6. Arrastre y toque

- Destinos solo los que devuelve `destinos()` del núcleo (`spec.md`, 4)
- Copia que sigue al puntero, marca de inserción, raya del separador al soltar, guías e imán (`prd.md`, Pestañas; Arrastre; Separadores)
- Ctrl (Cmd en Mac) durante el arrastre suelta el imán de las flotantes (`spec.md`, 1)
- Traer algo de fuera crea un panel; sin arrastre, la orden «abrir aquí». Con dedo o lápiz no llega desde fuera de la página (`prd.md`, Arrastre)
- Ratón y lápiz: el arrastre empieza al moverse 4 px CSS (mykl, 2026-12-12)
- Un grupo entero, desde la parte vacía de su cabecera; sin cabecera, desde su botón de menú (mykl, 2026-12-12)
  - Excepción: en una flotante con un solo grupo, la parte vacía de su cabecera mueve la ventana; el grupo sale con «Dock», con «Dock to» o arrastrando sus pestañas (mykl, 2026-12-14; `diseno-presentaciones.md`, 5, B)
- Brújula sobre el grupo bajo el puntero (dentro y sus cuatro lados) y en los bordes de la raíz, con solo los destinos posibles; sobre una tira de pestañas, insertar en esa posición con una raya (mykl, 2026-12-12; `diseno-arrastre.md`, 2)
- Cerca del borde de arriba o de abajo de un tablero o de una rejilla que se desplaza, se desplaza sola, más deprisa cuanto más cerca (`drag/autoscroll.ts`; `diseno-presentaciones.md`, 9, hueco 31)
- Durante el arrastre, los paneles sin eventos de puntero, para que un iframe no se quede el arrastre (`diseno-arrastre.md`, 1)
- Umbrales táctiles, fijados juntos (mykl, 2026-12-12; `pruebas.md`, 8 y 15):
  - Menú por pulsación larga: el evento `contextmenu` del navegador, sin temporizador propio. En Chrome y Firefox de Android llega a unos 500 ms
  - Arrastre: empieza al moverse tras 350 ms quieto. Movimiento mínimo, 8 px CSS, como el de Android (8 dp; sin medir)
  - Mover antes de los 350 ms no arrastra; si la tira de pestañas desborda en modo desplazamiento, la desplaza el dock
  - Mover con el menú ya abierto lo cierra y empieza el arrastre: el puntero sigue vivo tras el `contextmenu`
  - Pestañas, separadores y asas con `touch-action: none` y `user-select: none`: sin ellos, el navegador cancela el puntero y selecciona texto
- `[PENDIENTE: si el contextmenu sigue el ajuste de accesibilidad «retardo de mantener pulsado» (pide cambiar ese ajuste); mantener y luego mover en Firefox de Android, con el dedo]`

## 7. Derecha a izquierda

- El dock hace las flechas del separador y de las pestañas, el desplazamiento de la tira (`scrollIntoView`: `scrollLeft` es negativo) y el sentido del arrastre (`clientX` no se espeja) (`pruebas.md`, 10)
- Iconos de reproductor y de objetos físicos sin espejar; flechas de mover y desplegar espejadas (`investigacion.md`, Funciones de dockview-enterprise)

## 8. Estilo

- CSS en `@layer tessellae` con variables `--tsl-*` que la app sobrescribe (mykl)
- El tema lo elige la app; tessellae sigue sus variables y su `color-scheme`, sin preferencia propia (`spec.md`, 1). De serie, neutro: fuente del sistema, grises y un acento azul (`state.md`, Preferences [tema])
- Iconos cambiables (`prd.md`, Temas): los de los paneles por nombre, y los del propio dock (cerrar, menú del grupo, menú del separador) con `dockIcons`; decorativos, el nombre lo pone el dock (mykl, 2026-12-12)
- Con `forced-colors` desaparecen sombras y fondos: la barra de la pestaña activa, la raya de color de los grupos, la marca del panel asomado, el separador y los botones pulsados van con bordes o contornos (`state.md`; `investigacion.md`, Huecos técnicos)
- Con `prefers-reduced-motion`, todo cambio es instantáneo: asomar, la hoja, la vista previa de soltar y la vuelta de lo arrastrado (mykl)
- Zoom y texto ampliado sin que se rompa la disposición (`prd.md`, Principios)
- Impresión: los paneles visibles uno tras otro, sin cabeceras ni separadores; la app elige cuáles e imprime su contenido (`prd.md`, Impresión)

## 9. Carga y ventanas

- Primera carga: el contenedor vacío con `aria-busy` hasta leer lo guardado; después, un solo pintado (mykl)
- Flotantes fuera de la pantalla: al cargar y al encoger la ventana, se recolocan con la barra de título entera dentro del dock; si no caben, se achican (mykl)
- Mientras la app decide si cierra un documento modificado: nada visible cambia, la pestaña se queda y otro «cerrar» se ignora hasta la respuesta (mykl; `spec.md`, 4)
- Al recargar, barra «Reopen N windows»: cada clic abre una ventana (`prd.md`, Ventana aparte)
- Ventanas aparte: teclas y menús se escuchan en cada ventana; los elementos se comparan por `tagName`, porque `instanceof` falla con los de otra ventana (`investigacion.md`, Simulacrum)
- Fotogramas, temporizadores y `ResizeObserver` salen de la ventana del elemento, nunca de la principal (`diseno-presentaciones.md`, 6, 5)
- Documento de la ventana: hojas de la principal rehechas como hojas construidas, y tema copiado del contenedor del dock; `syncWindowStyles()` las vuelve a copiar y `windowSetup(win)` deja a la app añadir lo suyo, como sus elementos personalizados (`diseno-presentaciones.md`, 6, 2 y hueco 14)
- `create` de un panel que se crea dentro de una ventana aparte recibe un anfitrión que ya está en el documento de esa ventana; la app monta con `host.ownerDocument` (`diseno-presentaciones.md`, 6, hueco 13)

### Disposiciones, ajustes y avisos

Diseño en `diseno-ajustes.md`, aprobado por mykl el 2026-12-18.

- Botón «Layout» que coloca la app; «Layout · Locked» con candado y borde; `aria-disabled` mientras carga (D, Z)
- Menú: «Factory» y «My layouts» como `menuitemradio`; la de móvil del dock solo en las anchuras `mobile`; nota al pie con más de una anchura; lo que el bloqueo rechaza, desactivado (E, V)
- Ventanas `<dialog>` modales dentro del contenedor del dock, en la ventana desde donde se pidieron; hasta 620 px y nunca más que la pantalla menos 16 px; con una abierta, el dock no atiende sus atajos, tampoco F6 (D, Q, Y)
- «Save as», «My layouts», confirmación, preferencias, lista de ayuda y editor de atajos (C, F, L, M, N, W)
- Aviso arriba del dock: copia sin ver de lo que no se pudo cargar, con «Export saved layout…»; «Changes aren't being saved» en estado `failed`; importación fallida, anunciada (G, T)
- Nota junto al puntero al arrastrar o redimensionar con la disposición bloqueada, 4 s o hasta la siguiente acción (O)
- «Remove N unavailable panels» en «Open panel» con más de uno (P)
- Exportar con `showSaveFilePicker` donde existe; si no, enlace de descarga. Importar con `<input type="file">` (J)

## 10. Adaptadores y elemento personalizado

- Adaptadores para React, Preact, Vue, Svelte, Solid y Angular: montar en el anfitrión y avisos de ciclo de vida (mykl; `prd.md`, Empaquetado)
- `<tessellae-dock>` sin sombra, con `connectedMoveCallback`: conserva estado y foco al moverlo con `moveBefore()` (mykl; `pruebas.md`, 12)
- Diseño aprobado por mykl el 2026-12-18 y construido ese día: `diseno-adaptadores.md`
- Los paneles cuelgan del árbol de la app y ven sus contextos; con `panel(componente)`, raíz propia para un solo tipo (`diseno-adaptadores.md`, A)
- La capa DOM reconoce el dock por `data-tsl="dock"`, no por su clase, y los valores de serie de `--tsl-*` están en `:where(:root)` (`diseno-adaptadores.md`, Ñ y hueco 1)
- `ctx.fail(error)`: panel de fallo también después de montado (`diseno-adaptadores.md`, E)
- `mounted(dock)` y `onMounted(dock, fn)`: del dock a su manejador; montar dos veces a la vez el mismo dock lanza un error (`diseno-adaptadores.md`, J)
- Un repintado pedido en mitad de un traslado espera a que acabe (`render/reconcile.ts`, `view.ts`)

## 11. Atajos de serie

Investigación en `investigacion.md`, Atajos de teclado.

- Juego completo de serie y activo; la app puede cambiar o quitar cualquiera (`prd.md`, Teclado)
- Ámbito (mykl, 2026-12-12):
  - F6 y Mayús F6, en todo el dock
  - El resto, solo con el foco en los controles del dock (pestañas, cabeceras, separadores, tira del borde, marco de las flotantes); nunca dentro del contenido de un panel
- Sin (mykl, 2026-12-12; `investigacion.md`, Atajos de teclado):
  - Las que se reserva el navegador: nueva pestaña o ventana, cerrar, reabrir la cerrada, pestaña siguiente y anterior, salir
  - Ctrl+Alt (es AltGr en Windows), Alt+letra (menús del navegador), Option+letra en Mac (escribe caracteres), Ctrl+flechas en Mac (Mission Control)
  - Insert y Bloq Mayús (modificador de NVDA, JAWS, Narrador y Orca) y Ctrl+Option (VoiceOver)
  - Signos de puntuación, que cambian de sitio entre distribuciones
- Familia: Alt+Mayús+tecla en Windows y Linux; Ctrl+Mayús+tecla en Mac. En Firefox para Windows y Linux, Alt+Mayús es también el de `accesskey`: choca si la app usa `accesskey` (mykl, 2026-12-12)
- De serie (mykl, 2026-12-12). En Windows, las de Windows y Linux llegan a la página y quedan retenidas en Chrome, Edge y Firefox (`pruebas.md`, 14). Sin probar: Mac, Linux, el cambio de idioma con Alt+Mayús y con lector de pantalla:

| Orden | Windows y Linux | Mac |
|---|---|---|
| Mover panel… | Alt+Mayús+M | Ctrl+Mayús+M |
| Fijar y soltar | Alt+Mayús+P | Ctrl+Mayús+P |
| Flotar | Alt+Mayús+F | Ctrl+Mayús+F |
| Acoplar al borde | Alt+Mayús+B | Ctrl+Mayús+B |
| Maximizar grupo | Alt+Mayús+Intro | Ctrl+Mayús+Intro |
| Deshacer disposición | Alt+Mayús+Z | Ctrl+Mayús+Z |
| Rehacer disposición | Alt+Mayús+Y | Ctrl+Mayús+Y |
| Ir a la pestaña 1 a 9 del grupo | Alt+Mayús+1 a 9 | Ctrl+Mayús+1 a 9 |
| Pestaña siguiente y anterior del grupo | Alt+Mayús+AvPág y RePág | Ctrl+Mayús+AvPág y RePág |

- Maximizar grupo con Intro contradice la APG, que pide no usar ningún modificador con Intro por el sistema operativo (`investigacion.md`, Teclado). Se mantiene porque en Windows llega a la página y queda retenida en Chrome, Edge y Firefox (`pruebas.md`, 14); se cambia si falla en Mac o Linux (mykl, 2026-12-14)
- Sin modificador, sobre su control: Supr cierra u oculta la pestaña (`investigacion.md`, Patrones accesibles); F2 renombra (`prd.md`, Pestañas); en el separador, Intro, Inicio, Fin y Mayús con las flechas (sección 3)
- Deshacer la disposición con su propia combinación, no con Ctrl+Z: quien acaba de escribir en un panel y pulsa F6 espera el deshacer de la app (mykl, 2026-12-12)
- Teclas: letras por `key`, sin distinguir mayúsculas, y, si no es una letra latina, por `code`; dígitos por `code`, porque con Mayús cambian de carácter (mykl, 2026-12-12; `pruebas.md`, 14)
- F6, Mayús F6 y Ctrl+F6 se pueden quedar en la página en Chrome, Edge y Firefox en Windows (`pruebas.md`, 14). Ctrl+F6 como segunda combinación de serie, propuesta para los portátiles Mac, donde las F piden Fn (mykl, 2026-12-12); Ctrl+Mayús+F6, su pareja para el grupo anterior (mykl, 2026-12-12; `diseno-nucleo.md`, 5). Ctrl+Mayús+F6 también se queda en la página en los tres en Windows (`pruebas.md`, 14, tanda del 2026-12-14). `[PENDIENTE: F6 y Ctrl+Mayús+F6 en Safari y en Mac]`
- Ctrl+Mayús+RePág y AvPág, reservadas: Chrome mueve la pestaña con ellas. En Mac son las combinaciones de serie de pestaña siguiente y anterior (`Dock+PageDown`), que el editor marcará como reservadas (mykl, 2026-12-12; `diseno-nucleo.md`, 5). `[PENDIENTE: Mac, elegir otra combinación tras probar]`
- Atajos mostrados con la distribución del usuario (`navigator.keyboard.getLayoutMap()`, solo Chromium), con los nombres de tecla traducidos, y ⌘ y ⌥ en Mac (mykl, 2026-12-12; `prd.md`, Teclado)
- Editor de atajos: Escape cancela la captura y Tab sale de ella; ninguna de las dos se puede asignar. El aviso de reservadas usa la lista de arriba (mykl, 2026-12-12)
- `aria-keyshortcuts` en pestañas y botones con atajo (`prd.md`, Teclado)
- Los menús muestran el atajo de cada orden, oculto a la tecnología de apoyo, que ya lo tiene en `aria-keyshortcuts`. Las letras, como letra; cifras y signos, lo que esa tecla escribe en la distribución del usuario (`navigator.keyboard.getLayoutMap()`, solo Chromium; en los demás, el carácter estadounidense). Nombres de teclas y modificadores traducibles; en Mac, sus símbolos (`prd.md`, Teclado; mykl, 2026-12-12)
- `[PENDIENTE: confirmar en Mac y Linux, con un segundo idioma de teclado en Windows y con NVDA]`

## 12. Pendientes

- Safari real: `moveBefore()` y la vía de `<slot>` (`state.md`, Mac aparcado)
- CloseWatcher en Firefox de Android y Safari de iOS (`investigacion.md`)
- TalkBack: abrir la hoja con doble toque y su gesto de atrás (`pruebas.md`, 11)
- Derecha a izquierda con alguien que lea árabe o hebreo (`state.md`, Aparte)
- Pulsación larga y ajuste de accesibilidad; mantener y mover en Firefox de Android (sección 6)
- Atajos con NVDA (confirmándolo antes con mykl), con un segundo idioma de teclado, en Mac y Linux, y VO+Mayús+M (sección 11)
