---
created: 2026-12-12
last_updated: 2026-12-13
---

# tessellae — diseño concreto del núcleo

Primer paso del orden de construcción (`diseno.md`, 6): `packages/core`. «mykl»: decidido con mykl el 2026-12-12. Aprobado: autoriza construir el núcleo entero (`state.md`, Preferences; animus).

## 1. Choques resueltos

### Historial

- La foto del historial guarda solo la disposición: árboles, tamaños, ocultos y posiciones (mykl; `spec.md`, 4)
- Fuera de la foto: la tabla de instancias, la pestaña activa de cada grupo y el panel asomado (mykl; `spec.md`, 4)
- Al deshacer o rehacer, la foto se reajusta al estado actual (mykl; `spec.md`, 3 y 4):
  - Quita las hojas cuyas instancias ya no existen
  - Coloca las instancias actuales que no están en la foto como al activar una disposición: documentos a la zona de documentos o al grupo activo; el resto, ocultas
  - Conserva la pestaña activa si sigue en su grupo
  - Pasa las ventanas aparte a flotantes
  - Termina con la limpieza

### Frontera con el DOM

- tsconfig del núcleo con `lib: ["ES2024"]`, sin DOM: el compilador lo hace cumplir (mykl; `prd.md`, Empaquetado)
- Descriptor del núcleo: id, nombre, versión, `migrate`, reglas y `canMove`. `@tessellae/dom` lo amplía con `create`; el núcleo guarda esa parte sin mirarla (mykl; `spec.md`, 2)
- Gancho `beforeClose(instancia)`, que puede devolver una promesa; la capa DOM lo conecta con el `cerrar` de la instancia. De ahí sale «pendiente» en `dispatch` (mykl; `spec.md`, 4)

### Lo que solo sabe el DOM

- `dock.setViewport({ width })`: el núcleo elige la disposición de esa anchura, fuera del historial (mykl; `spec.md`, 3)
- Una división guarda `sizes` y `basis`, el espacio en que se midió. Con `basis` vacío, los tamaños son proporciones (diseños de fábrica). La primera vez que el DOM da el espacio, el núcleo los pasa a px, fuera del historial (mykl; `spec.md`, 1)
- `dispatch(orden, { merge: clave })` junta las órdenes seguidas con la misma clave; `dock.history.seal()` cierra el paso. La capa DOM llama a `seal()` al salir el foco del separador o al soltar. No se guarda hasta entonces (mykl; `spec.md`, 3 y 4)

### Carga

- `createDock` síncrono, con `dock.ready` (promesa con el resultado de la carga) y `dock.status`: cargando, listo o fallo (mykl)
- Mientras carga, `dispatch` rechaza con el motivo «cargando»; la capa DOM pone `aria-busy` (mykl; `spec-dom.md`, 9)
- Sin adaptador de guardado, listo en el acto con la disposición de fábrica (mykl)

### Adaptador de guardado

- `{ load, save, backup(original, motivo), persisted? }`, con `backup` obligatorio (mykl; `spec.md`, 3)
- El de IndexedDB guarda cada copia con su fecha, sin pisar las anteriores (mykl)

## 2. Forma

### Archivos de `packages/core/src`

- `model/`: tipos, constructor anidado de diseños de fábrica, índice de panel a nodo (mykl)
- `checks.ts`, `cleanup.ts`, `sizing.ts`: comprobaciones, limpieza y reparto (mykl; `spec.md`, 1)
- `queries/`: destinos, vecinos, orden de lectura, paneles visibles (mykl; `spec.md`, 1 y 4)
- `commands/`: un archivo por familia del catálogo y la tabla de propiedades de cada orden (mykl; `spec.md`, 4)
- `history.ts`, `registry.ts`, `presentation.ts` (mykl)
- `document/`: tipos, migraciones, carga, guardado parcial, exportar e importar (mykl; `spec.md`, 3)
- `prefs.ts`, `shortcuts.ts` (mapa, ámbitos, acordes y choques), `messages.ts` (claves de anuncio con el tipo de sus parámetros) (mykl; `spec.md`, 3 y 4)
- `dock.ts` (`createDock`), `events.ts`, `index.ts` (mykl)

### Órdenes

