---
created: 2026-12-17
last_updated: 2026-12-18
---

# tessellae — diseño concreto de guardado, disposiciones y ajustes

Paso 5 del orden de construcción (`diseno.md`, 6): guardado en IndexedDB, menú «Layout» (guardar como, renombrar, borrar, bloquear, restablecer), exportar e importar, guardado parcial, ventana de preferencias y editor de atajos. La ventana aparte del mismo paso ya está hecha en la ronda 3 (`diseno-presentaciones.md`, 6). Aprobado entero por mykl el 2026-12-18, con la propuesta de A: el archivo lleva la disposición activa e importarla la añade como propia.

## 1. Lo que ya fijan PRD, spec, lienzo y núcleo

- Guardado (`prd.md`, Guardado; `spec.md`, 3; `diseno-nucleo.md`, 1):
  - Adaptador `{ load, save, backup(original, motivo), persisted? }`; el de IndexedDB, de serie en `@tessellae/dom`, guarda cada copia del original con su fecha, sin pisar las anteriores
  - Tras cada orden aplicada, agrupando las seguidas; nunca durante un gesto. Hecho en el núcleo (`dock.ts`, `scheduleSave`)
  - Pedir `navigator.storage.persist()`, decir a la app si se concedió (evento `persisted`); avisar al usuario es cosa de la app
  - Fallo al cargar: no se pisa lo guardado sin copia, se carga la de fábrica, evento `loadFailed` y anuncio `load.failed`. Hecho en el núcleo; la capa DOM solo lo anuncia
- Disposiciones (`prd.md`, Disposiciones; `spec.md`, 3 y 4):
  - Órdenes `layout.switch`, `saveAs`, `reset`, `lock`, `rename`, `remove`, `import`, hechas en el núcleo (`commands/layout.ts`)
  - Renombrar y borrar, solo las propias; borrar pide confirmación con el foco en «Cancel», porque no entra en el historial; restablecer no la pide
  - Con la disposición bloqueada, las órdenes que no se pueden usar salen desactivadas, no se quitan
- Exportar e importar: el mismo documento en JSON, con sus versiones; al importar pasa por migraciones y comprobaciones (`spec.md`, 3). Hoy `layout.import` sustituye el documento entero y vacía el historial
- Guardado parcial: `exportPanels` y `restorePanels` en el núcleo, con la regla de dónde va lo que no encaja y el anfitrión con su dock (`spec.md`, 3; `diseno-presentaciones.md`, 10, E)
- Preferencias (`prd.md`, Preferencias del usuario; `spec.md`, 3): seis, guardadas como diferencias con lo de serie de la app: atajos, asomar al pasar el ratón y su retardo, atenuar grupos sin foco, desbordamiento de pestañas, fijadas en fila aparte o en la misma, tamaño en vivo o al soltar. Orden `prefs.set`, hecha. La app puede ocultar las que no use
- Atajos (`prd.md`, Teclado; `spec-dom.md`, 11; `core/src/shortcuts.ts`):
  - Mapa como datos, con ámbito, acordes de dos pasos, choques (`conflicts`) y combinaciones prohibidas (`chordProblems`), hechos en el núcleo
  - Editor: Escape cancela la captura y Tab sale; ninguna de las dos se asigna. Avisa de reservadas y de choques
  - F6 y Mayús F6 siempre activas (`ALWAYS_ACTIVE`): se reasignan, no se quitan
  - Atajos mostrados con la distribución del usuario y con nombres de tecla traducidos; `aria-keyshortcuts`. Hecho en los menús (`views/menus.ts`)
- Foco: las ventanas de la capa (guardar como, preferencias) lo devuelven al botón que las abrió (`spec-dom.md`, 4)
- Lienzo:
  - «Fija»: menú «Layout» en la barra de la app con de fábrica, «My layouts», «Save as…», «My layouts…», «Export to file…», «Import from file…», «Lock layout», «Reset layout», «Undo layout change», «Redo layout change», «Preferences…», «Keyboard shortcuts…»
  - «Disposiciones propias y bloqueo»: «Save layout as» con aviso de nombre repetido y «Replace it»; «My layouts» con «in use», «Rename» en línea y «Delete»; botón «Layout · Locked» con candado y borde, y aviso corto al intentar arrastrar con la disposición bloqueada
  - «Preferencias del usuario»: ventana «Layout preferences» con cinco preferencias, «Keyboard shortcuts…», «Reset preferences» y «Done»; cada cambio se aplica al momento
  - «Atajos de teclado»: editor con buscador, «Change», «Press keys…», aviso de reservada, «Always on», «Not set», «Reset all», choque con «Use for…»; lista de ayuda de solo lectura, por grupos, que se abre desde el menú «Layout» y lleva a «Edit shortcuts…»
  - «Avisos»: aviso visible «Your saved layout couldn't be opened…» con «Export saved layout…», que queda hasta que el usuario lo cierra; «Remove 2 unavailable panels»
