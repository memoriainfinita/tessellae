---
created: 2026-12-10
last_updated: 2026-12-12
---

# tessellae — spec técnica

Paso 2 del TODO de `state.md`, a partir de `docs/prd.md`. Secciones: 1 modelo del núcleo, 2 registro de paneles, 3 formato guardado y migraciones, 4 órdenes compartidas. «mykl» sin fecha: decidido con mykl el 2026-12-10 (sección 1) o entre el 2026-12-10 y el 2026-12-11 (sección 2), o el 2026-12-11 (secciones 3 y 4).

## 1. Modelo del núcleo

### Forma

- Un solo árbol de contenedores con tipo; cada presentación son restricciones y un renderizador sobre él (`prd.md`, Modelo; `state.md`, Preferences [modelo])
- Núcleo en TypeScript sin marco y sin DOM; no toca `window` ni `document` al importarse (`prd.md`, Empaquetado)
- Estado inmutable: cada orden es una función pura de estado a estado nuevo, con estructura compartida (mykl)

### Representación

- Tabla plana de nodos por id; cada nodo con `parent` y `children` (mykl)
- Lista de raíces en la misma tabla (mykl):
  - Principal
  - Cada ventana flotante, con su posición y tamaño
  - Cada ventana aparte, con su sitio en la pantalla, su pantalla, si está siempre encima y dónde estaba como flotante (`diseno-presentaciones.md`, 6, A)
  - Cada borde, con lados lógicos y su grosor en px (`size`); sin él, un cuarto del dock (`diseno-presentaciones.md`, 7, B)
  - Cada hoja de móvil, con un nodo `sheet` y su grupo; una sola abierta a la vez (`diseno-presentaciones.md`, 7, A)
  - Cada dock anidado, colgado de un nodo del árbol de fuera
- Cada raíz declara su presentación (mykl)
- La misma forma en memoria y al guardar (mykl)
- Diseños de fábrica escritos con un constructor anidado y por proporciones, que produce la tabla (mykl)
- Ids de grupo estables (`prd.md`, Modelo)
- Índice de panel a nodo: cada panel una sola vez en todas las raíces y niveles (`prd.md`, Núcleo; mykl)

### Nodos

- Tipos de contenedor: pestañas, división, rejilla, paneles apilados que se pliegan, ventana flotante, panel en el borde, hoja de móvil, zona de documentos (`prd.md`, Contenedores)
- Hoja: panel, con el id de instancia y su tipo (mykl)
- Paneles desconocidos: hojas con id sin registrar, conservadas (`prd.md`, Disposiciones; mykl)
- Orientación de una división en ejes lógicos, `inline` y `block` (mykl)
- «Inicio» y «fin» en lugar de izquierda y derecha; los píxeles se traducen en la frontera con el DOM (`prd.md`, Modelo)

### Tamaños

- En px CSS por hijo; la división guarda el tamaño en que se midió (mykl)
- Al cambiar el espacio disponible, la prioridad decide quién lo absorbe (mykl)
- Diseños de fábrica convertidos de proporciones a px la primera vez que se colocan (mykl)
- Por vista: tamaño de serie, mínimo, máximo, prioridad y plegado al llegar al mínimo (`prd.md`, Modelo)
- Reparto al añadir o quitar una vista: repartir entre todas, quitárselo a una, automático, o entrar oculta con su tamaño guardado (`prd.md`, Modelo)
- El reparto es una función pura del núcleo que recibe el espacio disponible (mykl)

### Ocultos

- El panel oculto queda en el árbol, en su sitio, marcado, con su tamaño (mykl)
- Un grupo con solo paneles ocultos sigue en el árbol y no se pinta (mykl)
- Un widget oculto del tablero guarda su celda sin ocupar sitio; al volver, lo que esté en ella baja (`diseno-presentaciones.md`, 8, 6)

### Vecinos y orden de lectura

- Calculados desde el modelo, sin medir el DOM (`prd.md`, Modelo)
- Saltan lo oculto (mykl)
- En un tablero, el orden va por filas y, en cada fila, del inicio al fin; el vecino es el widget más cercano en esa dirección que se solapa en el otro eje (`diseno-presentaciones.md`, 8, 5)

