---
created: 2026-12-12
last_updated: 2026-12-18
---

# tessellae — diseño de la implementación

Paso 4 del TODO de `state.md`, a partir de `docs/prd.md`, `docs/spec.md`, `docs/spec-dom.md` y `docs/investigacion.md`. «mykl»: decidido con mykl el 2026-12-12. Sin código hasta tener el diseño aprobado (`state.md`, TODO).

## 1. Repositorio

- El mismo repositorio de tessellae, como espacio de trabajo de pnpm, como Simulacrum (mykl; `0_draft\simulacrum`, `pnpm-workspace.yaml`)
- `pruebas/` sigue fuera del espacio de trabajo, con sus dependencias: es un banco aislado (mykl; `pruebas.md`, Reglas)
- Sin integración continua mientras el proyecto esté en draft y sin push (mykl)

## 2. Paquetes

- Bajo `packages/` (mykl):
  - `core`: el núcleo, sin DOM (`prd.md`, Empaquetado)
  - `dom`: la capa DOM, las presentaciones y el CSS (`prd.md`, Empaquetado; `spec-dom.md`)
  - `element`: `<tessellae-dock>` (`prd.md`, Empaquetado)
  - `react`, `preact`, `vue`, `svelte`, `solid`, `angular`: los adaptadores (`prd.md`, Empaquetado)
  - `solid-1`: el de Solid 1 (mykl, 2026-12-18; `diseno-adaptadores.md`, Q)
  - `conformance`: la batería común de los adaptadores, sin publicar (al construir; `diseno-adaptadores.md`, A8)
  - `ensayo`: la app de ensayo, sin publicar (`prd.md`, App de ensayo)
  - `standalone`: los archivos sueltos para páginas sin compilación, privado; sus archivos van en git y en las releases (mykl, 2026-12-25; sección 3)