- Ensayo: hoy guarda en localStorage y cambia de disposición con un `<select>` propio, con botones de bloquear y restablecer (`packages/ensayo`)

## 2. Huecos

Revisión contra el PRD entero, `spec.md`, `spec-dom.md`, el lienzo y el núcleo, hecha el 2026-12-17 al escribirlo.

A. Qué lleva el archivo y qué hace importar. El PRD dice «exportar e importar la disposición», en singular; la spec, «el mismo documento». Hoy `layout.import` sustituye el documento entero: las disposiciones propias y las preferencias desaparecen sin aviso, y el historial se vacía.
   - Propuesta: el archivo lleva la disposición activa, con la forma del documento (versiones, tabla de instancias y esa disposición sola). Importar la añade como propia, sin tocar las que hay ni las preferencias, y la activa. Con un nombre que ya existe entra con « (2)». La copia de seguridad del aviso de fallo (G) se exporta tal cual, entera
   - Alternativa: el archivo lleva el documento entero e importar lo sustituye, pidiendo antes confirmación. Se pierde: quien solo quería traer una disposición borra las suyas
   - Recomendación: la propuesta. Es decisión de producto: la pregunto
   - Lo técnico de añadir, con la propuesta:
     - Camino propio en el núcleo: el archivo pasa por las cadenas de formato y de la app (`loadDocument` sin `syncFactories` ni `fillWidths`), se toma su disposición y se comprueba el documento ya mezclado con `checkDocument`
     - Ids de instancia: los que ya existen aquí reciben uno nuevo, también donde los nombra la disposición: nodos de panel, `nested[].host`, ventanas y activos de cada grupo. Un documento (`single`) cuyo tipo ya tiene instancia aquí usa la de aquí
     - La disposición entra sin `origin`, `touched` ni `locked`: es propia
     - Cada instancia conserva su `stateVersion`, para que su estado migre al registrarse el tipo
     - Fuera del historial, como cambiar de disposición; el historial no se vacía

B. Cuándo pedir `persist()`: la spec dice que se pide, no cuándo. Según resúmenes de búsqueda, Firefox pregunta al usuario con una ventana propia, Chrome decide sin preguntar y web.dev desaconseja pedirlo al cargar la página (`investigacion.md`, Guardado persistente). `[PENDIENTE: verlo en el Firefox real de mykl]`
   - Al cargar, solo `navigator.storage.persisted()`, que no pregunta, y el evento `persisted` con lo que diga
   - Se pide `persist()` la primera vez que el usuario guarda una disposición propia o importa: es cuando hay algo suyo que perder, y la pregunta llega tras un gesto suyo
   - La app puede pedirlo cuando quiera con `view.requestPersistence()`
   - Adaptador: `persisted?()` y `persist?()`
   - Recomendación: así, y añadir cuándo a `spec.md`, 3

C. «Save as» con un nombre que ya existe: el lienzo ofrece «Replace it», y `layout.saveAs` hoy siempre crea otra.
   - `layout.saveAs` admite `replace: id`: sustituye la propia con ese id y lo conserva, para que siga asignada a sus anchuras
   - Si el nombre es el de una de fábrica, no se ofrece reemplazar: «A factory layout is named Mixing. Choose another name.»
   - Nombres comparados sin distinguir mayúsculas y sin los espacios de los extremos
   - Recomendación: así

