# tessellae — investigación

Base para el TODO de `state.md` (pruebas aisladas y spec). Código leído el 2026-11-26. «Valoración» marca una lectura del código, no una prueba en navegador.

## Punto de partida

Movido desde `state.md` el 2026-11-27, sin cambios.

dockview (revisado el 2026-11-26):

- `dockview-core` es MIT, sin dependencias, sin código de licencia ni de red (leído en el paquete 8.9.0)
- Desde la 8.0.0 hay un paquete aparte de pago, `dockview-enterprise`, con licencia comercial por desarrollador y año: acoplar y navegar con teclado, varias filas de pestañas, pestañas fijadas, desbordamiento avanzado (buscar, recientes primero), brújula al arrastrar, guías, grupos que se esconden en los bordes, grupos acoplados a los bordes e historial de layout. Fuentes: https://dockview.dev/blog/dockview-enterprise y https://dockview.dev/docs/overview/licence
- El autor dice que lo libre seguirá libre; lo que vaya a cada lado en el futuro es intención, no compromiso

Lo que dockview-core resuelve bien, medido en Simulacrum (`0_draft\simulacrum\docs\spec.md`, Layout del editor):

- Con el renderer `always`, un iframe o un `<video>` no se recarga al cambiar de pestaña, mover entre grupos, arrastrar, flotar ni al restaurar con `fromJSON` y `reuseExistingPanels`. En una ventana aparte se recarga siempre (cambia de documento)

Lo que falló o quedó flojo en Simulacrum:

- Xiaomi con toques por CDP: tocar una pestaña inactiva cerró su panel en una ejecución; el tirador entre grupos recibió los eventos y no cambió de tamaño
- Simulacrum hace el teclado en su capa propia: flechas entre pestañas, F6 y Mayús F6 entre grupos, menú de pestaña con Mayús F10, tecla de menú, clic derecho y pulsación larga, separadores enfocables movidos con flechas (`0_draft\simulacrum\state.md`)
- dockview no guarda el tamaño de serie de cada grupo: el doble clic que devuelve un separador a su tamaño no se puede hacer directamente (`0_draft\simulacrum\docs\captura-2026-11-26.md`)

Otras bibliotecas revisadas el 2026-11-26 (`0_draft\simulacrum\docs\captura-2026-11-26.md`): Golden Layout (sin versiones desde 2022), Lumino (BSD-3, once dependencias, táctil sin documentar), dock-spawn-ts (MIT, proyecto pequeño), FlexLayout, rc-dock y react-mosaic (React).

## Lo hecho a mano en otros proyectos (buscado el 2026-11-26)

**Spectra-visio, "muelles"** (`2_finished\Spectra-visio`, React 19, sin librería). Es el único dock completo. Unas 1500 líneas:

- Modelo sin DOM en `src/engine/layout/layout.ts` (372 líneas): escenario fijo que nunca entra en el diseño; tres zonas (izquierda, derecha, bajo el escenario); cada zona apila pilas y cada pila tiene pestañas. No es un árbol libre de divisiones
- Interfaz en `src/ui/dock/`: `Docks.tsx` (540: zonas, pilas, arrastre, menú ⋯, asas), `panels.tsx` (montaje único), `DockWindows.tsx` (ventana aparte), `Popover.tsx`, `SettingsWindow.tsx`, `DockBody.tsx`; estado en `src/app/layout.ts`
- Arrastre por la pestaña con eventos de puntero propios (umbral 5 px, fantasma, Escape cancela), solo en «Editar el diseño»: a una pila como pestaña, debajo partiendo la zona o a una zona vacía
- Mover sin arrastrar: menú ⋯ de cada pila, también con teclado
- Asas con `role="separator"` y `aria-valuenow`, movidas con flechas (16 px) y devueltas a su tamaño de serie con doble clic. Ancho lateral de 220 a 640 px; reparto entre pilas como proporción (0,1 a 10), mínimo 80 px por pila; el escenario conserva al menos 160 px
- Pestañas con `tablist`, `tab` y `tabpanel`; las ocultas siguen montadas
- Cada panel se monta una vez en un nodo propio y los diseños solo mueven ese nodo (`PanelSlot` con `appendChild`): se conserva lo escrito y lo que suena. Ojo: mover un nodo con un iframe lo recarga; dockview lo evita pintando encima del hueco
- Ventana aparte con `window.open` en el mismo clic, estilos copiados, «Traer aquí» en su sitio, vuelve al cerrarla; atajos, menús y globos funcionan dentro de esa ventana (fallo arreglado el 2026-10-22: `instanceof` falla con elementos de otra ventana, se compara por `tagName`)
- Diseños integrados y propios (hasta 20), uno activo por anchura (portátil 800–1279, escritorio 1280+), bloqueo, restablecer, `LAYOUTS_VERSION` 5 con migraciones encadenadas
- Por debajo de 800 px no hay dock: pestañas fijas abajo e Inspector como hoja
- `docs/arquitectura.md` no menciona grupos flotantes. e2e en `docks.mjs`

**Sueltos:**

- scaena (`2_finished\scaena\src\ui\Editor.tsx`): un separador con `role="separator"` y captura de puntero; disposición fija
- lumina (`2_finished\lumina\index.html`): un separador que da el alto o el ancho de la rejilla de capturas, guardado en `localStorage`
- ATRIUM (`1_in-progress\ATRIUM`): ventanas flotantes con WinBox.js, no hechas a mano

Marcos de interfaz de las apps (leído en sus `package.json` el 2026-11-26): React en Spectra-visio, nona, sadhana y titulus (con Next); Preact en Simulacrum, scaena y compositio; HTML sin marco en lumina.

Simulacrum toma de Spectra-visio el panel montado una vez en su nodo, el menú que mueve paneles también con teclado, los separadores con flechas, las disposiciones con versión y la vista de móvil con barra abajo e Inspector como hoja.

## Spectra-visio

`Spectra-visio`, React 19, sin librería.

### Modelo (`src/engine/layout/layout.ts`, 372 líneas; tests en `layout.test.ts`, 273)

- Paneles (`DOCKS`), zonas (`left`, `right`, `strip`), diseños de fábrica y anchuras fijados en el código para esta app. No es genérico
- Estructura zona → pilas → pestañas. Las pilas no tienen id: se señalan por zona e índice (`DropTarget {zone, stack, mode}`)
- Destinos al soltar: `tab`, `below`, `end`. Sin dividir arriba ni a los lados
- Tamaños: ancho de zona en px (220–640), reparto entre pilas como proporción (0,1–10), alto de la franja (`null` se ajusta al contenido)
- `normalizeLayout` descarta paneles desconocidos o repetidos y pilas vacías
- Migraciones v1→v5 encadenadas a mano; `withDockAfter` inserta un panel nuevo sin cambiar la pestaña visible
- Valoración: modelo puro, sin DOM y probado, aprovechable como enfoque; la forma de zonas fijas no sirve como núcleo general

### Estado (`src/app/layout.ts`)

- Diseños en IndexedDB a cada cambio; un activo por anchura (portátil, escritorio)
- Bloqueado: no se mueve nada, pero cambiar de pestaña sí (`edit(..., evenLocked)`)
- Edición, arrastre y ventanas aparte solo durante la visita (`dockUi`)

### Interfaz (`src/ui/dock/`)

- Montaje único: `createPortal` de cada panel en un nodo propio; `PanelSlot` mueve ese nodo con `appendChild`. Conserva el estado de React; un iframe movido se recarga
- Ventana aparte: `window.open` en el mismo clic, copia de `<style>` y `<link>`, portal de `DockBody` dentro. El nodo del panel cambia de documento y vuelve en `pagehide`
- Arrastre: eventos de puntero propios, umbral 5 px, fantasma, destinos por `elementFromPoint` y `data-drop` en JSON, Escape cancela. Solo en modo edición; superposición de destinos sobre cada pila al arrastrar
- Asas: `role="separator"`, `aria-valuenow`, flechas 16 px, doble clic al tamaño de serie, captura de puntero. Durante el arrastre se escribe en el DOM; el estado se guarda al soltar
- Pestañas: `tablist`/`tab`/`tabpanel`, tabindex móvil, flechas, Inicio, Fin. Las ocultas siguen montadas
- Hueco en la cabecera de cada pila (`dock-actions-<id>`) para que el panel ponga sus acciones
- Menú ⋯: mover a izquierda o derecha (arriba o debajo), a la franja, a ventana aparte, quitar
- Valoración, accesibilidad:
  - El menú ⋯ es `role="menu"` dentro de `role="dialog"`, sin flechas (solo Tab); el botón declara `aria-haspopup="dialog"`
  - Asas sin `aria-valuetext`, sin Inicio/Fin ni Intro para plegar
- Valoración, derecha a izquierda: `ArrowRight` siempre avanza; nombres y márgenes físicos (`left`, `right`, `margin-right`); el signo del asa lateral no depende de la dirección. Sin probar
- Sin `forced-colors` en el CSS de los muelles

## Simulacrum

`simulacrum`, Preact, capa propia sobre dockview-core.

### Capa (`packages/app/src/editor/dock.ts`, 316 líneas; `layouts.ts`, 235)

- Árbol libre: guarda el JSON de dockview (`grid.root`, hojas y ramas), limpiado por `sanitizeDock`
- Migraciones genéricas encadenadas (`MIGRATIONS[v]`), en versión 1
- Renderer `always`; `PanelContent` mete el nodo montado una vez
- Sin grupos flotantes (`disableFloatingGroups`) ni ventana aparte
- Sin cerrar: el panel se oculta y vuelve a su sitio. Si compartía grupo, con esos paneles; si estaba solo, sitio deducido por `getBoundingClientRect` con 6 px de tolerancia
- Teclado propio:
  - F6 / Mayús F6 entre grupos, en orden de lectura calculado con rectángulos
  - Flechas, Inicio y Fin entre pestañas
  - Menú con tecla de menú o Mayús F10
- Separadores de dockview: se les añade `tabindex`, `role="separator"` y `aria-orientation`; las flechas simulan pointerdown, pointermove y pointerup (16 px, ×4 con Mayús)
- Menú de pestaña (`EditorApp.tsx`): junto a otro grupo (nombrado por sus paneles), a la derecha, debajo, ocultar; flechas arriba y abajo
- Anuncios de dockview (`announcements`) con textos traducidos
- Valoración: lo que la capa resuelve (orden de grupos, sitio de un panel oculto, separador por teclado) lo resuelve desde fuera, midiendo el DOM o simulando punteros, porque el árbol de dockview no lo expone. Un núcleo propio lo tendría en el modelo

## Comparación (valoración)

| | Spectra-visio | Simulacrum |
|---|---|---|
| Forma | Zonas fijas | Árbol libre (dockview) |
| Modelo | Propio, puro, probado | JSON de dockview |
| iframes al mover | Se recargan | No se recargan |
| Ventana aparte | Sí | No |
| Flotantes | No | Desactivados |
| Teclado y lectores | Incompletos | Añadidos con trucos frágiles |
| Derecha a izquierda | No | No |
| Ids estables de grupo en el modelo propio | No | No |

## dockview-core: renderer `always`

`dockview-core` 8.9.0, `dist/dockview-core.js` (instalado en Simulacrum): `OverlayRenderContainer`, `ContentContainer`, `PositionCache`.

- Una capa de superposición (`OverlayRenderContainer`) colgada de `_shellManager.element`. Cada panel `always` vive en ella dentro de un `div.dv-render-overlay` con `position: absolute`
- El hueco del grupo (`ContentContainer`, `.dv-content-container`) queda vacío y solo sirve de referencia. Mover un panel de grupo cambia la referencia (`attach({panel, referenceContainer})`); el contenido no se mueve en el DOM, así que iframe y vídeo no se recargan
- Posición: rectángulo del hueco menos el de la capa (`getBoundingClientRect` más scroll), escrito como `left`/`top`/`width`/`height` en px solo si cambia (`setPixels`)
- Recolocación en `requestAnimationFrame`, una pendiente por panel; `PositionCache` guarda medidas durante un fotograma
- Disparadores: cambio de dimensiones o de visibilidad del panel, grupo de borde plegado o desplegado, `updateAllPositions`
- Antes del primer fotograma aplica el tamaño del motor de disposición, para que el contenido tenga su caja real antes de medirse
- Oculto: `visibility: hidden` y `pointer-events: none`, sin salir del DOM; conserva scroll y estado y sale del árbol de accesibilidad
- Hueco nuevo a 0×0 durante una reorganización: conserva la posición anterior (`retainPreviousGeometry`). Los comentarios del código admiten un fotograma pintado en el sitio viejo
- Cada `attach` lleva un número de generación; los fotogramas pendientes de una referencia anterior se descartan
- La capa tapa el hueco: los eventos de arrastre nativo se reenvían a mano a las zonas de soltar del hueco (`DragAndDropObserver`)
- Flotantes: `z-index` calculado desde el `aria-level` del grupo, vigilado con `MutationObserver`
- Ventana aparte: otra capa propia en el documento nuevo; el contenido cambia de documento. Coincide con lo medido en Simulacrum: en ventana aparte se recarga siempre
- Valoración, accesibilidad: `aria-controls` de la pestaña apunta al `tabpanel`, que es el hueco vacío. El contenido cuelga al final del contenedor general, sin `aria-owns`. Para un lector, el panel de la pestaña está vacío y el contenido aparece fuera de sitio; el orden de Tab sigue el DOM, no lo visible
- Valoración: mantener el contenido pegado a un hueco que vive en otro punto del DOM exige muchas defensas (generaciones, fotogramas pendientes, retención de la posición, reenvío del arrastre). Ese es el coste de no recargar iframes
- Valoración: alternativa sin superposición: mover nodos con `moveBefore()` (sección siguiente)

## `moveBefore()`

Consultado el 2026-11-26.

### Qué hace (MDN, página modificada el 2026-09-12)

- Mueve un nodo sin quitarlo y reinsertarlo, a diferencia de `insertBefore`; conserva su estado
- Conserva: animaciones y transiciones, carga de `<iframe>`, `:focus` y `:active`, pantalla completa, popovers abiertos, `<dialog>` modales
- `<video>` y `<audio>` conservan la reproducción con cualquier mecanismo de mover
- `MutationObserver` lo registra como nodo quitado más nodo añadido
- Elementos personalizados: `connectedMoveCallback()` en lugar de `disconnectedCallback()` y `connectedCallback()`
- Restricciones:
  - Solo dentro del mismo documento
  - Nodo y destino ambos conectados o ambos desconectados
  - Solo `Element` o `CharacterData`
  - Si no, `HierarchyRequestError`

### Navegadores (datos de compatibilidad de MDN)

- Chrome y Edge 133 (2025-02), Chrome para Android 133, Opera 118, Samsung Internet 29
- Firefox 144, también en Android (2025-10-14)
- Safari y Safari en iOS: no. Todos los navegadores de iOS usan WebKit