### Docks anidados

- Un panel puede contener otro dock; F6 y los anuncios saben en qué nivel están (`prd.md`, Modelo)
- Subárbol del mismo estado: una tabla, un historial, una cadena de migraciones; mover entre niveles es una orden más; el nivel sale del árbol (mykl)
- F6 recorre en orden de documento los grupos de todos los niveles, sin dar vueltas dentro de uno; el anuncio dice el nivel al entrar y al salir. «Subir de nivel» puede existir como orden sin atajo de serie (mykl, 2026-12-11)
- Lo concreto, en `diseno-presentaciones.md`, 10 (mykl, 2026-12-17):
  - Todo panel de un tipo `hostsDock` tiene su raíz anidada, aunque la disposición no la dé, y cada una su presentación; móvil no se elige para ellas
  - Cada orden se mira con la presentación del dock del nodo que toca; mover entre dos docks lo permiten los dos
  - Flotantes, bordes, hojas y ventanas aparte son solo del dock principal
  - Cada dock tiene su grupo maximizado; el modo enfoque llena el principal
  - Cerrar un anfitrión que es documento pregunta antes por los documentos de dentro y los cierra con él; los demás quedan ocultos y sin sitio
  - Un anfitrión no va dentro de su propio dock, tampoco a través de otros

### Comprobaciones

Siempre, en cualquier presentación (mykl):

- Sin huérfanos ni ciclos
- Cada panel una sola vez
- Cada nodo solo con los hijos que admite su tipo

### Limpieza

- Cada tipo de contenedor declara si persiste vacío y si se colapsa con un solo hijo (mykl)
- La presentación endurece esas reglas, no las relaja (mykl)
- Función pura al final de cada orden (mykl)

### Presentación, para el núcleo

- Tipos de contenedor admitidos, cómo se anidan, reglas de limpieza, órdenes y destinos permitidos (mykl)
- El renderizador va a la spec de la capa DOM (`spec-dom.md`), después del lienzo (mykl)
- Zonas: cada esquina es de una de sus dos zonas vecinas, a elección de la app, como `QMainWindow::setCorner` de Qt; «inferior a todo lo ancho» y «laterales a toda la altura» son dos combinaciones (mykl, 2026-12-11)
- Tablero: un `grid` raíz con `columns`, `rowHeight` (80 px de serie) y `compact`, y un grupo de un panel por celda; lo que se solapa baja en orden de lectura y, con `compact`, sube mientras haya hueco; el `grid` raíz se queda aunque se vacíe; tamaño del widget en el tipo (`board`), 4 × 2 de serie (`diseno-presentaciones.md`, 8, 1 a 4 y C)
- Tablero con `compact: 'flow'`: cada widget sube solo hasta el que tiene encima, y uno oculto no guarda hueco (`diseno-presentaciones.md`, 13)

### Rejilla (`mosaic`)

Aprobada por mykl el 2026-12-16 (`diseno-presentaciones.md`, 9). En el modelo, `mosaic`; en la interfaz, «Grid». El nodo `grid` es solo el tablero.

- Hijos: grupos en orden de lectura; la celda de cada uno sale del orden y del número de columnas, no se guarda
- `columns`: un número o `auto`; `minColumn`, 240 px CSS de serie para el cálculo automático
- Automáticas: de los números de columnas que caben a lo ancho y, si alguno cabe, también a lo alto, el que deja las celdas más cerca de 4:3; en empate, el de más columnas
- Fijas que no caben: se pintan las que caben, sin tocar el número guardado
- El último grupo de una fila incompleta ocupa las columnas que quedan
- Tamaños: pesos por columna y por fila, comunes a todos sus grupos; los px salen del espacio medido
- El espacio de cada rejilla está en la vista (`view.spaces`), no en el documento: lo da la capa DOM con `dock.measure`
- Plegado por columna o fila; la última abierta no se pliega
- Un grupo oculto guarda su puesto y no ocupa celda
- Se queda aunque tenga un solo grupo

