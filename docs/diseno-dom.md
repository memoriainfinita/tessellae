---
created: 2026-12-12
last_updated: 2026-12-12
---

# tessellae — diseño concreto de la capa DOM

Paso 2 del orden de construcción (`diseno.md`, 6): la capa DOM con la presentación libre (pestañas y divisiones), el estado vacío, el panel de fallo y la impresión. A partir de `spec-dom.md`, `diseno.md` y `diseno-nucleo.md`. «mykl»: aceptado por mykl el 2026-12-12.

## 1. Huecos del núcleo

- Un método por orden del catálogo: `dock.commands.panel.move(args, opciones)`. No `dock.panel.move`, porque `dock.history` ya existe (mykl; `diseno.md`, 7)
- `dock.setInstanceState(instancia, estado)`: fuera del catálogo y del historial, permitido con la disposición bloqueada, guardado agrupado (mykl; `spec.md`, 2)

## 2. Forma de `@tessellae/dom`

- Archivos (mykl):
  - `mount.ts`: `mountDock`
  - `view.ts`: el estado compartido de la vista, el teclado y el foco (mykl, 2026-12-12; 9)
  - `render/`: `reconcile.ts`, comparación por id y movimiento con `moveBefore()`, reserva `insertBefore`; `tree.ts`, el árbol de la disposición (mykl, 2026-12-12; 9)
  - `views/`: pestañas, separador, anfitrión, estado vacío y fallo
  - `menu/`, `keys.ts`, `focus.ts`, `announce.ts`, `messages.ts`, `measure.ts`, `tooltip.ts`, `print.ts`, `styles.css`, `types.ts` (mykl; `tooltip.ts`, mykl, 2026-12-12; 9)
- Tipo de la capa DOM: `PanelType` con `create(ctx)`, que puede devolver una promesa (mykl; `diseno.md`, 7)
- Contexto: nodo anfitrión, id, estado, `setState`, `setTitle`, `setIcon`, `setDecorations` (modificado, aviso), `AbortSignal` y el dock (mykl; `spec.md`, 2)
- Lo que devuelve `create`, todo opcional: `visible(sí/no)`, `beforeMove` y `afterMove`, `close()`, `dispose()` (mykl; `spec.md`, 2)
- `beforeMove` y `afterMove` solo cuando el movimiento recarga: sin `moveBefore()` o a otra ventana; un solo par para los dos casos (mykl; `spec-dom.md`, 1)
- Título, icono y decoraciones que da la app: datos de la vista, sin guardar. El nombre que pone el usuario al renombrar manda (mykl)

## 3. Renderizador

- El `tabpanel` es del dock y lleva dentro el anfitrión de la app (mykl; `spec-dom.md`, 3)
- Instancias fuera de la disposición activa: siguen montadas en un contenedor aparte, con `content-visibility: hidden` e `inert` (mykl; `spec.md`, 2)
- Pintado agrupado en una microtarea tras cada cambio de estado, no por fotograma (mykl)
  - Lo que sobra en un padre se aparca al final del pintado, y solo si ningún otro padre lo tomó: así un panel que cambia de grupo se mueve una vez y, sin `moveBefore()`, recibe un solo par `beforeMove`/`afterMove`. Al probarlo llegaban dos (`packages/dom/test/review.test.ts`, 2026-12-12)
  - En los navegadores de Playwright, Chromium 160 y Firefox 162 tienen `moveBefore()`; WebKit 27.2 va por la reserva (`packages/dom/test/review.test.ts`, 2026-12-12)
- Tamaños calculados desde arriba con la consulta pura `resolveSizes`, aplicados con `element.style` (mykl; `diseno.md`, 2)
- El separador ocupa 1 px; su zona de agarre sobresale sin ocupar sitio (mykl; `spec-dom.md`, 3)
- `ResizeObserver` sobre el contenedor: `setViewport` con anchura y altura lógicas (mykl; `diseno.md`, 7)
- El renderizador declara qué raíces sabe pintar; hasta el paso 4, «Mover…» ofrece solo grupo, al lado y zona. El núcleo sigue completo (mykl; `diseno.md`, 6)