### WebKit (fallo 281223)

- ASSIGNED, modificado el 2026-11-25. Posición de estándares de WebKit: «support: positive» (2025-09)
- 29 dependencias: 23 cerradas, 6 abiertas; entre ellas «Implement moveBefore() moving steps to handle internal states» (314066)
- Sin fecha de salida

### Valoración

- Con `moveBefore()`, el montaje único de Spectra-visio (mover el nodo del panel a su hueco) dejaría de recargar iframes en Chrome, Edge y Firefox, con el contenido dentro de su `tabpanel` y en orden de DOM, sin la superposición de dockview
- La ventana aparte sigue recargando con cualquier método: cambia de documento
- Safari necesita alternativa: aceptar la recarga del iframe al mover, o superposición solo allí. Detección con `'moveBefore' in Element.prototype`
- Probado (`docs/pruebas.md`, 1 y 2): con `moveBefore()`, los iframes del mismo origen y de otro origen no se recargan en Chrome y Firefox. Un `<video>` sigue reproduciéndose al moverlo con cualquier método, también con `appendChild`, en los tres motores

Fuentes: https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore, https://bugs.webkit.org/show_bug.cgi?id=281223, https://bugs.webkit.org/showdependencytree.cgi?id=281223&hide_resolved=0, https://webstatus.dev/features/move-before, https://web.dev/blog/web-platform-10-2025

## VS Code

Consultado el 2026-11-26: documentación «Custom Layout» y «Accessibility» (ambas actualizadas el 2026-11-25); código en `microsoft/vscode`, rama `main`.

### Dos niveles (documentación de disposición)

- Zonas fijas: barra lateral principal (izquierda o derecha), barra lateral secundaria (siempre en el lado opuesto), panel (abajo, arriba, izquierda o derecha, con cuatro alineaciones y maximizable), zona de editores
- Vistas y paneles se arrastran entre zonas o sobre otra vista para formar grupo. «Reset Location» devuelve una a su sitio de fábrica; «Reset View Locations», todas
- Teclado: «View: Move View» y «View: Move Focused View»; desplegables para elegir qué mover y a dónde (una zona o una vista existente, para formar grupo)
- Editores: árbol libre de grupos con pestañas; dividir a izquierda, derecha, arriba o abajo; disposiciones predefinidas (dos columnas, tres columnas, rejilla 2×2)
- Grupos de editores:
  - Maximizar o ampliar encogiendo los demás (doble clic en la pestaña, Ctrl+K Ctrl+M)
  - Bloquear, para que no se abra nada nuevo en él
  - Fijar pestañas, también en fila aparte
- Ventanas flotantes con rejilla propia, restauradas al reiniciar, con opción de quedar siempre encima

### Modelo de vistas (`src/vs/workbench/common/views.ts`)

- `ViewContainerLocation`: `Sidebar`, `Panel`, `AuxiliaryBar`
- `IViewDescriptor`: `canMoveView`, `canToggleVisibility`, `order`, `weight`, `collapsed`, `hideByDefault`, `focusCommand`, `accessibilityHelpContent`
- Operaciones en el modelo: `moveViewsToContainer`, `moveViewToLocation`, evento `onDidChangeLocation`

### Rejilla y divisores (`src/vs/base/browser/ui/grid/grid.ts`, `splitview/splitview.ts`; MIT)

- Árbol de hojas y ramas con orientación alterna por nivel. Cada nodo: `box`, `cachedVisibleSize`, `maximized`
- Operaciones: `addView` (junto a otra vista, en una dirección), `removeView`, `moveView`, `swapViews`, `resizeView`, `maximizeView`, `expandView`, `distributeViewSizes`, `setViewVisible`
- `getNeighborViews(view, direction, wrap)`: vecinos calculados con las cajas del modelo, sin medir el DOM
- `preferredWidth` y `preferredHeight` por vista: tamaño al que vuelve con doble clic en el separador
- `Sizing` al añadir o quitar:
  - `Distribute`: reparte entre todas
  - `Split`: se lo quita a una vista concreta
  - `Auto`: reparte si ya estaban repartidas; si no, `Split`
  - `Invisible`: entra oculta con su tamaño guardado
- Vista: `minimumSize`, `maximumSize`, `priority` (`LayoutPriority`), `proportionalLayout`, `snap` (se pliega al llegar al mínimo)
- Serialización: hoja o rama con `size` en px, `visible` y `maximized` opcionales; la rejilla con `orientation`, `width`, `height`. `createSerializedGrid` la construye desde una descripción por proporciones

### Accesibilidad (`src/vs/base/browser/ui/sash/sash.ts`; documentación de accesibilidad)

- `Sash` sin `role`, `aria` ni `tabIndex`: no se alcanza con teclado. Responde a puntero, toque y doble clic
- F6 y Mayús+F6 recorren las partes del entorno. Barras de herramientas y listas de pestañas: una sola parada de tabulador y flechas dentro
- Orden de tabulación visual salvo en las WebViews, para las que recomiendan F6
- `accessibility.dimUnfocused`: atenúa las vistas sin foco

### Valoración

- La separación acordada para tessellae existe en VS Code: zonas fijas para vistas, árbol libre para editores; estructuras distintas con operaciones distintas
- El modelo de rejilla resuelve sin DOM lo que Simulacrum hace midiendo la pantalla: vecinos, tamaño de serie, vista oculta que recuerda su tamaño
- Mover vistas por teclado con la paleta de órdenes es el equivalente del menú ⋯ de Spectra-visio
- Separadores no accesibles por teclado: tessellae tiene que ir más lejos que VS Code
- Orden de VS Code para cambiar el tamaño con el teclado: sección «Funciones de dockview-enterprise y pendientes restantes»

## Patrones accesibles

Consultado el 2026-11-26.

### Pestañas (APG, Tabs)

- Tab entra en la pestaña activa; el siguiente Tab sale al panel
- Horizontal: izquierda y derecha, con vuelta al otro extremo; Inicio y Fin opcionales. Vertical (`aria-orientation="vertical"`): arriba y abajo. En horizontal no se capturan arriba y abajo, para que desplacen la página
- Activar al recibir el foco, recomendado si el panel se muestra sin demora (contenido cargado de antemano)
- Mayús+F10 abre el menú de la pestaña. Supr (opcional) cierra; el foco va a la siguiente o, si no hay, a la anterior
- Roles y atributos:
  - `tablist`, `tab`, `tabpanel`
  - `aria-controls` en la pestaña, `aria-labelledby` en el panel
  - `aria-selected` en la activa
  - Nombre del `tablist` con `aria-labelledby` o `aria-label`
  - `aria-haspopup` en una pestaña con menú
- Panel sin nada enfocable al principio: `tabindex="0"`

### Separador de ventana (APG, Window Splitter; marcado por el W3C como pendiente de revisión y sin ejemplo)

