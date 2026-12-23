---
created: 2026-11-27
last_updated: 2026-12-18
---

# tessellae — pruebas aisladas

Paso 1 del TODO de `state.md`. Diseño aprobado por mykl el 2026-11-27. Banco en `pruebas/`, sin tocar ninguna app.

## Reglas

- Cada prueba es una página HTML y un script de Playwright que comprueba valores exactos
- Cada prueba lleva un control que tiene que fallar; si el control no detecta el efecto, el detector no vale y el resultado no cuenta
- Servidor propio (`node:http`) en dos puertos, para dos orígenes; se cierra al acabar el script
- Sin sonido: vídeos sin pista de audio, Chrome con `--mute-audio`, Firefox con `media.volume_scale` 0
- Navegadores: Chromium, Firefox y WebKit de Playwright, con su versión anotada. WebKit siempre como «no es Safari»; las funciones se detectan en tiempo de ejecución
- Lo intermitente se repite y se dice cuántas veces

## Orden

1. `moveBefore()` con iframe del mismo origen y de otro origen; control con `appendChild`
2. Vídeo movido en el mismo documento
3. `<slot>`: contenido movido cambiando de slot
4. `content-visibility: hidden` con iframe y vídeo
5. Nodo anfitrión con React, Preact, Vue, Svelte, Solid y Angular: estado, texto, foco y eventos tras moverlo
6. Ventana aparte: iframe, vídeo y eventos de cada marco en otro documento
7. NVDA en silencio con Firefox: flotante como `dialog` o `region`, `<dialog popover>`, `ariaNotify()`. Se confirma con mykl antes de lanzarlo
8. Xiaomi: dockview-core con toques reales por `adb input` frente a toques por CDP. Se confirma con mykl antes
9. Según lo que decida mykl: JAWS, Orca, TalkBack. Mac aparcado por mykl el 2026-11-27
   - TalkBack (17.1, Xiaomi), reconocimiento del 2026-11-29: se activa por adb (`settings put secure enabled_accessibility_services …TalkBackService` y `accessibility_enabled 1`) y abre su tutorial; se quita con `settings delete` y `accessibility_enabled 0`. Logcat no recoge lo que dice: solo que hubo voz (`SpeechControllerImpl`, motor de Google). Para leer las frases quedan su registro detallado (ajustes de desarrollador de TalkBack, sin probar) o el árbol de accesibilidad, que da nombre, rol y estado pero no los anuncios. El volumen de accesibilidad no baja de 1 y solo se cambia con las teclas de volumen
   - JAWS: no por ahora (mykl, 2026-11-27). No deja en un log de texto lo que dice y su demo exige instalar controladores; NVDA queda como referencia en Windows
   - Orca: parado por mykl el 2026-11-28 sin ninguna pasada válida. Instalado en la VM `arr` (46.1), página automática (`07-nvda/index.html?auto=1`) y `07-nvda/orca.sh` copiados a `~/docker/orca-lab/`. La pantalla en negro de la VM se arregló actualizando VirtualBox a 7.2.22. Tres pasadas:
     - Lanzado desde SSH, Orca recibe SIGKILL a los pocos segundos. `orca.sh` lanza ahora Orca y Firefox como unidades de usuario (`systemd-run --user`) dentro de la sesión gráfica. `orca --quit` no existe en la 46.1
     - Primera pasada: el control no dijo nada y Firefox abrió una pestaña nueva. Desde el paso 13 GNOME bloqueó la sesión (`idle-delay` de 300 s) y Orca pasó a leer la pantalla de bloqueo. `orca.sh` mantiene ahora la sesión despierta con `gnome-session-inhibit --inhibit idle` y no arranca si está bloqueada
     - Segunda: empezó con la sesión ya bloqueada
     - Tercera: gnome-shell 46.0 cayó con SIGSEGV a los 2 s de arrancar Orca y se llevó la sesión gráfica. Hipótesis sin comprobar: activar `toolkit-accessibility` con la sesión en marcha. Lo siguiente sería dejarla activa de forma fija e iniciar sesión después
     - Indicio de la primera pasada, sin valor de resultado: con el foco devuelto por el navegador tras cerrar el popover, Orca dijo «Open edge panel collapsed», donde NVDA en Firefox decía «expanded». Con dos `requestAnimationFrame`, también «collapsed». `ariaNotify` se lee
10. Espejado de derecha a izquierda en los tres motores, contra la misma página en LTR. Estaba en el TODO de `state.md` y faltaba en este orden
11. Xiaomi: hoja de móvil y botón atrás de Android, con `<dialog>`, `popover` y CloseWatcher. Confirmada por mykl el 2026-11-29
12. Elemento personalizado sin sombra movido con `moveBefore()`: estado con `connectedMoveCallback` e id de ARIA en un solo árbol. Acordada con mykl el 2026-12-11; diseño aprobado el mismo día
13. NVDA: aislamiento de texto bidireccional en anuncios y `aria-label`; nombre árabe dentro de una frase inglesa, sin nada, con FSI y PDI, y con `aria-labelledby` a elementos con `dir="auto"`. Acordada con mykl el 2026-12-11; diseño aprobado y lanzamiento confirmado el mismo día
14. Teclado real: qué combinaciones candidatas llegan a la página y si `preventDefault()` retiene la acción del navegador, en Chrome, Edge y Firefox instalados en Windows, con perfil limpio. Aceptada por mykl el 2026-12-12 (`docs/spec-dom.md`, 11)
   - Excepción a las reglas: sin Playwright, porque la entrada sintética no pasa por los atajos del navegador. Pulsa mykl; `14-teclas/servir.mjs` sirve la página y guarda `resultados/14-teclas-<navegador>.json`
   - «Llega»: un `keydown` con ese `code` y esos modificadores. «Retenida»: tras `preventDefault()`, la página sigue con el foco y visible 1,2 s
   - Controles: Ctrl+T no puede quedar retenida (lo reserva el navegador); Mayús+flecha derecha sobre el botón tiene que llegar y quedar retenida. Comprobado con teclas simuladas que la página marca la pasada como no válida cuando Ctrl+T queda retenida
   - Cambio de idioma del teclado con Alt+Mayús: tecla Ñ al principio y al final, y `getLayoutMap()` antes y después de cada Alt+Mayús en Chrome y Edge. Solo mide algo con un segundo idioma de teclado instalado en Windows
   - Primera pasada sin lector. Con NVDA, después y confirmándolo antes con mykl. Mac y Linux, pendientes
15. Xiaomi: umbrales del arrastre táctil y de la pulsación larga, medidos juntos. Diseño aprobado y lanzamiento confirmado por mykl el 2026-12-12 (`docs/spec-dom.md`, 6)
   - Toques reales por adb; la página pregunta al script qué gesto toca y le manda lo que vio, sin CDP (`15-umbral/prueba.mjs`)
   - Dos dianas del tamaño de una pestaña: `#dock`, con `touch-action: none` y sin selección, y `#nativo`, con lo del navegador
   - Controles: un toque da `click` y ningún `contextmenu` en las dos; mantener 1200 ms en `#nativo` da `contextmenu`
16. Ventana siempre encima abierta desde una ventana aparte: qué ventana puede pedirla con un clic en otra, si sobrevive a cerrar la ventana aparte y si desde ella se puede volver a abrir una ventana normal. Para el diseño de la ronda 3 (`diseno-presentaciones.md`, 6), el 2026-12-14
   - Con ventana visible: Document Picture-in-Picture no funciona sin ella
   - Controles: pedirla 6 s después de un clic tiene que fallar; pedirla con un clic en la principal tiene que funcionar
17. Ventana aparte del dock, con el dock construido: lo que la batería de Vitest no alcanza porque corre dentro de un iframe. Para la ronda 3 (`diseno-presentaciones.md`, 6), el 2026-12-14
   - CSP con `style-src 'self'` y una fuente con `url()` relativo en una hoja enlazada desde otra carpeta
   - Los seis marcos de la prueba 5 creados por primera vez dentro de la ventana
   - «Always on top» de verdad, con ventana visible
   - El ensayo: «Open in new window» en la flotante del vídeo y el iframe
   - Controles: un `<style>` metido en la ventana tiene que quedar bloqueado por la CSP; la principal tiene que cargar la fuente desde su propia hoja
