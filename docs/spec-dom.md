---
created: 2026-12-11
last_updated: 2026-12-11
---

# tessellae — spec de la capa DOM

Paso 3 del TODO de `state.md`, a partir de `docs/prd.md`, `docs/spec.md`, `docs/pruebas.md`, `docs/investigacion.md` y el lienzo. «mykl» sin fecha: decidido con mykl el 2026-12-11.

## 1. Forma y montaje

- Capa DOM sin marco: presentaciones, teclado, accesibilidad y arrastre, hechos una vez para todos (`prd.md`, Empaquetado)
- Sin Shadow DOM (`state.md`, Preferences [empaquetado])
- El dock da un nodo anfitrión por instancia y la app monta ahí con su marco; los paneles nunca son hijos que el marco pinte dentro del dock (`prd.md`, Empaquetado)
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

## 3. Contenedores

### Pestañas

- Patrón de pestañas de la APG: `tablist`, `tab`, `tabpanel`; `aria-controls` en la pestaña, `aria-labelledby` en el panel; `aria-selected`; lista con nombre; `tabindex="0"` en el panel sin nada enfocable (`investigacion.md`, Patrones accesibles)
- Activación manual: las flechas mueven el foco; Intro o Espacio activan. Con activación automática, recorrer la lista crearía el contenido de cada panel (mykl)
- Mayús F10 y tecla de menú abren el menú de la pestaña (`prd.md`, Pestañas)
- Nombre del panel como contenido visible: `<span dir="auto" lang="…">`, no `aria-label` (`state.md`, Preferences [idiomas])
- Desbordamiento: botón «More» fuera del `tablist`, que abre un buscador `listbox` (`prd.md`, Pestañas)
- Fijadas en fila aparte: dos listas, la de fijadas con nombre; F6 pasa de una a otra (mykl)
- Zona que activa y zona que cierra sin solaparse; objetivos de al menos 24×24 px CSS (`pruebas.md`, 8; WCAG 2.5.8)
- Hueco en la cabecera de cada pila para las acciones del panel (`prd.md`, Modelo)

### Separador

- Patrón de separador de la APG: valor y nombre del panel principal, `aria-valuetext`, Intro pliega, Inicio y Fin, `aria-controls` (`prd.md`, Principios)
- El dock decide qué hace cada flecha; no delega en un `range` nativo, que no coincide entre navegadores en derecha a izquierda (`pruebas.md`, 10)
- Zona de agarre: 24 px CSS con puntero grueso, 8 px con puntero fino; raya de 1 px (mykl)

### Menús

- Patrón de botón de menú de la APG: Intro, Espacio y flechas abren; Escape cierra y devuelve el foco; Tab sale y cierra; desactivados enfocables (`investigacion.md`, Patrones accesibles)

### Ventana flotante

- `region` con nombre, no `dialog`: con `dialog`, NVDA lee todo el contenido al entrar (mykl; `pruebas.md`, 7)
- Las flechas la mueven solo con el foco en su marco o título (`prd.md`, Principios)

### Panel en el borde y hoja de móvil

- `<dialog popover>` con botón de cerrar visible (`prd.md`, Paneles en el borde; Hoja de móvil)
- Escape y el botón atrás de Android llegan por CloseWatcher; atrás no llega como tecla (`pruebas.md`, 11)
- Solo un `<dialog>` puede impedir el cierre, y solo si se abrió con un gesto del usuario (`pruebas.md`, 11)

## 4. Foco

- Se devuelve tras un fotograma pintado (dos `requestAnimationFrame`); con un popover, interceptando su Escape (`pruebas.md`, 7)
- Siempre a algo con nombre, nunca a `body` (`pruebas.md`, 11)
- Adónde vuelve al cerrar (mykl):
  - Menú: a quien lo abrió
  - Panel asomado u hoja: a su botón o su pestaña
  - Ventana flotante: al grupo que tenía el foco antes; si no queda, al primero
  - Ventana aparte traída de vuelta: a la pestaña de su panel
  - Ventanas de la capa (guardar como, preferencias): al botón que las abrió

## 5. Anuncios e idiomas