- Valor = tamaño del panel principal (normalmente 0–100); nombre = nombre de ese panel
- Teclas: flechas en su eje; Intro pliega el panel principal o lo devuelve a la posición anterior; Inicio y Fin (opcionales) al mínimo y al máximo; F6 (opcional) entre paneles
- Atributos: `role="separator"` enfocable, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-labelledby` o `aria-label`, `aria-controls` al panel principal
- El dock no usa ese papel desde el 2026-12-16, sino `slider`: con NVDA las flechas no llegaban (`spec-dom.md`, 3; `pruebas.md`, 20)

### Menú y botón de menú (APG, Menu y Menu Button)

- Botón: Intro o Espacio abren y enfocan el primer elemento; abajo, igual; arriba, el último
- Atributos del botón: `aria-haspopup="menu"` o `true`, `aria-expanded`, `aria-controls` opcional
- Menú: Tab no recorre; arriba y abajo sí; Inicio y Fin; letra (opcional) salta al siguiente que empieza por ella
- Escape cierra y devuelve el foco a quien lo abrió; Tab sale y cierra
- Desactivados: enfocables, no activables. Separadores: no enfocables

### Anuncios: `ariaNotify()` (MDN, página del 2026-03-30)

- Pone en cola un texto para el lector de pantalla, en cualquier momento y sin cambiar el DOM; sustituye al nodo oculto con `aria-live`
- `priority: "normal"` ≈ `aria-live="polite"`; `"high"` ≈ `"assertive"`. `aria-live` pasa por delante
- Varios seguidos: puede leerse solo el último; mejor juntarlos
- Voz según el `lang` del elemento o del ascendiente más cercano
- Bloqueable con la directiva de permisos `aria-notify`
- Chrome y Edge 141, Firefox 150, Safari 27 (2026-09-14), también iOS. Baseline 2026
- Avisos: en macOS, VoiceOver puede saltarse un anuncio que coincide con otro evento; en ChromeOS el método existe pero no se oye

### WCAG 2.2 (Recomendación del 2024-12-12)

- 2.5.7 Movimientos de arrastre (AA): todo lo que se hace arrastrando, también con un solo puntero sin arrastrar
- 2.5.8 Tamaño del objetivo (AA): al menos 24×24 px CSS, con excepciones por espacio alrededor o control equivalente
- 2.4.11 Foco no tapado (AA): el elemento con foco no queda oculto del todo; en interfaces reorganizables cuenta solo la posición inicial
- 1.4.10 Reajuste (AA): sin desplazamiento en dos direcciones a 320 px CSS (1280 px al 400 %); exentas las interfaces que necesitan disposición en dos dimensiones
- 2.5.1 Gestos de puntero (A): alternativa de un solo puntero a gestos de varios dedos o de trayectoria
- 4.1.3 Mensajes de estado (AA): llegan al lector sin mover el foco

### Valoración

- Separadores: su arrastre entra en el 2.5.7; el teclado no es alternativa de un solo puntero. Ni Spectra-visio, ni Simulacrum, ni VS Code tienen forma de cambiar el tamaño con un clic sin arrastrar
- Separador de Spectra-visio frente al patrón:
  - Valor en px y nombre «cambiar el tamaño de…», no el del panel principal
  - Sin `aria-controls`, sin Intro para plegar, sin Inicio ni Fin
- Menús: el ⋯ de Spectra-visio no sigue el patrón (sin flechas ni Escape propios, `aria-haspopup="dialog"`). El menú de pestaña de Simulacrum se acerca; le faltan Inicio, Fin y el salto por letra
- Pestañas: con paneles cargados de antemano cabe activarlas al recibir el foco, como hacen Spectra-visio y Simulacrum. El espejado de flechas en derecha a izquierda va en la parte siguiente
- Con `ariaNotify()`, los anuncios de mover, plegar o abrir en otra ventana no necesitan región viva oculta en ningún navegador de la lista, y la voz sigue el idioma de la interfaz
- 2.4.11 y 1.4.10: la vista de móvil y la reorganización deben mantener visible el elemento con foco

Fuentes: https://www.w3.org/WAI/ARIA/apg/patterns/tabs/, https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/, https://www.w3.org/WAI/ARIA/apg/patterns/menubar/, https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/, https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaNotify, https://www.w3.org/TR/WCAG22/

## Derecha a izquierda

Consultado el 2026-11-26.

### Bibliotecas (código instalado e issues de GitHub)

- dockview-core 8.9.0: el código instalado no menciona «rtl». Flechas de pestañas físicas (`ArrowRight` siguiente, `ArrowLeft` anterior); la superposición coloca con `left` y `top`
- dockview #388 (2023, abierto). El autor anotó lo necesario:
  - Invertir la cabecera
  - Espejar la rejilla en horizontal
  - Colocar con `right` en lugar de `left`

  Versión experimental en el PR #412 (2023-12), abierto y sin integrar
- FlexLayout #225 (2021): pestañas mal colocadas con `dir="rtl"`; un colaborador anunció un arreglo; cerrado por inactividad como «not planned»
- rc-dock #26 (2019, cerrado): el mantenedor propuso disposición siempre de izquierda a derecha y dirección solo en el contenido; el fallo de la barra de pestañas venía de `rc-tabs`
- Golden Layout #864 (2023, abierto): un colaborador respondió que debería aportarlo alguien que use una lengua de derecha a izquierda. #556 (2020, cerrado): fallo en botones de ventana aparte, maximizar y cerrar
- Lumino, dock-spawn-ts, react-mosaic: sin issues sobre el tema
- VS Code #11770 «Support for RTL languages», abierto desde 2016, 310 votos; otros abiertos sobre el editor (#4994, #86667)

### Teclado (APG)

- Los patrones de pestañas, separador y menú hablan de flechas físicas sin mención a derecha a izquierda; la página de desarrollo de teclado tampoco
- El grupo de internacionalización del W3C abrió un aviso: los consejos de APG sobre flechas izquierda y derecha no contemplan árabe ni hebreo (i18n-activity #1087). Cerrado el 2021-02-25; el issue está borrado en GitHub y no se ve la resolución

### CSS (MDN)

- `:dir()` responde a la dirección calculada, también heredada; `[dir=rtl]` solo al atributo en el propio elemento. Chrome 120, Firefox 49, Safari 16.4
- Propiedades lógicas: `margin-inline-start` (Chrome 69, Firefox 41, Safari 12.1), `inset-inline-start` (Chrome 87, Firefox 63, Safari 14.1)

### Valoración

- Ninguna biblioteca libre de muelles soporta derecha a izquierda: tessellae lo diseña desde el núcleo, sin referencia de la que partir
- Se espeja:
  - Orden de zonas y de la rejilla
  - Colocación de paneles (desde el inicio de línea, no desde `left`)
  - Flechas entre pestañas
  - Signo del desplazamiento del puntero en separadores laterales (`clientX` siempre cuenta desde la izquierda)
  - Colocación del fantasma de arrastre y de los menús
- No se espeja: flechas arriba y abajo, separadores horizontales
- Modelo con «inicio» y «fin» en lugar de «izquierda» y «derecha»: el mismo diseño guardado sirve en las dos direcciones; los cálculos en píxeles (puntero, rectángulos) se traducen en la frontera con el DOM
- La propuesta de rc-dock (disposición siempre de izquierda a derecha) contradice las preferencias de tessellae, que piden zonas espejadas
- [PENDIENTE: comprobar con alguien que lea árabe o hebreo qué se espera al espejar la disposición, con las variantes de derecha a izquierda del lienzo (mykl, 2026-12-11). Las notas del W3C, leídas el 2026-12-21 (abajo), no tratan la interfaz]

### Notas del W3C sobre composición (leídas el 2026-12-21)

- «Arabic & Persian Layout Requirements»: Group Draft Note del 2025-10-02 (https://www.w3.org/TR/2025/DNOTE-alreq-20251002/) y borrador del editor (https://w3c.github.io/alreq/). Trata la composición del texto; no dice nada de espejar iconos, flechas, controles, pestañas, menús, barras de desplazamiento ni teclas
  - 3.1: con el árabe como escritura principal, la disposición de la página va también de derecha a izquierda; los números, de izquierda a derecha
  - 3.1.1: los textos cortos en vertical, como lomos de libro o cabeceras de tabla, van girados a lo largo de la línea, de arriba abajo o de abajo arriba; el árabe en vertical sin girar, solo visto en carteles
  - 6.1.2 y 6.1.3: tres familias de cifras según la región (europeas en el Magreb, arábigo-índicas en el este árabe, arábigo-índicas extendidas en Irán y Afganistán), con sus propios separadores decimal y de millares
  - 7.4: los trazos ascendentes y descendentes del árabe llegan mucho más lejos que los latinos; no da medidas
  - Apéndice A.5: para aislar texto de otra dirección, recomienda los caracteres de aislamiento (U+2066 a U+2069) frente a los de incrustación
- «Hebrew Layout Requirements»: borrador del editor sin fecha (https://w3c.github.io/hlreq/); la dirección en TR da 404. Breve: dice que el hebreo se escribe de derecha a izquierda; los puntos vocálicos pueden pedir otra fuente o más tamaño. Nada sobre interfaz, números, vertical ni recorte

### Comprobado en el ensayo (2026-12-21)

Nombre de pestaña y de botón de borde cambiados a «مُسْتَكْشِفُ الْمِلَفَّاتِ» y «סַיָּר קְבָצִים» en la app de ensayo, con la fuente de serie (`system-ui`) en Windows, en Chromium, Firefox y WebKit de Playwright.

- Cifras: el dock las formatea con `Intl.NumberFormat` y el idioma del dock (`packages/dom/src/messages.ts`), así que siguen el idioma y la región, como pide 6.1.2
- Pestañas en horizontal: los signos vocálicos del árabe y del hebreo no se recortan en ninguno de los tres
- Botón de un borde lateral, en vertical: el nombre árabe girado se recorta por los dos lados en los tres; el botón mide 28 a 32 px de grueso y el nombre, de 18 a 22 px, con `overflow: hidden`. Coincide con 7.4. Además, WebKit dibuja el árabe en vertical de pie y sin unir las letras, con el `text-orientation: mixed` de serie; 3.1.1 pide girarlo
- Visto de paso, no es del árabe: una pestaña más ancha que su tira se recorta sin puntos suspensivos y esconde su botón de cerrar; con el nombre largo «A long explorer name ok», tira de 121 px y pestaña de 226 px. Un nombre de derecha a izquierda en una interfaz de izquierda a derecha pierde así su principio

### Arreglado (2026-12-21, diseño aprobado por mykl)

En `packages/dom/src/styles.css`:

- Botón de borde: recorta solo a lo largo de la línea (`overflow: visible clip` en los bordes laterales, `clip visible` en los de arriba y abajo)
- Nombre de botón de borde: `overflow: hidden` con `padding-block: 0.75em` y `margin-block: -0.75em` (0,5em en el commit `0c46627`; ampliado con el sí de mykl), así que su caja de recorte pasa tres cuartos de letra de la línea por cada lado y los trazos caben; `min-inline-size: 0` para que encoja al botón. No `overflow: clip`: probado en el test de navegador, WebKit no dibuja los puntos suspensivos en vertical con `clip` (sí con `hidden`, y sí en horizontal con `clip`), y Chromium y Firefox sí
- Comprobado con esta regla final, en los tres navegadores: en el test de navegador, un nombre árabe largo cortado en un dock de 170 px de alto, en el borde izquierdo (girado 180°) y en el derecho, ampliado a 3×; en el ensayo, en el borde derecho, entero («مُسْتَكْشِفُ الْمِلَفَّاتِ») y cortado (una frase más larga, ventana de 300 px de alto); en el test, un borde inferior con un nombre entero. En todos sale girado y unido en los laterales, con los diacríticos de los dos lados enteros, el principio del nombre a la vista y, si se corta, los puntos suspensivos al final
- Trazos que pasen de ese margen por encima o por debajo de la línea quedarían cortados en el nombre del botón de borde; con Noto Nastaliq Urdu no pasa ni con 0,5em ni con 0,75em (abajo)
- Nombre de derecha a izquierda en un borde lateral: `text-orientation: sideways` con `:dir(rtl)`; el chino y el japonés siguen de pie con `mixed`
- Pestaña: `box-sizing: border-box` y `max-inline-size: min(16em, 100%)`, así que no mide más que su tira; el nombre se acorta con puntos suspensivos en su final lógico y el botón de cerrar queda dentro. En una tira más estrecha que el relleno y el botón de cerrar juntos (25 a 32 px, ensayo a 620 px de ancho) la pestaña mide lo que la tira, el nombre desaparece y la × queda a la vista, con 1 a 2 px fuera en Chromium y WebKit; el contenido sobrante desplaza la tira, como antes
- Nombre de pestaña: recorta solo a lo largo de la línea (`overflow: clip visible`), por las escrituras de trazos más altos, como el nastaliq

Comprobado: tests en `packages/dom/test/edges.test.ts` y `decisions.test.ts` en los tres navegadores, y capturas en el ensayo con «סַיָּר קְבָצִים וְתִיקִיּוֹת שֶׁל הַפְּרוֹיֶקְט» en una pestaña: enseña el principio del nombre y la × dentro de la tira en Chromium, Firefox y WebKit. Batería completa, typecheck y los 123 recorridos en verde con el CSS final.

Comprobado después, el 2026-12-21, con un test de navegador temporal en los tres navegadores:

- «More» con pestañas acortadas: su cifra coincide con las pestañas que salen de la caja de la tira, contadas aparte; con 8 documentos en una tira de unos 655 px (pestañas de 256 px, «6 more») y en una de 55 a 62 px (pestañas del ancho de la tira, «9 more»)
- Botón de borde inferior con un nombre árabe cortado (botón de 696 px): el principio del nombre a la derecha, puntos suspensivos al final y diacríticos enteros
- Etiqueta del dock anidado con un anfitrión de nombre árabe largo: se ve «Inside» y el final del nombre; su principio queda oculto. Igual con el `overflow: hidden` de antes, así que no viene del arreglo: la etiqueta es una sola línea de izquierda a derecha, «Inside {nombre}» (`packages/dom/src/messages.ts`), sin aislar el nombre (alreq A.5). Arreglado después (abajo, «Textos con nombres»)
- Nastaliq, con «فائلوں کا منتظم» en Noto Nastaliq Urdu (https://github.com/google/fonts/tree/main/ofl/notonastaliqurdu, bajada con permiso de mykl solo para el test y borrada después), comparando cada captura con otra sin ningún recorte (`overflow: visible` en nombre, botón, pestaña, tira y cabecera):
  - Pestaña: igual con recorte que sin él en los tres; la cola de la «م» final llega al borde inferior de la pestaña en los dos casos
  - Botón de borde lateral: igual con recorte que sin él en los tres, con 0,5em y con 0,75em. Una primera pasada daba en WebKit unos 2 px de menos en el trazo largo de «منتظم»; venía de cambiar el zoom de la prueba con el dock ya pintado (WebKit no rehace el corte del nombre); con el zoom puesto antes de pintar, ninguna diferencia en ninguna variante (sin puntos suspensivos, botón sin recorte, nombre sin recorte)
  - El relleno sobrante del nombre hace pulsable 1 a 2 px de la tira junto al botón en Firefox y WebKit, igual con 0,5em que con 0,75em; en Chromium, nada; fuera de la tira, nunca
  - La fuente hace crecer la pestaña (42 a 45 px de alto) y el botón de borde (50 px de grueso)

Efectos de paso, aceptados los tres por mykl el 2026-12-21:

- En una tira estrecha, un nombre corto que antes se veía entero, cortado por el borde de la tira, sale acortado con puntos suspensivos («Ex…» en una tira de 56 px junto a «3 more»). El tooltip lo enseña entero. El test «a cut tab name shows the whole name; a whole one shows none» pasó de un dock de 600 px a uno de 1000 px para que «Explorer» quepa entero
- Con `border-box`, el tope de 16em incluye relleno y borde: una pestaña topada mide 256 px en vez de 268 px. La altura no cambia (25 a 27 px, medida en los tres navegadores con y sin color de grupo)
- El nombre del botón de borde no recorta solo a lo largo, como decía el diseño aprobado, sino a lo largo y a media letra por cada lado, por la falta de puntos suspensivos de WebKit con `clip`

### Textos con nombres (2026-12-21, diseño aprobado por mykl tras revisarlo contra el PRD)

Fallo: cada nombre ya iba en su `<span dir="auto" lang>` (`writeNames`, `packages/dom/src/views/strip.ts`), pero el texto entero se cortaba como una sola línea, con los puntos suspensivos al final de esa línea. Un nombre en la dirección contraria a la de la interfaz perdía su principio, en los dos sentidos. Con el nombre delante en el mensaje, como en «{nombre}の中», se perdían además las palabras del mensaje. Lugares afectados:

- Etiqueta del dock anidado
- Tiras de las partes plegadas: en vertical, además, sin el giro de los nombres de derecha a izquierda ni margen para los trazos
- Botón de borde con varias pestañas: el texto «Outline and 2 more» iba entero como si fuera el nombre, con su idioma, y al cortarse perdía «and 2 more»
- Título de la ventana flotante y de la ventana aparte: texto plano, sin el idioma de cada nombre (WCAG 3.1.2)

Huecos que salieron al revisar el diseño contra el PRD, probados en una página mínima en los tres navegadores:

- Cada trozo con sus propios puntos suspensivos tiene que ser una caja, y las cajas meten espacios en el nombre accesible: Chromium da «Studio の中» y «Meters , Notes and 2 more» (árbol de accesibilidad por CDP). El PRD pide que el nombre accesible coincida con lo que se ve (control por voz, WCAG 2.5.3) y el idioma de cada nombre en lo visible (`docs/pruebas.md`, 13)
- En una fila flexible, un mensaje largo («Innerhalb von {nombre} und 2 weitere Bereiche») encogía el nombre hasta dejarlo en nada

Arreglo:

- `writeNames` con `cut`: cada nombre y cada tramo del mensaje es un trozo (`.tsl-part`) dentro de una rejilla (`.tsl-names`, `grid-auto-columns: minmax(0, max-content)`). Cada trozo recibe una parte igual del sitio, hasta su largo natural, y se corta con puntos suspensivos en su propio final lógico. Lo corto queda entero, y ningún trozo desaparece mientras quede sitio
- Con `said`, los trozos van con `aria-hidden` y una copia fuera de la vista (`.tsl-visually-hidden`), con cada nombre en su `<span dir="auto" lang>`, da el nombre. Así se usan los botones de tira y de borde y los títulos de ventana. La etiqueta del dock anidado ya estaba oculta para los lectores (su región se nombra aparte), así que va sin copia
- Cada trozo lleva el margen de recorte del botón de borde (0,75em por cada lado de la línea). Los contenedores recortan solo a lo largo: tira `overflow: clip visible`, `visible clip` en vertical; título `clip visible`
- Los trozos van con `pointer-events: none`. Ese margen se sale de la caja, y sin esa regla, 2 px por encima del título de una ventana flotante tomaban el clic que iba al dock de debajo (prueba temporal en los tres navegadores con `elementFromPoint` a 2 y 5 px de cada lado de la tira vertical, del título y de la etiqueta; después de la regla, ningún punto cae en un trozo). Los clics sobre el texto van a su contenedor, cuyos manejadores y el tooltip lo encuentran con `closest()`
- En vertical, en los bordes laterales y en las tiras verticales, los trozos de derecha a izquierda van `text-orientation: sideways`; las palabras del mensaje también, si la interfaz es de derecha a izquierda
- El botón de borde ya no lleva `dir="auto"` en el contenedor, que no estaba en el diseño: la dirección de la rejilla tiene que ser la de la interfaz, y `dir="auto"` la toma del primer carácter fuerte del texto, que en «{nombre árabe} and 2 more» es árabe (HTML, atributo `dir`). No probado con el atributo puesto
- El tooltip decide que un texto está cortado si lo está alguno de sus trozos, mirando el alto en vertical (`packages/dom/src/tooltip.ts`). Antes miraba el ancho del botón, y el botón de borde lateral sacaba tooltip aunque el nombre cupiera entero, porque el margen de los trazos sobresale del botón a lo ancho. El test «whole, it shows none» falla con todo el código fuente del commit `556c94c`, así que el fallo ya estaba
- La marca de modificado del botón de borde (`::after`, « •») pasa a ser otra columna de la rejilla, con `white-space: pre` para conservar su espacio

Decisiones al construir, aceptadas las tres por mykl el 2026-12-21: `pointer-events: none` en los trozos, quitar `dir="auto"` del contenedor del botón de borde, y el reparto igual aunque corte también las palabras del mensaje (abajo, 182 px).

Efecto de paso: `textContent` lleva el texto dos veces (trozos y copia). Buscar en la página con Ctrl+F puede encontrarlo dos veces. Las siete pruebas que leían el texto de una tira, un borde o un título con `textContent` leen ahora la copia.

Comprobado en los tres navegadores con tests de navegador (`edges.test.ts`, `collapse.test.ts`, `nested.test.ts`):

- Interfaz de izquierda a derecha con un anfitrión de nombre árabe: «Inside» entero delante y el nombre cortado, de derecha a izquierda
- Interfaz de derecha a izquierda con un nombre inglés: «داخل» entero a la derecha
- «{nombre}の中»: el nombre cortado y «の中» entero detrás
- Espaciado de texto de WCAG 1.4.12: trozos en orden y palabras enteras
- Borde lateral con tres pestañas y un nombre árabe largo: el nombre de lado y cortado, « and 2 more» entero, y el nombre accesible igual al texto
- Tooltip con el texto entero si se corta, y ninguno si cabe
- Mensaje alemán largo con un nombre corto: el nombre entero y las palabras cortadas. Al cambiar de idioma en marcha se reescriben los trozos y la copia
- Tira vertical con un nombre árabe: de lado y cortado; «Outline» y la coma enteros

Comprobado aparte, con pruebas temporales borradas después:

- En los tres navegadores:
  - texto al 200 % en la etiqueta: palabras enteras y en orden;
  - interfaz de derecha a izquierda con nombres ingleses: en el borde, el nombre `ltr` cortado y de pie, y las palabras árabes de lado y enteras; en la tira vertical, el nombre `ltr` cortado;
  - título flotante con un nombre árabe: cada nombre con su `lang` en los trozos y en la copia, y el árabe cortado
- Nombre accesible calculado por el propio navegador (árbol de Chromium por CDP, sobre una página temporal del ensayo): «Log and 2 more» en el botón de borde y «مستكشف الملفات, Meters» en la tira, sin espacios de más. Los tests usan el cálculo de Playwright, no el del navegador. `[PENDIENTE: el árbol de accesibilidad de Firefox y WebKit, sin vía probada desde aquí]`
- Las palabras del mensaje también se cortan si no hay sitio para las dos partes iguales. En el borde lateral, con un nombre árabe largo, « and 2 more» mide 85 px y queda entero desde unos 182 px de botón; con 166 px se ven 76 px de 85

En el ensayo, disposición «Nested», con el anfitrión renombrado con F2 a una frase árabe larga, a 1100 px: «INSIDE» a la izquierda y el principio del nombre a la derecha, con los puntos suspensivos al final. Visto en Chromium (navegador integrado) y en Firefox (Playwright).

Baterías: capa DOM con 1044 pasadas y 9 saltadas, y los 123 recorridos del ensayo en verde, las dos con el código final. Typecheck de todos los paquetes sin errores, y núcleo, batería común, elemento personalizado y adaptadores en verde, antes de añadir `pointer-events: none`, que solo toca CSS. La prueba de ventana aparte de React falló una vez en WebKit y después pasó (`state.md`, fallos sin causa).

Fuentes: https://github.com/dockview/dockview/issues/388, https://github.com/dockview/dockview/pull/412, https://github.com/caplin/FlexLayout/issues/225, https://github.com/ticlo/rc-dock/issues/26, https://github.com/golden-layout/golden-layout/issues/864, https://github.com/microsoft/vscode/issues/11770, https://lists.w3.org/Archives/Public/public-i18n-archive/2021JanMar/0745.html, https://developer.mozilla.org/en-US/docs/Web/CSS/:dir

## Aplicaciones web

Consultado el 2026-11-26. Las libres por su código en GitHub; las cerradas por comportamiento en el navegador.

### openDAW (AGPL-3.0; `packages/app/studio/src/ui/workspace/`)

- Pantallas predefinidas (Default, Mixer…), cada una un árbol de disposiciones (horizontal o vertical) con paneles; medidas fijas en px o flexibles (mínimo, máximo, proporción)
- Sin reorganización: ni pestañas ni arrastre de paneles. Por panel, si lo permite: plegar (queda la cabecera de 18 px) o abrir en otra ventana
- Al plegar o sacar a otra ventana el contenido se vuelve a crear (`createContent`); no está montado una vez
- Separador: `div` solo de arrastre; cambia la proporción
- Comentario en el código: «The panel system is a weak spot. FIXME Panel-System»
- Móvil: no se abre; mensaje de que necesita la pantalla de un ordenador

### Graphite (Apache-2.0; `editor/src/messages/portfolio/`, `frontend/src/components/window/`)

- Modelo en Rust, aparte de la interfaz: árbol de divisiones con dirección por profundidad (par fila, impar columna) y hojas que son grupos de pestañas; tamaños como proporción
- Órdenes del modelo: mover una pestaña o todas, reordenar, dividir hacia uno de cuatro lados, fijar tamaños de una división (por ruta de índices desde la raíz), restablecer, modo «Focus Document» (oculta todo menos el documento)
- Guarda dónde estaba un panel quitado (grupo, posición, tamaño) para devolverlo; en el modelo, no midiendo la pantalla como Simulacrum
- Al mover un panel, su contenido se destruye y se vuelve a montar
- Separadores solo de puntero y doble clic; pestañas sin `role`
- Móvil: la misma disposición de escritorio, con paneles cortados por la derecha

### Penpot (MPL-2.0; `frontend/src/app/main/ui/`)

- Disposición fija: barras laterales izquierda y derecha alrededor del lienzo; sin reorganización
- Ancho de las barras por arrastre, guardado por archivo en el almacenamiento local. Barra izquierda plegable con botón con nombre accesible
- Pestañas según APG: `tablist`, `tab`, `aria-selected`, tabindex móvil, flechas izquierda y derecha
- Zona de cambio de tamaño: `div` sin `role` ni `tabindex`

### Lumino, base de JupyterLab y Theia (`@lumino/widgets`; JupyterLab ^2.10.0, Theia 2.7.5)

- `DockPanel`: modos de varios documentos o de uno solo; guarda y restaura en árbol con tamaños proporcionales
- Pestañas: `tablist`, tabindex móvil, flechas, Inicio, Fin
- Separadores sin teclado: solo Escape durante el arrastre para cancelarlo
- Theia añade zonas alrededor, entre ellas `main`, `bottom` y `secondaryWindow` (paneles en otra ventana)

### Photopea (cerrada)

- Paneles agrupados en pestañas, movidas con arrastre nativo (`draggable="true"`); columna de iconos junto a los grupos
- Pestañas: `div` con `title`, sin `role`. Con un documento abierto: ningún `role` en la página y 2 elementos alcanzables con Tab
- Al estrechar la ventana sin recargar, paneles y menús quedan fuera de la pantalla. Sin probar cargando directamente en tamaño de móvil

### BandLab y Soundtrap

- BandLab exige iniciar sesión antes del estudio. Soundtrap no abierto
- Aparcados por mykl el 2026-12-11: piden su cuenta y no se ve su código; openDAW ya cubre un DAW web libre

## Huecos técnicos

### Ventana aparte (MDN)

- Document Picture-in-Picture (`documentPictureInPicture.requestWindow()`): ventana siempre encima, mismo origen, a la que se pasan nodos y estilos
  - Una por pestaña; la web no la coloca; no navegable; se cierra con la principal
  - Solo HTTPS
  - Chrome y Edge 116, Firefox 151, Safari no
- Window Management API (`getScreenDetails`, `screen.isExtended`): pantallas disponibles y colocación de ventanas. Solo Chrome y Edge 100

### Alto contraste: `forced-colors` (MDN)

- Chrome y Firefox 89, Safari 16
- Activo: colores de sistema impuestos en texto, fondo y borde; `box-shadow` y fondos que no son imagen, a `none`; colores según el elemento nativo, no según el `role`
- `forced-color-adjust: none` lo desactiva en un elemento (Chrome 89, Firefox 113, Safari no)

### Control por voz (WCAG 2.2)

- 2.5.3 Etiqueta en el nombre (A): el nombre accesible contiene el texto visible
- 4.1.2 Nombre, función, valor (A)
- 2.1.1 Teclado (A)
- 1.4.1 Uso del color (A)
- 1.4.11 Contraste de no texto (AA): 3:1 para componentes y estados

### Valoración

- Ninguna aplicación revisada combina modelo propio, reorganización libre, separadores accesibles y vista de móvil. Graphite es la más cercana en el modelo (órdenes con nombre, sitio recordado al quitar un panel, modo de enfoque); Penpot y Lumino en las pestañas
- Ningún separador revisado, aquí ni en secciones anteriores, es accesible con teclado y lector de pantalla
- El montaje único es raro: openDAW y Graphite vuelven a crear el contenido al moverlo. En una app de directo, con algo sonando, no vale
- Ventana aparte: Document Picture-in-Picture da una ventana siempre encima sin gestionar otra ventana, con límites (una sola, sin colocarla, no en Safari). `window.open`, como en Spectra-visio, sigue siendo la base; Window Management puede añadir la colocación en otra pantalla en Chrome y Edge
- Alto contraste: lo marcado solo con color de fondo o sombra (pestaña activa, zonas de soltar, separador al pasar por encima) desaparece; hace falta forma, borde o texto. Spectra-visio marca la pestaña activa solo con el color del borde inferior, que en ese modo pasa al color del sistema
- Voz: todo botón de solo icono (como ⋯) necesita un nombre que se pueda decir, y todo arrastre una alternativa con órdenes con nombre; coincide con el 2.5.7

Fuentes: https://github.com/andremichelle/openDAW, https://github.com/GraphiteEditor/Graphite, https://github.com/penpot/penpot, https://github.com/jupyterlab/lumino, https://github.com/eclipse-theia/theia, https://www.photopea.com/, https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API, https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors, https://www.w3.org/TR/WCAG22/

## Muelles flexibles en otros proyectos

Consultado el 2026-11-26. Libres por su código en GitHub; Construct 3 por su manual.

### Lichtblick (visualización para robótica, sucesora libre de Foxglove Studio; `packages/suite-base`)

- react-mosaic 6.2.0, arrastre con react-dnd
- Menú de cada panel: dividir a la derecha, dividir hacia abajo, pantalla completa, quitar, cambiar de tipo. Dividir y quitar sin arrastrar
- Pestañas: un panel especial con otro mosaico dentro; se anidan

### react-mosaic (`libs/react-mosaic-component`)

- Árbol de divisiones de varios hijos con `splitPercentages` y nodo de pestañas (`MosaicTabsNode`). El formato binario anterior (`first`, `second`) está marcado como obsoleto
- Separador solo de ratón y toque, sin `role` ni teclado

### GDevelop (motor de juegos; `newIDE/app/src/UI/EditorMosaic/`)

- Editores (propiedades, instancias, capas…) en un mosaico de react-mosaic 5.3.0 (`newIDE/app/package.json`)
- Un editor oculto conserva su sitio: se filtra al pintar y los cambios de tamaño hechos sin él se aplican al árbol original. Se guarda el árbol con los ocultos

### Rerun / egui_tiles (Apache-2.0; `crates/egui_tiles`)

- `Tree` de `Tile` con `TileId` estable. Cada pieza es contenedor (pestañas, horizontal, vertical, rejilla) o panel
- Genérico sobre el tipo de panel: el contenido lo define la aplicación
- Tamaño y reorganización por arrastre. Una pieza puede hacerse invisible sin perder su sitio en el contenedor
- Árbol entero serializable si la aplicación serializa sus paneles

### Godot, el editor (MIT; `editor/docks/`)

- Doce huecos fijos (`DockSlot`): cuatro a la izquierda, cuatro a la derecha, tres abajo, pantalla principal. Cada hueco, un grupo de pestañas
- Cada panel declara sus formas posibles (`DockLayout`): vertical, horizontal, flotante
- Panel a ventana flotante (`make_dock_floating`). Disposición guardada en un archivo de configuración

### Construct 3 (cerrado; manual «Bars», actualizado el 2022-07-11)

- Paneles arrastrados por su barra de título; indicadores de destino al arrastrar. Sobre otro panel, divide; encima, pestañas; fuera, flotante
- Anclado: se esconde y aparece como pestaña en el borde
- Un panel flotante se abre en ventana aparte y vuelve como flotante al cerrarla
- En móvil funcionan de otra forma. Restablecer desde Ajustes

### Blockbench (modelado 3D; GPL-3.0; `js/interface/panels.ts`)

- Huecos: `left_bar`, `right_bar`, `top`, `bottom`, `float`, `hidden`. Pestañas uniendo un panel a otro (`attached_to`)
- Recuerda el hueco anterior (`previous_slot`); paneles plegables; el flotante guarda posición y tamaño
- Comportamiento distinto en móvil (`Blockbench.isMobile`)

### Valoración

- Dos familias:
  - Árbol libre: Lichtblick, GDevelop, Rerun, Construct 3
  - Huecos fijos con pestañas: Godot, Blockbench; cercanos a Spectra-visio y a las zonas de VS Code
- Coincide con el núcleo con presentaciones acordado para tessellae
- Confirman lo visto en Graphite:
  - Recordar en el modelo el sitio de un panel oculto (GDevelop, egui_tiles, Blockbench)
  - Dividir y quitar desde el menú del panel (Lichtblick)
- Ideas nuevas:
  - Panel anclado que se esconde y aparece como pestaña en el borde (Construct 3)
  - Cada panel declara en qué formas puede vivir (Godot)
  - Contenedor de rejilla (egui_tiles)
- Ningún separador revisado es accesible con teclado

Fuentes: https://github.com/lichtblick-suite/lichtblick, https://github.com/nomcopter/react-mosaic, https://github.com/4ian/GDevelop, https://github.com/rerun-io/egui_crates, https://github.com/godotengine/godot, https://www.construct.net/en/make-games/manuals/construct-3/interface/bars, https://github.com/JannisX11/blockbench

## Tipos de contenedor y su patrón accesible

Buscado el 2026-11-26.

### Acordeón (APG, Accordion)

- Cada cabecera es un `button` dentro de un elemento con rol `heading` y su `aria-level`; el botón es lo único dentro del `heading`
- El botón lleva `aria-expanded`; si su panel está abierto y no se puede cerrar, también `aria-disabled="true"`
- Cada panel puede llevar `role="region"` con `aria-labelledby` hacia su botón
- APG pide evitar `region` cuando multiplica las regiones; su ejemplo es un acordeón con más de unos 6 paneles abiertos a la vez

### «Disclosure» (APG, Disclosure)

- Un `button` con `aria-expanded` y, si se quiere, `aria-controls`. Enter y Espacio abren y cierran

### Vistas apiladas de VS Code (`src/vs/base/browser/ui/splitview/paneview.ts`)

- La cabecera es un `button` con `aria-expanded` y `tabindex=0`
- Enter o Espacio alterna; flecha izquierda pliega, flecha derecha despliega; flechas arriba y abajo pasan a la cabecera anterior o siguiente
- Usan `button` para que el lector anuncie `aria-expanded` (comentario que remite al issue 95996). No usan `heading` ni `region`

### Regiones (APG, Landmark Regions)

- Un `section` con nombre es una región
- Si un rol se repite en la página, cada uno necesita un nombre distinto
- El nombre no repite el rol: «Navegación del sitio» se anunciaría «Navegación del sitio navegación»

### Ventana flotante

- APG no tiene patrón de diálogo no modal. Siguen abiertos los issues de w3c/aria-practices 59 (borrador), 102 (ejemplo), 599 (salir de un diálogo no modal con el teclado) y 1546 (tecla para ir de un área a otra)
- MDN, rol `dialog`: con diálogos no modales hace falta un atajo global para mover el foco entre ellos y la página
- Ejemplo de un producto comercial, no patrón de referencia: la ventana de KendoReact
  - Con la ventana enfocada, las flechas la mueven y Ctrl más flechas la redimensionan
  - Alt con flecha arriba o abajo la maximiza o la minimiza; Escape la cierra

### Valoración

- Un `tabpanel` no es una región. Llevarían `region` con nombre las zonas y las ventanas flotantes, no cada panel, para no pasar del límite de APG
- En una ventana flotante, las flechas solo mueven la ventana con el foco en su marco o en su título, nunca dentro del contenido, que usa las flechas para sí
- `role="dialog"` con `aria-modal="false"` para las ventanas flotantes es lo más citado, pero no está decidido: los lectores tratan el diálogo de forma especial (algunos salen del modo de exploración)
- Probado con NVDA en Firefox y Chrome (`docs/pruebas.md`, 7): con `dialog`, NVDA lee todo el contenido al entrar; `region` anuncia nombre y rol y sigue. Apunta a `region` para los flotantes que conviven con el resto y a `dialog` solo para lo que interrumpe
- El panel que se esconde en el borde y la hoja de móvil: sección «Funciones de dockview-enterprise y pendientes restantes»

Fuentes: https://www.w3.org/WAI/ARIA/apg/patterns/accordion/, https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/, https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/, https://github.com/w3c/aria-practices/issues (59, 102, 599, 1546), https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/dialog_role, https://www.telerik.com/kendo-react-ui-develop/components/dialogs/window/keyboard-navigation, https://github.com/microsoft/vscode

## Web Components y referencias ARIA

Buscado el 2026-11-26.

### Referencias entre árboles (guía de Chrome «Accessible Web Components»)

- Una referencia por id (`aria-labelledby`, `aria-controls`…) solo se resuelve dentro de su propio árbol. Si cruza la frontera del Shadow DOM, se ignora sin avisar
- Las propiedades que reciben elementos (`ariaLabelledByElements`, `ariaControlsElements`…) cruzan hacia fuera: desde una sombra pueden apuntar al DOM de la página o a un árbol antecesor. No pueden apuntar hacia dentro de una sombra. Baseline desde el 2025-04-04

### Reference Target

- Reenvía una referencia al host hacia un elemento dentro de su sombra: `ShadowRoot.referenceTarget` o el atributo `shadowrootreferencetarget` en `<template>`
- Navegadores:
  - Chrome 152, sin opción que activar (notas de la versión 152)
  - Firefox 144, tras `dom.shadowdom.referenceTarget.enabled` (bug 1981341)
  - Safari 26, tras su opción de desarrollo (MDN browser-compat-data, leído el 2026-11-26)
- Chrome trae solo la fase 1: un único destino por sombra. `referenceTargetMap` (un destino por atributo) es la fase 2 y no figura en ningún navegador
- La propuesta deja fuera las referencias serializables desde la sombra hacia el DOM de la página

### Valoración

- Lista de pestañas, pestañas y paneles tienen que vivir en el mismo árbol. Una presentación hecha como elemento personalizado no puede dejar las pestañas en su sombra y los paneles de la app fuera, enlazados por id
- O todo va en el DOM normal, o la sombra apunta hacia fuera con propiedades de elemento. Con Reference Target tras una opción en Safari y Firefox, no se puede contar con él
- Probado (`docs/pruebas.md`, 3): cambiar el `slot` de un iframe hijo de un anfitrión con sombra no lo recarga, en Chrome, Firefox y WebKit, con los dos orígenes. Vía de reserva posible para Safari mientras no tenga `moveBefore`; los envoltorios siguen en el light DOM, así que los id de ARIA quedan en un solo árbol. [PENDIENTE] Confirmarlo en Safari real

Fuentes: https://developer.chrome.com/release-notes/152, https://developer.chrome.com/docs/modern-web-guidance/guides/html/accessible-web-components, https://github.com/WICG/webcomponents/blob/gh-pages/proposals/reference-target-explainer.md, https://bugzilla.mozilla.org/show_bug.cgi?id=1981341, https://github.com/mdn/browser-compat-data (`api/ShadowRoot.json`)

## Arrastre accesible y táctil

Buscado el 2026-11-26.

### ARIA

- `aria-grabbed` y `aria-dropeffect` están obsoletos desde ARIA 1.1 y no tienen propiedad IDL. Ningún atributo los sustituye

### dnd-kit (MIT; `@dnd-kit/dom` 0.5.3, núcleo sin marco)

- Complemento de accesibilidad:
  - El asa recibe `role="button"`, `aria-roledescription="draggable"`, `tabindex=0` y `aria-describedby` con unas instrucciones ocultas
  - Anuncia en una región viva al coger, al pasar sobre un destino y al soltar o cancelar; el anuncio de «pasar sobre» espera 500 ms
  - Sigue poniendo `aria-grabbed`
- Teclado: Espacio o Enter coge; las flechas mueven 10 px; Espacio, Enter o Tab sueltan; Escape cancela
- Puntero:
  - Con el dedo espera 250 ms con 5 px de tolerancia antes de empezar
  - Con el ratón, 200 ms o 5 px; desde el asa, sin espera
  - Durante el arrastre bloquea `touchmove` (`passive: false`), `click` y `contextmenu`, y usa captura de puntero

### dockview-core 8.9.0 (`dist/dockview-core.js`, instalado en Simulacrum)

- Con puntero grueso arrastra por eventos de puntero; con ratón, por el arrastre nativo del navegador (`dndStrategy` `auto`)
- Con el dedo espera 250 ms y pide 5 px de recorrido. La pulsación larga salta a los 500 ms y se cancela si el dedo se mueve más de 8 px

### Valoración

- Arrastrar y la pulsación larga del menú compiten por el mismo gesto; en Simulacrum la pulsación larga abre el menú de la pestaña. Los dos umbrales se fijan juntos
- El arrastre por teclado de dnd-kit se basa en píxeles y no sirve para muelles. Lo nuestro es elegir un destino de una lista (pila, lado, zona nueva), que ya da el menú de mover; el arrastre de teclado sería esa misma orden con anuncios
- Fallos del Xiaomi, probados el 2026-11-28 (`docs/pruebas.md`, 8): la pestaña que se cerraba al tocarla era el botón de cerrar de dockview, que tapa el centro de una pestaña estrecha; con toques reales pasa igual que por CDP. El separador que no cambiaba de tamaño no se reproduce con el toque exacto y su causa no se sabe. Se cierra sin buscarla (mykl, 2026-12-11): tessellae no usa el separador de dockview, y la lección, zona de toque mayor que la raya, ya está en `docs/pruebas.md`, 8

Fuentes: https://w3c.github.io/aria/, https://github.com/clauderic/dnd-kit (`packages/dom`), dockview-core 8.9.0 instalado en `0_draft\simulacrum\node_modules`

## Paneles registrados por otros

Buscado el 2026-11-26.

### VS Code (`src/vs/workbench/services/views/browser/viewDescriptorService.ts`)

- Guarda las personalizaciones aparte del registro de vistas: dónde va cada contenedor y cada vista, por id, en `views.customizations`
- Una vista que se registra tarde se recoloca según lo guardado
- Las vistas cuyo contenedor ya no existe vuelven a su sitio de serie, solo cuando todas las extensiones han terminado de registrarse (`whenInstalledExtensionsRegistered`)

### Valoración

- El diseño guardado no tira los ids que no conoce: los guarda como huecos y los resuelve al registrarse el panel. Solo se limpian cuando la app declara que ha terminado de registrar
- Cada tipo de panel versiona su propio estado aparte de la versión del diseño, como `LAYOUTS_VERSION` en Spectra-visio pero por tipo

Fuentes: https://github.com/microsoft/vscode

## Licencias para reutilizar código

Comprobado en GitHub el 2026-11-26. tessellae es GPL-3.0-or-later.

- Se puede tomar código:
  - MIT: VS Code, Godot, dnd-kit, dockview-core (`dockview-enterprise` es privativo)
  - Apache-2.0: Graphite, react-mosaic
  - MIT o Apache-2.0: egui_tiles
  - BSD-3: Lumino
- MPL-2.0 (Penpot): se puede salvo en los archivos con el aviso «Incompatible With Secondary Licenses»; se mira archivo por archivo. Lo copiado sigue siendo MPL en su archivo
- AGPL-3.0 (openDAW): el §13 de la GPL-3.0 permite combinarlo, pero los requisitos de red de la AGPL se aplican al conjunto

### Valoración

- Copiar de openDAW no compensa: su modelo vuelve a crear el contenido al mover un panel, lo que tessellae quiere evitar

Fuentes: https://www.gnu.org/licenses/gpl-3.0.txt, licencias de cada repositorio en GitHub (`gh api repos/<repo>`), https://github.com/mathuo/dockview/blob/master/LICENCE.md

## Empaquetado y marcos de interfaz

Buscado el 2026-11-27, por resúmenes de búsqueda web; sin abrir el código de cada proyecto. Pregunta de mykl: si la recomendación del paso 2 (núcleo TypeScript sin marco, presentaciones en DOM directo, envoltorios para React y Preact) es la mejor y sirve a más gente, sin depender de React.

### Cómo lo hacen otros

- dockview: paquete `dockview` sin marco desde la v7, más `dockview-react`, `dockview-vue` (Vue 3.4 o superior) y `dockview-angular` (Angular 21 o superior). `dockview-core` pasa a ser interno
- Golden Layout 2: modo «virtual» (`bindComponentEvent`, `VirtualLayout`). Golden Layout no toca los componentes: solo coloca, da tamaño y visibilidad; la app crea, destruye y monta con su marco. Es lo que recomiendan para marcos, porque meter sus nodos en el árbol del marco interfiere con él. Guías para Angular y Vue; para el resto, el mismo modo
- TanStack Table: núcleo en TypeScript sin marco (dicen que en torno al 95 % del código) y adaptadores finos para React, Preact, Vue, Solid, Svelte, Angular, Lit y Alpine; también se usa sin marco. TanStack Virtual, igual, con adaptadores propios
- Zag.js (Chakra): máquinas de estado sin interfaz y adaptadores para React, Vue, Solid, Svelte, Preact y sin marco. `connect` convierte el estado en atributos y manejadores; `normalizeProps` los adapta a cada marco (`onKeyDown` frente a `onKeydown`). Teclado, foco y ARIA en la máquina; el marcado lo pinta cada marco. Las mismas pruebas de Playwright en todos los marcos

### Montar contenido de un marco en un nodo ajeno

Todos los marcos revisados montan un componente en un nodo que les da otro:

- React y Preact: `createPortal` (ya en Spectra-visio y Simulacrum)
- Vue 3: `<Teleport to>` acepta un nodo del DOM; `defer` (3.5) espera a que el destino exista en el mismo ciclo
- Svelte 5: `mount(Componente, { target })` y `unmount`
- Solid: `<Portal mount={nodo}>`; mete un contenedor propio dentro del destino; los eventos siguen el árbol de componentes; solo en el cliente
- Angular: `createComponent(C, { hostElement, environmentInjector })`; el nodo dado pasa a ser el anfitrión; hay que registrar la vista en `ApplicationRef` para la detección de cambios

### Web Components

- React 19 pasa todas las pruebas de Custom Elements Everywhere (antes, un 67 %): propiedades o atributos según exista la propiedad en el elemento, también al generar en servidor. Dato de la época de la beta
- La sombra sigue rompiendo ARIA entre árboles (sección «Web Components y referencias ARIA»). Spectrum Web Components y Red Hat siguen bloqueados en 2026 en casos como `aria-activedescendant`. Con Shadow DOM declarativo, los arreglos por id no funcionan hasta que corre el JavaScript
- Lion (ING) usa el DOM normal en lugar de la sombra por accesibilidad, y pierde el aislamiento de estilos

### Valoración

- Tres formas:
  - Núcleo y capa DOM sin marco, con adaptadores finos (dockview, TanStack Table, Golden Layout virtual)
  - Sin interfaz, con el marcado pintado por cada marco (Zag)
  - Web Components
- Sin interfaz no encaja con un dock: el montaje único, mover nodos con `moveBefore()`, el arrastre y los separadores son trabajo directo sobre el DOM, y la accesibilidad se rehace o se normaliza en cada marco. Sirve como idea para la parte de la cabecera que la app quiera pintar
- Web Components con sombra: no, por ARIA entre árboles. Un elemento personalizado sin sombra, encima de la capa DOM, puede ser una forma más de usarlo desde HTML sin marco
- La primera forma es la que deja la accesibilidad hecha una sola vez y la misma en todos los marcos
- El contrato que sirve a cualquier marco es el de Golden Layout virtual: el dock da un nodo anfitrión por panel y la app monta ahí con su marco. Los cinco marcos revisados lo permiten, así que un adaptador se reduce a ese montaje y a avisos de ciclo de vida
- Los paneles nunca son hijos que el marco pinte dentro del dock: si el dock los moviera, el marco perdería la cuenta de sus nodos
- Probado (`docs/pruebas.md`, 5): con `moveBefore()`, el nodo anfitrión conserva estado, foco y posición del cursor en React, Preact, Vue, Svelte, Solid y Angular, en Chrome y Firefox, y todos siguen respondiendo a clic y teclado. Con `appendChild` se conserva el estado pero se pierde el foco: sin `moveBefore` el dock tiene que devolverlo
- Visto al construir los adaptadores, el 2026-12-18 (`docs/diseno-adaptadores.md`, 6):
  - Solid 2.0.5: `Portal` escucha los eventos en su nodo solo si este queda fuera de la raíz de la app al pintarse; `@solidjs/web` exporta `registerDelegatedContainer` para pedirlo a mano
  - Solid 1.9.21 escucha en el documento principal
  - `createComponent` de Angular avisa de los fallos posteriores (`onError`) desde la 22
  - `zone.js` corre las microtareas al acabar cada evento, también el `blur` síncrono que Chromium manda desde dentro de `insertBefore`
  - Trusted Types: Vue pide la política `vue`; Svelte, `svelte-trusted-html`; Angular, `angular`; Solid, la que le dé la app con `setTrustedTypesPolicy`. Leído en sus paquetes
- Cifras de State of JS 2025: sección «Funciones de dockview-enterprise y pendientes restantes»

Fuentes: https://github.com/mathuo/dockview, https://dockview.dev/docs/releases/migrating/migrating-to-v7, https://golden-layout.github.io/golden-layout/binding-components, https://golden-layout.github.io/golden-layout/frameworks, https://tanstack.com/table/beta/docs/overview, https://tanstack.com/virtual/latest/docs/framework, https://github.com/chakra-ui/zag, https://zagjs.com/overview/introduction, https://vuejs.org/guide/built-ins/teleport, https://svelte.dev/docs/svelte/imperative-component-api, https://docs.solidjs.com/reference/components/portal, https://angular.dev/api/core/createComponent, https://angular.dev/guide/components/programmatic-rendering, https://custom-elements-everywhere.com/, https://frontendmasters.com/blog/react-19-and-web-component-examples/, https://developer.chrome.com/docs/modern-web-guidance/guides/html/accessible-web-components, https://nolanlawson.com/2022/11/28/shadow-dom-and-accessibility-the-trouble-with-aria/, https://lion.js.org/_merged_assets/_static/crossRootAriaLion.pdf, https://2025.stateofjs.com/en-US/libraries/front-end-frameworks/

## Funciones de dockview-enterprise y pendientes restantes

Buscado el 2026-11-27. Documentación de dockview leída página a página; el resto, por resúmenes de búsqueda web.

### Lo que hace cada función de pago (documentación de dockview.dev)

- Varias filas de pestañas (`overflow.mode: 'wrap'`, `maxRows`): la cabecera crece por filas enteras y el contenido se encoge; pasado el tope, al desplegable. En cabeceras laterales, columnas. Reordenar entre filas arrastrando. La página no dice nada de teclado ni de lectores
- Pestañas fijadas (`pinnedTabs`): siempre delante; fuera del desbordamiento normal; las que no caben, en una sección «Pinned» arriba del desplegable; modo `inline` o `separate-row`; solo icono (`compact`); fijar y soltar desde el menú de la pestaña y con Ctrl+Mayús+Intro. Se guarda en el diseño. Sin nada de ARIA
- Desbordamiento avanzado (`overflow.search`, `overflow.mru`): el desplegable pasa a buscador de pestañas con orden por uso reciente, por grupo, que sobrevive al mover el panel de grupo. Es `role="listbox"` con foco móvil, flechas, Inicio, Fin, Intro activa, Escape cierra y devuelve el foco al botón; Tab queda atrapado dentro. Nada sobre anuncios
- Brújula (`dndCompass`): una cruz fija de casillas sobre el grupo bajo el puntero; solo aparecen los destinos posibles; casillas interiores (dividir o meter como pestaña) y exteriores (borde de toda la disposición). Igual con ratón, dedo o lápiz. Nada de teclado
- Guías: líneas de alineación e imán al arrastrar grupos flotantes. Solo una línea en el anuncio
- Grupos acoplados a los bordes (`dockToEdgeGroups`): un borde vacío no ocupa nada; al arrastrar aparece una franja (8 px por defecto) para acoplar ahí; el grupo desaparece al vaciarse. Sin accesibilidad
- Grupos que se esconden en los bordes (`autoHideEdgeGroups`): tira de pestañas en el borde; clic asoma el panel por encima sin mover la rejilla; título con fijar y cerrar; Escape o clic fuera lo esconden; sin pasar el ratón por encima; animación que respeta reducir movimiento. Lo asomado no se guarda. Solo Escape como tecla
- Historial: pila limitada de deshacer y rehacer de la disposición. Sin más detalle publicado
- Teclado (`keyboardNavigation`, de pago): Ctrl+] y Ctrl+[ entre pestañas; F6 y Mayús+F6 entre grupos; Ctrl+Mayús+\ del contenido a las pestañas; Ctrl+Mayús+flechas al grupo vecino por geometría. Acoplar con Ctrl+M en dos fases: flechas eligen grupo e Intro; flechas eligen lado o centro e Intro; Escape retrocede una fase. Ctrl+Mayús+F lo hace flotante. Cada paso se anuncia; pista visible con `aria-hidden`
- Base libre de dockview (página de accesibilidad): `tablist` con `aria-orientation`, `tab` con `aria-selected` y `aria-controls`, `tabpanel` con `aria-labelledby`; grupo `region` con el nombre del panel activo; flotante `dialog` no modal; cerrar con el nombre del panel; dos regiones vivas (educada y urgente) con textos traducibles

### Otras referencias

- VS Code: varias filas con `workbench.editor.wrapTabs`; fijadas en fila aparte (`pinnedTabsOnSeparateRow`, nombre visto solo en un foro)
- Desbordamiento de pestañas:
  - APG, acta del 2026-04-15 (borrador, issue 2438 de w3c/aria-practices): cuatro formas en estudio (pasar a otra línea, desplazamiento horizontal, pasar a vertical, botón «Más…»). Acuerdan ejemplos de desplazamiento horizontal, uno con botones y activación manual y otro sin botones y activación automática. Vertical y «Más…» quedan para después; ARIA no cubre el botón «Más…»
  - Fluent 2: las pestañas no se desplazan ni pasan de línea; las que sobran van a un botón de desbordamiento
  - Evinced: dentro de un `tablist` no van botones, solo pestañas; el botón de desbordamiento va al lado
  - PatternFly: botones de desplazamiento con `aria-hidden`
  - GitLab: un lector puede no enterarse de que se ha añadido una pestaña
- Chrome: búsqueda de pestañas con Ctrl+Mayús+A, abiertas y cerradas hace poco; Ctrl+Mayús+T reabre en orden inverso (últimas 10)
- Visual Studio: acoplar ventanas con el teclado (Win+flechas en flotantes); «Auto Hide» en el menú del título: la ventana sale como pestaña en el borde y asoma al recibir el foco
- JetBrains: Alt+número muestra u oculta cada ventana de herramientas; las tiras de botones se pueden ocultar y reaparecen mientras se mantiene la tecla
- Telerik (WinForms, WPF) y Navisworks: brújula de acoplado parecida
- Arrastre accesible:
  - React Aria: Intro entra en modo arrastre; anuncios en cada paso; solo dentro de la ventana
  - Primer (GitHub): anuncios en región viva; el asa en arrastre lleva `role="application"` para que las flechas no las coja el lector
  - GitHub: el lector se quedaba las flechas; Intro o Escape terminan o cancelan
  - WebAIM: un desplegable con teclado y puntero cumple 2.1.1 y 2.5.7 a la vez

### Panel en el borde y hoja de móvil

- `popover="auto"` se cierra al pulsar fuera y devuelve el foco; `popover="manual"` no. Los dos van a la capa superior
- `<dialog>` no modal (`show()`) no va a la capa superior y cuesta mantenerlo encima. Open UI y Chrome recomiendan `<dialog popover>` para un panel no modal que quede encima, con botón de cerrar visible
- `closedby` (`any`, `closerequest`, `none`): Chrome, Firefox 141; Safari no (WebKit 284592), en Interop 2026
- CloseWatcher: recoge Escape, el botón atrás de Android y el gesto de VoiceOver en iOS; `<dialog>` y `popover` ya lo usan por dentro. Confirmado en Chrome 157 de Android el 2026-11-29 (`docs/pruebas.md`, 11); resto de navegadores sin confirmar
- Hoja de móvil (Nielsen Norman Group): botón de cerrar visible además del asa, que no basta para lector ni teclado. Las bibliotecas difieren: unas atrapan el foco y ocultan el resto con `aria-hidden`, otras no traen accesibilidad. Nada publicado sobre anunciar las alturas de anclaje. Un arrastre que empieza en una lista desplazada mueve la lista hasta que llega arriba

### VS Code: tamaño con teclado

- `workbench.action.increaseViewSize` y `decreaseViewSize` cambian la vista con el foco; sin atajo de serie (fuentes de 2023 y sin fecha)

### State of JS 2025

- 13 002 respuestas, del 2025-09-24 al 2025-11-10; publicado el 2026-02-03
- Medida: proporción de quienes han usado cada marco. Orden sin cambios respecto al año anterior salvo Alpine.js y HTMX, que se cruzan. Solid, en torno al 10 %. Las cifras de los demás están en el gráfico y no salen como texto
- Marcos del gráfico: React, Vue.js, Angular, Preact, Svelte, Alpine.js, Lit, Solid, Qwik, Stencil, HTMX. Media de 2,6 marcos usados por persona

### Restaurar ventanas aparte

- `window.open` necesita activación del usuario y la consume: un gesto abre una sola ventana. Al cargar la página no hay gesto, así que no se reabren solas
- MDN aconseja abrir una ventana cada vez o reutilizar las que hay

### Guardar disposiciones

- `navigator.storage.persist()`: Chrome 55, Edge 79, Firefox 57, Safari 15.2
- Safari borra todo lo que escribe un script (IndexedDB incluido) tras 7 días sin uso, salvo en apps instaladas en la pantalla de inicio. En Safari, `persist()` se concede por heurística

### Idiomas en anuncios y nombres

- `Intl.MessageFormat` (MessageFormat 2) sigue en fase 1 de TC39; sin fecha
- Aislar texto bidireccional: la nota del W3C sobre cadenas pide aislar las cadenas incrustadas, con caracteres de control (FSI…PDI) o con marcado. Ningún navegador probado por el W3C los soporta del todo; Mozilla quitó el aislamiento automático en valores interpolados por resultados raros
- No se encontró nada específico para `aria-label` ni para lectores

### Paneles ocultos montados

- `content-visibility: hidden`: no pinta, conserva el estado de pintado (más rápido de volver que `display: none`) y saca el contenido del árbol de accesibilidad. Sigue ocupando sitio
- Chrome frena los iframes de otro origen con `display: none` o fuera de la vista (sin `requestAnimationFrame` ni `ResizeObserver` mientras tanto); Safari solo frena `requestAnimationFrame`. Sin confirmar en la versión actual

### Zoom al 400 %

- WCAG 1.4.10 exime lo que necesita disposición en dos dimensiones y, en el borrador, las interfaces que deben mantener barras de herramientas a la vista. Cada parte dentro de esa disposición sigue obligada, y lo exento no puede obligar a desplazar en dos direcciones al resto
- Umbral: 320 px CSS de ancho y 256 px CSS de alto

### Espejado de derecha a izquierda

- Material Design: la interfaz es la imagen en espejo; se espejan navegación, menús, márgenes junto a iconos y todo lo que indica avance o tiempo. No se espejan los objetos físicos ni los iconos que dependen de la mano
- Microsoft: avance y retroceso de reproductor iguales en las dos direcciones
- Cloudscape: revisar números, direcciones de correo e iconos de objetos físicos
- Números y texto de izquierda a derecha incrustados siguen de izquierda a derecha

### Valoración

- Ninguna función de pago de dockview publica más accesibilidad que Escape y el listbox del buscador. Dock-v0 las diseña desde cero con lo ya acordado: toda acción también por menú y por teclado, anunciada
- Teclado de dockview, comparado con lo acordado:
  - Acoplar en dos fases (grupo, luego lado) es la orden de mover como lista; coincide con el menú de mover de Spectra-visio y Simulacrum
  - Grupo vecino «por geometría» es lo que el modelo de tessellae calcula sin medir
  - En tessellae iría libre, no de pago
- Desbordamiento: APG no ha cerrado el patrón. Con lo publicado:
  - Las pestañas quedan solas en el `tablist`
  - El botón de desbordamiento va fuera, como botón de menú
  - El buscador de pestañas es un `listbox`
- Varias filas: un `tablist` con varias filas sigue siendo una lista. Las flechas siguen el orden de lectura y no el de las filas; la cabecera que crece no puede tapar el foco (2.4.11)
- Pestañas fijadas: van primero en el mismo `tablist` y se anuncian como fijadas en el nombre o la descripción. Con fila aparte hay que decidir si es una lista o dos
- Brújula y guías: son ayudas al puntero. Su equivalente es el menú de mover, que ya da los mismos destinos
- Borde: grupo escondido como botón con `aria-expanded` en la tira del borde y panel en `<dialog popover>`. Sin pasar el ratón por encima, como dockview. Tecla propia por panel, como Alt+número en JetBrains, por la orden de mostrar
- Hoja de móvil: botón de cerrar visible; atrás de Android y Escape por CloseWatcher con `<dialog>` o `popover`; las alturas de anclaje también como orden con nombre
- Historial: deshacer de la disposición como orden más, con anuncio de qué se deshizo
- Rejilla: no hay patrón propio. Investigada el 2026-12-15 (sección «Rejilla en mosaico»); no es una división anidada en dos ejes, como se dijo aquí
- Ventanas aparte: al recargar no pueden volver solas. Hace falta una orden «Reabrir ventanas» (un gesto por ventana) o volver a dejarlas en la principal
- Guardado: en Safari, lo guardado puede borrarse a los 7 días sin uso. Exportar e importar la disposición como archivo es la copia que no depende del navegador
- Idiomas: sin `Intl.MessageFormat`, los plurales salen de `Intl.PluralRules` y catálogos propios. Los nombres de panel que vienen de la app se aíslan con marcado (`<bdi>` o `dir="auto"`) en lo visible; en anuncios y `aria-label`, sin solución probada
- Paneles ocultos: `content-visibility: hidden` sirve para no pintar lo oculto sin desmontarlo, y saca el contenido del árbol de accesibilidad como debe. El aviso de visible u oculto deja al panel decidir si para algo
- Zoom: con una disposición por anchura en px CSS, el zoom estrecha el ancho CSS y lleva a la vista de móvil sin código aparte
- Espejado: coincide con la investigación anterior. Los iconos de reproductor y de objetos físicos no se espejan; flechas de mover y desplegar sí
- [PENDIENTE] Lo de la sección «Derecha a izquierda» sigue pidiendo alguien que lea árabe o hebreo; las guías de Material, Microsoft y Cloudscape no cubren disposiciones de muelles
- CloseWatcher según MDN (browser-compat-data, leído el 2026-12-11): Chrome 126, Firefox 149, Safari 27.3; Android e iOS como escritorio. En Chrome de Android, probado: `docs/pruebas.md`, 11. [PENDIENTE] Probarlo en Firefox de Android y Safari de iOS cuando haya dispositivo
- Probado (`docs/pruebas.md`, 4): en Chrome, `content-visibility: hidden` frena el `requestAnimationFrame` de los iframes de los dos orígenes; en Firefox, cualquier forma de ocultar lo baja a ~1 fps; WebKit no frena nada. El vídeo arrancado con `play()` sigue en los tres; en Firefox, uno con el atributo `autoplay` se pausa sin evento `pause`
- Elemento personalizado sin sombra: además del precedente de Lion, probado en `docs/pruebas.md`, 12 (2026-12-11). Con `connectedMoveCallback` conserva estado y foco al moverlo con `moveBefore()`, y los id de ARIA se resuelven en un solo árbol
- Aislamiento en anuncios y `aria-label`: probado con NVDA en `docs/pruebas.md`, 13 (2026-12-11). FSI y PDI llegan a NVDA y no cambian lo que se oye; el idioma solo pasa si el nombre es contenido con `lang`

Fuentes: https://dockview.dev/docs/core/panels/multiRowTabs/, https://dockview.dev/docs/core/panels/pinnedTabs, https://dockview.dev/docs/core/panels/advancedOverflow/, https://dockview.dev/docs/core/dnd/dndCompass, https://dockview.dev/docs/core/groups/autoEdgeGroups/, https://dockview.dev/docs/core/groups/autoHideEdgeGroups/, https://dockview.dev/docs/advanced/keyboard, https://dockview.dev/docs/advanced/accessibility, https://dockview.dev/blog/dockview-enterprise/, https://www.w3.org/2026/04/15-aria-apg-minutes.html, https://fluent2.microsoft.design/components/web/react/core/tablist/usage, https://knowledge.evinced.com/components/tablist, https://www.patternfly.org/components/tabs/accessibility, https://gitlab.com/gitlab-org/gitlab-services/design.gitlab.com/-/issues/2853, https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/tabs, https://forum.cursor.com/t/multirows-for-file-tabs/57780, https://www.pcworld.com/article/3632861/4-killer-tab-search-tricks-for-chrome-and-microsoft-edge.html, https://learn.microsoft.com/en-us/visualstudio/ide/customizing-window-layouts-in-visual-studio, https://learn.microsoft.com/en-us/previous-versions/visualstudio/visual-studio-2015/ide/reference/how-to-use-the-keyboard-exclusively?view=vs-2015, https://www.jetbrains.com/help/idea/working-with-tool-windows.html, https://www.telerik.com/products/wpf/documentation/controls/raddocking/features/compass, https://react-aria.adobe.com/blog/drag-and-drop, https://primer.style/accessibility/patterns/drag-and-drop, https://github.blog/engineering/user-experience/exploring-the-challenges-in-creating-an-accessible-sortable-list-drag-and-drop/, https://webaim.org/discussion/mail_message?id=48089, https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/dialog, https://open-ui.org/components/popup.research.explainer, https://caniuse.com/mdn-html_elements_dialog_closedby, https://web-platform-dx.github.io/web-features-explorer/features/dialog-closedby, https://developer.mozilla.org/docs/Web/API/CloseWatcher, https://www.nngroup.com/articles/bottom-sheet/, https://medium.com/vs-code-keybindings/sidebars-panels-and-views-fa7525fa0d8f, https://2025.stateofjs.com/en-US/libraries/front-end-frameworks/, https://developer.mozilla.org/en/docs/Web/API/Window/open, https://developer.chrome.com/blog/user-activation, https://web.dev/articles/persistent-storage, https://webkit.org/?p=14403, https://github.com/tc39/proposal-intl-messageformat, https://www.locize.com/blog/messageformat-2-i18next, https://www.w3.org/TR/2022/DNOTE-string-meta-20220307/, https://www.w3.org/International/tests/repository/html5/bidi-requirements/results-rli-etc, https://bugzilla.mozilla.org/show_bug.cgi?id=1315975, https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility, https://developer.chrome.com/docs/modern-web-guidance/guides/performance/defer-rendering-heavy-content, https://groups.google.com/a/chromium.org/g/blink-dev/c/op-z7fMMmWY, https://bugzilla.mozilla.org/show_bug.cgi?id=1352205, https://www.w3.org/WAI/WCAG22/Understanding/reflow, https://m2.material.io/go/design-bidirectionality, https://learn.microsoft.com/en-us/globalization/input/mirroring, https://cloudscape.design/foundation/core-principles/bidirectionality/

## Otros gestores de docks

Leído el 2026-11-27 en sus README y documentación: FlexLayout, rc-dock, Qt Advanced Docking System, KDDockWidgets, Infragistics Dock Manager, Dear ImGui (docking), egui_dock, AvalonDock, Golden Layout, gridstack.js, Allotment y páginas libres de dockview. Objetivo: funciones que el PRD no tiene.

### Licencias

- FlexLayout MIT (según la barra del repo); rc-dock Apache-2.0; Qt ADS LGPL-2.1; KDDockWidgets GPL-2.0 o GPL-3.0 con licencia comercial aparte; egui_dock MIT; AvalonDock MS-PL; gridstack.js MIT; Allotment MIT
- Infragistics: varias páginas de Dock Manager marcadas «Premium»; licencia sin indicar en la página. Dear ImGui y Golden Layout: sin comprobar

### Lo que tienen y el PRD no

- Estado vacío:
  - dockview: marca de agua cuando no hay paneles o un grupo queda vacío; `closeEmptyGroups` decide si el grupo vacío se quita
  - FlexLayout: contenido propio para un grupo vacío; por defecto se borra
  - Infragistics: oculta divisiones y grupos vacíos, con opción de mostrarlos
  - Qt ADS: zona vacía permitida (3.7)
- Zona central o de documentos:
  - Qt ADS: concepto de widget central (3.6), opcional
  - KDDockWidgets: acoplar al centro o sin centro; pestañas desprendibles en él
  - Infragistics: «document host» para documentos; paneles «solo documento»
  - AvalonDock: documentos frente a ventanas de herramientas, con zonas para herramientas
  - Dear ImGui: nodo central, que puede ser transparente
- Reglas entre paneles:
  - rc-dock: `group`; pestañas de grupos distintos no comparten panel
  - KDDockWidgets: afinidades, que limitan a qué ventana principal va cada panel
  - FlexLayout: `enableDrop`, `enableDock`, `enableClose` por nodo, con valores globales
  - Infragistics: permisos de cerrar, fijar, acoplar y flotar por panel; paneles deshabilitados
- Arrastrar un grupo entero con todas sus pestañas: FlexLayout, Qt ADS, Dear ImGui
- Traer algo de fuera para crear un panel:
  - dockview: `onDidDrop` y `onUnhandledDragOver`; con dedo o lápiz no se puede soltar en zonas HTML5 externas
  - FlexLayout
  - gridstack: `setupDragIn`
- Grupos de pestañas con color, al estilo de Chrome: FlexLayout (con nombre, color, plegar, desagrupar; botón con `aria-expanded`) y dockview (libre)
- Renombrar una pestaña: FlexLayout, con F2
- Decoraciones de pestaña: icono, aviso, marca de modificado (AvalonDock `IsModified`); FlexLayout pone el estado de fijada en el nombre accesible y `aria-keyshortcuts` en las pestañas
- Cabecera en otro lado: dockview (arriba, abajo, inicio, fin, por grupo); Qt ADS pestañas abajo
- Sin cabecera: KDDockWidgets solo pestañas; Dear ImGui cabecera oculta; dockview «grupos sin cabecera» y «pestaña única a todo lo ancho»
- Disposiciones anidadas: FlexLayout (submodelos), dockview (instancias anidadas), gridstack (subrejillas)
- Acoplar dentro de ventanas flotantes, que tienen su propia disposición: Qt ADS, KDDockWidgets
- Prioridad de las zonas (AvalonDock): panel inferior a todo lo ancho (como Rider), laterales a toda la altura (como VS Code) o clásico
- Cambio de tamaño en vivo o al soltar: Qt ADS (`OpaqueSplitterResize`); KDDockWidgets «lazy separator resize»
- Cerrar una pestaña con el botón central del ratón: Qt ADS
- Escape cancela el arrastre, con vista previa: Qt ADS
- Interceptar y cancelar acciones antes de que ocurran: FlexLayout `onAction`; dockview `onWillDrop`; Infragistics, cerrar cancelable
- Deshacer que junta un arrastre en un solo paso: FlexLayout `useUndo`
- Crear el contenido la primera vez que se muestra:
  - rc-dock `loadTab`
  - gridstack, carga perezosa y `renderCB`
  - dockview, «modos de render» (página no leída)
- Guardar y restaurar solo una parte de los paneles: KDDockWidgets
- Atributo para pruebas automáticas en cada elemento: FlexLayout `data-layout-path`
- Temas:
  - FlexLayout: varios incluidos, cambio en ejecución, variables CSS
  - rc-dock: claro y oscuro, variables SCSS, iconos cambiables por clase
  - Infragistics: variables CSS, partes CSS y huecos para cambiar los iconos
  - AvalonDock: muchos temas, también los de Visual Studio
  - Qt ADS: oscuro con detección automática
  - El PRD no habla de temas
- Idiomas: Infragistics toma el `lang` de la página, con inglés de respaldo y paquetes de traducciones
- Teclado:
  - Infragistics: acoplar al borde y dividir; navegador de paneles; separadores a 10 px; Alt+F3 cierra
  - FlexLayout: mapa de teclas que se combina con el de serie, desactivable por tecla, citando WCAG 2.1.4
- Tablero libre (gridstack): widgets colocados en una rejilla con imán; modos compactar y flotar; columnas según el ancho; impresión con saltos de página. Sin teclado ni ARIA en el README
- Allotment: divisores sacados del splitview de VS Code, para React; plegar al llegar al mínimo, anidar y guardar tamaños. Sin teclado ni ARIA en el README

### Valoración

- Accesibilidad: solo FlexLayout e Infragistics documentan teclado y ARIA. Ninguno publica un separador con menú ni con valor en texto
- Sin hueco en el PRD: maximizar, bloquear, ventanas aparte, historial, varias filas, fijadas, borde, flotantes y guardado. Las perspectivas de Qt ADS son las disposiciones propias
- Huecos reales, cada uno con la versión accesible que pediría tessellae:
  - Estado vacío: qué se ve sin paneles o con un grupo vacío. Es contenido con nombre y enfocable, con la orden de abrir paneles
  - Zona de documentos: una zona central que no desaparece, donde van los paneles declarados documento. Encaja como contenedor del árbol con reglas
  - Reglas entre paneles: qué paneles pueden compartir grupo, ventana o zona. Amplía «cada panel declara en qué contenedores puede vivir». El menú de mover solo ofrece destinos válidos
  - Mover un grupo entero, también por menú y por teclado
  - Traer de fuera: soltar algo (un archivo, un elemento de la app) para crear un panel, con equivalente sin arrastre, la orden «abrir aquí». Con dedo no llega desde fuera de la página
  - Grupos de pestañas con nombre, y color solo como ayuda (alto contraste)
  - Renombrar pestaña con F2, si el panel lo permite
  - Decoraciones de pestaña (icono, modificado, aviso) en el nombre o la descripción accesible, no solo dibujadas
  - Cabecera arriba, abajo, al inicio o al fin; sin cabecera o con pestaña única. Sin cabecera, el menú del grupo sigue alcanzable con teclado y con un botón
  - Disposiciones anidadas: un panel que contiene otro dock. F6 y los anuncios tienen que saber en qué nivel están
  - Disposición propia dentro de una ventana flotante
  - Prioridad de las zonas en la presentación por zonas
  - Cambiar el tamaño en vivo o al soltar, por si el contenido es pesado (vídeo)
  - Interceptar y cancelar órdenes antes de aplicarlas (la app pregunta antes de cerrar un documento modificado)
  - Un arrastre es un solo paso del historial
  - Crear el contenido la primera vez que se muestra y desde ahí mantenerlo montado
  - Guardar o restaurar solo algunos paneles
  - Atributo estable para pruebas automáticas
  - Temas: variables CSS; claro, oscuro y el del sistema; alto contraste; iconos cambiables
  - Idioma tomado de `lang` del documento
  - Cerrar con el botón central del ratón
- `aria-keyshortcuts` en pestañas y botones, como FlexLayout, para que el lector anuncie los atajos del juego completo
- El tablero libre de gridstack es otra familia: widgets con imán en una rejilla, sin pestañas. Cabría como otra presentación sobre el mismo árbol; ninguna biblioteca de esa familia publica teclado ni ARIA
- Imprimir (gridstack) es del contenido de cada panel; el dock solo decidiría qué se ve al imprimir

Fuentes: https://github.com/caplin/FlexLayout, https://github.com/caplin/FlexLayout/blob/master/docs/accessibility.md, https://github.com/ticlo/rc-dock, https://github.com/githubuser0xFFFF/Qt-Advanced-Docking-System, https://github.com/KDAB/KDDockWidgets, https://www.infragistics.com/products/ignite-ui-web-components/web-components/components/layouts/dock-manager, https://github.com/ocornut/imgui/wiki/Docking, https://github.com/Adanos020/egui_dock, https://github.com/Dirkster99/AvalonDock, https://dockview.dev/docs/core/watermark, https://dockview.dev/docs/core/dnd/external, https://dockview.dev/docs/core/locked, https://dockview.dev/docs/core/panels/headerPosition, https://dockview.dev/docs/overview/licence, https://golden-layout.github.io/golden-layout/, https://github.com/gridstack/gridstack.js, https://github.com/johnwalley/allotment

## Atajos de teclado

Buscado el 2026-12-12, para los atajos de serie (`docs/spec-dom.md`, 11). Sobre todo hilos de errores y copias antiguas de código; la prueba 14 (`docs/pruebas.md`) comprueba en el navegador lo que aquí no está confirmado.

### Navegadores

- Chrome: `IsReservedCommandOrKey` en `browser_command_controller.cc` llama a `IsReservedCommand`, que ahora está en `accelerator_table.cc` (lista `kReservedCommandIds`). Cotejado el 2026-12-14 con la rama `main` de Chromium. Reserva:
  - cerrar pestaña, cerrar ventana, nueva pestaña, nueva ventana, ventana privada y ventana aislada (`IDC_NEW_ISOLATED_WINDOW`, nueva frente a la copia antigua)
  - reabrir la pestaña cerrada, pestaña siguiente y anterior, recorrer pestañas adelante y atrás (`IDC_CYCLE_TO_NEXT_TAB` y `IDC_CYCLE_TO_PREV_TAB`, nuevas frente a la copia antigua), y salir
  - Nada reservado en las ventanas de app (`TYPE_APP` y `TYPE_APP_POPUP`). A pantalla completa, solo pantalla completa y salir. En Linux, tampoco lo que el usuario tenga como atajo de edición de texto
  - En la tabla de aceleradores, F6, Mayús+F6 y Ctrl+F6 son de Chrome (paneles siguiente y anterior, y foco en la página), pero no están reservados: la página puede quedárselos, como midió la prueba 14. Ctrl+Mayús+F6 no está en la tabla
  - Fuentes, espejo de GitHub: https://github.com/chromium/chromium/blob/main/chrome/browser/ui/browser_command_controller.cc, https://github.com/chromium/chromium/blob/main/chrome/browser/ui/accelerator_table.cc
- Chrome a pantalla completa: todo llega a la página salvo pantalla completa y salir (revisión de 2017). Keyboard Lock captura también las reservadas, pero solo en pantalla completa iniciada por script y solo en Chromium
- Firefox: hay teclas marcadas como reservadas y una preferencia, `permissions.default.shortcuts`, para las demás. No hay documento de Mozilla con la lista (bug 1052569)
- Safari: Cmd+N, Cmd+T, Cmd+W y Cmd+Q fuera del alcance de la página, según hilos de WebKit y Mozilla; sin documento de Apple
- F6: en Windows, Chrome, Firefox y Edge lo usan para recorrer sus propias partes. Matt King, en la lista de la APG (2020): F6 sin modificador no es buena elección por ese choque; se habló de Ctrl+F6 o Cmd+F6. Sin resolución en lo encontrado
- `accesskey`: Alt+Mayús+tecla en Firefox para Windows y Linux; Alt en Chrome; Ctrl+Option en Mac (tabla de W3Schools)
  - Cotejado con MDN el 2026-12-14 (página modificada el 2026-04-17; https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/accesskey): Firefox en Windows, Alt+Mayús+tecla; Edge en Windows, Alt+tecla; en Mac, Ctrl+Option+tecla (Firefox también Ctrl+Alt+tecla). La tabla leída llegó aplanada: la columna de Linux y la fila de Chrome no se pudieron asignar con certeza

### Sistemas y distribuciones de teclado

- Windows lee Ctrl+Alt como AltGr: Ctrl+Alt+letra escribe caracteres en muchas distribuciones (Wikipedia, AltGr; Microsoft Terminal, PR 2235). En la página, AltGr y Ctrl+Alt llegan los dos con `ctrlKey` y `altKey`
- Windows puede cambiar de idioma del teclado con Alt+Mayús. [PENDIENTE] sin fuente buscada; lo mide la prueba 14
- macOS: Ctrl+flechas son de Mission Control por defecto y no llegan a la aplicación (Parallels; bug 1976320 de Mozilla). Option+letra escribe caracteres
- Letras: comparar por `key` y, si no es una letra latina, por `code` (como VS Code con los códigos de tecla). Las teclas no imprimibles nunca deben coincidir con un atajo de letra (hilos de Caotang y de Claude Code)
- Los signos `[`, `]`, `\` y `` ` `` cambian de sitio entre distribuciones
- `navigator.keyboard.getLayoutMap()` dice qué escribe cada tecla en la distribución del usuario; solo Chromium
- VS Code usa Mayús+Alt+letra de serie en Windows (Mayús+Alt+F, formatear) y otra cosa en Linux (Ctrl+Mayús+I)

