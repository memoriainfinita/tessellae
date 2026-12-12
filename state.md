---
created: 2026-11-26
last_updated: 2026-12-12
---

# tessellae — state

Qué es verdad ahora. Lo que ya pasó vive en `state-history.md`.

## Project

Sistema de disposición común para las apps de mykl y para cualquiera: que el usuario elija qué ver y cómo, como en VS Code, sin que cada app use una librería distinta o algo hecho a mano. Libre y gratuito entero, sin parte de pago. Nace el 2026-11-26 porque dockview separó funciones en un paquete de pago.

Forma acordada con mykl el 2026-11-26: no un clon de dockview, sino dos capas.

- Núcleo común: registro de paneles (cada uno montado una vez), estado, disposiciones de fábrica y propias con versión y migraciones, guardar y restaurar, órdenes de mover compartidas por teclado, menú y arrastre, ventana aparte, accesibilidad e idiomas
- Presentaciones sobre ese núcleo, elegidas o combinadas por cada app: fija con paneles plegables, zonas con pilas de pestañas (como Spectra-visio y las vistas de VS Code), árbol libre de divisiones (como dockview y los editores de VS Code), ventanas flotantes y vista de móvil (pestañas y hojas). El punto de extensión se diseña desde el principio aunque no se construyan todas a la vez

## Status