- Unión discriminada por `type`, con el id del catálogo: `{ type: 'panel.move', panel, to }` (mykl; `diseno.md`, 7)
- Cada orden, una función pura que devuelve el estado nuevo y la clave de su anuncio, o un rechazo con su motivo (mykl; `spec.md`, 4)
- Tabla por id: cambia la disposición, necesita gesto, entra en el historial, permitida con la disposición bloqueada (mykl; `spec.md`, 4)

### Destinos

Lo que devuelve `destinos()` (mykl; `spec.md`, 4):

- Un grupo y la posición dentro de él
- Al lado de un nodo, por eje lógico (`inline`, `block`) y lado (inicio, fin)
- Una zona
- Flotar
- El borde, por lado lógico
- Una ventana aparte
- En un dock anidado, los mismos destinos dentro de su subárbol, menos flotar, borde, hoja y ventana aparte, que son del principal. `zone` lleva la raíz, y `root` es el sitio entero de un dock vacío (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, 4 y 5)

### Ids

- Los grupos llevan la identidad estable; las divisiones son estructura (mykl; `prd.md`, Modelo)
- Al colapsar una división con un solo hijo, el hijo ocupa su sitio con su id y la división desaparece (mykl)
- Ningún id se reutiliza (mykl)
- Generador inyectable (`ids?: () => string`) para pruebas deterministas; de serie, `crypto.randomUUID()`, llamado al crear, no al importar (mykl)

### Documento guardado

- `format`: versión del formato del dock (mykl; `spec.md`, 3)
- `appVersion` (mykl; `spec.md`, 3)
- `instances`: id → tipo, título, estado y versión del estado (`spec.md`, 3)
- `layouts`: cada una con origen de fábrica y versión, nombre, bloqueo, nodos, raíces y pestaña activa de cada grupo (mykl; `spec.md`, 3)
- La disposición activa para cada anchura (`spec.md`, 3)
- Preferencias como diferencias con lo de serie (`spec.md`, 3)

### Alcance

- El núcleo completo según la spec: todos los contenedores, todas las órdenes del catálogo; flotantes, borde, ventanas aparte y docks anidados como datos (mykl)
- La interfaz de las presentaciones y solo las reglas de la presentación libre; las demás, en el paso 4 con su renderizador (mykl; `diseno.md`, 6)

## 3. Huecos cerrados al revisar contra el PRD

Revisión del 2026-12-12, aceptada entera por mykl.

### Reglas entre paneles

- Etiquetas de afinidad por ámbito, `tags: { group, window, zone }`: dos paneles comparten un ámbito si comparten una etiqueta de ese ámbito; sin etiquetas en un ámbito, comparte con cualquiera (mykl; `prd.md`, Modelo)
- Permisos del tipo: cerrar, fijar, acoplar y flotar; flotar cubre también la ventana aparte (mykl; `prd.md`, Modelo)
- Grupo bloqueado: cambia solo dónde se abre lo nuevo por defecto; abrir en él de forma explícita se rechaza; mover ahí algo existente sigue permitido (mykl; `spec.md`, 4)

### Órdenes añadidas al catálogo

- Navegación: `focus.nextGroup` y `focus.prevGroup` (F6 y Mayús F6, «siempre activas»: la app las reasigna, no las quita), `group.tab` con índice, `group.nextTab` y `group.prevTab`. Las de foco solo dan anuncio; el foco lo mueve la capa DOM (mykl; `prd.md`, Teclado; `spec-dom.md`, 11)
- Tablero: un contenedor `grid` con celdas explícitas (columna, fila, ancho, alto). La rejilla tiene nodo y órdenes propios, `mosaic`, desde el 2026-12-16 (mykl; `diseno-presentaciones.md`, 9, A). `grid.move` y `grid.resize`, construidas ya (mykl; `prd.md`, Presentaciones)

### Estado

- En memoria, dos partes: el documento, que se guarda, y la vista, que no: grupo activo, panel asomado, clase de anchura actual y disposición activa (mykl; `spec.md`, 3)
- Oculto de dos formas: en el árbol, marcado y con su sitio; o fuera de esa disposición. Mostrarlo en el segundo caso lo lleva a la zona de documentos si es documento, si no al grupo activo (mykl; `spec.md`, 1 y 3)
- El documento guarda solo el nombre puesto al renombrar; títulos y decoraciones de la app, y sus funciones de traducción, viven fuera del estado (mykl; `spec.md`, 2)
- Quitar un tipo registrado: sus instancias vuelven a desconocidas, tratadas como ocultas (mykl; `spec.md`, 2)
- Fallo al migrar el estado de una instancia: se conserva sin migrar, se trata como desconocida y sale un evento, sin tumbar la carga (mykl)