18. Foco entre ventanas: si `opener.focus()` desde la ventana aparte y `focus()` de la ventana aparte desde la principal traen esa ventana al frente, dentro del clic y 3 s después. Para el hueco 16 de la ronda 3 (`diseno-presentaciones.md`, 6), que la prueba 17 no pudo medir
   - Clics reales de mykl en Chrome y Firefox instalados (`18-foco-ventanas/servir.mjs`); con Playwright no se mide, porque hace creer a cada página que tiene el foco
   - Mide `document.hasFocus()` en las dos ventanas 600 ms después de la llamada, y mykl dice cuál ve delante
   - Controles: un clic que no hace nada tiene que dejar el foco en la ventana aparte; al pulsar, la ventana pulsada tiene que tener el foco
19. Panel asomado y menú del dock: si un menú abierto desde dentro de un `<dialog popover>` cierra ese panel, según el modo de cada popover; y si Escape llega a un `CloseWatcher` propio. Para el diseño de la ronda 4 (`diseno-presentaciones.md`, 7), el 2026-12-14
   - El menú como los del dock: `popover="manual"`, fuera del panel (`dom/src/menu/menu.ts`)
   - Control: con `popover="auto"`, un clic fuera tiene que cerrar el panel
20. Rejilla en mosaico con NVDA, en Firefox y Chrome: qué dice en los separadores de columna y de fila. Para el diseño de la ronda 6 (`diseno-presentaciones.md`, 9, puntos 11 y 18). Pedida por mykl el 2026-12-15; lanzamiento confirmado por mykl ese día
   - 3 columnas por 2 filas, seis grupos de una pestaña, dos separadores de columna y uno de fila, con el marcado y el botón de menú de `views/separator.ts`
   - Dos formas de nombre: por número y paneles («Resize column 1, Meters and 1 more, and column 2, Scope and 1 more», valor «Column 1 40%») y solo por paneles («Resize Meters and 1 more, and Scope and 1 more», valor «Meters and 1 more 40%»)
   - `aria-controls` ausente, con un id y con los de toda la columna, con el mismo nombre
   - Teclas del sistema (`lib/teclas.ps1`), no de Playwright, para que pasen por NVDA: se ve si las flechas llegan al separador o se las queda el modo exploración. Solo se envían con la ventana de la prueba delante
   - Controles: el botón y un `range` nativo tienen que oírse; un texto puesto con `aria-describedby` tiene que oírse solo en su caso, o el detector de diferencias no vale
   - Dos rondas por navegador. Si un nombre se entiende lo decide mykl, con las frases delante
   - Comprobada sin lector el 2026-12-15 (`--seco`): recorrido de Tab, nombres, valores y `aria-controls` en Chrome 158, Firefox 155 y WebKit 26.6
21. Teclas del separador con NVDA, en Firefox y Chrome: cómo hacer que lleguen, visto en la 20 que se quedan en el modo exploración. Pedida por mykl el 2026-12-15. Cerrada por mykl el 2026-12-16 sin resultado válido; con la 20 bastó para decidir el papel `slider` (`spec-dom.md`, 3)
   - `dock.html` carga el dock del repositorio, que desde ese día ya lleva `slider`: si se repite, «tal como está» es la copia `separator`
   - En el dock de verdad (`21-separador/dock.html`): flecha e Intro tal como está; su botón de menú, con «más grande»; y el modo foco puesto a mano con NVDA+Espacio
   - En una copia (`21-separador/index.html`): `role="slider"`, y el separador con su botón dentro de un `role="toolbar"`
   - Mide si llegan las flechas, Fin e Intro, si cambia el valor y qué se oye, también al salir hacia la pestaña siguiente
   - Controles: la copia sin cambios tiene que perder las flechas, como en la 20; la pestaña tiene que oírse en cada página
   - Teclas del sistema, dos rondas por navegador
   - Primera pasada en Firefox, el 2026-12-16, no válida y borrada: tras un Intro que movió el foco, el guion siguió enviando teclas, estas llegaron a los botones de la ventana del navegador y la minimizaron; NVDA leyó otra ventana. Desde entonces el guion comprueba el foco antes de cada tecla y se para si la ventana deja de estar delante o la página no recibe un Tab. Chrome, sin lanzar
   - Lo visto en esa pasada es solo un indicio: en el dock las flechas no llegaban al `separator`; llegaban con NVDA+Espacio, con `slider` y con `toolbar`, y el botón de menú cambiaba el tamaño
   - Comprobada sin lector el 2026-12-15, y el 2026-12-16 con esos cambios (`--seco`): foco y valor en cada paso en Chrome 158, Firefox 155 y WebKit 26.6
22. Portales: el anfitrión de un portal de React, Preact 10 y 11, Vue y Solid 1 y 2, movido con `moveBefore()`, con `appendChild` y a otra ventana, pulsado allí y desmontado allí. La 5 movió raíces propias. Para los adaptadores (`diseno-adaptadores.md`, 5), aprobada por mykl con el diseño el 2026-12-18
   - Controles: `appendChild` pierde el foco; Solid 1 no oye los clics en otra ventana hasta que se le pide que escuche allí
23. Angular compilado antes, con la 20 (con `zone.js`), la 21 y la 22 (sin él): el adaptador usado desde una app con decoradores y plantillas. Para los adaptadores (`diseno-adaptadores.md`, 5), aprobada por mykl con el diseño el 2026-12-18
24. Lector sobre el dock construido, con NVDA en Firefox y Chrome: separador de la rejilla, dock anidado, ventana aparte, panel de un adaptador (Preact) y la app y el dock hablando a la vez (`MountedDock.announce`). Pendiente en `state.md` desde las rondas 6, 7 y el paso 6; pedida por mykl el 2026-12-23 con «sigamos con lo pendiente», lanzamiento confirmado ese día
25. Lector sobre las ventanas de ajustes, con NVDA en Firefox y Chrome: menú «Layout», «Save as» con su error, «My layouts» con la confirmación de borrar, preferencias y ayuda de atajos. Pendiente en `state.md` desde el paso 5; lanzamiento pedido por mykl el 2026-12-23
   - Con CSP sin `eval` (`script-src 'self'`, `style-src 'self'`) y Trusted Types (`trusted-types angular`)

## Resultados

Versiones: Chrome 158.0.8127.88 (el del sistema, `channel: 'chrome'`), Firefox 155.0 y WebKit 26.6 de Playwright 1.63.0. WebKit en Windows no es Safari: lo que diga WebKit hay que confirmarlo en Safari real. Datos en bruto en `pruebas/resultados/<prueba>.json`.

### 1. `moveBefore()` con iframes

El control con `appendChild` detecta la recarga en los tres.

- Chrome y Firefox: `moveBefore` conserva los dos iframes, mismo origen y otro origen, sin recarga
- WebKit: no tiene `moveBefore`

### 2. Vídeo movido en el mismo documento

No discrimina: el vídeo sigue reproduciéndose también con `appendChild`, en los tres. Moverlo no es un problema en ningún motor. En WebKit de Windows hay que servir mp4: dice «probably» para webm y no lo carga nunca.

### 3. Reasignar `<slot>`

El control con `appendChild` detecta la recarga. Cambiar el `slot` de un iframe hijo de un anfitrión con shadow no lo recarga, en los tres motores y con los dos orígenes.

Vía de reserva posible para Safari mientras no tenga `moveBefore`. Los envoltorios asignados a slots siguen en el light DOM, así que los id de ARIA quedarían en un solo árbol. Falta confirmarlo en Safari real.

### 4. `content-visibility: hidden`

- Chrome: `content-visibility: hidden` para el rAF de los dos iframes; el vídeo sigue avanzando. `visibility: hidden` y `display: none` solo frenan el iframe de otro origen
- Firefox: oculto por cualquier método, el rAF baja a ~1 fps. Un vídeo arrancado con `play()` sigue. Uno con el atributo `autoplay` se pausa sin evento `pause` y sigue al volver a mostrarse (lo permite la especificación). Por eso el dock arranca con `play()` y no con `autoplay`
- WebKit: no frena nada