D. Dónde va el botón «Layout». El lienzo lo pone en la barra de la app, fuera del dock.
   - `view.layoutButton()` devuelve el botón de serie («Layout», y «Layout · Locked» con candado y borde cuando está bloqueada), que la app coloca donde quiera
   - `view.openLayoutMenu(ancla)`, para la app que tiene su propia barra de menús
   - El botón lleva las variables `--tsl-*` de serie; la app que pone las suyas en el contenedor del dock las pone también en el botón o en `:root`
   - Las ventanas que abre el menú (guardar como, las propias, preferencias, atajos) son de la capa DOM, `<dialog>` modales con `showModal()` dentro del contenedor del dock, para que hereden sus variables; en la ventana desde donde se pidieron (Y). Encierran el foco, Escape las cierra, el resto queda inerte y devuelven el foco a quien las abrió (`spec-dom.md`, 4)
   - Con una ventana de la capa abierta, el dock no atiende sus atajos, tampoco F6, que llevaría el foco a lo inerte
   - Recomendación: así

E. Contenido del menú «Layout», sobre el del lienzo «Fija»:
   - Grupos «Factory» y «My layouts» como `menuitemradio`, con la activa marcada; los nombres de las propias, con `dir="auto"`
   - Elegir una la deja activa para la anchura de ahora, como hace `layout.switch` (`spec.md`, 3); con más de una anchura, una línea al pie del menú lo dice: «Applies at this window width»
   - «Lock layout» como `menuitemcheckbox`
   - «Undo layout change» y «Redo layout change» con su atajo y desactivadas si no hay nada
   - «Keyboard shortcuts…» abre la lista de ayuda, que lleva a «Edit shortcuts…»; el editor se abre también desde «Preferences…». El lienzo no tenía entrada para la lista de ayuda
   - Con la disposición bloqueada salen desactivadas las que cambian la disposición; cambiar de disposición, exportar, preferencias y atajos siguen (`spec.md`, 4, Bloqueos)
   - «Reset layout» solo con una copia de fábrica activa; con una propia, desactivada
   - Recomendación: así

F. «My layouts…»:
   - Lista de las propias, la activa marcada «in use»
   - «Rename» cambia la fila a un campo con «Save» y «Cancel»; Intro guarda y Escape cancela sin cerrar la ventana
   - «Delete» abre una confirmación (`alertdialog`) «Delete Podcast? This can't be undone», con el foco en «Cancel»
   - Sin propias: «No layouts of your own yet. Use Save as… to make one.»
   - Recomendación: así

G. Aviso de fallo al cargar. El lienzo lo dibuja visible, con «Export saved layout…», y la capa DOM hoy solo lo anuncia. Además, tras el primer guardado de la de fábrica la siguiente carga ya no falla, y quien no vio el aviso pierde la ocasión de recuperar su copia.
   - Adaptador: `backups?()`, la lista de copias con fecha y motivo, y `markSeen?(id)`. Las copias no se borran nunca desde tessellae
   - Aviso visible arriba del dock mientras quede una copia sin marcar como vista; «Export saved layout…» descarga esa copia tal cual; cerrar el aviso la marca como vista
   - Visible sin región viva: el anuncio ya lo da el núcleo una vez
   - Si no se pudo ni leer ni copiar (estado `failed`), el aviso dice además «Changes aren't being saved» hasta una importación buena
   - Recomendación: así

H. Adaptador de IndexedDB:
   - `indexedDbStorage({ name })`, con `name` obligatorio: una app con dos docks necesita dos nombres
   - Base `tessellae`, almacén `docs` por nombre y almacén `backups` con id propio, nombre, fecha, motivo, original y si se vio
   - Sin IndexedDB (navegación privada de algún navegador, bloqueo del usuario): `load` da `null` y `save` falla con el evento `saveFailed`, en vez de tratarlo como un guardado roto
   - Con `versionchange`, la conexión se cierra para no bloquear otra versión
   - Recomendación: así

H2. Dos pestañas de la misma app. Cada guardado escribe el documento entero: si la pestaña B guarda una propia, renombra una o cambia una preferencia, el siguiente guardado de A, con su copia vieja, lo borraría.
   - Tras cada guardado, aviso por `BroadcastChannel` con el nombre del dock
   - La pestaña que lo recibe relee lo guardado y lo mezcla: toma de la otra las disposiciones que no está mostrando, la lista y los nombres de las propias, las preferencias y la tabla de instancias, y conserva su disposición activa tal como la tiene. Así nada se mueve bajo el usuario y no se pierde lo de la otra
   - Si la otra borró la disposición que esta muestra, esta la conserva mientras la muestre; al cambiar de disposición se va
   - Cambio de sistema fuera del historial (`reason: 'external'`), en el núcleo, que no vuelve a avisar
   - Recomendación: así