### Plegado

- Lo plegado no cuenta como visible: sus paneles reciben el aviso de oculto, y no salen en `visiblePanels`, en la impresión ni en el orden de lectura
- Mostrar o activar un panel plegado lo despliega, también con la disposición bloqueada, y fuera del historial
- El último hijo abierto de una división no se pliega
- `snap` pliega al llegar a la mitad del mínimo, solo el hijo de antes del separador
- Repartir igual deja plegado lo plegado
- Maximizar un grupo plegado, o ponerlo en modo enfoque, lo despliega

### Fuera de esta sección

- A la sección 2: en qué contenedores puede vivir cada panel, documento o no, aviso de visible, oculto y cambio de ventana (`prd.md`, Modelo)
- A la spec de la capa DOM (`spec-dom.md`): hueco en la cabecera de cada pila para las acciones del panel (`prd.md`, Modelo)
- A la spec de la capa DOM (`spec-dom.md`): el tema lo elige la app y tessellae sigue sus variables y su `color-scheme`, sin preferencia propia; Ctrl (Cmd en Mac) durante el arrastre suelta el imán de las flotantes (mykl, 2026-12-11)

## 2. Registro de paneles

### Tipos e instancias

- El registro describe tipos de panel; cada panel del árbol es una instancia con id propio que apunta a su tipo (mykl)
- Un panel único es un tipo con una sola instancia (mykl)
- Tipos registrados también por otras apps o complementos (`prd.md`, Disposiciones)
- El tipo da un nombre por defecto; cada instancia puede tener título propio. Los dos los da la app ya traducidos (mykl; `prd.md`, Anuncios e idiomas)

### Montaje

- Cada instancia se monta una sola vez (`prd.md`, Núcleo)
- El dock da un nodo anfitrión por instancia y la app monta ahí con su marco; los paneles nunca son hijos que el marco pinte dentro del dock (`prd.md`, Empaquetado)
- El contenido se crea la primera vez que se muestra y desde ahí sigue montado (`prd.md`, Modelo)

### Ciclo de vida

- El descriptor del tipo tiene `create(contexto)` (mykl)
- El contexto da el nodo anfitrión, el id de instancia y el estado guardado (mykl)
- Desde el contexto, la instancia cambia su título, icono y decoraciones (modificado, aviso); el dock los lleva también al nombre o la descripción accesible (mykl; `prd.md`, Pestañas)
- `create` devuelve un objeto por instancia con métodos opcionales (mykl):
  - Visible u oculto
  - Antes y después de cambiar de ventana
  - Cerrar
- Los ocultos siguen montados; el panel decide qué hacer (`prd.md`, Modelo)
- En una ventana aparte los iframes se recargan al ir y al volver: el aviso de antes de cambiar de ventana es para que el panel guarde y recupere su estado (`prd.md`, Ventana aparte; `pruebas.md`, 6)
- Cerrar de verdad solo los tipos declarados documento; los demás se ocultan (`prd.md`, Modelo; Cerrar y ocultar)

### Estado de la instancia

- Versión del estado de cada tipo, aparte de la versión del diseño (`prd.md`, Modelo)
- El dock guarda el estado de cada instancia sin interpretarlo, con la versión de su tipo; su migración, en la sección 3 (mykl)

### Reglas

- Datos en el descriptor (`prd.md`, Modelo; mykl):
  - Contenedores admitidos
  - Etiquetas de grupo o afinidad: qué paneles pueden compartir grupo, ventana o zona
  - Permisos de cerrar, fijar, acoplar y flotar
  - Renombrar, si el tipo lo permite (`prd.md`, Pestañas)
- Función pura opcional `canMove` en el tipo, para restringir más según el momento; el núcleo la consulta al calcular los destinos (mykl)
- El menú de mover solo ofrece destinos válidos (`prd.md`, Modelo)

### Desconocidos