### 5. Nodo anfitrión con los seis marcos

React 19.3.1, Preact 11.2.0, Vue 3.5.46, Svelte 5.59.2, Solid 2.0.4 y Angular 22.3.0 sin zone.js. Cada componente lo monta su marco en un nodo anfitrión; la prueba solo mueve el anfitrión. Antes del movimiento: tres clics, «hola» escrito y el cursor un carácter atrás.

| | Chrome | Firefox | WebKit |
|---|---|---|---|
| `moveBefore`: estado, foco y posición del cursor | se conservan en los seis | se conservan en los seis | no existe |
| `moveBefore`: siguen respondiendo a clic y teclado | sí, los seis | sí, los seis | — |
| `appendChild` (control): estado | se conserva | se conserva | se conserva |
| `appendChild` (control): foco | se pierde | se pierde | se pierde |

- Sin errores en consola en ningún caso
- Con `moveBefore`, el texto tecleado justo después de mover llega al campo sin volver a hacer clic
  - Matiz del 2026-12-18, visto al construir los adaptadores: en Firefox, una tecla enviada en el mismo instante que `moveBefore` puede llegar a `body`; 300 ms después llega al campo
- Repetido tres veces más, sin fallos. Hubo un fallo aislado de Angular en Chrome con `appendChild`: la lectura iba por delante de su detección de cambios, que sin zone.js es asíncrona. El script ahora espera hasta 2 s el valor esperado; no se ha vuelto a ver
- Conclusión: el contrato de anfitrión montado por la app vale para los seis marcos. Sin `moveBefore` el dock tiene que devolver el foco por su cuenta

### 6. Ventana aparte

Una ventana del mismo origen abierta con un clic real. Se mueven a ella dos iframes, un vídeo y los seis anfitriones, y luego vuelven. Controles válidos en los tres motores: `appendChild` en el mismo documento recarga los iframes, y un vídeo pausado no avanza.

- `moveBefore` a otro documento lanza `HierarchyRequestError` en Chrome y Firefox, como dice la especificación. Para otra ventana solo queda adoptar el nodo
- Los iframes se recargan al ir y al volver, en los tres y con los dos orígenes. Su estado se pierde: el panel tiene que poder guardarlo y recuperarlo, o avisar
- El vídeo adoptado sigue reproduciéndose sin pausa ni eventos, en los tres, al ir y al volver
- Los seis marcos siguen respondiendo a clic y teclado en la otra ventana y de vuelta, con el estado intacto
- Chrome registra un 404 en la ventana principal que no sale en los otros dos. Probablemente sea el favicon; no está comprobado
- Repetido dos veces, mismo resultado

### 7. NVDA con Firefox

NVDA 2026.3.1 portátil en `pruebas/.nvda/` (fuera de git), sin instalar, en inglés y con el sintetizador `silence`; lo que diría se lee en su log. Arranca con una guarda que lo cierra si carga otra voz. Firefox 155 visible y en primer plano en todos los pasos. Una pasada.

| Caso | Lo que dice NVDA |
|---|---|
| Control: botón en un `div` sin rol | «Plain button, button», sin rol de contenedor |
| Flotante como `dialog` no modal | «Floating Inspector, dialog», el botón, y luego lee el contenido del diálogo entero |
| Flotante como `section` con nombre (`region`) | «Floating Mixer, region, Mixer button, button», en una sola frase |
| Panel del borde, `<dialog popover>` | Lo mismo que el `dialog`: nombre, rol y lectura del contenido |
| Escape en el panel del borde | Se cierra y el foco vuelve al botón que lo abrió. NVDA dice «Mixer button» y después «Open edge panel, button, expanded» |
| `document.ariaNotify()` | Lo dice. Firefox 155 lo tiene |
| Región viva `aria-live="polite"` | Lo dice |

- **`dialog` frente a `region`:** con `dialog`, NVDA lee todo el contenido al entrar. Para un panel flotante que se usa a menudo (un inspector, un mezclador) es mucho texto cada vez. `region` anuncia nombre y rol y sigue. Esto apunta a `region` para los flotantes que conviven con el resto, y `dialog` solo para lo que interrumpe
- **Escape:** NVDA dice «expanded» cuando el panel ya está cerrado, y antes dice «Mixer button», que no tiene que ver con el panel. Repetido (`07-nvda/escape.mjs`): tres rondas, cada una con dos variantes:
  - con `popovertarget`, como en la primera pasada
  - sin `popovertarget`, con `aria-expanded="false"` puesto a mano en `beforetoggle`, antes de que vuelva el foco
  - El resultado es el mismo en las seis: el DOM está bien (panel cerrado, foco en su botón, `aria-expanded="false"` en la variante a mano), pero NVDA dice «expanded»
  - Con fijar el atributo antes no basta: el dato viejo está en NVDA o en el árbol de accesibilidad de Firefox, no en el DOM
  - «Mixer button» llega 4 ms antes, con el rol delante del nombre («button, Mixer button»), que es como habla el modo exploración de NVDA. Es probable que sea su cursor virtual, que había quedado en el último botón visitado antes de abrir el panel, y que lo vuelva a leer al rehacer la página. No está comprobado
- **Foco diferido** (`07-nvda/foco-diferido.mjs`). Hay cuatro variantes:
  - `nativo`: `<dialog popover>` con `popovertarget`
  - `div-0`, `div-150` y `div-500`: un `div` oculto que cierra la propia página, con `aria-expanded="false"` y el foco devuelto a los 0, 150 o 500 ms

  Después de cada Escape se enfoca otro botón y, 2 s más tarde, otra vez el que abre el panel. Fueron dos rondas.

| Variante | Tras Escape | Al volver a enfocar 2 s después |
|---|---|---|
| `nativo` | «expanded» (2 de 2) | «collapsed» |
| `div-0` | «expanded» (2 de 2) | «collapsed» |
| `div-150` | «collapsed» (2 de 2) | «collapsed» |
| `div-500` | «collapsed» (1 de 1) | «collapsed» |

  - El fallo aparece cuando el foco vuelve en la misma tarea en que cambia el estado. Pasa igual con el popover que con un `div` cualquiera, así que no es cosa del popover
  - NVDA lee el evento de foco antes de recibir el cambio de estado. El estado sí le llega: un poco después ya dice «collapsed»
  - Devolviendo el foco 150 ms más tarde se arregla. Queda sin probar si basta un `requestAnimationFrame` o un `setTimeout` de 0. Con un popover nativo no se puede retrasar el foco, porque el navegador lo devuelve él solo al cerrar
  - «Mixer button» sale también en las variantes con `div`, así que tampoco depende del popover
  - En la segunda ronda, `div-500` y el último paso de `div-150` no cuentan: el PC se usó durante esos pasos y NVDA leyó otras ventanas. Esas líneas se han quitado del JSON
- **Cuánto hay que esperar** (`07-nvda/foco-raf.mjs`). Se probaron las dos cosas a la vez:
  - con el `div`, qué retraso basta
  - con el popover nativo, si la página puede quitarle al navegador la devolución del foco. Se para el Escape, se saca el foco del popover antes de `hidePopover()` y se devuelve después. Comprobado antes sin NVDA: con 300 ms de retraso, el foco vuelve a los 302 ms, así que el navegador no lo devuelve por su cuenta

  Fueron dos rondas, sin interferencias:

| Variante | Tras Escape |
|---|---|
| `pop-navegador` (control: lo devuelve el navegador) | «expanded» (2 de 2) |
| `div-0` (control: en la misma tarea) | «expanded» (2 de 2) |
| `div-raf`, `pop-raf`: un `requestAnimationFrame` | «expanded» (4 de 4) |
| `div-raf2`: dos `requestAnimationFrame` | «collapsed» (2 de 2) |
| `div-t0`, `pop-t0`: `setTimeout` de 0 | «collapsed» (4 de 4) |
| `pop-150`: 150 ms | «collapsed» (2 de 2) |

  - Un solo `requestAnimationFrame` no basta: corre antes de que se pinte el fotograma, y el cambio de estado aún no ha salido hacia el lector
  - Bastan una tarea nueva (`setTimeout` de 0) o un fotograma pintado (dos `requestAnimationFrame`)
  - El popover nativo vale si la página lleva el foco: interceptar el Escape funciona y da el mismo resultado que el `div`
  - Para el dock, la recomendación es devolver el foco tras un fotograma pintado (dos `requestAnimationFrame`). Es el criterio más claro de «el cambio ya salió» y no depende de un número de milisegundos