### Lectores de pantalla

- Modificador: Insert o Bloq Mayús en NVDA, JAWS, Narrador (las dos por defecto) y Orca (Insert en el modo de escritorio, Bloq Mayús en el de portátil). VoiceOver en Mac: Ctrl+Option
- En modo exploración, NVDA usa las letras solas para moverse; la app recibe las teclas en modo foco (AFB, 2024)
- Si chocan, gana el lector. Cada lector tiene una orden para pasar la siguiente tecla a la página (JAWS: Insert+3), pero no todos los usuarios la conocen (Adrian Roselli, enero de 2026)
- APG, «Developing a Keyboard Interface», sección «Assigning Keyboard Shortcuts» (leída el 2026-12-14; https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/):
  - Sistema operativo: evitar cualquier modificador con Tab, Intro, Espacio o Escape; la tecla meta (Windows o Cmd) con cualquier otra tecla; Alt con una tecla de función
  - Tecnología de apoyo: evitar Bloq Mayús, Insert o Bloq Despl con cualquier otra tecla, y en macOS Ctrl+Option con cualquier otra
  - Navegador: sobre todo no chocar con la barra de direcciones, la barra de notificaciones, recargar, marcadores e historial, y buscar
  - Choque intencionado aceptable si la función de la app es frecuente y parecida a una del navegador, el usuario rara vez usa la del navegador y esta tiene otro camino eficiente
  - Dos partes de la sección están sin terminar en la propia página («... to be continued ...»)