**Retomar por:** paso 5 del TODO, construcción por el orden de `docs/diseno.md`, 6. Núcleo (`packages/core`) construido el 2026-12-12 según `docs/diseno-nucleo.md`, con 65 pruebas en verde (unitarias, negativas de las comprobaciones, documento de referencia del formato 1 y de propiedades con fast-check), sin commitear; decisiones que surgieron al construirlo aceptadas por mykl ese día (`docs/diseno-nucleo.md`, 5). Siguiente: la capa DOM con la presentación libre, presentando antes su diseño concreto. paso 4 del TODO, diseño de la implementación en `docs/diseno.md`: primera tanda (repositorio, paquetes, herramientas, pruebas, navegadores y orden de construcción) y segunda tanda (API pública: `createDock` y `mountDock`, órdenes, eventos, registro en cualquier momento, presentaciones como punto de extensión público, guardado y textos) aceptadas por mykl el 2026-12-12. Paso 4 dado por hecho por mykl el 2026-12-12. Siguiente, si mykl lo pide: construir por el núcleo (`docs/diseno.md`, 6), presentando antes el diseño concreto de ese paso. Pasos 2 y 3 del TODO hechos; el paso 3 lo dio por hecho mykl el 2026-12-12, con `[PENDIENTE]` de Mac, Linux, NVDA y cambio de idioma. El paso 1 sigue abierto por esos lectores y el Mac. Spec de la capa DOM en `docs/spec-dom.md`: primera tanda escrita el 2026-12-11 con lo que ya fijaban PRD, spec y pruebas y las 16 decisiones que aceptó mykl ese día. Segunda tanda el 2026-12-12, aceptada entera por mykl: atajos investigados (`docs/investigacion.md`, Atajos de teclado) con ámbito, familia Alt+Mayús (Ctrl+Mayús en Mac) y candidatas, y los huecos frente al PRD cubiertos; lo nuevo, también en `docs/prd.md`. Prueba 14 hecha el mismo día en Windows: la página puede quedarse F6 y todas las candidatas en Chrome, Edge y Firefox, así que el choque de F6 con el PRD no se da allí; Mayús F10 abre el menú desde el `keydown` (`docs/pruebas.md`, 14). Umbrales táctiles medidos en el Xiaomi (prueba 15) y fijados por mykl el 2026-12-12: menú con el `contextmenu` del navegador (unos 500 ms), arrastre al moverse tras 350 ms quieto (`docs/spec-dom.md`, 6). Ejemplo de choque del lienzo cambiado a Alt+Mayús+Intro el mismo día. Lienzo de diseño, paso 2, visto y aprobado por mykl el 2026-12-11 (https://claude.ai/artifact/TEW813EUuQBwDLbpSALwVs, privado; páginas Diseño y Archivo). Tanda 1 (piezas), tanda 2 (contenedores: pestañas, estructura, flotantes y móvil) y tanda 3 (presentaciones: fija, zonas, árbol libre, móvil, tablero), cada tabla en claro, oscuro, alto contraste simulado y derecha a izquierda, publicadas el 2026-12-11. Decididas por mykl el 2026-12-11 y llevadas a `docs/spec.md` y al lienzo: zonas por esquinas a elección de la app (como `setCorner` de Qt), en lugar de la prioridad «clásica»; anchuras de serie de Material 3 (600 y 840 px CSS, medidas en el contenedor); F6 en orden de documento por todos los niveles de docks anidados; borrar una disposición propia pide confirmación; el deshacer no pone aviso propio en pantalla; Ctrl (Cmd) al arrastrar suelta el imán; el tema lo elige la app; avisar de que Safari borra lo guardado es cosa de la app; y qué hacer en el guardado parcial cuando el sitio ya no encaja. Completado el 2026-12-11 tras cotejarlo con el PRD, a petición de mykl: menú y pestañas en la ventana flotante, menú de grupo, menú «Layout» con exportar, importar y rehacer, barra «Reopen N windows», editor de atajos con lista de ayuda (tabla nueva, «Ajustes del usuario»), widgets del tablero como `group` y no como región. Grupos de pestañas: el botón pliega y desagrupar va en su menú (mykl, 2026-12-11; `docs/prd.md`). Para la spec de la capa DOM, de la revisión: con `forced-colors` desaparecen sombras y fondos, así que la barra de pestaña activa, la raya de color de los grupos, la marca del panel asomado, el separador y los botones pulsados («More» abierto, asa del tablero) tienen que ir con bordes o contornos; la simulación del lienzo no lo enseña. Segunda pasada contra el PRD y la spec, el 2026-12-11, a petición de mykl: siete tablas nuevas (edición y arrastre de pestañas, ventanas aparte y docks anidados, disposiciones propias y bloqueo, preferencias, avisos y estados vacíos, texto ampliado e idiomas, impresión), «Open panel here…» en el menú de grupo y, en el menú «Layout», las propias, «My layouts…», «Preferences…» y el bloqueo como casilla. Dibujadas sin estar en el PRD, y llevadas después a `docs/prd.md` con lo decidido ese día (mykl, 2026-12-11): marca de inserción al reordenar, copia que sigue al puntero (pestaña y grupo), raya del separador al soltar, nombres largos recortados con tooltip, el tooltip según WCAG 1.4.13, texto al 200 % y menús con traducciones largas (cadenas de alemán y finés de ejemplo, por revisar). Tercera pasada, el mismo día: traer algo de fuera con «Open in» como equivalente, guías e imán de las flotantes más claras, choque de atajos con otra orden y panel cuyo contenido no se pudo crear (este último no está en el PRD). Las notas de la revisión para la capa DOM (movimiento reducido, flotantes fuera de la pantalla, primera carga, foco al cerrar, documento pendiente de cerrar) están resueltas en `docs/spec-dom.md`. Cada tabla en claro es el componente y las otras tres lo importan con otro tema; los estilos van en línea, porque un componente importado solo admite fuentes y `body{margin:0}` en su `<helmet>`. mykl lo ha visto en claude.ai; el navegador integrado no tiene sesión allí. Pruebas 12 y 13 hechas el 2026-12-11 (`docs/pruebas.md`); lo que decidió mykl tras la 13 está en Preferences y en `docs/prd.md`. La spec técnica del núcleo está hecha en `docs/spec.md` (2026-12-10 y 11), con un `[PENDIENTE]` en atajos de serie, para la spec de la capa DOM. Del paso 1, pruebas aisladas: hechas en el PC todas las que no dependen del móvil: 1 a 6 y 10 (espejado) en Chrome, Firefox y WebKit, y la 7 con NVDA en Firefox y Chrome (`docs/pruebas.md`, Resultados). De la 7: el «expanded» que NVDA dice tras Escape se evita devolviendo el foco tras un fotograma pintado (dos `requestAnimationFrame`) o en una tarea nueva; uno solo no basta. El popover nativo sirve si la página intercepta el Escape y lleva el foco. En Chrome con NVDA no hay fallo y el resto se comporta igual; devolver el foco tras un fotograma vale para los dos. En el Xiaomi, hechos el arrastre con el dedo (prueba 8, 2026-11-28) y la hoja con el botón atrás y con TalkBack (prueba 11, 2026-11-29); falta con TalkBack abrir la hoja con doble toque y su gesto de atrás, que se confirman con mykl antes de lanzarlos; Orca, parado por mykl el 2026-11-28 sin pasada válida (la tercera tumbó gnome-shell; detalle y siguiente paso en `docs/pruebas.md`, punto 9); JAWS no por ahora (mykl, 2026-11-27). PRD en `docs/prd.md`, investigación en `docs/investigacion.md`. No hay prisa: Simulacrum sigue con dockview-core.

**Fase:** draft

- Código: espacio de trabajo de pnpm con `packages/core` (núcleo sin DOM, construido el 2026-12-12). En git además: `state.md`, `docs/` (investigación, PRD, pruebas, spec del núcleo, spec de la capa DOM, diseño de la implementación y del núcleo) y el banco de pruebas aisladas en `pruebas/`, que es su propio espacio de trabajo
- Nombre: `tessellae`, elegido por mykl el 2026-12-11 (`docs/prd.md`). Antes, provisional `dock-v0`; carpeta y textos renombrados el 2026-12-11
- Punto de partida (dockview) y lo hecho a mano en otros proyectos: `docs/investigacion.md`, movido desde aquí el 2026-11-27
- PRD con el alcance decidido por mykl el 2026-11-27 sobre todas las investigaciones: qué va y qué no (sección «No va»). Copias anteriores en `.backups/`

## Preferences

- Licencia GPL-3.0-or-later, decidida por mykl el 2026-11-26
- Accesible y con idiomas desde el núcleo (dicho por mykl el 2026-11-26): todos los textos y anuncios traducibles, uso completo con teclado y con lectores de pantalla
- Cuanto más inclusivo, mejor: es lo que lo hace útil para otros desarrolladores (mykl, 2026-11-26). Entra:
  - Escritura de derecha a izquierda: zonas, separadores, orden de pestañas y teclas de flecha espejados
  - Lectores de pantalla: NVDA, JAWS y Narrador en Windows, VoiceOver en macOS e iOS, TalkBack en Android, Orca en Linux
  - Navegadores: Chrome, Edge, Firefox y Safari
  - Teclado completo, sin trampas de foco y con foco siempre visible; alternativa a todo arrastre
  - Alto contraste del sistema (`forced-colors`), reducir movimiento, zoom y ampliación de texto sin que se rompa la disposición
  - Objetivos táctiles amplios y puntero grueso; control por voz y por conmutador, que dependen de nombres accesibles visibles y de no exigir gestos

- [modelo] Un solo árbol de contenedores con tipo; cada presentación son restricciones y un renderizador sobre él, no una estructura propia como en VS Code. Una serialización, una cadena de migraciones, un sitio recordado para el panel oculto y las mismas órdenes en todas las presentaciones. Decidido por mykl el 2026-11-27
- [empaquetado] Núcleo TypeScript sin marco ni DOM, capa DOM sin marco, nodo anfitrión por panel montado por la app con su marco, sin Shadow DOM. Adaptadores oficiales para React, Preact, Vue, Svelte, Solid y Angular; HTML sin marco con la API directa. Decidido por mykl el 2026-11-27 tras `docs/investigacion.md`, Empaquetado y marcos de interfaz
- [alcance] Decidido por mykl el 2026-11-27: desbordamiento en tres formas (por defecto botón «Más» con buscador), menú del separador para cambiar el tamaño sin arrastrar, ventanas aparte que vuelven al recargar con «Reabrir N ventanas», juego completo de atajos activo y reasignable por app y usuario, cerrar según el panel (ocultar salvo documentos), dock en inglés con catálogo que completa la app, asomar al pasar el ratón como opción del usuario. Añadido tras revisar otros gestores de docks: tablero libre como presentación, zona de documentos, reglas entre paneles, docks anidados, temas, hoja de impresión y el resto de huecos de `docs/investigacion.md`, «Otros gestores de docks». Resto del alcance en `docs/prd.md`
- [idiomas] Nombre del panel como contenido visible de la pestaña con `<span dir="auto" lang="…">`, no en `aria-label`; anuncios sin idioma ni FSI/PDI. Decidido por mykl el 2026-12-11 tras `docs/pruebas.md`, 13
- [tema] Tema de serie neutro y sobrio: fuente del sistema, grises y un solo acento azul; cada app pone el suyo con variables CSS. Decidido por mykl el 2026-12-11
- Todo libre: nada de lo que dockview cobra queda fuera por ser "avanzado" (dicho por mykl el 2026-11-26: "la alternativa perfecta, para mí y para cualquiera, sin pago")

## TODO

Orden de trabajo aprobado por mykl el 2026-11-26. Sin código hasta tener el diseño aprobado.

1. [ ] Pruebas aisladas de lo difícil, en una carpeta propia sin tocar ninguna app:
   - Lectores: NVDA hecho en Firefox y Chrome; Orca parado sin pasada válida (gnome-shell cae al arrancarlo); JAWS no por ahora; VoiceOver aparcado con el Mac
   - Hecho: arrastre con el dedo (Xiaomi). Toques reales y por CDP dan lo mismo; el cierre al tocar una pestaña es el botón de cerrar de dockview tapando el centro de la pestaña (`docs/pruebas.md`, 8)
   - Hecho: espejado de derecha a izquierda (el separador decide las flechas; `scrollLeft` negativo en RTL)
   - Hecho: flotante como `region` mejor que `dialog` con NVDA (`dialog` lee todo el contenido al entrar)
   - Contenido en `<slot>` movido cambiando su asignación: no recarga en Chrome, Firefox ni WebKit; falta Safari real (Mac aparcado)
   - Hecho: iframe y vídeo movidos con `moveBefore()` no se recargan en Chrome y Firefox
   - Hecho: el `<video>` sigue reproduciéndose al pasar a una ventana aparte; los iframes se recargan
   - Hecho: el nodo anfitrión movido con `moveBefore()` conserva estado, foco y cursor en los seis marcos
   - Hecho: `content-visibility: hidden` frena iframes en Chrome y no pausa el vídeo
   - Hecho: atrás de Android con la hoja (Xiaomi). Las cuatro formas cierran con el primer atrás sin activación; solo `<dialog>` modal y CloseWatcher dan `cancel`, cancelable solo si se abrió con un gesto (`docs/pruebas.md`, 11)
   - Hecho: hoja con TalkBack (Xiaomi), abierta por script. Solo los `<dialog>` se anuncian al abrir; al cerrar, el foco en `body` se lee «Unlabelled» y las hojas sin foco cierran en silencio (`docs/pruebas.md`, 11). Falta abrirla con doble toque y el gesto de atrás de TalkBack
   - Hecho: elemento personalizado sin sombra movido con `moveBefore()` (prueba 12). Con `connectedMoveCallback` conserva estado y foco; los id de ARIA se resuelven en los tres motores
   - Hecho: umbrales táctiles en el Xiaomi (prueba 15, 2026-12-12). Pulsación larga del navegador a unos 500 ms en Chrome y Firefox, aunque el sistema dice 400; con `touch-action: none` el puntero sigue vivo tras ella. Firefox no recibe a tiempo `input motionevent`; falta mantener y mover en Firefox y si sigue el ajuste de accesibilidad (`docs/pruebas.md`, 15)
   - Hecho: teclado real en Windows (prueba 14, 2026-12-12). F6, Mayús F6, Ctrl+F6, F2, Supr y todas las Alt+Mayús candidatas llegan y quedan retenidas en Chrome, Edge y Firefox; con Mayús F10 retenido, solo Firefox lanza `contextmenu`. Falta con un segundo idioma de teclado, con NVDA, en Mac y en Linux (`docs/pruebas.md`, 14)
   - Hecho: texto bidireccional con NVDA en Firefox y Chrome (prueba 13). FSI y PDI llegan y no cambian lo que se oye; el idioma solo pasa si el nombre es contenido con `lang`, no por `aria-label`, `aria-labelledby`, `ariaNotify` ni región viva
2. [x] Lienzo de diseño de cada presentación y tipo de contenedor, en claro, oscuro, alto contraste y de derecha a izquierda
3. [x] Spec de la capa DOM: renderizador de las presentaciones, montaje de los nodos anfitrión, combinaciones de teclas de serie (decidido por mykl el 2026-12-10: después del lienzo). En `docs/spec-dom.md`; atajos de serie decididos el 2026-12-12 y probados en Windows (prueba 14); quedan como `[PENDIENTE]` Mac, Linux, el cambio de idioma y NVDA
4. [x] Diseño de la implementación: repositorio, paquetes, herramientas, pruebas, orden de construcción y API pública, en `docs/diseno.md`. Abierto por mykl el 2026-12-12; las dos tandas (estructura y API) escritas ese día; dado por hecho por mykl el 2026-12-12 y revisado contra el PRD ese día (10 huecos cerrados)
5. [ ] Construcción, por el orden de `docs/diseno.md`, 6
   - [x] Núcleo, `packages/core`, según `docs/diseno-nucleo.md` (2026-12-12): modelo, limpieza, comprobaciones, reparto, destinos, todas las órdenes del catálogo, historial con reajuste, documento y migraciones, guardado parcial, preferencias, atajos y `createDock`. `pnpm test` y `pnpm typecheck` en la raíz
   - [ ] Capa DOM con la presentación libre

Aparte:

- [ ] `[PENDIENTE]` de investigación aún abiertos: CloseWatcher en Firefox de Android y Safari de iOS (MDN lo da desde Firefox 149 y Safari 27.3; probarlo cuando haya dispositivo); patrón de la rejilla
- [ ] Árabe o hebreo: leer antes las notas del W3C sobre requisitos de composición en árabe y en hebreo, en lo que toque a interfaz; después, consultar con alguien que lea árabe o hebreo con las variantes de derecha a izquierda del lienzo delante (mykl, 2026-12-11; `docs/investigacion.md`, Derecha a izquierda)

## Aparcado

- BandLab y Soundtrap: piden cuenta de mykl y no se ve su código; openDAW ya cubre un DAW web libre. Si se retoma, mykl inicia sesión en el navegador integrado y Claude lee cómo organizan los paneles (mykl, 2026-12-11)