- Instancias cuyo tipo no está registrado: se conservan siempre, tratadas como ocultas (`prd.md`, Disposiciones; mykl)
- Solo se quitan con una orden de la app o del usuario; en el menú de paneles salen como «no disponible» (mykl)

## 3. Formato guardado y migraciones

### Documento del dock

- Un documento por dock, con la misma forma en memoria y al guardar (sección 1)
- Tabla de instancias por dock: id, tipo, título, estado y versión del estado (mykl)
- Cada disposición es un árbol que coloca instancias de esa tabla (mykl)
- Al activar una disposición, las instancias que no están en ella (mykl):
  - Documentos: a la zona de documentos; sin ella, al grupo activo
  - El resto: ocultas
- Preferencias del usuario en el mismo documento (mykl)
- Paneles desconocidos conservados (`prd.md`, Disposiciones; sección 2)

### Disposiciones

- De fábrica y propias (`prd.md`, Disposiciones)
- Una activa por anchura de pantalla (`prd.md`, Disposiciones)
- Anchuras de serie, las clases de Material 3 medidas en el contenedor del dock, no en la ventana: compacta por debajo de 600 px CSS (vista de móvil), media hasta 839, ancha desde 840; la app las cambia (mykl, 2026-12-11)
- Una anchura marcada `mobile` (de serie, la compacta) sin disposición de la app recibe `tsl:mobile`, hecha por el dock desde la de la anchura siguiente (`diseno-presentaciones.md`, 7, D)
- Bloquear y restablecer (`prd.md`, Disposiciones)
- Borrar una propia pide confirmación, con el foco en «Cancelar», porque no entra en el historial; restablecer no confirma, porque se deshace (mykl, 2026-12-11)
- La de fábrica no cambia: la da la app en su código (mykl)
- El usuario trabaja sobre una copia ligada a la de fábrica, con su id de origen y su versión (mykl)
- «Restablecer» vuelve a la de fábrica actual (mykl)
- «Guardar como propia» crea una independiente (mykl)
- Al cambiar de disposición, un documento de dentro de un anfitrión va al dock de ese anfitrión, si la nueva lo tiene; un anfitrión que es documento y la nueva no conoce llega con una copia de su dock, salvo los paneles que la nueva ya tiene colocados (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, C)
- Si la app cambia sus diseños de fábrica, la copia tocada se conserva migrada por la cadena de la app; «Restablecer» da la nueva (mykl)

### Versiones y migraciones

- Tres cadenas de funciones puras de cada versión a la siguiente, en este orden (mykl):
  1. Formato del dock
  2. Disposiciones de la app: tipos renombrados, fábrica cambiada
  3. Estado de cada tipo (`prd.md`, Modelo)
- La tercera es perezosa: el estado de una instancia se migra cuando su tipo se registra, antes de `create` (mykl)
- Una instancia sin registrar viaja con su versión hasta entonces (mykl; sección 2)

### Preferencias del usuario

Guardadas solo como diferencias con lo de serie de la app (mykl):

- Atajos reasignados (`prd.md`, Teclado)
- Asomar al pasar el ratón y su retardo (`prd.md`, Paneles en el borde)
- Atenuar los grupos sin foco (`prd.md`, Grupos)
- Forma de desbordamiento de pestañas (`prd.md`, Pestañas)
- Fijadas en fila aparte o en la misma fila (`prd.md`, Pestañas; mykl, 2026-12-12)
- Cambio de tamaño en vivo o al soltar (`prd.md`, Separadores)

### Fallos al cargar

Versión más nueva que la conocida, migración que lanza un error o comprobaciones de la sección 1 que no pasan (mykl):

- No se sobrescribe lo guardado con un resultado fallido
- Copia aparte del original
- Se carga la disposición de fábrica
- Aviso a la app por evento y al usuario con un mensaje visible y anunciado
- Sin migraciones hacia atrás

### Ventanas aparte