- MDN, `aria-keyshortcuts`: evitar letras solas y las combinaciones habituales de los lectores

### WCAG

- 2.4.11: si el usuario puede mover un contenido, solo cuenta su posición inicial. El autor responde de que, en esa posición, no tape lo que recibe el foco (Understanding 2.4.11)

### Valoración

- Ctrl+letra choca con el navegador y con el contenido; Ctrl+Alt es AltGr; Alt+letra abre menús del navegador; Option+letra escribe en Mac. Queda Alt+Mayús+tecla en Windows y Linux, con el choque de `accesskey` en Firefox, y Ctrl+Mayús+tecla en Mac
- Decidido por mykl el 2026-12-12 con esto: `docs/spec-dom.md`, 11

Fuentes: https://chromium.googlesource.com/chromium/src/+/304e59b/chrome/browser/ui/browser_command_controller.cc, https://codereview.chromium.org/2636013002/patch/120001/130001, https://bugzilla.mozilla.org/show_bug.cgi?id=1052569, https://bugs.webkit.org/show_bug.cgi?id=13031, https://lists.w3.org/Archives/Public/public-aria-practices/2020Sep/0012.html, https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface, https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/accesskey, https://www.w3schools.com/tags/att_accesskey.asp, https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-keyshortcuts, https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html, https://en.wikipedia.org/wiki/AltGr_key, https://github.com/microsoft/terminal/pull/2235, https://github.com/nattiini45/caotang/issues/189, https://github.com/anthropics/claude-code/issues/93354, https://kb.parallels.com/116171, https://bugzilla.mozilla.org/show_bug.cgi?id=1976320, https://code.visualstudio.com/docs/reference/default-keybindings, https://adrianroselli.com/2026/01/brief-note-on-application-keyboard-shortcuts.html, https://afb.org/aw/spring2024/getting-started-nvda-web-accessibility, https://lists.w3.org/Archives/Public/w3c-wai-ig/2020AprJun/0010.html, https://support.microsoft.com/en-US/accessibility/windows/narrator/welcome-to-the-new-standard-keyboard-layout-for-narrator, https://help.gnome.org/users/orca/stable/howto_the_orca_modifier.html