### Disposiciones e historial

- Disposiciones de fábrica (mykl; `spec.md`, 3):
  - Ids de grupo deterministas, de la disposición y la posición en el constructor: «Restablecer» devuelve los mismos
  - Marca `touched` en cada copia: si la app sube la versión y la copia no se tocó, se sustituye; si se tocó, se conserva migrada
  - La app dice cuál es la de serie para cada anchura; cambiar de disposición a mano la asigna a la anchura actual
- Historial por disposición; cambiar de disposición no entra e importar lo vacía (mykl; `spec.md`, 4)
- Maximizar y modo enfoque, guardados en la disposición y en el historial; rechazados con la disposición bloqueada (mykl; `spec.md`, 4)
- `dispatch(orden, { gesture: true })`: la capa DOM dice si la orden viene de un gesto (mykl; `spec.md`, 4)
- Deshacer dentro de un gesto reabre como ventana aparte solo una ventana; las demás, flotantes (mykl; `spec.md`, 4; `prd.md`, Ventana aparte)

### Tamaños, posiciones, guardado y atajos

- Los tamaños medidos se guardan solo al pasar de proporciones a px; el reparto al cambiar el espacio es una consulta pura que no cambia el estado (mykl; `spec.md`, 1)
- Mínimo, máximo y prioridad de un grupo, de los tipos de sus paneles (mykl; `prd.md`, Modelo)
- Reparto al añadir una vista (repartir, quitárselo a una, automático, entrar oculta), opción del tipo (mykl; `prd.md`, Modelo)
- Plegar recuerda el tamaño anterior (mykl)
- Pestañas fijadas siempre delante, como regla de la limpieza (mykl; `prd.md`, Pestañas)
- Posición de una flotante en ejes lógicos desde el inicio; la capa DOM la espeja (mykl; `prd.md`, Modelo)
- Guardado agrupado en una microtarea y nunca con un gesto abierto (mykl; `spec.md`, 3), de uno en uno. Desde el 2026-12-28, el que falla se reintenta a los 1, 5 y 30 s, con el `setTimeout` del entorno si lo hay, y `dispose()` guarda lo que quede, también con un gesto abierto
- Mapa de atajos con la familia como modificador abstracto, `Dock+KeyM`: Alt+Mayús en Windows y Linux, Ctrl+Mayús en Mac. Ctrl+F6 como segunda combinación de F6. Lista de reservadas en el núcleo para el aviso del editor (mykl; `spec-dom.md`, 11)

## 4. Pruebas y versiones

- Vitest en Node (mykl; `diseno.md`, 4):
  - Unitarias por módulo
  - De propiedades con fast-check, solo de desarrollo: secuencias de órdenes al azar mantienen las comprobaciones; deshacer todo devuelve la disposición de partida; guardar y cargar devuelve lo mismo
  - Cadena de migraciones con documentos antiguos en `fixtures/`
  - Destinos y rechazos por bloqueo, reglas del tipo y `canMove`
- Versiones comprobadas el 2026-12-12 con `pnpm view`: TypeScript 7.0.2, Vitest 5.1.2, fast-check 4.11.0; Node 24 o superior; pnpm 11.1.1 (mykl)

## 5. Decisiones al construir

Surgidas al construir `packages/core` y aceptadas por mykl el 2026-12-12.