## 4. Teclado y foco

- F6 en fase de captura sobre el contenedor, para que llegue aunque el panel pare el evento; el resto de atajos, solo con el foco en un control del dock (mykl; `spec-dom.md`, 11)
- Acorde de dos pasos: el segundo se espera hasta la siguiente tecla, sin temporizador; Escape lo cancela (mykl)
- F6 lleva al último elemento enfocado dentro del grupo si sigue ahí; si no, a la pestaña activa (mykl)
- Paradas de Tab: una por lista de pestañas (foco itinerante), una por separador, luego el contenido (mykl; `spec-dom.md`, 3)
- Nombre de cada lista de pestañas: hasta tres nombres de sus paneles y «y N más», del catálogo de textos (mykl)
- Separador: flechas, 1/50 de la división con un mínimo de 8 px; Mayús, 1/10 (mykl; `spec-dom.md`, 3)
- Separador: `aria-valuenow` en porcentaje del lado de inicio; `aria-valuetext` con nombre y valor (mykl; `spec-dom.md`, 3)
- Separador: pulsaciones seguidas en un solo paso del historial, cerrado al salir del separador (mykl; `diseno-nucleo.md`, 1)

## 5. Contenedores del paso 2

- Pestañas enteras: las tres formas de desbordamiento, fijadas en fila aparte, grupos de pestañas con nombre, color y plegado, cabecera en los cuatro lados o sin ella con botón de menú del grupo, F2 para renombrar, botón central para cerrar (mykl; `spec-dom.md`, 3; `diseno.md`, 6)
- Menús propios con el patrón de la APG, en `popover` y colocados con JS, espejados en derecha a izquierda; sin anclaje de CSS (mykl)
- Menús de pestaña, de grupo, de separador y «Abrir panel», con los desconocidos como «no disponible» (mykl; `spec.md`, 2)
- «Mover…» con submenús; al recorrer un destino, su contorno como vista previa (mykl; `spec-dom.md`, 3)

## 6. Anuncios y textos

- Rechazos anunciados solo si vienen de una acción del usuario (mykl)
- `ariaNotify()`, con una región `status` oculta por dock como reserva; los de la misma microtarea se juntan en uno (mykl; `spec-dom.md`, 5)
- Catálogo de funciones: inglés de serie; la app sustituye las claves que quiera (mykl; `diseno.md`, 7)
- Nombres de panel en `<span dir="auto" lang>`: el idioma de `mountDock`, salvo `setTitle(texto, { lang })` (mykl; `spec-dom.md`, 3)

## 7. Impresión

- `@media print`; `beforeprint` marca los paneles que la app elige (mykl; `spec-dom.md`, 8)

## 8. Pruebas

- Vitest en modo navegador con Playwright, en Chromium, Firefox y WebKit, con axe-core (mykl; `diseno.md`, 4)
- `packages/ensayo` con Vite y paneles HTML sin marco (mykl; `diseno.md`, 6)
- Navegadores de Playwright descargados para el espacio de trabajo, varios cientos de MB (mykl)

## 9. Decisiones al construir

Surgidas al construir `packages/dom` y aceptadas por mykl el 2026-12-12.