I. Fallo al guardar (`saveFailed`, por ejemplo sin espacio): hoy solo es un evento. Propuesta: sigue así, como `persisted`; avisar es cosa de la app. Recomendación: así

J. Exportar e importar con archivo:
   - Exportar: JSON con sangría de 2, `application/json`, nombre de la opción `exportName` de `mountDock` (de serie, `layouts`) con la fecha: `layouts-2026-12-17.json`. Con `showSaveFilePicker` donde existe (Chromium); si no, enlace de descarga
   - Importar: `<input type="file" accept=".json,application/json">`. Si no se puede leer, si es de una versión más nueva o si no pasa las comprobaciones, nada cambia y lo dice un aviso (T)
   - Recomendación: así

K. Guardado parcial. El PRD lo toma de KDDockWidgets, donde es una función para la app, no un menú del usuario.
   - Sin entrada en el menú: `view.restorePanels(parcial)` restaura y anuncia adónde fue cada panel, como pide la spec; `dock.exportPanels` sigue igual
   - Recomendación: así

L. Ventana de preferencias:
   - La spec lista seis preferencias; los atajos tienen su editor, y las otras cinco van en esta ventana. Al lienzo le falta la de las fijadas: «Pinned tabs: in their own row / in the same row»
   - La nota del lienzo «el menú de un grupo puede darle uno propio» (desbordamiento por grupo) no está en el PRD ni en el núcleo. Propuesta: quitar la nota; el desbordamiento es del usuario para todos los grupos
   - Retardo en segundos, de 0 a 5 con pasos de 0,1, guardado en milisegundos; desactivado si «Show edge panels on hover» no está marcada
   - «Reset preferences» vuelve las cinco de la ventana a lo de serie de la app; los atajos tienen su propio «Reset all». Entra en el historial: no. Se deshace volviendo a cambiarlas
   - La opción `hiddenPrefs` de `mountDock` quita las que la app no use; una sección vacía no sale
   - Recomendación: así, y corregir el lienzo

M. Editor de atajos:
   - Lista las órdenes del mapa (`DEFAULT_SHORTCUTS` y las de la app), con el nombre de su orden y su grupo; buscador por nombre y por combinación
   - Órdenes del menú «Layout» que hoy no están en el mapa entran sin combinación de serie, para que el usuario les dé una: abrir el menú «Layout», guardar como, bloquear, preferencias, lista de ayuda
   - Por fila, «Change», y en su menú «Remove» y «Reset to default». «Change» graba una combinación y sustituye las de esa orden; quien tenía dos de serie (F6 y Ctrl+F6) las recupera con «Reset to default»
   - Acordes de dos pasos: tras grabar la primera, el botón «Add second key» graba la segunda; sin él, una sola. Nada de esperar con temporizador
   - F6 y Mayús F6: «Always on», con «Change» y sin «Remove»
   - Choque: la ventana del lienzo «Already used by Maximize group», con «Cancel» y «Use for Move panel»; la otra queda «Not set»
   - Cada cambio es un `prefs.set`, al momento
   - Mientras graba, las teclas no ejecutan su orden: pulsar Alt+Mayús+M para asignarla no abre «Mover…»
   - Recomendación: así

N. Lista de ayuda: las órdenes con combinación, por grupos, en una tabla de solo lectura con las teclas de cada plataforma y la distribución del usuario; las fijas sin modificador (flechas, F2, Supr, Intro en el separador) también. Recomendación: así

O. Disposición bloqueada:
   - El aviso del lienzo «Layout is locked. Unlock it from the Layout menu.» sale visible al intentar arrastrar o redimensionar, junto al puntero, y se va a los 4 segundos o con la siguiente acción; ya se anuncia (`drag/move.ts`)
   - Recomendación: así

P. «Remove 2 unavailable panels»: entrada en «Open panel» cuando hay más de uno, que manda un `panel.removeUnknown` por cada uno. Recomendación: así

Q. Las ventanas en la vista de móvil y con texto al 200 %: ancho hasta 620 px y nunca más que la pantalla menos 16 px; las filas saltan de línea, no se cortan (`prd.md`, Anuncios e idiomas). Recomendación: así

### Revisión contra el PRD