### 7 en Chrome

Chrome 158 del sistema, visible, con `--force-renderer-accessibility`, y NVDA 2026.3.1 como antes. Los scripts aceptan `chrome` como tercer argumento; los resultados van a `07-nvda-chrome.json` y `07-nvda-foco-raf-chrome.json`.

- **Primera pasada de la prueba base: vacía.** NVDA no dijo nada en ningún paso, ni siquiera en el control, aunque Chrome estaba en primer plano. La prueba del Escape, lanzada justo después, funcionó, y la base repetida también. Lo más probable es que NVDA aún no se hubiera enganchado a Chrome; la causa no está comprobada. La pasada vacía se guarda en `07-nvda-chrome-vacio.json`. Para el banco: si el control no dice nada, la pasada no vale
- **Prueba base: igual que Firefox en todo.** `dialog` lee el contenido entero y `region` anuncia nombre y rol en una frase. `<dialog popover>` se comporta como `dialog`, y tanto `ariaNotify` como la región viva se leen. «Mixer button» sale también tras Escape
- **Escape: en Chrome no hay fallo.** Las 16 pasadas dicen «collapsed», también los dos controles: el foco devuelto por el navegador y el foco devuelto en la misma tarea. Chrome entrega el cambio de estado antes que el foco. El control no falla aquí porque el fallo es de Firefox, no porque el detector no funcione: en Firefox el mismo detector sí lo detectó
- **Conclusión para el dock:** devolver el foco tras un fotograma pintado arregla Firefox y no cambia nada en Chrome. Vale para los dos

### 8. Xiaomi: toques reales y por CDP

Xiaomi 24094RAD4G (HyperOS 2, Android 15), Chrome 157.0.8103.78, `devicePixelRatio` 2,95. dockview-core 8.9.0, la versión de Simulacrum, con dos grupos uno encima del otro (A1, A2, A3 arriba; B1 abajo) para que las pestañas no desborden. Cada gesto se inyecta de dos formas: toque real de Android (`input tap`, `input swipe`, `input motionevent`) y toque por CDP (`Input.dispatchTouchEvent`), como en Simulacrum. La página se lee siempre por CDP. Cinco repeticiones de cada caso (`08-tactil/prueba.mjs`, `08-tactil.json`).

Controles: el toque de calibración cae en `#calib` a menos de 3 px de lo previsto y el toque en zona vacía no cambia nada. Los dos pasan 10 de 10.

| Caso | Real | CDP |
|---|---|---|
| Toque en el centro de la pestaña inactiva | cierra el panel (5 de 5) | cierra el panel (5 de 5) |
| Toque sobre el texto del título | la activa (5 de 5) | la activa (5 de 5) |
| Arrastrar el separador 80 px | cambia 80 px (5 de 5) | cambia 80 px (5 de 5) |
| Mantener 350 ms y llevar A3 al grupo B | se mueve (5 de 5) | se mueve (5 de 5) |

- **El cierre al tocar una pestaña no es un fallo del toque.** La pestaña mide 62 × 35 px y su botón de cerrar 27 × 27 px, visible también en las pestañas inactivas, con el centro 10 px a la derecha del de la pestaña. El dedo en medio de la pestaña cae en el botón de cerrar (`dv-default-tab-action`). Lo único que solo activa es el texto del título: 15 × 15 px. Es lo que pasó en Simulacrum
- **Real y CDP llegan igual a la página:** la misma secuencia (`pointerdown` táctil, captura de puntero, `touchstart`, `pointerup`, `click`) y el mismo resultado. Los toques por CDP sirven para probar el dock. Solo cambia la densidad de `pointermove` en el arrastre (33 reales frente a 10 por CDP, porque así se inyectaron)
- **El separador funciona con los dos** cuando el toque cae exacto en él. Mide 4 px de alto (12 px físicos); un dedo real no acierta así. El fallo de Simulacrum con el separador no se reproduce aquí y su causa sigue sin saberse: puede ser la puntería o algo de Simulacrum, sin comprobar
- **El arrastre de pestaña** con 350 ms de espera llega a moverla; adb lo sostuvo 390 a 401 ms, CDP 390 a 409 ms. No se probó la pulsación larga de 500 ms que compite con él
- Para el dock: la zona que activa la pestaña y la que la cierra no se solapan, y las dos con objetivo táctil amplio; el separador con zona de toque mayor que su raya
- Defecto del registro, sin efecto en los resultados: el evento `dv:activo` se anota como `undefined` porque `onDidActivePanelChange` no entrega el panel como se esperaba. El veredicto se toma del estado de dockview, que sí es correcto

### 10. Espejado de derecha a izquierda

`dir="rtl"` en la raíz, en los tres motores. Control: todas las medidas se repiten en LTR, y una propiedad solo cuenta como espejada si cambia respecto a LTR en el sentido esperado. Una pasada; son medidas deterministas.

| | Chrome | Firefox | WebKit |
|---|---|---|---|
| `flex` en fila y `grid` | se espejan | se espejan | se espejan |
| `inset-inline-end: 0` (panel pegado al final) | pasa a la izquierda | pasa a la izquierda | pasa a la izquierda |
| Tira de pestañas desbordada | empieza por la derecha; `scrollLeft` va de 0 a −660 | igual | igual |
| `dir="auto"` en títulos | árabe → rtl, inglés → ltr, «Mixer مكتبة» → ltr (manda el primer carácter fuerte) | igual | igual |
| `:dir()` | funciona | funciona | funciona |
| Capa superior (`popover`, `dialog` modal) | hereda rtl de su sitio en el DOM | igual | igual |
| Anclaje con `position-area: inline-end` | soportado, se espeja | soportado, se espeja | soportado, se espeja |
| `input type=range`: flecha derecha | baja el valor (sigue la vista) | baja el valor | **sube el valor** |
| `input type=range`: clic en el extremo derecho | 0 | 0 | 0 |
| Lado de la barra de desplazamiento vertical | no medible: en headless las barras se superponen y no ocupan ancho | igual | igual |

- **Lo que el navegador espeja solo:** la disposición hecha con propiedades lógicas, `flex`, `grid` y anclaje. Si el dock usa `start` y `end`, como dice el PRD, la presentación se espeja sin código propio
- **Lo que tiene que hacer el dock:**
  - las flechas del separador y de las pestañas (el navegador no las mapea por él)
  - el desplazamiento de la tira de pestañas: `scrollLeft` es negativo en RTL en los tres, así que hay que usar `scrollIntoView` o contar con el signo
  - el sentido del arrastre: `clientX` no se espeja
- **Las flechas no coinciden entre navegadores:** en un `range` con RTL, flecha derecha baja el valor en Chrome y Firefox (sigue lo que se ve) y lo sube en WebKit. Confirma que el separador del dock tiene que decidir él qué hace cada flecha, sin delegarlo en un `range` nativo. La APG pide que sigan la dirección visual
- **`dir="auto"`** decide por el primer carácter fuerte. Un título que empieza en inglés y sigue en árabe sale en ltr. Sirve para títulos de paneles que pone el usuario
- Falta lo que solo puede decir quien lee árabe o hebreo (`state.md`, Aparte), y el lado de la barra de desplazamiento con barras clásicas

### 11. Xiaomi: hoja de móvil y botón atrás