- Se guarda la raíz de cada ventana aparte con su árbol (mykl)
- Al recargar, cada una vuelve a la principal como ventana flotante, con su árbol (mykl; `prd.md`, Ventana aparte)
- «Reabrir N ventanas» las convierte de nuevo en ventanas aparte, una por gesto (`prd.md`, Ventana aparte)
- Lo mismo al activar otra disposición y al volver desde la caché del navegador (`diseno-presentaciones.md`, 6, huecos 1 y 12)
- La flotante que fue ventana aparte guarda su sitio en la pantalla, su pantalla y si estaba encima, para reabrirla igual; solo se ofrece reabrir la que era ventana al cerrarse la página, no la que volvió con «Back to main window» o «Close window» (`diseno-presentaciones.md`, 6, A)
- Mover o redimensionar una ventana aparte se guarda, pero no entra en el historial (`diseno-presentaciones.md`, 6, B)

### Qué no se guarda

- Arrastre en curso, panel asomado, menús abiertos, foco, historial (mykl). La altura de una hoja sí se guarda (`diseno-presentaciones.md`, 7, hueco 42)

### Cuándo se guarda

- Tras cada orden aplicada, agrupando las seguidas; nunca durante un gesto (mykl)
- Por un adaptador: la app elige dónde (`prd.md`, Guardado)
- Por defecto IndexedDB, pidiendo `navigator.storage.persist()` (`prd.md`, Guardado)
- Dice a la app si `persist()` se concedió; avisar al usuario (Safari borra lo guardado tras 7 días sin uso) es cosa de la app (mykl, 2026-12-11)
- Al cargar, solo `navigator.storage.persisted()`, que no pregunta; `persist()` se pide la primera vez que el usuario guarda una propia o importa, o cuando la app llama a `requestPersistence()` (`diseno-ajustes.md`, B)
- Copias de lo que no se pudo cargar: el adaptador las lista con fecha y motivo y guarda si el usuario las vio; tessellae no las borra (`diseno-ajustes.md`, G)

### Dos pestañas

- Tras cada guardado, aviso a las otras pestañas con el nombre del dock (`diseno-ajustes.md`, H2)
- La que lo recibe relee y mezcla: de lo que cambió cada lado desde su última lectura, gana quien lo cambió; su disposición activa se queda como la tiene (`diseno-ajustes.md`, H2)
- Si la otra borró la activa, se conserva mientras se muestre (`diseno-ajustes.md`, H2)
- Cambio de sistema fuera del historial, `reason: 'external'` (`diseno-ajustes.md`, H2)
- Con `update` en el adaptador, el guardado lee, mezcla y escribe sin que otra pestaña escriba en medio; IndexedDB lo hace en una transacción (al construir, aceptado por mykl el 2026-12-18; `diseno-ajustes.md`, AD)

### Exportar e importar

- El archivo lleva la disposición activa con la forma del documento: versiones, tabla de instancias y esa disposición sola (mykl, 2026-12-18; `diseno-ajustes.md`, A)
- Al importar pasa por las migraciones y las comprobaciones (mykl)
- Importar la añade como propia y la activa, sin tocar las demás ni las preferencias; fuera del historial, que no se vacía (mykl, 2026-12-18; `diseno-ajustes.md`, A)
- Los documentos no viajan; los demás paneles, con su estado, que la app puede recortar con `exportState` (`diseno-ajustes.md`, S)
- Nombre: el suyo; si era copia de una de fábrica, el de esa de fábrica aquí; si no, «Imported layout»; con un nombre que ya existe, « (2)» (`diseno-ajustes.md`, A, S)
- Ids de instancia que ya existen reciben uno nuevo; un tipo `single` usa la instancia de aquí (`diseno-ajustes.md`, A)
- Una presentación que esta app no tiene, una versión más nueva o un archivo que no es una disposición: no cambia nada y lo dice un aviso (`diseno-ajustes.md`, S, T)
- Un panel en un sitio que su tipo no admite va adonde van los nuevos y se anuncia; lo mismo al cargar (`diseno-ajustes.md`, R) y al activar una disposición (`diseno-ajustes.md`, AN, mykl, 2026-12-18)
- «Guardar como» con el nombre de una propia la sustituye conservando su id; con el de una de fábrica, se rechaza (`diseno-ajustes.md`, C)