Segunda pasada, pedida por mykl el 2026-12-18: el PRD entero, `spec.md`, `spec-dom.md`, el lienzo y el código del núcleo y de la capa DOM.

R. Reglas de los paneles (`prd.md`, Modelo: en qué contenedores puede vivir cada uno, reglas entre paneles). `checkDocument` no las mira (`core/src/checks.ts`): una disposición importada podría dejar un panel donde su tipo no lo admite.
   - Al importar, un panel en un sitio que su tipo no admite va adonde van los nuevos, y se anuncia adónde fue, como en el guardado parcial (`restore.placed`)
   - Al cargar lo guardado pasa lo mismo si la app cambió sus reglas entre versiones; la misma regla vale ahí. Es anterior a este paso
   - Recomendación: así

S. Qué trae el archivo además de la disposición (con la propuesta de A):
   - Los documentos no: son contenido que abrió la app, y un archivo de disposición no debe abrir archivos de otro. Los documentos abiertos aquí van a su zona, con la regla de activar una disposición (`spec.md`, 3)
   - Los demás paneles, con su estado: sin él no se restauran. La opción `exportState(instancia, estado)` de `mountDock` deja a la app quitar lo que no deba salir del equipo, como rutas de archivos; de serie, el estado tal cual
   - Los paneles desconocidos se conservan hasta que se registran (`prd.md`, Disposiciones)
   - Una disposición con una presentación que esta app no tiene no se importa; el aviso lo dice
   - Nombre: el suyo; si era una copia de fábrica, el de esa de fábrica aquí; si aquí no existe, «Imported layout»
   - Recomendación: así

T. Aviso al importar mal: no hay ventana de importar, solo el selector de archivos. El aviso sale en la misma franja que el de G, con el motivo («This file isn't a layout», «This layout was made with a newer version», «This layout uses a presentation this app doesn't have»), y se anuncia. Recomendación: así

U. Anuncios y textos que faltan (`prd.md`, Principios: todo traducible y anunciado):
   - `layout.saveAs`, `layout.rename`, `layout.remove` y la importación no tienen texto de anuncio en `dom/src/messages.ts`: «Layout saved as Live show», «Layout renamed to Rehearsal», «Layout Podcast deleted», «Layout imported as Live show»
   - Cambiar una preferencia no se anuncia: el propio control ya dice su estado
   - La disposición de móvil que hace el dock se llama «Mobile», fijo en inglés en el núcleo (`model/mobile.ts`): pasa a un texto del catálogo
   - Recomendación: así

V. La disposición de móvil del dock en el menú: sale solo en las anchuras marcadas `mobile`; en las demás no se ofrece. Recomendación: así

W. Acordes de dos pasos: `conflicts` solo ve combinaciones iguales (`core/src/shortcuts.ts`). Un acorde que empieza por el atajo de otra orden nunca llega a su segundo paso.
   - El núcleo lo cuenta como choque, y el editor lo dice: «Starts with the shortcut of Move panel», con «Cancel» y «Use anyway», que deja la otra sin atajo
   - Recomendación: así

X. Accesibilidad de las ventanas, el botón y los avisos (`prd.md`, Principios):
   - Control por voz (WCAG 2.5.3): el nombre accesible empieza por el texto visible: «Change shortcut for Move panel», «Rename Podcast», «Delete Podcast»
   - Botones de solo icono (cerrar ventana, cerrar aviso) con nombre y con el tooltip de WCAG 1.4.13, como los del dock
   - Buscador del editor: cuántas órdenes quedan, en una región de estado («12 commands»)
   - Grabando, el estado no va solo por color: texto «Press keys…» y borde
   - Colores forzados: botón bloqueado, avisos y grabación con bordes (`spec-dom.md`, 8)
   - Derecha a izquierda: ventanas espejadas; nombres de la app y del usuario con `dir="auto"`
   - Objetivos táctiles del tamaño de los botones del dock, también con puntero grueso
   - Con movimiento reducido, sin animación al abrir y cerrar
   - Atrás de Android cierra la ventana: un `<dialog>` modal lo hace en Chrome. `[PENDIENTE: Firefox de Android, con las pruebas del Xiaomi]`
   - Recomendación: así