El mismo Xiaomi y el mismo Chrome 157.0.8103.78 que en la 8. Una hoja en la mitad inferior de la pantalla, hecha de cuatro formas: `<dialog>` modal (`showModal()`), `<dialog popover>`, `<div popover>` y `<div>` con su propio `CloseWatcher`. Cada una se abre de dos formas: con un toque real en el botón de abrir, que da activación de usuario, y con un temporizador al cargar, sin activación. Atrás es un `KEYCODE_BACK` real. Antes de cada caso se carga `inicio.html`, que es a donde vuelve atrás si sale de la página. La página se lee por CDP con `Runtime.evaluate` sin gesto, porque el `evaluate` de Playwright da activación y cambiaría lo medido. Tres repeticiones (`11-hoja/prueba.mjs`, `11-hoja.json`).

Controles: un `<div>` sin nada, donde atrás sale de la página, y el toque de abrir cae en el botón. Pasan 6 de 6 y 15 de 15.

| | Atrás 1 | Atrás 2 | Foco con la hoja abierta | Foco al cerrar | `cancel` |
|---|---|---|---|---|---|
| `<dialog>` modal | cierra, la página sigue | sale | botón de la hoja | lo enfocado antes | cancelable con toque; sin activación, no |
| `<dialog popover>` | cierra, la página sigue | sale | botón de la hoja | lo enfocado antes | no llega |
| `<div popover>` | cierra, la página sigue | sale | se queda fuera | lo enfocado antes | no llega |
| `<div>` con CloseWatcher | cierra, la página sigue | sale | se queda fuera | lo enfocado antes | cancelable con toque; sin activación, no |

Las 24 hojas cierran con el primer atrás y salen con el segundo, igual en las tres repeticiones.

- **CloseWatcher existe en este Chrome** y el botón atrás le llega. Cierra el `[PENDIENTE]` de soporte para Chrome de Android; faltan Firefox de Android y Safari de iOS
- **Cerrar con atrás no pide activación:** también se cierra la hoja abierta por un temporizador. Lo que pide activación es poder impedirlo: sin ella `cancel` llega con `cancelable` falso. Para el dock: una hoja que quiera preguntar antes de cerrarse («hay cambios sin guardar») solo puede hacerlo si se abrió por un gesto del usuario
- **El popover no da `cancel`:** solo `beforetoggle` y `toggle`, sin forma de frenar el cierre. Si hace falta frenarlo, `<dialog>` modal o CloseWatcher
- **Foco:** los dos `<dialog>` lo meten en la hoja al abrir; el `<div popover>` y el `<div>` lo dejan fuera y la capa DOM tendría que llevarlo. Al cerrar, todos lo devuelven a donde estaba (el botón de abrir, o `body` si no había nada)
- **Atrás no llega como tecla:** la página no recibe `keydown`; solo el cierre. El dock no puede tratar atrás como un Escape más escuchando el teclado
- **Ni `popstate` ni entrada de historial:** la hoja no añade entradas; el segundo atrás sale de la página. No hace falta `pushState` para que atrás cierre la hoja
- Sin TalkBack: falta lo que dice al abrir y cerrar, y su gesto de atrás

#### 11 con TalkBack

TalkBack 17.1 con el registro en VERBOSE (ajustes de desarrollador de TalkBack), que deja cada frase en logcat (`SpeechControllerImpl: Speaking fragment text="…"`). Volumen de accesibilidad al mínimo, 1. La hoja se abre siempre por temporizador: con TalkBack un toque solo selecciona, así que el foco antes de abrir está en `body`. Dos repeticiones, iguales (`11-hoja/talkback.mjs`, `11-hoja-talkback.json`).

Controles: al cargar, TalkBack anuncia la página («11 hoja. Web view») en 10 de 10; en el `<div>` sin nada, atrás sale y anuncia «11 inicio» en 2 de 2.

| | Al abrir | Atrás 1 (cierra) | Atrás 2 |
|---|---|---|---|
| `<dialog>` modal | «Sheet content, Close» | «Unlabelled» | sale, anuncia inicio |
| `<dialog popover>` | «Sheet content, Close» | «Unlabelled» | sale, anuncia inicio |
| `<div popover>` | nada de la hoja | nada | sale, anuncia inicio |
| `<div>` con CloseWatcher | nada de la hoja | nada | sale, anuncia inicio |

- **Solo los `<dialog>` se anuncian al abrir**, porque meten el foco en la hoja; TalkBack lee su contenido. No dice «diálogo» ni el `aria-label` («Sheet»). Con `<div popover>` o CloseWatcher la hoja aparece sin que TalkBack diga nada: el dock tiene que llevar el foco o anunciarla
- **Al cerrar, el foco devuelto a `body` se lee «Unlabelled».** Es lo que pasa cuando no había nada enfocado antes de abrir. El dock tiene que devolver el foco a algo con nombre (la pestaña o el botón que abrió la hoja) y no fiarse de la restauración del navegador
- **Las hojas que no mueven el foco se cierran en silencio:** con `<div popover>` y CloseWatcher, atrás cierra sin que TalkBack diga nada. Hace falta un anuncio o mover el foco
- Falta: abrir con el doble toque de TalkBack, para ver el foco devuelto al botón de abrir; y el gesto de atrás de TalkBack en lugar de la tecla

### 12. Elemento personalizado sin sombra movido con `moveBefore()`

Chrome 158.0.8127.108 (el del sistema, que ha subido desde la .88), Firefox 155.0 y WebKit 26.6. Un elemento sin sombra que al conectarse construye su `tablist` alrededor de los paneles que pone la app y engancha un oyente de clic; al desconectarse lo quita todo y olvida la pestaña elegida. Así un desmontaje se nota. Dentro, un iframe del mismo origen con el detector de la prueba 1. Antes de mover: segunda pestaña elegida y con foco. Cuatro casos: `moveBefore` o `appendChild`, con la clase con o sin `connectedMoveCallback`. Una pasada; son medidas deterministas (`12-elemento/prueba.mjs`, `12-elemento.json`).

| | Desconecta y conecta | `connectedMoveCallback` | `tablist`, pestaña elegida y foco | Iframe |
|---|---|---|---|---|
| `moveBefore` con callback | no | 1 | se conservan | sin recarga |
| `moveBefore` sin callback (control) | sí | — | se pierden; foco en `body` | sin recarga |
| `appendChild` con callback (control) | sí | 0 | se pierden; foco en `body` | se recarga |
| `appendChild` sin callback (control) | sí | — | se pierden; foco en `body` | se recarga |

Igual en Chrome y Firefox. WebKit no tiene `moveBefore`: solo los dos casos con `appendChild`, iguales que en los otros. En los cuatro casos el oyente queda enganchado una sola vez: un clic después de mover, una llamada.

- **Con `connectedMoveCallback` el elemento sobrevive entero al movimiento**: no pasa por `disconnectedCallback` ni `connectedCallback`, y conserva su DOM propio, su estado y el foco
- **Sin el callback, `moveBefore` salva el contenido de la app pero no el elemento:** el iframe no se recarga, pero el elemento se desmonta y se vuelve a montar. El callback es lo que hace falta para el estado propio del elemento
- **ARIA en un solo árbol:** las referencias por id (`aria-labelledby` del panel a su pestaña y `aria-controls` de la pestaña a su panel) se resuelven en los tres motores, antes y después de mover. Medido con la reflexión del navegador (`ariaLabelledByElements`, `ariaControlsElements`), que la tienen los tres, y en Chrome también con el árbol de accesibilidad por CDP: el panel visible se llama como su pestaña. Control: una pestaña dentro de una sombra, con el panel fuera enlazado por id. Queda sin resolver en los tres (lista vacía) y en Chrome el panel no tiene nombre
- Conclusión: el elemento personalizado sin sombra vale como forma de usar el dock desde HTML, siempre que implemente `connectedMoveCallback`. Donde no hay `moveBefore` se desmonta al mover, como cualquier otro nodo
- Falta Safari real (Mac aparcado)

### 13. NVDA: texto bidireccional en nombres y anuncios

NVDA 2026.3.1 en silencio como en la 7, Firefox 155.0 y Chrome 158.0.8127.108 con `--force-renderer-accessibility`. Página en inglés con un nombre de panel en árabe («مكتبة الأصوات») dentro de una frase inglesa. Una pasada válida en cada navegador (`13-bidi/prueba.mjs`, `13-bidi.json` y `13-bidi-chrome.json`).