## Rejilla en mosaico

Leído el 2026-12-15 en el código y la documentación de cada proyecto, rama principal; egui_tiles 0.19.0.

### Cómo lo hacen otros

- egui_tiles (MIT o Apache-2.0; `src/container/grid.rs`, `src/behavior.rs`):
  - Hijos en una sola lista, por filas; la columna y la fila de cada uno salen de su posición. Ninguno ocupa más de una celda
  - Un reparto por columna y otro por fila (`col_shares`, `row_shares`): mover un separador cambia la columna o la fila entera
  - Columnas fijas (`Columns(n)`) o automáticas (`Auto`), de serie. Las automáticas se calculan con el espacio y los paneles visibles, buscando celdas de 4:3 y pocas vacías; con 4 paneles o más, nunca una columna menos que paneles, para no dejar uno solo en la segunda fila
  - Un panel oculto no ocupa celda: los siguientes se corren
  - Quitar un panel deja un hueco; los huecos se cierran cuando son tantos como filas o columnas (el menor de los dos)
  - Soltar sobre una celda ocupada: si el panel viene de la misma rejilla, se cambian de sitio; si viene de fuera, entra delante y los demás se corren. Sobre un hueco, lo llena (`src/tree.rs`)
  - Doble clic en el separador: iguala las dos columnas o filas vecinas. Arrastrar más allá del mínimo encoge las siguientes
  - El redimensionado que se lee en `grid.rs` es solo con puntero