- Cambios en el núcleo: zona de documentos vacía en F6, en el vecino y en los tamaños; F6 sin los grupos tapados; consultas `sizes` y `layoutName` (mykl, 2026-12-12; `diseno-nucleo.md`, 5)
- Modo enfoque: como maximizar el grupo activo; F6 y la impresión solo con el grupo visible (mykl, 2026-12-12; `spec-dom.md`, 4)
- Chips de los grupos de pestañas en su propia fila de botones, fuera de la lista de pestañas, porque dentro el ARIA no sería válido (mykl, 2026-12-12)
- La × de cerrar es solo para el puntero y está oculta al lector; con teclado se cierra con Supr o desde el menú (mykl, 2026-12-12)
- Desbordamiento en modo menú: las pestañas se desplazan con la barra oculta y aparece «More» (mykl, 2026-12-12)
- Inicio y Fin en el separador encogen y crecen todo lo que permite cada lado (mykl, 2026-12-12)
- Un panel sin nada enfocable lleva `tabindex="0"` (mykl, 2026-12-12)
- Tooltips propios según WCAG 1.4.13 en la ×, los nombres recortados, «More» y ⋯, en lugar de `title` (mykl, 2026-12-12; `spec-dom.md`, 3)
- Botón del separador visible cuando tiene el foco, que abre su menú, además de Mayús+F10 (mykl, 2026-12-12; `spec-dom.md`, 3)
- Nombres de panel con el `lang` de `mountDock`; `MountedDock` cambia idioma y textos en marcha con `setLanguage` y `setMessages`, y los textos que son funciones se vuelven a llamar (mykl, 2026-12-12; `diseno.md`, 7)
- Archivos como en 2: `measure.ts` y `render/` aparte de `view.ts` (mykl, 2026-12-12)
- Cerrar un panel sin `close` es síncrono; `pending` solo cuando el panel tiene que preguntar (mykl, 2026-12-12; `diseno.md`, 7)
- Grupos de pestañas: ocho colores con nombre, con variables `--tsl-group-*` que la app puede cambiar; nombre de serie «Group N» (mykl, 2026-12-12)
  - Cada color con su valor claro y oscuro (`light-dark()`), con 3:1 como mínimo sobre el fondo del dock en los dos (WCAG 1.4.11); la primera versión, de un solo valor, no llegaba en todos (el amarillo sobre blanco, hacia 2,9:1). Lo comprueba `packages/dom/test/decisions.test.ts` (2026-12-12)
- Elegir un elemento desactivado de un menú con la disposición bloqueada anuncia que está bloqueada (mykl, 2026-12-12; `spec-dom.md`, 3)
- Huecos del PRD cerrados tras revisarlo entero, aceptados por mykl el 2026-12-12:
  - Menú del separador con «Agrandar» y «Encoger», que dejan el menú abierto (`keepOpen`); el paso es una décima de la división, 8 px como mínimo (`spec-dom.md`, 3)
  - `aria-controls` del separador también cuando su lado principal es una división (`spec-dom.md`, 3)
  - Reordenar pestañas desde «Mover…»: el núcleo ofrece destinos `group` con `index` en el propio grupo; el índice cuenta las demás pestañas (`diseno-nucleo.md`, 5; `spec-dom.md`, 3)
  - Atajos visibles en los menús y `aria-keyshortcuts` en las pestañas con Dock+1…9; distribución leída con `getLayoutMap()` al montar y al volver el foco a la ventana; nombres de teclas en `messages.keyNames` (`spec-dom.md`, 11)
  - Un segundo «cerrar» mientras la app decide recibe la misma respuesta pendiente, sin volver a preguntar; lo hace el núcleo (`spec-dom.md`, 9)
  - Iconos del dock cambiables con `dockIcons` (`close`, `groupMenu`, `separatorMenu`) (`spec-dom.md`, 8)
  - Números y plurales del catálogo inglés con `Intl` (`spec-dom.md`, 5)
  - Fijadas en la misma fila como preferencia `pinnedTabs: 'row' | 'inline'`, de serie `row` (`spec-dom.md`, 3)
  - Pestaña única como modo por grupo, `singleTab`, con la orden `group.singleTab`; en el menú del grupo, casilla «Show only the active tab» (`spec-dom.md`, 3)
  - Los elementos de menú que se encienden y apagan son `menuitemcheckbox` (modo enfoque, pestaña única); los de elegir uno entre varios siguen como `menuitemradio`
  - Ensayo con un vídeo hecho de un lienzo, sin descargas, y un widget de terceros con su propio shadow DOM y escucha en el documento (`prd.md`, paneles difíciles)