Lo que el registro puede decir y lo que no: el sintetizador `silence` registra la secuencia que NVDA manda a hablar, no cómo suena. No está comprobado si esa secuencia es la de antes o la de después de procesar los símbolos. La voz sigue el orden lógico, así que el desorden visual del texto bidireccional no le afecta. Se mide si el árabe llega, si llegan FSI y PDI y si NVDA cambia de idioma.

Controles:

- El botón sin nada se lee en los dos, al principio y al final
- La primera pasada de Chrome salió vacía, como en la 7: NVDA no dijo nada, ni siquiera en el control, aunque Chrome estaba en primer plano. Se guarda en `13-bidi-chrome-vacio.json`; la segunda, justo después, fue válida
- El párrafo visible con `<span lang="ar">` leído al cargar da `LangChangeCommand ('ar')` en los dos. El registro sí muestra los cambios de idioma

| Caso | Firefox | Chrome |
|---|---|---|
| `aria-label` sin nada | árabe dentro, sin cambio de idioma | igual |
| `aria-label` con FSI y PDI | llegan a NVDA; sin cambio de idioma | igual |
| `aria-labelledby` a `dir="auto"` | árabe dentro, sin cambio de idioma | igual |
| `aria-labelledby` a `dir="auto" lang="ar"` | sin cambio de idioma: el `lang` se pierde | igual |
| Contenido del botón con `<span dir="auto" lang="ar">` | **cambia a árabe y vuelve a inglés** | igual |
| `ariaNotify()` sin nada | árabe dentro, sin cambio de idioma | igual |
| `ariaNotify()` con FSI y PDI | llegan a NVDA | igual |
| Región viva, texto sin nada | árabe dentro, sin cambio de idioma | igual |
| Región viva, texto con FSI y PDI | **Firefox los quita** | llegan a NVDA |
| Región viva con `<span dir="auto" lang="ar">` | sin cambio de idioma: el `lang` se pierde | igual |

- **El idioma solo llega por el contenido.** NVDA cambia de idioma cuando el nombre sale del texto del propio elemento con `lang`. Con `aria-label`, con `aria-labelledby` (aunque apunte a un elemento con `lang`), con `ariaNotify()` y con la región viva, el nombre llega como texto plano dentro de la frase inglesa y se lee con la voz inglesa
- **FSI y PDI no estorban ni ayudan a la voz:** llegan tal cual (salvo en la región viva de Firefox) y no tienen entrada en el diccionario de símbolos en inglés de NVDA (`locale/en/symbols.dic`; LRM y RLM sí, pero solo al deletrear), así que no deberían leerse como palabra. Qué hace con ellos cada voz no se puede medir con `silence`. Como la voz sigue el orden lógico, en lo que solo se oye no aportan nada
- **Aviso de idioma no soportado:** al cambiar a un idioma que la voz no tiene, NVDA intercala su nombre: «Árabe (not supported)» y, al volver, «Inglés (not supported)». Los nombres salen en español porque los da Windows, que está en español; con `silence` ningún idioma está soportado. Con una voz real, depende de que la voz tenga árabe. Sin comprobar con una voz real
- Para el dock: si el nombre del panel que pone la app tiene que leerse en su idioma, la pestaña tiene que llevar el nombre como contenido (`<span dir="auto" lang="…">`) y no en `aria-label`. En los anuncios no hay forma de llevar el idioma con lo probado

### 14. Teclado real

2026-12-12, Windows 10 con solo el teclado español. Chrome 158, Edge 158 (el agente de usuario no da más) y Firefox 162.0 instalados, con perfil limpio. Pulsó mykl, una pasada en cada uno, las tres válidas (`14-teclas-chrome.json`, `14-teclas-edge.json`, `14-teclas-firefox.json`).

Controles:

- Mayús+flecha derecha llega y queda retenida en los tres
- Ctrl+T abre una pestaña en los tres y su `keydown` no llega a la página. mykl marcó «No llega» para seguir; en los datos no hay ningún `KeyT`

| Combinación | Chrome | Edge | Firefox |
|---|---|---|---|
| F6, Mayús F6, Ctrl+F6 | llegan y quedan retenidas | igual | igual |
| Mayús F10 | llega y queda retenida; sin `contextmenu` | igual | llega, queda retenida y además lanza `contextmenu` |
| Tecla de menú | sin medir: no hubo pulsación | igual | igual |
| F2, Supr | llegan y quedan retenidas | igual | igual |
| Alt+Mayús+M, P, F, B, Intro, Z, Y, 1, 9, AvPág, RePág | llegan y quedan retenidas | igual | igual; RePág, según mykl (en los datos pulsó Inicio y Fin por error) |

- **F6 se puede quedar en la página** en los tres: con `preventDefault()` en el `keydown`, el foco no sale a la barra del navegador. El choque con el PRD no se da en Windows
- **Mayús F10:** con `preventDefault()` en el `keydown`, Chrome y Edge no lanzan `contextmenu`; Firefox sí. El dock tiene que abrir el menú desde el `keydown` y no contar solo con `contextmenu`, y no abrirlo dos veces en Firefox
- **Dígitos con Mayús:** `key` da el carácter de la distribución («!» y «)» en español); hay que comparar por `code`, como estaba decidido
- **Mayúsculas:** con Alt+Mayús+letra, `key` salió en minúscula en Chrome y en mayúscula en Edge y Firefox (en Chrome quizá con Bloq Mayús activo; sin comprobar). Las letras se comparan sin distinguir mayúsculas
- `getModifierState('AltGraph')` dio falso en todas
- Sin medir: el cambio de idioma con Alt+Mayús (un solo teclado instalado), la tecla de menú, Mac, Linux y con lector de pantalla

Tanda `cs-f6`, 2026-12-14: Ctrl+Mayús+F6, entre los dos controles. La página con `?tanda=cs-f6` y los resultados en `14-teclas-cs-f6-chrome.json`, `14-teclas-cs-f6-edge.json` y `14-teclas-cs-f6-firefox.json`. Chrome 158, Edge 159 y Firefox 162.0, con perfil limpio. Pulsó mykl, una pasada en cada uno, las tres válidas.

- Mayús+flecha derecha llega y queda retenida en los tres; Ctrl+T no llega en ninguno (mykl marcó «No llega»; en los datos no hay ningún `KeyT`)
- **Ctrl+Mayús+F6 llega y queda retenida** en los tres: `code` F6 con `ctrlKey` y `shiftKey`, sin perder el foco ni ocultarse la página
- En el código actual de Chromium, Ctrl+Mayús+F6 no es atajo del navegador (`investigacion.md`, Atajos de teclado)

### 15. Xiaomi: umbrales del arrastre y de la pulsación larga

2026-12-12. Xiaomi 24094RAD4G (Android 15), `long_press_timeout` del sistema 400 ms (leído, sin cambiar). Chrome 158 y Firefox 161 de Android. Tres repeticiones de cada gesto (`15-umbral-chrome.json`, `15-umbral-firefox-swipe.json`).

Pasadas que no cuentan, guardadas:

- Chrome, primera (`15-umbral-chrome-control-roto.json`): la selección de texto que dejaba un gesto en `#nativo` cambiaba lo que hacía la pulsación larga siguiente, y el control falló. La página borra ahora la selección antes de cada gesto
- Firefox con `input motionevent` (`15-umbral-firefox-motionevent.json`): Firefox recibe el UP y los MOVE de `motionevent` solo cuando empieza el toque siguiente, así que no se pueden medir duraciones. Con `input tap` y `input swipe` llegan a tiempo. Lo único que vale de esa pasada: `contextmenu` a 496-504 ms del DOWN
- En Firefox no se midió mantener y después mover: `input swipe` no sabe esperar quieto y luego moverse

