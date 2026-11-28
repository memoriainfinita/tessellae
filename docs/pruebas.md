---
created: 2026-11-27
last_updated: 2026-11-27
---

# dock-v0 — pruebas aisladas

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
   - JAWS: no por ahora (mykl, 2026-11-27). No deja en un log de texto lo que dice y su demo exige instalar controladores; NVDA queda como referencia en Windows
   - Orca: parado por mykl el 2026-11-28 sin ninguna pasada válida. Instalado en la VM `arr` (46.1), página automática (`07-nvda/index.html?auto=1`) y `07-nvda/orca.sh` copiados a `~/docker/orca-lab/`. La pantalla en negro de la VM se arregló actualizando VirtualBox a 7.2.22. Tres pasadas:
     - Lanzado desde SSH, Orca recibe SIGKILL a los pocos segundos. `orca.sh` lanza ahora Orca y Firefox como unidades de usuario (`systemd-run --user`) dentro de la sesión gráfica. `orca --quit` no existe en la 46.1
     - Primera pasada: el control no dijo nada y Firefox abrió una pestaña nueva. Desde el paso 13 GNOME bloqueó la sesión (`idle-delay` de 300 s) y Orca pasó a leer la pantalla de bloqueo. `orca.sh` mantiene ahora la sesión despierta con `gnome-session-inhibit --inhibit idle` y no arranca si está bloqueada
     - Segunda: empezó con la sesión ya bloqueada
     - Tercera: gnome-shell 46.0 cayó con SIGSEGV a los 2 s de arrancar Orca y se llevó la sesión gráfica. Hipótesis sin comprobar: activar `toolkit-accessibility` con la sesión en marcha. Lo siguiente sería dejarla activa de forma fija e iniciar sesión después
     - Indicio de la primera pasada, sin valor de resultado: con el foco devuelto por el navegador tras cerrar el popover, Orca dijo «Open edge panel collapsed», donde NVDA en Firefox decía «expanded». Con dos `requestAnimationFrame`, también «collapsed». `ariaNotify` se lee
10. Espejado de derecha a izquierda en los tres motores, contra la misma página en LTR. Estaba en el TODO de `state.md` y faltaba en este orden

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