### Guardado parcial

- Guardar o restaurar solo algunos paneles (`prd.md`, Guardado)
- Si el sitio guardado ya no encaja en el árbol actual: a su grupo si sigue existiendo; si no, al antepasado más cercano que quede; si no queda ninguno, adonde van los paneles nuevos (zona de documentos o grupo activo). Nunca se rehace el árbol para hacerle sitio, y se anuncia adónde fue cada panel (mykl, 2026-12-11)
- Un anfitrión que no está colocado trae su propio dock hecho, porque es contenido suyo (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, E)

## 4. Órdenes compartidas

### Forma

- Cada orden es un dato serializable: tipo y argumentos (mykl)
- Los métodos de la API son atajos que construyen órdenes (mykl)
- Una orden es una función pura de estado a estado nuevo; limpieza al final (sección 1)
- Órdenes con nombre compartidas por teclado, menú y arrastre; toda acción de puntero tiene su orden y se anuncia (`prd.md`, Núcleo; Principios)
- El arrastre por teclado es la orden de mover, con anuncios (`prd.md`, Principios)
- Cada orden declara si cambia la disposición (mykl)
- Las que abren una ventana se marcan «necesita gesto» (mykl)

### Destinos válidos

- Una función pura `destinos(estado, qué se mueve)` (mykl)
- Combina la presentación, los datos del tipo, `canMove` y los bloqueos (mykl; sección 2)
- La usan el menú de mover, el arrastre por teclado y la brújula; el arrastre con puntero solo acepta lo que devuelve (mykl; `prd.md`, Modelo; Arrastre)
- Destino `cell` en un tablero: la celda dada o el primer hueco donde quepa el tamaño del tipo; es el de serie de los paneles nuevos en un tablero (`diseno-presentaciones.md`, 8, 2)
- Destino `tile` en una rejilla: `index` entre los demás grupos, contando los ocultos; sin él, al final. Los paneles nuevos abren ahí un grupo propio (`diseno-presentaciones.md`, 9, 12)

### Interceptar

- Intercepción global síncrona antes de cada orden: permitir o cancelar (mykl; `prd.md`, Para la app)
- Cerrar un documento: el `cerrar` de la instancia puede devolver una promesa; la orden queda pendiente hasta la respuesta y el resto sigue funcionando (mykl; sección 2)
- Las demás órdenes no se pueden cancelar de forma asíncrona (mykl)

### Historial

- Propio de la disposición, separado del de la app; anuncia qué se deshizo (`prd.md`, Disposiciones)
- Fotos del estado inmutable con estructura compartida; límite que fija la app (mykl)
- Un paso por gesto: un arrastre es uno; las pulsaciones seguidas en el mismo separador se juntan hasta otra orden o hasta que sale el foco (`prd.md`, Disposiciones; mykl)
- Fuera del historial (mykl):
  - Activar pestaña, asomar, cambio automático de disposición por anchura
  - Abrir y cerrar documentos, quitar desconocidos
- Al deshacer, los pasos que nombran instancias que ya no existen se aplican sin ellas; reabrir un documento cerrado es cosa de la app (mykl)
- Al deshacer, el dock de un anfitrión abierto después del paso se conserva entero (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, D)
- Ocultar un panel que no es documento sí entra (mykl)
- Al deshacer, rehacer o restaurar fuera de un gesto, las órdenes que abren ventana se aplican como ventana flotante en la principal (mykl)

### Bloqueos

- Disposición bloqueada: se rechazan las órdenes que cambian la disposición (mykl; `prd.md`, Disposiciones)
- Permitidas con la disposición bloqueada: activar pestaña, asomar, cambiar de disposición, desbloquear (mykl)
- Grupo bloqueado: no se abren en él instancias nuevas; mover ahí algo existente de forma explícita sigue permitido (mykl; `prd.md`, Grupos)

### Suscripción

- `subscribe(oyente)`: tras cada orden aplicada, con el estado nuevo, el anterior y la orden (mykl)