| Gesto | Chrome, `#dock` | Chrome, `#nativo` | Firefox, `#dock` | Firefox, `#nativo` |
|---|---|---|---|---|
| Toque, 200 y 350 ms quieto | `click` | `click`; empieza una selección | `click` | `click` |
| 500, 800 y 1200 ms quieto | `contextmenu` a 493-499 ms; sin `click` | `contextmenu` a 494-499 ms y `pointercancel` justo después (503-514 ms) | `contextmenu` a 497-502 ms; sin `click` | igual; dos veces a 500 ms soltó antes y dio `click` |
| 350 ms quieto y mover 60 px | primer `pointermove` a 386-407 ms; ni `contextmenu` ni `pointercancel` | `pointercancel` al moverse (el navegador desplaza) | sin medir | sin medir |
| 600 ms quieto y mover 60 px | `contextmenu` a 496-498 ms y después los `pointermove`, sin `pointercancel` | `contextmenu` y `pointercancel` | sin medir | sin medir |

- **La pulsación larga del navegador llega a unos 500 ms en los dos**, aunque el sistema dice 400. Si sigue el ajuste de accesibilidad «retardo de mantener pulsado», no se ha comprobado: habría que cambiar ese ajuste
- **Con `touch-action: none` y sin selección, el puntero sigue vivo tras el `contextmenu`**: lo que se mueva después llega como `pointermove`, sin `pointercancel`. Sin ellos, el navegador cancela el puntero al moverse o al llegar la pulsación larga y empieza a seleccionar texto
- **Moverse antes de los 500 ms anula la pulsación larga** en Chrome: con 350 ms quieto y mover, no hay `contextmenu`
- adb sostiene unos 35 ms más de lo pedido con `motionevent` (350 → 383-390) y casi exacto con `swipe`

### 16. Ventana siempre encima desde una ventana aparte

2026-12-14, Windows 10. Chrome 158 del sistema y Firefox 155 de Playwright, con ventana visible; WebKit 26.6 de Playwright, solo para ver si existe la API. Dos pasadas, iguales (`16-encima.json`, la segunda).

- Controles válidos en los dos: pedirla 6 s después del clic da `NotAllowedError` («requires user activation»); con un clic en la principal se abre
- **`window.open` gasta la activación de la principal**: justo después, `navigator.userActivation.isActive` es falso en los dos
- **Un clic en la ventana aparte activa también la principal**: dentro de ese clic, `isActive` de la principal es verdadero, y su `documentPictureInPicture.requestWindow()` abre la ventana encima en los dos
- **La ventana encima pedida por la principal sobrevive a cerrar la ventana aparte** en los dos
- **Con un clic dentro de la ventana encima, la principal puede abrir una ventana normal** con `window.open`, y también la propia ventana encima, en los dos
- Desde un iframe, rechazada en los dos: solo en el contexto de nivel superior
- Pedirla con la API de la propia ventana aparte: en Firefox se abre; en Chrome el clic no termina en 5 s y la ventana deja de responder, las dos veces. Sin buscar la causa; el dock no la necesita
- WebKit: sin `documentPictureInPicture`

### 17. Ventana aparte del dock

2026-12-14, Windows 10. Chrome 158 del sistema y Firefox 155 de Playwright, con ventana visible y sin sonido; WebKit 26.6 de Playwright sin ventana. Dock y ensayo servidos por Vite desde el repositorio (`17-ventana-dock/prueba.mjs`, `17-ventana-dock.json`).

- Controles válidos en los tres: el `<style>` de control queda con `display: block` y da la violación `style-src-elem inline`; la principal carga la fuente
- **CSP**: con `style-src 'self'`, la ventana recibe tres hojas construidas, ningún `<link>` copiado y ninguna violación, y pestañas y raíces tienen su `display: flex`, en los tres
- **Fuente con `url()` relativo**: carga en la ventana (`document.fonts.check` verdadero) en los tres
- **Seis marcos creados por primera vez en la ventana**: React, Preact, Vue, Svelte, Solid y Angular montan en el documento de la ventana; dos clics dan la cuenta 2 y lo escrito llega al eco, en los tres
- **«Always on top»** en Chrome y Firefox: la ventana encima se abre con el contenido y sus estilos, la ventana normal se cierra y se guarda `onTop`; al quitarlo, se abre una ventana normal, la ventana encima se cierra y `onTop` queda en falso. WebKit, sin la API
- **«Back to main window»** desde cada ventana: ninguna raíz de ventana aparte y ninguna ventana abierta, en los tres
- **Ensayo** en Chrome y Firefox, con «Open in new window» en la flotante y vuelta con «Back to main window»:
  - El vídeo sigue sin pausa en la ventana y al volver: unos 1,5 s de avance en 1,5 s
  - El iframe se recarga al ir y al volver: pierde la marca puesta en su ventana las dos veces. Control: al cambiar de pestaña en la misma página la conserva
  - Avisos: en cada viaje, `beforeMove` del vídeo, y `beforeMove` y `afterMove` del iframe
  - En WebKit el panel de vídeo del ensayo no se crea, porque falta `canvas.captureStream`; el resto del ensayo no se probó allí
- «Move to screen»: en Chrome existe `getScreenDetails`, `screen.isExtended` es falso (una pantalla) y el permiso está en `prompt`; Firefox y WebKit no tienen la API ni el permiso `window-management`
- Foco entre ventanas, sin resultado (lo mide la prueba 18): con Playwright, `document.hasFocus()` es verdadero en las dos ventanas a la vez, antes y después de `opener.focus()` y de `focus()` de la ventana aparte
- Método: con ventana visible, a veces un clic de Playwright no termina («waiting for element to be visible, enabled and stable»), sobre todo en una ventana que no está delante. La prueba llama antes a `bringToFront()` y, si aun así no termina en 5 s, reintenta una vez con el ratón en el sitio del elemento sin esa espera. Cada reintento se cuenta: en la pasada guardada, 12 en Chrome y ninguno en Firefox ni WebKit. En otra pasada, sin los reintentos, fallaron así cuatro pasos en Chrome y Firefox

### 18. Foco entre ventanas

2026-12-14, Windows 10. Chrome 158 y Firefox 162.0 instalados. Pulsó mykl, una pasada en cada uno, las dos válidas (`18-foco-chrome.json`, `18-foco-firefox.json`).

- Controles válidos en los dos: el clic que no hace nada deja el foco en la ventana aparte; en cada clic, la ventana pulsada tenía el foco
- Al abrirse, la ventana aparte toma el foco y queda delante, en los dos
- **`focus()` de la ventana aparte desde la principal la trae delante** en los dos, dentro del clic y 3 s después: `hasFocus()` pasa a la aparte y mykl la ve delante
- **`opener.focus()` desde la ventana aparte no trae la principal** en los dos, ni dentro del clic ni 3 s después: el foco sigue en la aparte y mykl ve delante la aparte
- Los mismos resultados en Chrome y en Firefox

### 19. Panel asomado y menú del dock

2026-12-14, Windows 10. Chrome 158 del sistema, Firefox 155 y WebKit 26.6 de Playwright (no es Safari), sin ventana. Una página nueva por caso (`19-asomado/prueba.mjs`, `19-asomado.json`).

- Control válido en los tres: con `popover="auto"`, el clic fuera cierra el panel
- `CloseWatcher` existe en los tres. Solo escritorio: Android sigue en la 11

| Panel | Menú | Al abrir el menú | Al pulsar en el menú | Escape |
|---|---|---|---|---|
| `auto` | `manual` | abierto | **se cierra** | — |
| `auto` | `auto` | **se cierra** | cerrado | — |
| `auto` | `auto` con `showPopover({ source })` | abierto | abierto | cierra |
| `manual` | `manual` | abierto | abierto | **no cierra** |
| `manual` con `CloseWatcher` propio | `manual` | abierto | abierto | cierra, por el `CloseWatcher` |

Igual en los tres.

- **Un menú `manual` de fuera cierra un panel `auto` al pulsarlo**: es el caso de los menús del dock
- **Un `popover="auto"` sin `source` cierra el panel al abrirse**: también lo haría uno de la app colgado de `body`
- **`manual` con `CloseWatcher` propio** aguanta el menú y se cierra con Escape
- Falta en Android: atrás con esta combinación, el foco y TalkBack

### 20. Rejilla en mosaico con NVDA