Y. Ventanas de la capa pedidas desde una ventana aparte. Las teclas se escuchan en cada ventana (`dom/src/view.ts`): un atajo que abre las preferencias o la lista de ayuda desde una ventana aparte la abriría en la principal, detrás. Se abre en la ventana desde donde se pidió, dentro de su contenedor, que ya copia el tema (`spec-dom.md`, 9). Recomendación: así

Z. Mientras carga: `dispatch` rechaza con «cargando» (`diseno-nucleo.md`, 1). El botón «Layout» sale con `aria-disabled` y no abre el menú hasta que acaba la carga. Recomendación: así

AA. Retardo con decimales: `<input type="number">` con el `lang` del dock. Chrome escribe el decimal según el idioma del navegador, no el de la página. `[PENDIENTE: comprobar la coma decimal en Firefox y Chrome al construir]`. Recomendación: así

AB. «Save as»: el campo sale vacío y con el foco. Con el nombre vacío, «Save» dice «Enter a name» junto al campo; no se desactiva el botón, porque un botón desactivado no explica por qué. Recomendación: así

AC. Impresión y pruebas (`prd.md`, Impresión; Para la app): las ventanas, el botón y los avisos no se imprimen; cada elemento nuevo lleva su atributo `data-tsl` estable. Recomendación: así

## 3. Construcción

- Núcleo:
  - `layout.import` añade (A); `layout.saveAs` con `replace` (C)
  - Adaptador con `persist?`, `backups?` y `markSeen?` (B, G); mezcla de lo guardado por otra pestaña (H2)
  - Órdenes del menú «Layout» en el mapa de atajos, sin combinación (M)
  - Reglas de los paneles al importar y al cargar (R); choques de acordes que empiezan por otro atajo (W); nombre de la disposición de móvil como texto (U)
- Capa DOM:
  - `storage/indexeddb.ts`: el adaptador (H)
  - `dialogs/`: base de `<dialog>` modal y las ventanas de guardar como, las propias, confirmación, preferencias, editor de atajos y lista de ayuda
  - `views/layout-menu.ts`: botón y menú «Layout» (D, E)
  - Aviso de fallo al cargar y de importación fallida (G, T), aviso de bloqueo (O), «Remove N unavailable panels» (P)
  - Textos y anuncios nuevos en `messages.ts` (U)
- Pruebas en Chromium, Firefox y WebKit con axe-core: cada ventana abierta, foco al abrir y al cerrar, Escape, edición en línea, captura de atajos con choques y reservadas, atajos callados con una ventana abierta y al grabar, IndexedDB real, dos docks con el mismo nombre como dos pestañas, copia y aviso de fallo, exportar e importar con archivo, ids repetidos, documentos, desconocidos, paneles fuera de sus reglas y presentación que falta, `persist()` simulado, derecha a izquierda, colores forzados y 320 px
- Ensayo: botón «Layout» en su barra en lugar del `<select>` y los dos botones; IndexedDB en lugar de localStorage
- Docs: `prd.md`, Guardado (A); `spec.md`, 3 (A, B, H2); `spec-dom.md`, sección nueva; `diseno.md`, API pública (`layoutButton`, `openLayoutMenu`, `requestPersistence`, `restorePanels`, `exportName`, `exportState`, `hiddenPrefs`, `indexedDbStorage`)
- Lienzo: preferencia de fijadas y sin la nota del desbordamiento por grupo (L); «Keyboard shortcuts…» y la lista de ayuda (E); «Choose another name» (C); aviso de fallo con «Changes aren't being saved» (G)
- Pruebas manuales: con NVDA, solo con el visto bueno de mykl

## 4. Construido (2026-12-18)