### Anuncios

- El núcleo devuelve una clave de mensaje con sus parámetros; la capa DOM traduce y anuncia (mykl; `prd.md`, Anuncios e idiomas)
- El deshacer usa la clave de la orden deshecha (mykl)
- El deshacer no muestra aviso propio en pantalla: se anuncia, y la app lo recibe por la suscripción para mostrarlo si quiere (mykl, 2026-12-11)

### Atajos

- Mapa de atajos como datos en el núcleo: id de orden → combinaciones (mykl)
- Reasignable por la app y por el usuario; lo del usuario, en las preferencias (`prd.md`, Teclado; mykl)
- Sin atajos de una sola letra (`prd.md`, Teclado)
- Las teclas las escucha la capa DOM (mykl)
- Cada atajo lleva su ámbito: todo el dock, o solo los controles del dock (mykl, 2026-12-12; `spec-dom.md`, 11)
- Admite acordes de dos pasos; ninguno de serie (mykl, 2026-12-12; `prd.md`, Teclado)
- Combinaciones de serie en `spec-dom.md`, 11 (mykl, 2026-12-12); lo que falta probar sigue allí como `[PENDIENTE]`

### Catálogo

Sale de `prd.md`, Funciones; (R), recomendado y aceptado por mykl sin estar en el PRD.

- Paneles: abrir (también «abrir aquí» desde fuera), mostrar, ocultar, cerrar documento, activar, renombrar, fijar y soltar, mover a un destino, quitar desconocido
- Grupos: mover grupo entero, maximizar, modo enfoque, bloquear, posición de la cabecera, pestaña única (mykl, 2026-12-12), grupo de pestañas (crear, nombre y color, plegar, desagrupar)
- Tamaño: más, menos, tamaño de serie, repartir igual, plegar y desplegar
- Ventanas: flotar, mover y redimensionar una flotante, traer al frente (mykl, 2026-12-12; `diseno-nucleo.md`, 5), acoplar una flotante de vuelta a su sitio de origen o, si ya no existe, adonde van los paneles nuevos, también en la fija (mykl, 2026-12-14; `diseno-presentaciones.md`, 5, A), pasar a ventana aparte, traer de vuelta, reabrir ventanas, colocar en otra pantalla y siempre encima donde exista
- Borde: acoplar al borde, también escondido en un solo paso (`diseno-presentaciones.md`, 7, C), esconder en el borde, grosor (`edge.size`, también con más, menos y tamaño de serie; 7, B), asomar
- Hoja de móvil: pasar a una hoja nueva (destino `sheet`), cambiar de altura (`diseno-presentaciones.md`, 7, A)
- Disposición: cambiar, guardar como propia, restablecer, bloquear y desbloquear, exportar, importar, renombrar propia (R), quitar propia (R)
- Historial: deshacer, rehacer
- Navegación (mykl, 2026-12-12; `diseno-nucleo.md`, 3): grupo siguiente y anterior (F6, siempre activas), ir a la pestaña N, pestaña siguiente y anterior; entrar en un grupo, que la capa DOM da cuando el foco llega a él (mykl, 2026-12-12; `diseno-nucleo.md`, 5); subir al dock de fuera, `focus.parentDock`, sin combinación de serie (mykl, 2026-12-17; `diseno-presentaciones.md`, 10, 7)
- Rejilla (mykl, 2026-12-16; `diseno-presentaciones.md`, 9): `mosaic.columns`, número de columnas o automáticas; `mosaic.swap`, cambiar el sitio con el grupo de al lado; `mosaic.arrange`, pasar a rejilla una división o un grupo; `mosaic.split`, volver a divisiones. Las de tamaño actúan sobre la columna del grupo, o sobre su fila con `axis: 'block'`
- Tablero (mykl, 2026-12-12; `diseno-nucleo.md`, 3): mover y cambiar el tamaño de un widget, una celda por paso, dentro de los límites del tipo; con la disposición bloqueada no se dan (mykl, 2026-12-15; `diseno-presentaciones.md`, 8, decisiones al construir 1)