2026-12-15, Windows 10. NVDA 2026.3.1 como en la 7, en inglés y con sus ajustes de serie de modo exploración. Firefox 155 de Playwright y Chrome 158 del sistema, visibles y delante en todos los pasos. Dos rondas por navegador (`20-mosaico/prueba.mjs`, `20-mosaico.json`, `20-mosaico-chrome.json`).

- Controles válidos en los dos: el botón y el `range` se oyen, la flecha llega al `range`, y el texto de `aria-describedby` se oye solo en su caso
- Las dos rondas dicen lo mismo en todos los pasos, salvo la lectura de la página al cargar por primera vez

| Separador | Por número y paneles | Solo por paneles |
|---|---|---|
| Columna 1 | «Column 1 40%, Resize column 1, Meters and 1 more, and column 2, Scope and 1 more, separator» | «Meters and 1 more 40%, Resize Meters and 1 more, and Scope and 1 more, separator» |
| Fila 1 | «Row 1 50%, Resize row 1, Meters and 2 more, and row 2, Notes and 2 more, separator» | «Meters and 2 more 50%, Resize Meters and 2 more, and Notes and 2 more, separator» |

Igual en los dos navegadores.

- **NVDA dice el valor antes que el nombre y no dice la orientación.** Solo por paneles, nada distingue una columna de una fila salvo los nombres de los paneles
- **`aria-controls` no cambia lo que se oye**: lo mismo sin él, con un id y con dos
- **Las flechas no llegan al separador**: 0 de 16 en cada navegador, y el valor no cambia:
  - Al enfocarlo con Tab, NVDA pasa a «Browse mode» y cada flecha mueve su cursor: dice una letra del nombre, o salta al botón siguiente
  - Causa, en el código de NVDA 2026.3.1 (`source/browseMode.py`, `shouldPassThrough`): el separador no está entre los papeles que activan solos el modo foco. Sí están `SLIDER` y `SPINBUTTON`, y lo que está dentro de un `TOOLBAR`
  - El marcado es el de `packages/dom/src/views/separator.ts`, así que cabe esperar lo mismo en los separadores ya construidos. No probado en el dock
- El botón de menú del separador se alcanza con Tab y se oye con su nombre. No se ha pulsado
- Sin probar: las flechas tras pasar a mano al modo foco (NVDA+Espacio); Inicio, Fin e Intro; otros papeles para el separador; lo que NVDA dice al cambiar el valor del separador

### 22. Portales movidos por el dock

2026-12-18. Chromium 159.0.8154.110, Firefox 155.0 y WebKit 26.6 de Playwright (`22-portales/prueba.mjs`, `22-portales.json`).

- React, Preact 11 y 10, Vue y Solid 2: estado, contexto y eventos siguen tras `moveBefore()`, `appendChild`, la ida a otra ventana y la vuelta; se crean y se desmontan allí sin errores, en los tres
- Solid 1: igual, salvo los clics en la otra ventana, que no llegan hasta que se le pide escuchar en ese documento. Es el control, y lo que hace el adaptador
- **Lo que no vio:** en Solid 2 los clics llegan a la otra ventana solo si el anfitrión estaba fuera de la app al pintarse. El adaptador lo arregla registrando siempre el anfitrión (`diseno-adaptadores.md`, 6, «Fallos encontrados»)

### 23. Angular 20, 21 y 22 compilado antes

2026-12-18. Angular 20.3.36 con `zone.js` 0.15.1, 21.2.28 y 22.3.4, con TypeScript 5.9.3, 5.9.3 y 6.0.3. Chromium, Firefox y WebKit de Playwright (`23-angular/construir.mjs`, `23-angular/prueba.mjs`, `23-angular.json`).

- Las tres versiones, en los tres navegadores: pintar, pulsar, contexto, mover, ventana aparte y vuelta, fallo al crear con «Try again», desmontar y volver. Nada queda en la página al destruir la app, y la consola, vacía con la CSP y Trusted Types puestos
- Un fallo después de montado: la 22 enseña sola el panel de fallo; la 20 y la 21 lo mandan al `ErrorHandler`, y el panel de fallo sale con `injectPanel().fail(error)`
- Salió de aquí el fallo del repintado en mitad de un traslado (`diseno-adaptadores.md`, 6)

### 24. Lector sobre el dock construido

2026-12-23. NVDA 2026.3.1 portátil en silencio, leído de su registro; Firefox 155.0 de Playwright 1.63.0 y Chrome 159.0.8154.113 del sistema. Las flechas, el Tab y el Intro por el sistema; F6 y Alt+Mayús+M a la página (`24-lector/prueba.mjs`, `24-lector.json`, `24-lector-chrome.json`). En seco, sin NVDA, los mismos pasos pasan en los tres motores.

Igual en los dos navegadores:

- Rejilla: al llegar, «Resize column 1, Meters and 1 more, and column 2, Scope and 1 more, slider, Column 1 33%»; cada flecha, el valor nuevo («Column 1 35%», «Column 1 37%»)
- Dock anidado: al entrar con F6, «inside Timeline», el nombre de la región («Timeline layout, region») y la pestaña; al salir, «in the main dock». En Firefox el anuncio va antes de la pestaña, en Chrome después
- Panel de Preact: la pestaña «Counter», el menú del grupo y, dentro, «Counter, property page, Add one, button», como un panel sin adaptador
- La app y el dock a la vez: «Notes hidden. Draft saved», un solo anuncio con las dos partes
- Ventana aparte: se oyen el título de la ventana, la región «Separate window Scope» y la pestaña, pero no el anuncio «Scope in a separate window», en ninguno de los dos. El dock lo dice en la ventana nueva (`onAnnounce` lo recibe) antes de que NVDA haya entrado en su documento Decidido por mykl el 2026-12-23: se deja así, porque la ventana nueva se presenta sola (título, región y pestaña)

### 25. Lector sobre las ventanas de ajustes

2026-12-23. NVDA 2026.3.1 portátil en silencio; Firefox 155.0 de Playwright 1.63.0 y Chrome 159.0.8154.113 del sistema, sobre la página de la 24 (`?caso=ajustes`). Tab, Intro y Escape por el sistema; abrir cada entrada del menú y escribir, a la página (`25-ajustes/prueba.mjs`, `25-ajustes.json`, `25-ajustes-chrome.json`). En seco pasa en los tres motores. El primer intento se paró antes de la primera tecla porque la ventana no llegó al frente; el segundo, porque el Escape del menú no lo cerró (abajo) y el paso siguiente no lo esperaba: desde entonces la prueba cierra lo que quede abierto y anota en cada paso qué hay abierto.

- Cada ventana dice su nombre y su papel al abrirse: «Save layout as, dialog», «My layouts, dialog», «Delete Mine?, dialog, This can't be undone.», «Layout preferences, dialog», «Shortcut help, dialog». En las preferencias, los grupos dicen su nombre y la posición («“More” menu, radio button, checked, 1 of 3»), y el retardo desactivado, «spin button, unavailable»
- El error de «Save as» se oye: «Enter a name», y en Firefox además «invalid entry». Va precedido de «!»: el icono es contenido generado (`content: '!'`, `packages/dom/src/styles.css`, `.tsl-field-msg`) y entra en lo que se lee. Arreglado después: las marcas de `styles.css` llevan texto alternativo vacío (`content: '!' / ''`), y el árbol de accesibilidad de los tres motores da «Enter a name»
- La entrada marcada del menú se lee «✓ Write»: la marca, también contenido generado (`.tsl-menuitem[aria-checked='true']::before`), entra en el nombre, delante de «checked». En la pasada con NVDA la disposición de la página no tenía nombre y solo se oyó «✓»; con nombre, el árbol de accesibilidad de Chrome y Firefox daba «✓ Write», y tras el arreglo, «Write»
- Escape con NVDA en modo foco: la primera pulsación la toma NVDA para volver al modo exploración («Browse mode») y la ventana sigue abierta; hace falta otra. Pasó en las preferencias en los dos navegadores, y en el menú solo en Firefox. Es como trabaja NVDA, no algo del dock
- Al guardar o cerrar, el foco vuelve al botón «Layout» y se oye