- Con la disposición bloqueada se puede abrir y cerrar documentos, solo en grupos que ya existen o en una raíz vacía, para que la app abra archivos sin desbloquear (mykl, 2026-12-12)
- Abrir, cerrar, quitar paneles desconocidos y restablecer no marcan la copia de fábrica como tocada: solo cuentan los cambios de forma del usuario (mykl, 2026-12-12)
- Las divisiones nuevas pasan a px dentro del paso del historial de la orden que las crea, para no mezclar unidades. Cambia la línea de 3 que dejaba la medida fuera del historial; la medida al cambiar el espacio sigue fuera (mykl, 2026-12-12)
- `dock.measure(raíz, espacio)`: la capa DOM mide las raíces de borde y las anidadas; `setViewport` solo da la principal. El paso a px se hace en un solo sitio, al cambiar el estado, y también escala los tamaños guardados al plegar (mykl, 2026-12-12)
- Órdenes añadidas al catálogo: `focus.group`, que la capa DOM da cuando el foco entra en un grupo, y `window.raise`, traer una flotante al frente (mykl, 2026-12-12; `spec.md`, 4)
- Ctrl+Mayús+RePág y AvPág, reservadas, porque Chrome mueve la pestaña con ellas. Las combinaciones de serie de Mac para pestaña siguiente y anterior quedan marcadas como reservadas hasta probar en Mac (mykl, 2026-12-12; `spec-dom.md`, 11)
- Ctrl+Mayús+F6 como segunda combinación de grupo anterior, pareja de Ctrl+F6 (mykl, 2026-12-12; `spec-dom.md`, 11). Llega y se queda en la página en Chrome, Edge y Firefox en Windows (`pruebas.md`, 14, tanda del 2026-12-14); en Mac, sin probar
- «Guardar como propia» deja activa la disposición nueva (mykl, 2026-12-12)
- Un tipo con reparto «entrar oculta» deja el panel oculto en su sitio desde el principio (mykl, 2026-12-12)
- Tablero: al mover o agrandar un widget, los que se solapan bajan (mykl, 2026-12-12)
- `nested` en el constructor de fábrica; abrir un panel anfitrión crea su raíz anidada (mykl, 2026-12-12). Desde el 2026-12-17 la tiene siempre, también si la disposición de fábrica no la da (`diseno-presentaciones.md`, 10, fallo 7)
- Si no se puede leer lo guardado, o falla la copia de seguridad, el dock queda en `failed`: trabaja con la disposición de fábrica y no guarda hasta una importación buena (mykl, 2026-12-12; `spec.md`, 3)
- Surgidas al construir la capa DOM, aceptadas por mykl el 2026-12-12 (`diseno-dom.md`, 9):
  - La zona de documentos vacía cuenta como grupo visible: entra en F6 y en el grupo vecino, y conserva su espacio al repartir tamaños (mykl, 2026-12-12)
  - F6 se salta los grupos tapados por uno maximizado o en modo enfoque, y los paneles visibles son solo los de ese grupo (mykl, 2026-12-12; `spec-dom.md`, 4)
  - Consultas nuevas en el dock: `sizes(raíz, espacio)`, los px de cada hijo de una división, y `layoutName(id)`, el nombre que se muestra de una disposición, el propio o el de fábrica. Y la función `coveringGroup(foto)`, que usan F6, los paneles visibles y la capa DOM (mykl, 2026-12-12)
  - `dock.commands`, un método por cada orden del catálogo, y `setInstanceState(instancia, estado)`, fuera del historial (mykl, 2026-12-12; `diseno-dom.md`, 1)
- Tras revisar el PRD entero, aceptados por mykl el 2026-12-12 (`diseno-dom.md`, 9):
  - `targets` y `checkTarget` admiten mover un panel dentro de su propio grupo con `index`, que cuenta las demás pestañas; solo si cambia el orden y las fijadas siguen delante (mykl, 2026-12-12). Cambia lo de antes: `panel.move` a su propio grupo sin `index`, que lo llevaba al final, ahora se rechaza con `invalid-target`; para llevarlo al final se da el `index` (mykl, 2026-12-12)
  - Cerrar un documento mientras la app decide devuelve la misma promesa pendiente, sin volver a llamar a `beforeClose` (mykl, 2026-12-12; `spec-dom.md`, 9)
  - Preferencia `pinnedTabs: 'row' | 'inline'`, de serie `row`; campo `singleTab` del grupo y orden `group.singleTab`, que entra en el historial y respeta el bloqueo (mykl, 2026-12-12; `spec.md`, 3 y 4)
- Al construir el arrastre, aceptados por mykl el 2026-12-13 (`diseno-arrastre.md`, 4):
  - `targets` y `checkTarget` admiten `Placeable`: lo que se mueve, o `{ panelType }` para un panel aún sin abrir, con los destinos que aceptaría `panel.open` (Claude, 2026-12-12)
  - Un paso del historial abierto con `merge` que termina donde empezó se descarta al cerrarse (Claude, 2026-12-12)