- Rerun, sobre egui_tiles: `Grid` con `grid_columns`, `column_shares` y `row_shares`; sin `grid_columns`, automática
- VS Code (MIT; `gridview.ts`, `trySet2x2`): árbol de divisiones. Solo si son exactamente 2 × 2 hojas y los cortes están alineados, enlaza los dos separadores y se mueven juntos, con un asa en la esquina
- Grafana, «Auto grid»: ancho mínimo de columna, máximo de columnas (hasta 10; 3 de serie en el esquema) y alto de fila; el usuario no cambia el tamaño de un panel suelto. Separada de «Custom», la rejilla con posiciones a mano
- tmux, disposición `tiled`: reparte los paneles por igual en filas y columnas, con mínimo y máximo de columnas
- split-grid: separadores sobre pistas de CSS Grid, por columna y por fila, con mínimo y máximo por pista; sin teclado ni ARIA en su código
- WPF, `GridSplitter`: un separador por columna o fila de la rejilla, con paso de teclado (`KeyboardIncrement`)

### Patrón accesible

- APG, Grid: es un widget compuesto, con una sola parada de Tab y las flechas para pasar de celda en celda. La propia APG avisa de que es más fácil de hacer y de usar si lo de dentro no necesita las flechas
- APG, Window Splitter: separador entre dos partes, con el valor y el nombre de la principal. No habla de separadores que afecten a más de dos paneles
- ARIA 1.2: `aria-controls` admite una lista de ids; con varios separadores enfocables, cada uno debería llevar nombre
- WCAG 2.5.7: cambiar el tamaño necesita una forma con un solo puntero sin arrastrar