- Nombres con ámbito, como `@tessellae/core`; publicar queda para cuando lo diga mykl (mykl)
- `tessellae` sin ámbito y `@tessellae/core` libres en npm el 2026-12-12; el ámbito pide crear la organización `tessellae` en npm, a comprobar al publicar (`pnpm view`, 2026-12-12)
- Sin dependencias en tiempo de ejecución y con `sideEffects: false`: importar no ejecuta nada (mykl; `prd.md`, Empaquetado)
- Salvo el CSS: hoja aparte `@tessellae/dom/styles.css`, que la app importa o enlaza, con `"sideEffects": ["**/*.css"]` solo en `dom`, porque con `false` los empaquetadores pueden tirar el `import` de CSS. Todo dentro de `@layer tessellae`, para que la app lo pise sin pelear con la especificidad (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Ni `dom` ni los adaptadores tocan `window` ni `document` al importarse; solo `mountDock` necesita el navegador. Sirven en apps que generan en servidor (Next, Nuxt, SvelteKit, Angular); en el servidor los adaptadores no pintan nada (mykl)
- La capa DOM funciona bajo CSP estricta y Trusted Types: sin `innerHTML` ni `eval`; estilos desde JavaScript con `element.style`, que la CSP no bloquea (mykl; `prd.md`, Principios)
- Cada adaptador declara su marco como `peerDependency` (mykl)
- Adaptadores en TypeScript plano, sin compiladores de plantillas: cada uno monta en el nodo anfitrión y avisa del ciclo de vida, con la API de su marco (`createPortal`, `Teleport`, `mount`, `Portal`, `createComponent`) (mykl; `investigacion.md`, Empaquetado y marcos de interfaz)
- Angular: solo funciones sobre `createComponent`, sin decoradores, compilado con `tsc` como los demás. Componentes o directivas con decoradores obligarían a publicarlo en compilación parcial con ng-packagr (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Comprobado el 2026-12-18 con apps de Angular 20, 21 y 22 con decoradores, compiladas con `ng build`: el adaptador sin decoradores sirve tal cual, sin ng-packagr (`pruebas.md`, 23)
- Varios docks independientes en la misma página, cada uno con su estado; sus atajos se limitan a su contenedor, salvo F6 (mykl)

### Documentación

- Todo lo público con comentarios TSDoc (mykl)
- Guía en el repositorio para cada marco y para HTML sin marco, escrita a la vez que el código (mykl; `prd.md`, Para quién)

## 3. Herramientas

- TypeScript estricto, con la configuración base de Simulacrum: `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules` (mykl; `0_draft\simulacrum\tsconfig.base.json`)
- Sin linter aparte (mykl)
- Compilación con `tsc`: solo ESM y declaraciones, sin empaquetador. tsdown sigue en 0.x, con cambios que rompen entre versiones menores (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Salvo los archivos sueltos para páginas sin compilación (mykl, 2026-12-25): Rolldown 1.4.0, ya 1.x y el que usa Vite 8, en el paquete privado `packages/standalone`, sobre lo que sale de `tsc`. Sin minificar, porque el minificador de Oxc sigue en alfa (oxc.rs, documentación del minificador, leída el 2026-12-25). Guía en `docs/guias/no-build.md`. Commiteados en `packages/standalone/dist/` para que jsDelivr los sirva desde una etiqueta, con LF y `-text` en `.gitattributes`; el CI falla si no son lo que hace el build (mykl, 2026-12-25)
- Vite, solo para la app de ensayo (mykl)

## 4. Pruebas

- Núcleo: Vitest en Node (mykl)
- Capa DOM: Vitest en modo navegador con Playwright, en Chromium, Firefox y WebKit; estable desde Vitest 4, se usa la 5.1.2 (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Recorridos completos: Playwright sobre la app de ensayo (mykl)
- Lectores de pantalla, móvil y teclado real: como en `pruebas/` (mykl; `pruebas.md`)
- WebKit no es Safari: lo que diga hay que confirmarlo en Safari real (`pruebas.md`, Reglas)
- En la capa DOM, en cada cambio (mykl; `prd.md`, Principios):
  - axe-core, solo como dependencia de desarrollo
  - Pasadas con alto contraste y movimiento reducido (emulados por Playwright), derecha a izquierda, zoom al 400 % y ampliación de texto (con CSS y tamaño de ventana)
- No sustituyen a las pruebas con lectores reales: detectan regresiones (mykl)

## 5. Navegadores

- Versiones actuales de Chrome, Edge, Firefox y Safari, sin lista de versiones mínimas (mykl; `prd.md`, Principios)
- Lo que falte en alguno se detecta al ejecutar y tiene vía de reserva, como `moveBefore()` en Safari (mykl; `spec-dom.md`, 1)

## 6. Orden de construcción

- Antes de construir ninguna presentación, aprobada la interfaz que comparten todas (restricciones y renderizador) y el registro de paneles de otras apps: segunda tanda, la API (mykl; `prd.md`, Principios; Disposiciones)
- Cada contenedor se construye entero de una vez: marcado, ARIA, teclado, anuncios, textos traducibles y su orden por menú sin arrastre. El arrastre con puntero va después; su alternativa, no (mykl; `prd.md`, Principios)
- Orden (mykl):
  1. Núcleo: modelo, órdenes, destinos, historial, guardado y migraciones, con sus pruebas; diseño concreto en `diseno-nucleo.md`
  2. Capa DOM con la presentación de árbol libre (pestañas y divisiones), la que Simulacrum usa hoy de dockview (`investigacion.md`, Simulacrum); con el estado vacío, el panel de fallo y la impresión; diseño concreto en `diseno-dom.md`
  3. Arrastre con puntero y con dedo, y traer desde fuera con su orden «abrir aquí»
  4. Las demás presentaciones y contenedores: fija, zonas, móvil, tablero, flotantes, borde y hoja; y los docks anidados. Diseño concreto en `diseno-presentaciones.md`; primera ronda (fija y zonas) construida el 2026-12-13; segunda (flotantes), el 2026-12-14; séptima y última (docks anidados), el 2026-12-17. La ventana aparte pasa a ronda propia, la tercera (mykl, 2026-12-14; `diseno-presentaciones.md`, 5, 19)
  5. Ventanas aparte (con otra pantalla y siempre encima donde exista) y guardado en IndexedDB; con el menú de disposiciones (guardar como, renombrar, borrar, bloquear, restablecer), exportar e importar, guardado parcial, la ventana de preferencias y el editor de atajos
  6. Adaptadores y elemento personalizado
- La app de ensayo crece con cada paso; los paneles de cada marco, con los adaptadores (mykl; `prd.md`, App de ensayo)

## 7. API pública

Lo ya fijado en `spec.md` no se repite aquí: órdenes como datos y métodos que las construyen, `destinos()`, intercepción síncrona, `subscribe`, descriptor de tipo con `create(contexto)`, reglas y `canMove`, tres cadenas de migraciones, mapa de atajos como datos y anuncios por clave (`spec.md`, 2 a 4).

### Entrada

- `createDock(opciones)` en `@tessellae/core`: el objeto dock, que funciona sin DOM (mykl; `prd.md`, Empaquetado)
- `mountDock(dock, nodo, opciones)` en `@tessellae/dom`: lo pinta y devuelve un manejador con `dispose()` (mykl)
  - El manejador cambia idioma y textos en marcha con `setLanguage(idioma, textos?)` y `setMessages(textos)` (mykl, 2026-12-12; `diseno-dom.md`, 9)
  - `openIn(ancla, elemento)`: «abrir aquí» sin arrastre, con el mismo menú que «Mover…» (mykl, 2026-12-12; `diseno-arrastre.md`, 2)
  - `layoutButton()`, el botón «Layout» que la app coloca; `openLayoutMenu(ancla)`, el menú desde un elemento suyo; `requestPersistence()`; `restorePanels(parcial)` (mykl, 2026-12-18; `diseno-ajustes.md`, B, D, K)
- Opciones de `createDock` (mykl):
  - Tipos de panel
  - Disposiciones de fábrica
  - Presentaciones
  - Adaptador de guardado
  - Cadena de migraciones de la app (`spec.md`, 3)
  - Límite del historial (`spec.md`, 4)
  - Intercepción (`spec.md`, 4)
  - Atajos de la app (`spec.md`, 4)
  - Anchuras de cada disposición; de serie, las de Material 3 (`spec.md`, 3)
  - Valores de serie de las preferencias que elige la app, como asomar al pasar el ratón o la forma de desbordamiento (`prd.md`, Paneles en el borde; Pestañas)
- La capa DOM mide el contenedor del dock y avisa al núcleo del cambio de anchura (mykl; `spec.md`, 3)
- Opciones de `mountDock` (mykl):
  - Textos (`spec.md`, 4), con los nombres de teclas y modificadores que muestran los menús en `keyNames` (mykl, 2026-12-12; `spec-dom.md`, 11)
  - Idioma; por defecto, el `lang` del documento (`prd.md`, Anuncios e idiomas)
  - Iconos (`prd.md`, Temas): los de los paneles por nombre (`icons`) y los del propio dock (`dockIcons`: cerrar, menú del grupo, menú del separador) (mykl, 2026-12-12; `spec-dom.md`, 8)
  - Acciones de la cabecera de cada pila: función que recibe el grupo y un nodo donde la app monta (`prd.md`, Modelo)
  - Estado vacío propio de la app (`prd.md`, Grupos)
  - Entrada desde fuera: función que convierte lo soltado, o la orden «abrir aquí», en un panel nuevo, o lo rechaza (`prd.md`, Arrastre). Como `entry`, con `typeOf` y `open` (mykl, 2026-12-13; `diseno-arrastre.md`, 4)
  - Qué paneles se imprimen (`prd.md`, Impresión)
  - Qué preferencias se ocultan (`prd.md`, Preferencias del usuario), como `hiddenPrefs` (mykl, 2026-12-18; `diseno-ajustes.md`, L). La sexta, `closedWindow`, solo sale donde el dock abre ventanas aparte (mykl, 2026-12-25; `diseno-presentaciones.md`, 11)
  - Nombre del archivo exportado, `exportName`, y qué estado de cada panel sale en él, `exportState` (mykl, 2026-12-18; `diseno-ajustes.md`, J, S)

### Órdenes y estado

- `dock.dispatch(orden)` devuelve aplicada, rechazada con su motivo, o pendiente con una promesa; pendiente solo al cerrar un documento (mykl; `spec.md`, 4)
- Una función que construye cada orden y un método en el dock por cada entrada del catálogo (mykl; `spec.md`, 4)
- Ids de orden con espacio de nombres, como `panel.move` o `group.maximize`: el mismo id en el mapa de atajos, en la intercepción y como raíz de la clave de su anuncio (mykl)
- `dock.state`: la foto inmutable (mykl; `spec.md`, 1)
- Consultas como funciones puras exportadas que reciben la foto (destinos, vecinos, orden de lectura, paneles visibles), con atajos en el dock (mykl; `spec.md`, 1 y 4)
  - Añadidas al construir: `coveringGroup`, el grupo maximizado o en modo enfoque; y en el dock, `sizes(raíz, espacio)` y `layoutName(id)` (mykl, 2026-12-12; `diseno-nucleo.md`, 5)
- `dock.events.on(tipo, fn)` para lo que no es estado: fallo al cargar, `persist()` concedido o no, cierre pendiente, anuncio, ventana bloqueada por falta de gesto. `subscribe` solo para los cambios de estado (mykl; `spec.md`, 3 y 4)

### Registro

- `dock.registerType(descriptor)` en cualquier momento; devuelve la función que lo quita. Vale para complementos de otras apps (mykl; `prd.md`, Disposiciones)
- Al registrarse un tipo, sus instancias desconocidas migran su estado y pasan a normales (mykl; `spec.md`, 2 y 3)
- Id de instancia: lo puede dar la app; si no, lo genera el dock. Un tipo marcado `single` usa su id como id de instancia (mykl; `spec.md`, 2)
- Nombre del tipo y título de la instancia: texto, o función sin argumentos que la capa DOM vuelve a llamar al cambiar de idioma (mykl; `spec.md`, 2)
- `create` puede devolver una promesa, para cargar el código del panel cuando haga falta. Si lanza o la promesa falla, la capa DOM muestra el panel de fallo; «reintentar» vuelve a llamar a `create` (mykl; `prd.md`, Modelo)
- Un tipo marcado `hostsDock` contiene un dock anidado: el mismo objeto dock, como subárbol del mismo estado (mykl; `spec.md`, 1). En la API pública (mykl, 2026-12-17; `diseno-presentaciones.md`, 10):
  - `nested: [{ host, node, presentation? }]` en la disposición de fábrica, y `nested?: { node, presentation? }` en el tipo, para cuando se abre
  - Órdenes: `focus.parentDock`; `within`, el id del anfitrión, en `panel.open`
  - Consultas: `dock.hostOf(instancia)` y `dock.nestedIn(anfitrión)`

### Presentaciones

- Punto de extensión público: las presentaciones de serie usan la misma interfaz que cualquiera de fuera (mykl; `prd.md`, Principios)
- En el núcleo, reglas: contenedores admitidos y cómo se anidan, limpieza más estricta, órdenes permitidas y un filtro de destinos (mykl; `spec.md`, 1)
- En la capa DOM, un renderizador con el mismo id que compone vistas de contenedor reutilizables; cada vista crea, actualiza y destruye su elemento fijo por id de nodo (mykl; `spec-dom.md`, 2)
- Hecho así el 2026-12-13: `Renderer { id, paint(ctx, id) }`, donde `ctx.node(id)` pinta con las vistas de serie y `ctx.region(el, nombre)` nombra una zona; la opción `renderers` de `mountDock`; `Dock.permits(tipo)` para que los menús dejen fuera lo que la presentación rechaza. Del acordeón y las zonas, en la API pública: `size.collapse: false` en el tipo, las opciones `stackHeadingLevel` y `entryActions` de `mountDock`, el icono `chevron` y los textos `zoneName` y `menu.zone` (`diseno-presentaciones.md`, 4)

### Guardado

- Adaptador `{ load, save, persisted? }` con promesas (mykl; `spec.md`, 3)
- Añadidos en el paso 5: `persist?`, `backups?`, `markSeen?`, `watch?` (mykl, 2026-12-18; `diseno-ajustes.md`, B, G, H2); `update?`, leer, mezclar y escribir sin otra pestaña en medio (al construir, aceptado por mykl el 2026-12-18; `diseno-ajustes.md`, AD)
- El de IndexedDB, de serie en `@tessellae/dom`, porque es del navegador; el núcleo acepta cualquiera (mykl; `prd.md`, Guardado). Como `indexedDbStorage({ name, database? })`, con `name` obligatorio (mykl, 2026-12-18; `diseno-ajustes.md`, H)
- En el dock: `exportLayout(exportState?)`, `requestPersistence()`, `backups()`, `markBackupSeen(id)`, `defaultShortcuts()`, `defaultPrefs()`; la opción `mobileName` de `createDock` (`diseno-ajustes.md`, A, B, G, M, U)

### Adaptadores

Construidos el 2026-12-18 (`diseno-adaptadores.md`). Los mismos nombres de opción que `mountDock`, más `panels`:

| | El dock | El panel | Estado del dock | Botón «Layout» |
|---|---|---|---|---|
| React, Preact, Vue, Solid | `TessellaeDock` | `usePanel()` | `useDockState`, `useDockEvent` | `LayoutButton` |
| Svelte | `createDockAttachment` | `getPanel()` | `useDockState`, `useDockEvent` | `layoutButton` |
| Angular | `injectDock` | `injectPanel()` | `injectDockState`, `injectDockEvent` | `injectLayoutButton` |
| Elemento | `defineDockElement()`, `<tessellae-dock>` | `<template data-panel>` o `create` | `dock.subscribe` | `layoutButton()` del manejador |

- `panel(componente)` en todos los de marco: un `create` con raíz propia
- `@tessellae/dom/adapter`, público: lo que comparten, para hacer el de otro marco

### Textos

- Catálogo como objeto de funciones, de parámetros a texto; la app resuelve los plurales con `Intl.PluralRules`, y el inglés de serie igual. Sin intérprete de formato ICU, por no tener dependencias (mykl; `prd.md`, Anuncios e idiomas; sección 2)

### Esbozo

Forma orientativa; los nombres se fijan al escribir el código (mykl):

```ts
import { createDock, cmd } from '@tessellae/core';
import { mountDock, indexedDbStorage } from '@tessellae/dom';

const dock = createDock({ types, layouts, presentations, migrations, storage: indexedDbStorage(), historyLimit: 100 });
dock.registerType({ id: 'mixer', name: () => t('Mixer'), version: 2, migrate, create: (ctx) => ({ visible() {} }) });
const r = dock.dispatch(cmd.panel.move({ panel: 'mixer-1', to: target }));
const view = mountDock(dock, host, { messages });
```