- `ariaNotify()`; región viva donde no se oye (`prd.md`, Anuncios e idiomas)
- El núcleo da la clave del mensaje; la capa DOM la traduce y la anuncia (`spec.md`, 4)
- Anuncios sin idioma y sin FSI ni PDI (`state.md`, Preferences [idiomas])
- Varios seguidos se juntan en uno: puede leerse solo el último (`investigacion.md`, Patrones accesibles)

## 6. Arrastre y toque

- Destinos solo los que devuelve `destinos()` del núcleo (`spec.md`, 4)
- Copia que sigue al puntero, marca de inserción, raya del separador al soltar, guías e imán (`prd.md`, Pestañas; Arrastre; Separadores)
- Ctrl (Cmd en Mac) durante el arrastre suelta el imán de las flotantes (`spec.md`, 1)
- `[PENDIENTE: umbrales del arrastre táctil y de la pulsación larga del menú, medidos juntos en el Xiaomi (mykl). Probado solo el arrastre tras 350 ms (`pruebas.md`, 8)]`

## 7. Derecha a izquierda

- El dock hace las flechas del separador y de las pestañas, el desplazamiento de la tira (`scrollIntoView`: `scrollLeft` es negativo) y el sentido del arrastre (`clientX` no se espeja) (`pruebas.md`, 10)
- Iconos de reproductor y de objetos físicos sin espejar; flechas de mover y desplegar espejadas (`investigacion.md`, Funciones de dockview-enterprise)

## 8. Estilo

- CSS en `@layer tessellae` con variables `--tsl-*` que la app sobrescribe (mykl)
- El tema lo elige la app; tessellae sigue sus variables y su `color-scheme`, sin preferencia propia (`spec.md`, 1). De serie, neutro: fuente del sistema, grises y un acento azul (`state.md`, Preferences [tema])
- Con `forced-colors` desaparecen sombras y fondos: la barra de la pestaña activa, la raya de color de los grupos, la marca del panel asomado, el separador y los botones pulsados van con bordes o contornos (`state.md`; `investigacion.md`, Huecos técnicos)
- Con `prefers-reduced-motion`, todo cambio es instantáneo: asomar, la hoja, la vista previa de soltar y la vuelta de lo arrastrado (mykl)

## 9. Carga y ventanas

- Primera carga: el contenedor vacío con `aria-busy` hasta leer lo guardado; después, un solo pintado (mykl)
- Flotantes fuera de la pantalla: al cargar y al encoger la ventana, se recolocan con la barra de título entera dentro del dock; si no caben, se achican (mykl)
- Mientras la app decide si cierra un documento modificado: nada visible cambia, la pestaña se queda y otro «cerrar» se ignora hasta la respuesta (mykl; `spec.md`, 4)

## 10. Adaptadores y elemento personalizado

- Adaptadores para React, Preact, Vue, Svelte, Solid y Angular: montar en el anfitrión y avisos de ciclo de vida (mykl; `prd.md`, Empaquetado)
- `<tessellae-dock>` sin sombra, con `connectedMoveCallback`: conserva estado y foco al moverlo con `moveBefore()` (mykl; `pruebas.md`, 12)

## 11. Atajos de serie

- Segunda tanda, tras investigar (mykl):
  - Combinaciones reservadas por Chrome, Edge, Firefox y Safari en Windows, macOS y Linux
  - Teclas de órdenes de NVDA, JAWS, Narrador, VoiceOver, TalkBack y Orca
  - Si la página recibe F6 y Mayús F10 y puede quedárselos: prueba con teclado real, no con Playwright
- `[PENDIENTE: combinaciones de serie]`

## 12. Pendientes

- Safari real: `moveBefore()` y la vía de `<slot>` (`state.md`, Mac aparcado)
- CloseWatcher en Firefox de Android y Safari de iOS (`investigacion.md`)
- Patrón accesible de la rejilla (`state.md`, Aparte)
- TalkBack: abrir la hoja con doble toque y su gesto de atrás (`pruebas.md`, 11)
- Derecha a izquierda con alguien que lea árabe o hebreo (`state.md`, Aparte)
- Umbrales táctiles (sección 6) y F6 con teclado real (sección 11)