- Núcleo: `document/transfer.ts` (exportar, importar, R), `document/merge.ts` (H2), `layout.saveAs` con `replace`, nombres de fábrica rechazados también al renombrar, `baseShortcuts`, choques por prefijo, `mobileName`
- Capa DOM: `storage/indexeddb.ts`, `dialogs/` (base, confirmación, guardar como, propias, preferencias, atajos), `views/layouts.ts` (botón, menú, archivos, avisos, nota de bloqueo), «Remove N unavailable panels» en `views/menus.ts`
- El módulo del menú se llama `views/layouts.ts`, no `views/layout-menu.ts`: lleva también archivos, avisos y la nota
- Menú con los textos y el orden del lienzo «Fija»: «Export to file…» e «Import from file…» tras «My layouts…», antes de bloquear y restablecer
- Ensayo: botón «Layout» en la barra, IndexedDB con `name: 'ensayo'`
- Lienzo: preferencia de fijadas y sin la nota del desbordamiento por grupo (L), nombre de fábrica y nombre vacío en «Save as» (C), «Changes aren't being saved» y aviso sin región viva (G). «Keyboard shortcuts…» ya estaba en «Fija» y la lista de ayuda en «Atajos», con los títulos del código («Shortcut help», «Edit shortcuts…»)
- Pruebas: `core/test/transfer.test.ts` y `dom/test/ajustes.test.ts`
- Visto en el panel del navegador de la app (Chromium): menú, «Save as» con nombre de fábrica y con uno nuevo, renombrar, preferencias, editor con choque exacto y «Reset all», bloqueo con su nota, lo guardado tras recargar
- En el Firefox de Playwright, sin pantalla: guardar como, lo guardado tras recargar, foco de vuelta al botón, borrar, sin errores en la consola
- Sin ver: Firefox real de mykl (la pregunta de `persist()`, coma decimal), lector de pantalla, 320 px, derecha a izquierda, colores forzados en pantalla

## 5. Decisiones al construir

Aceptadas todas por mykl el 2026-12-18, cada una con su recomendación.

- AD. Carrera entre pestañas (H2): si la pestaña B escribe entre la escritura de A y su relectura, B lee lo suyo y pierde lo de A. Salió en las pruebas al montar un dock mientras el otro guardaba. Hecho: mezcla a tres bandas contra lo último leído o escrito, y `update?` en el adaptador, que IndexedDB hace en una sola transacción. Recomendación: así
- AE. F6 con una ventana de la capa abierta: el dock no lo atiende (D); en Firefox, F6 es también la tecla del navegador para ir a la barra de direcciones y se deja. Recomendación: así; bloquearlo quitaría la barra de direcciones a quien usa teclado
- AF. Choque exacto: la otra orden pierde solo la combinación que choca y conserva las demás; M decía «Not set» pensando en una sola. Recomendación: así
- AG. Importación que falla en la migración o en las comprobaciones: «This file isn't a layout». Recomendación: así
- AH. Órdenes de la app sin nombre en el catálogo: el editor muestra su id; la app da el nombre en su catálogo de textos (`shortcuts.name`). Recomendación: así
- AI. Los atajos del usuario se guardan como diferencias con el mapa de la app, no con el de tessellae. Recomendación: así
- AJ. «Save as» sigue activo con la disposición bloqueada: crea otra, no cambia la bloqueada (`COMMANDS`, `whenLocked`). Recomendación: así
- AK. El historial es de cada disposición: la importada empieza sin deshacer propio; el de las demás sigue. Recomendación: así
- AL. Retardo con decimales (AA): en el panel de la app, con `lang="en"`, Chromium escribe «0,5», con el decimal del idioma del navegador. El Firefox de Playwright, en inglés, escribe «0.5»: no dice si sigue a la página o al navegador. `[PENDIENTE: el Firefox en español de mykl]`. Recomendación: dejarlo; es el control del navegador y el valor se guarda bien
- AM. Lista de ayuda: solo tiene texto, así que su cuerpo toma el foco para poder desplazarlo con el teclado (axe, `scrollable-region-focusable`). Recomendación: así
- AN. R se aplica también al activar una disposición: una guardada antes de que un tipo cambiara sus sitios admitidos tiene el mismo problema que al cargar. Recomendación: así, por la misma regla de R
- AO. A 320 px las ventanas reducen sus márgenes a 8 px y los botones de la tabla de atajos a 8 px de relleno; las teclas parten por cualquier carácter y los nombres solo entre palabras. Recomendación: así
  - Añadido al construir, el 2026-12-22, y aceptado por mykl ese mismo día: con DejaVu Sans (la fuente de `system-ui` en Linux) las tres columnas no caben en 304 px y la ventana se desplazaba de lado. A 480 px o menos cada fila apila el nombre sobre las teclas, con los botones a su lado (`styles.css`, «Three columns do not fit»), y la tabla lleva roles explícitos (`table`, `row`, `cell`…), porque WebKit pierde la semántica de tabla al cambiar el `display`. Recomendación: así, porque vale para cualquier fuente y para traducciones largas

Fuentes: `investigacion.md`, Guardado persistente