### Valoración

- No es una división en dos ejes. Con divisiones anidadas cada fila tiene sus propios cortes; aquí las columnas son comunes a todas las filas, y su número puede cambiar con el ancho sin tocar el árbol. VS Code tiene que enlazar separadores aparte, y solo para 2 × 2
- Tampoco es el tablero: en el tablero las celdas las pone el usuario, hay huecos y el alto crece; en el mosaico la celda sale del orden y todo el espacio se reparte
- `role="grid"` no sirve: los paneles usan las flechas para sí. Encaja lo que ya hay: grupos con nombre, en el DOM en orden de lectura, y separadores de la APG
- Un separador por cada corte entre columnas y entre filas, con nombre propio de la columna o la fila, y `aria-controls` a todos los grupos que cambia. Es una extensión nuestra del patrón; oído con NVDA el 2026-12-15: el nombre se entiende por el número, y las flechas no llegan al separador en modo exploración (`pruebas.md`, 20)

Fuentes: https://github.com/rerun-io/egui_crates/tree/main/crates/egui_tiles, https://ref.rerun.io/docs/python/0.16.0/common/blueprint_apis/index.html, https://ref.rerun.io/docs/cpp/main/container__blueprint_8hpp_source.html, https://github.com/microsoft/vscode/blob/main/src/vs/base/browser/ui/grid/gridview.ts, https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/create-dashboard/, https://grafana.com/docs/grafana/v12.4/as-code/observability-as-code/schema-v2/layout-schema/, https://github.com/tmux/tmux/blob/master/tmux.1, https://github.com/nathancahill/split/tree/master/packages/split-grid, https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.gridsplitter, https://www.w3.org/WAI/ARIA/apg/patterns/grid/, https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/, https://www.w3.org/TR/wai-aria-1.2/, https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html

## Docks anidados

Buscado el 2026-12-17, para la séptima ronda (`docs/diseno-presentaciones.md`, 10).

- dockview, página «Nested instances»: son instancias independientes, una dentro de un panel de otra. Para soltar entre ellas, la app hace de puente con `onUnhandledDragOver` y `onDidDrop`
- FlexLayout:
  - README y ejemplo `Sublayout.tsx`: los submodelos van en `subLayouts`, dentro del mismo modelo, y una pestaña apunta a uno con `subLayoutId`. El ejemplo dice que se puede arrastrar de fuera a dentro
  - #497 (2025, cerrado por inactividad): con un FlexLayout dentro de otro, los eventos de arrastre del de fuera tapan los del de dentro
  - #437 (cerrado por inactividad): propuesta para arrastrar de fuera a dentro y volver con el menú de la pestaña
- APG, Tabs: la página no menciona pestañas anidadas
- WebAIM, lista de correo (resumen de búsqueda, sin leer el mensaje): las pestañas de dentro van en su propia `tablist`; si no, el lector cuenta mal
- Sin encontrar pauta sobre cómo anunciar el nivel de unas pestañas dentro de otras, ni si Qt ADS o KDDockWidgets admiten un dock dentro de un panel

### Valoración

- El mismo árbol para todos los niveles evita el puente entre instancias y el choque de eventos de #497: ya decidido en `spec.md`, 1

Fuentes: https://dockview.dev/docs/core/nested, https://github.com/caplin/FlexLayout/blob/master/README.md, https://github.com/caplin/FlexLayout/blob/master/examples/sublayout/Sublayout.tsx, https://github.com/caplin/FlexLayout/issues/497, https://github.com/caplin/FlexLayout/pull/437, https://www.w3.org/WAI/ARIA/apg/patterns/tabs/, https://webaim.org/discussion/mail_message?id=35803

## Guardado persistente

Buscado el 2026-12-17, para el paso 5 (`docs/diseno-ajustes.md`). Resúmenes de búsqueda, sin leer las páginas enteras.

- Firefox: `persist()` pregunta al usuario con una ventana propia; llegó en Firefox 55 (Mozilla 1309123)
- Chrome y la mayoría de los basados en Chromium deciden solos, sin preguntar (web.dev)
- web.dev aconseja pedirlo tras un gesto del usuario y no al cargar la página, porque el navegador puede preguntar
- Safari: sin fuente sobre si pregunta; desde Safari 15.2
- `persist()` da `true` si se concede y el almacenamiento pasa a persistente (MDN)
- IndexedDB con varias pestañas: una conexión abierta bloquea el cambio de versión de otra (`blocked`); se evita cerrando la conexión al recibir `versionchange` (MDN; W3C IndexedDB). Sin fuente sobre escrituras de dos pestañas al mismo registro
- `[PENDIENTE: comprobar en el Firefox real de mykl cómo sale la pregunta de persist() y si necesita gesto]`

Fuentes: https://web.dev/articles/persistent-storage, https://bugzilla.mozilla.org/show_bug.cgi?id=1309123, https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist, https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event, https://www.w3.org/TR/2025/WD-IndexedDB-3-20250731/

## Herramientas de compilación y pruebas

Buscado el 2026-12-12, para el diseño de la implementación (`docs/diseno.md`). Resúmenes de búsqueda; guías secundarias salvo las páginas de Vitest y tsdown.

- tsdown: empaquetador de bibliotecas sobre Rolldown, heredero de tsup y compatible con sus opciones. Sigue en 0.x (0.22 a mediados de 2026): las versiones menores pueden romper. Declaraciones con Oxc si se activa `isolatedDeclarations`; si no, con el compilador de TypeScript
- tsup: el más usado en las guías de 2026; las cifras de descargas no coinciden entre fuentes
- Vite en modo biblioteca: pensado para bibliotecas de componentes que quieren servidor de desarrollo; trae dependencias que una biblioteca no necesita
- Vitest 4: modo navegador estable. El proveedor va en un paquete aparte (`@vitest/browser-playwright`); con Playwright, Chromium, Firefox y WebKit, cada uno como instancia. No sustituye a las pruebas de extremo a extremo: cambia dónde corren las pruebas
- Angular: las bibliotecas se publican en compilación parcial (`compilationMode: 'partial'`), con ng-packagr; los decoradores pasan a campos estáticos al compilar. Sin encontrar cómo sacar esa salida con `tsc` solo. Buscado el 2026-12-12
- CSS y `sideEffects: false`: webpack puede tirar un `import` de CSS de un paquete marcado sin efectos; la salida habitual es `"sideEffects": ["**/*.css"]`, con casos en que no basta y el aviso de que Vite no lee ese campo del proyecto. Issues de webpack y SvelteKit, buscado el 2026-12-12
- Simulacrum, en local: espacio de trabajo de pnpm con `packages/*`, TypeScript 7.0.2, Vitest 5.1.0, Vite 8 solo en la app y `tsc` para comprobar tipos (`0_draft\simulacrum`)

### Valoración

- Una biblioteca que publica ESM y declaraciones no necesita empaquetador: `tsc` basta y evita depender de una herramienta en 0.x
- Decidido por mykl el 2026-12-12 con esto: `docs/diseno.md`, 2, 3 y 4

Fuentes: https://www.tsdown.dev/guide/faq, https://main.tsdown.dev/guide/migrate-from-tsup, https://www.pkgpulse.com/guides/best-typescript-build-tools-2026, https://www.pkgpulse.com/guides/rollup-vs-vite-2026, https://vitest.dev/guide/browser/, https://vitest.dev/guide/browser/playwright, https://voidzero.dev/posts/announcing-vitest-4, https://www.infoq.com/news/2025/12/vitest-4-browser-mode, https://angular.dev/tools/libraries/creating-libraries, https://angular.dev/tools/libraries/angular-package-format, https://angular.dev/reference/configs/angular-compiler-options, https://github.com/webpack/webpack/issues/6571, https://github.com/sveltejs/kit/pull/10691, https://webpack.js.org/guides/tree-shaking/
