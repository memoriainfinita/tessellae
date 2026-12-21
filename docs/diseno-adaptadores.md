---
created: 2026-12-18
last_updated: 2026-12-18
---

# tessellae — adaptadores y elemento personalizado

Punto 6 del orden de construcción (`diseno.md`, 6). Aprobado por mykl el 2026-12-18, con Solid 1 en paquete propio. Lo marcado «mykl» ya estaba decidido antes; lo demás era recomendación.

## 1. Lo ya decidido

- Adaptadores oficiales para React, Preact, Vue, Svelte, Solid y Angular; HTML sin marco, con la API directa (mykl; `prd.md`, Empaquetado)
- El dock da un nodo anfitrión por panel y la app monta ahí; los paneles nunca son hijos que el marco pinte dentro del dock (mykl; `prd.md`, Empaquetado)
- TypeScript plano, sin compilador de plantillas; `createPortal`, `Teleport`, `mount`, `Portal` y `createComponent` (mykl; `diseno.md`, 2)
- Angular con funciones, sin decoradores, compilado con `tsc` (mykl; `diseno.md`, 2)
- Cada marco, como `peerDependency`; importar no ejecuta nada; en el servidor no se pinta nada (mykl; `diseno.md`, 2)
- `<tessellae-dock>` sin sombra y con `connectedMoveCallback` (mykl; `prd.md`, Empaquetado; `pruebas.md`, 12)
- Paquetes `element`, `react`, `preact`, `vue`, `svelte`, `solid` y `angular` (mykl; `diseno.md`, 2)
- App de ensayo con paneles de cada marco (mykl; `prd.md`, App de ensayo)
- Una guía por marco y otra para HTML, a la vez que el código (mykl; `diseno.md`, 2)

## 2. Lo que falta en la capa DOM

Leído en `packages/dom/src` el 2026-12-18.

- El contenido sale solo de `create`, dentro del tipo: un tipo no puede decir «lo pinta el componente X» sin atarse a un marco (`views/hosts.ts`)
- El panel de fallo sale solo si `create` lanza o rechaza. Un componente que falla después de montado no tiene cómo pedirlo (`views/hosts.ts`)
- El botón «Layout» sale del manejador de `mountDock`, que no existe hasta montar; la app lo coloca fuera del dock (`mount.ts`)
- Solo el idioma y los textos cambian después de montar (`mount.ts`)
- Montar dos veces a la vez el mismo dock no se comprueba, y la segunda vez le quita a la primera la pregunta de cerrar (`setBeforeClose` guarda una sola función; `view.ts`)
- El dock pone su clase y sus atributos en el contenedor que le dan (`view.ts`). Si un marco repinta la clase de ese nodo, borra la del dock y con ella sus estilos
- Ninguna prueba desmonta un dock y lo vuelve a montar con el mismo objeto `dock`. React lo hace siempre en desarrollo con `StrictMode`

## 3. Propuesta

### Común a todos

A. Dos formas de usar cada adaptador:
   - `TessellaeDock`, el componente que pinta el dock entero. Sus paneles cuelgan del árbol de la app y ven sus contextos
   - `panel(Componente)`, que da un `create` para un solo tipo, con raíz propia. Para complementos, y para juntar marcos distintos en un dock
   - Motivo: con solo la primera, un complemento en Vue no cabe en una app de React, y la app de ensayo no puede enseñar los seis juntos

B. Los componentes van aparte de los tipos, en un mapa por id de tipo: `panels={{ mixer: Mixer }}`
   - Los tipos quedan sin marco y el dock se puede crear en cualquier sitio, también en el servidor
   - En la capa DOM, opción nueva `content(tipo)` de `mountDock`: para un tipo sin `create`, devuelve su `create` o `null`, en el acto y sin crear nada. Si el tipo trae `create`, gana el suyo
   - `Hosts.hasOwn()`, que hoy solo mira `create` y con la que un panel con dock dentro esconde su contenido (`views/nested.ts`), pregunta también a `content`. Así un tipo `hostsDock` puede tener su barra como componente
   - Un tipo sin `create` y sin componente enseña el panel de fallo con el id que falta, salvo un `hostsDock`, que puede no tener contenido propio. Solo si hay `content`: con la API directa todo sigue igual

C. `usePanel()` dentro de un panel, a cualquier profundidad (en Svelte `getPanel()`, en Angular `injectPanel()`):
   - `instance`, `dock`, `setState`, `setTitle`, `setIcon`, `setDecorations`, `signal`
   - `state` y `visible`, reactivos a la manera de cada marco. `state` sigue también lo que cambie por fuera, como otra pestaña o una importación
   - `onClose`, `onBeforeMove` y `onAfterMove` registran los avisos de `PanelHandle` y se quitan al desmontar el componente. Si varios registran `onClose`, basta un `false` para no cerrar
   - Fuera de un panel lanza un error que lo dice

D. `useDockState(dock, selector, iguales?)`: una parte del estado, reactiva. Avisa solo si cambia lo elegido. Sirve en cualquier parte de la app, también fuera del dock
   - El selector recibe el estado y el dock: así salen también `status`, `history.canUndo()` y las consultas (hueco 11)
   - `useDockEvent(dock, tipo, fn)`: los avisos de `dock.events`, quitados al desmontar (hueco 11)

E. Fallos: `ctx.fail(error)`, nuevo en `PanelContext`
   - Enseña el panel de fallo en lugar del contenido, también después de montado; «Try again» llama a `dispose` y vuelve a crear
   - Cada panel lleva su propia barrera de errores, para que uno no tumbe a los demás ni al dock
   - Cuenta lo que deja el panel sin pintar (crear y pintar); un fallo en un manejador de eventos sigue el camino normal del marco
   - Lo que ya ha fallado no se vuelve a crear solo: únicamente con «Try again», salvo si faltaba su componente y llega (hueco 7)
   - En Svelte la barrera es sintaxis de plantilla (`<svelte:boundary>`) y el adaptador no tiene compilador: se recoge el fallo al montar, y para los de después la app pone la suya y llama a `getPanel().fail(error)`

F. Carga diferida: en React, Preact y Solid, cada panel lleva su propia barrera de espera
   - Sin ella, un panel que espera esconde el dock entero, porque la espera sube hasta la barrera más cercana de la app
   - Mientras espera no se pinta nada, salvo que la app dé `loading`. Es lo acordado en el lienzo: el aviso de carga lo pone la app
   - En Vue, `defineAsyncComponent` ya trae su aviso; en Svelte y Angular, la app

G. `create` se da por hecho cuando el marco ha puesto el contenido o, si espera (F), lo que enseña mientras tanto. Los portales pintan después de que `create` vuelva, y una orden que lleve el foco al panel lo encontraría vacío
   - Lo dice el marco con su aviso de montado, no un fotograma: en una ventana tapada no los hay

H. Los huecos que llena la app (`headerActions`, `entryActions`, `empty`) reciben contenido del marco: funciones que dan nodos en React, Preact y Solid, ranuras en Vue, componentes en Svelte y Angular
   - Con el grupo o la instancia y el `dock` como datos, y con su propia barrera de errores (hueco 8)
   - `icons` y `dockIcons`, también con componentes de icono del marco (hueco 9)

I. Opciones que cambian con el dock montado:
   - `lang` y `messages`, al momento
   - Las que son funciones (`entry`, `print`, `onError`, `exportState`…): se usa siempre la última
   - `panels`: lo nuevo, solo para los paneles que se creen después (hueco 17)
   - Las demás se leen al montar; para cambiarlas se vuelve a montar con otra `key`. La guía lo dice
   - Otro objeto `dock` desmonta y monta

J. `LayoutButton` con el `dock` como único dato obligatorio, además de clase y estilo, en cualquier parte de la app. Espera a que el dock se monte
   - En la capa DOM, `mounted(dock)` y `onMounted(dock, fn)`: del dock a su manejador
   - El registro va por objeto `dock`: varios docks en la página no se mezclan (mykl; `diseno.md`, 2)
   - Por ahí llega también la app al resto del manejador: `openIn`, `openLayoutMenu`, `restorePanels`, `requestPersistence` y `syncWindowStyles`. `TessellaeDock` lo da además en `onMount`
   - Montar dos veces a la vez el mismo dock lanza un error que lo dice

K. El dock lo crea y lo cierra la app, fuera del componente o en su estado. Desmontar el componente no llama a `dock.dispose()`, así que la disposición sigue ahí al volver
   - Con recarga en caliente, un módulo que crea el dock hace otro en cada cambio: la guía enseña a cerrar el anterior con `import.meta.hot.dispose`

L. Desmontar y montar con el mismo dock (`StrictMode`, rutas) conserva la disposición y el estado guardado de cada panel; el contenido se crea de nuevo
   - `<Activity>` de React desconecta los efectos al ocultar (`react-dom` 19.3.1, `recursivelyTraverseDisconnectPassiveEffects`): cuenta como desmontar. `<KeepAlive>` de Vue, que guarda el contenido en un `div` suelto, igual: el adaptador desmonta al desactivarse y monta al volver. La guía lo dice
   - Las ventanas aparte se cierran al desmontar; al volver, sus paneles son flotantes y sale «Reopen N windows», como al recargar (`views/separate.ts`)

M. Lo que comparten los seis va una sola vez en `@tessellae/dom/adapter`, público, para que cualquiera haga uno de otro marco: contexto vivo del panel, última versión de las opciones, espera al pintado y selector de estado

N. `@tessellae/core` y `@tessellae/dom` son `peerDependencies` de cada adaptador. Con dos copias de `dom`, J no encontraría el dock

Ñ. El dock monta en el mismo elemento que lleva la clase y el estilo de la app, sin `div` intermedio (hueco 1)
   - La hoja de estilo reconoce el dock por `data-tsl="dock"`, que ya lleva, y no por la clase `tsl-dock`: un marco que repinta `class` no le quita nada
   - `class`, `style`, `id`, `dir`, `data-*` y `aria-*` que la app ponga en `TessellaeDock` van a ese elemento; `lang` es la opción del dock

O. Ventanas aparte:
   - Los estilos que un marco añade como `<style>` o `<link>` ya pasan solos: el dock vigila los cambios (`views/separate.ts`)
   - Las reglas metidas con `insertRule`, como hacen algunas bibliotecas de CSS desde JavaScript, no se ven: la guía dice cuándo llamar a `syncWindowStyles()`
   - Un panel creado allí se monta en el documento de esa ventana (`spec-dom.md`, 9)

P. CSP estricta y Trusted Types (mykl; `diseno.md`, 2): los adaptadores no usan `innerHTML` ni `eval`. Lo que pida cada marco va en su guía: Angular compilado antes (AOT), y `setTrustedTypesPolicy` en Solid

### Cada marco

Q. Versiones y piezas:

| Marco | Versión | Contenido | Estado | Fallo |
|---|---|---|---|---|
| React | 18 y 19 | `createPortal` | `useSyncExternalStore` | clase con `getDerivedStateFromError` |
| Preact | 10.11 o posterior, y 11 | `createPortal` de `preact/compat` | `useSyncExternalStore` de `preact/compat` | `componentDidCatch` |
| Vue | 3.4 o posterior | `Teleport` | `shallowRef` | `onErrorCaptured`, según su motivo |
| Svelte | 5.29 o posterior | `mount` con el contexto de la app | `createSubscriber` | al montar; ver E |
| Solid | 2, y 1.9 en paquete propio | `Portal` | señal | `Errored`; en la 1, `ErrorBoundary` |
| Angular | 20 o posterior | `createComponent` | señal | `try` al crear; en la 22, también `onError` |

   - Preact 10: 91 % de las descargas de una semana, frente al 8,6 % de la 11 (hueco 2)
   - Angular 22: 39 %; la 21, 26 %; la 20, 11 %. Las dos anteriores no tienen `onError`: allí los fallos de después de montar los dice la app con `injectPanel().fail(error)`, como en Svelte (hueco 2)
   - React 18: 59 millones de descargas en una semana, frente a 232 de la 19 (npm, 2026-12-18). El manejador se da por `onMount`, igual en las dos. Las apps de mykl usan React 19 y Preact 11
   - Solid 1: 13,3 millones de descargas en una semana, frente a 1 de la 2 (npm, 2026-12-18). La 2 cambia de paquete y de API (`@solidjs/web`, `Errored`, `Loading`), así que no caben en el mismo código: `@tessellae/solid` para la 2 y `@tessellae/solid-1` para la 1. Es un paquete más de los acordados (mykl, 2026-12-18)
   - Las pruebas de cada adaptador pasan también con la versión más baja que admite: React 18.0.0, Preact 10.11.0, Vue 3.4.0, Svelte 5.29.0, Solid 2.0.0 y 1.9.0, Angular 20.0.0. En Angular 20 la prueba avisa del fallo posterior con `injectPanel().fail(error)`

R. React: `'use client'` al principio del archivo de entrada, para Next

S. Vue: un componente con función de pintado, `h`, sin plantilla

T. Svelte: sin componente, porque no hay compilador. `createDockAttachment(() => opciones)` en el `<script>` y `<div {@attach dock}>`
   - Se crea en el `<script>` para recoger el contexto de la app (`getAllContexts`)
   - Las opciones van en función para que un cambio no vuelva a montar el dock

U. Angular: `injectDock(elemento, () => opciones)` en la clase y `<div #dock></div>` en la plantilla
   - Angular crea el elemento de cada componente y se mete dentro del anfitrión, con la etiqueta de su selector, como en el resto de la app
   - Los paneles reciben los inyectores de quien llama

### Elemento personalizado

V. `<tessellae-dock>`:
   - Propiedades `dock`, `options` y `mounted`; evento `tessellae-mount` cuando se monta
   - Vale poner `dock` antes o después de definirlo y de colocarlo
   - El atributo `lang` del elemento es el idioma del dock y se sigue en marcha, salvo que `options` traiga el suyo (hueco 12)

W. `defineDockElement(nombre?)` lo define; importar no ejecuta nada (mykl; `diseno.md`, 2). En el servidor, o si ya está definido, no hace nada. La página siempre necesita un script para crear el dock, así que es una línea más en él

X. Contenido escrito en el HTML: `<template data-panel="mixer">…</template>` dentro del elemento
   - Se clona su contenido, sin `innerHTML`, cada vez que se crea un panel de ese tipo. Si el tipo trae `create`, gana el suyo
   - Con `<template>` no se ve nada antes de montar, no se mueven nodos que otro marco pueda tener, y vale para varias instancias
   - Los tipos y las disposiciones siguen en JavaScript

Y. Mover el elemento:
   - Con `moveBefore()`, `connectedMoveCallback` no hace nada: se conserva todo (`pruebas.md`, 12)
   - Con `appendChild`, salir y volver en la misma tarea no desmonta: el desmontaje espera a una microtarea y mira si sigue fuera. Los paneles conservan su estado; los iframes se recargan y el foco se pierde
   - Si cambia de documento, desmonta y monta

### Huecos de la revisión

Cruce del 2026-12-18 con `prd.md`, `spec.md` 2 a 4 y `spec-dom.md` enteros, y con el código. «Leído»: visto en el código, sin reproducir.

Cambian la propuesta:

1. Tema (`prd.md`, Temas). `.tsl-dock` declara en sí mismo el valor de serie de cada `--tsl-*` y tapa lo heredado; el botón «Layout» igual (`styles.css`)
   - Falla ya hoy, sin adaptadores: una variable puesta en `:root` o en un elemento que envuelve al dock no le llega (comprobado en Chromium y Firefox, 2026-12-18)
   - Los valores de serie pasan a `:where(:root)`, dentro de la capa: llega lo puesto en `:root`, en cualquier envoltorio o en el propio elemento (comprobado con `--tsl-accent` en los dos). `--tsl-preview`, que sale del acento, se calcula donde se usa
   - Los que cambian con puntero grueso o movimiento, en el mismo sitio, para que la app también mande sobre ellos
   - Con el `div` intermedio que proponía Ñ tampoco llegaba lo puesto en la clase de la app: desaparece, y los estilos cuelgan de `data-tsl="dock"`
   - `dispose()` hace `container.replaceChildren()` y borraría los `<template>` de X: pasa a quitar solo lo que puso el dock
2. Cualquier desarrollador (`prd.md`, Para quién). La tabla Q dejaba fuera Preact 10 y Angular 20 y 21, que son el 91 % y el 36 % de las descargas de su marco. Entran

Fallan hoy en el núcleo o en la capa DOM, y los adaptadores los sacan a la luz:

3. Dock envuelto por el marco. `createDock` devuelve un objeto literal, y `reactive` de Vue, `$state` de Svelte y los almacenes de Solid lo envuelven en un `Proxy`: J no lo reconocería. El dock lleva prototipo propio con `Symbol.toStringTag`, que los tres dejan sin envolver (comprobado con `reactive`; en Svelte y Solid, leído)
4. Estado de un panel guardado desde un objeto reactivo. Un `Proxy` no se puede copiar (`DataCloneError`, comprobado en Node) y el guardado en IndexedDB fallaría. `setState` de los adaptadores guarda una copia de datos planos, con un solo recorrido común en M, y no hace nada si es igual a lo guardado, para que un efecto no entre en bucle
5. Dock escondido: dentro de una pestaña de la app con `display: none`, mide 0 de ancho, el núcleo lo toma por un móvil, cambia de disposición y lo anuncia (`measure.ts`, `applyViewport`; leído). Una medida de 0 se ignora
6. Foco (`prd.md`, Teclado completo). Si el panel no tiene nada enfocable, el foco va al propio `tabpanel`; se calcula solo al pintar el dock (`tabpanelFocusable`; leído), antes de que el marco pinte. Se vuelve a calcular cuando cambia el contenido del panel visible
7. Panel que falla después de montado, con el foco dentro:
   - El foco pasa al panel de fallo, nunca a `body` (`spec-dom.md`, 4)
   - Si el foco está en otra parte, se anuncia qué panel ha fallado. Vale también para los fallos al crear, que hoy no se anuncian
   - «Try again» da un `signal` nuevo: hoy reutiliza el anterior (`views/hosts.ts`)
   - Un panel que falla porque faltaba su componente se crea solo cuando `panels` lo trae: no es un fallo suyo

Faltaban en la propuesta:

8. Un fallo en lo que la app pone en un hueco de la cabecera o en el estado vacío no debe tumbar el dock: ese hueco se vacía y va a `onError`. Si era el estado vacío, sale el del dock
9. Iconos cambiables (`prd.md`, Temas): hoy `icons` y `dockIcons` piden funciones que dan un elemento, y las apps de marco tienen componentes de icono. El adaptador pinta cada icono una vez, aparte, y da copias al dock. Son decorativos y no llevan eventos
10. Ventana aparte con Solid 1: escucha los clics en el documento principal (`delegateEvents`, 1.9.21; leído), así que en otra ventana sus botones no responderían. El adaptador los escucha también en el documento de cada ventana, con `delegateEvents` y `DelegatedEvents`, que el paquete exporta, y lo quita al cerrarla. React y Svelte escuchan en el anfitrión (leído). Solid 2, solo si al pintar el anfitrión está fuera de la app (visto al construir; 6, «Fallos encontrados»)
11. Deshacer y sus avisos los muestra la app si quiere, igual que `persist()` (`prd.md`, Disposiciones; Guardado): `useDockEvent`, y `status` y `canUndo` en D. `status` cambia sin avisar a nadie (`dock.ts`; leído): evento nuevo `status`
12. Idiomas: en HTML el idioma se escribe en `lang`; el elemento lo sigue
13. Servidor (`diseno.md`, 2). `indexedDbStorage` abre un `BroadcastChannel` también en Node (`watch`; leído), y uno abierto no deja terminar el proceso (comprobado). Sin IndexedDB no se abre
14. Textos: `messages` escrito dentro del componente es un objeto nuevo en cada pintado y repintaría el dock entero. Se compara el contenido; la guía pide sacarlo fuera
15. `windowSetup`, `renderers`, `print` y el resto de opciones de `mountDock` se pasan tal cual con su nombre en todos los adaptadores

Ya decidido y sin construir:

16. Recorridos completos con Playwright sobre la app de ensayo (mykl; `diseno.md`, 4): no existen. Se construyen aquí, con las páginas de cada marco: arrastrar, mover con teclado, guardar y recargar, ventana aparte y vista de móvil

Cambia la propuesta, visto al repasar:

17. Un panel ya creado no se vuelve a crear (`prd.md`, No va). Con «se usa siempre la última» en `panels`, un componente escrito dentro del pintado (`panels={{ mixer: () => <Mixer /> }}`) sería otro en cada pintado y el panel perdería su estado. Cada panel se queda con el componente con el que se creó; lo nuevo vale para los que se creen después y para «Try again». La guía pide sacar el mapa fuera y pasar los datos por contexto

Comprobado y cubierto por la propuesta o por lo construido: cerrar documentos con pregunta (C), docks anidados con barra de componente (B), complementos que registran tipos con el dock en marcha (A, B), impresión, atributos para pruebas, derecha a izquierda, vista de móvil y bordes, que mueven el mismo anfitrión.

### Qué no entra

- Adaptadores de otros marcos: la lista es la de mykl. Con M, la API directa y el elemento, se puede usar desde cualquiera
- Pintar el dock en el servidor (mykl; `diseno.md`, 2)

## 4. Esbozo

Forma orientativa; los nombres se fijan al escribir el código.

```tsx
// React, Preact y Solid, casi igual
const dock = createDock({ types: [{ id: 'mixer', name: 'Mixer' }], layouts, storage });

<LayoutButton dock={dock} />
<TessellaeDock dock={dock} panels={{ mixer: Mixer }} lang="en" />

function Mixer() {
  const panel = usePanel<{ gain: number }>();
  return <input value={panel.state?.gain} hidden={!panel.visible} />;
}

// Un complemento hecho con otro marco
dock.registerType({ id: 'notes', name: 'Notes', create: panel(Notes) });
```

```html
<tessellae-dock>
  <template data-panel="help"><p>Help text</p></template>
</tessellae-dock>
<script type="module">
  import { createDock } from '@tessellae/core';
  import { defineDockElement } from '@tessellae/element';
  defineDockElement();
  document.querySelector('tessellae-dock').dock = createDock({ types, layouts });
</script>
```

## 5. Construcción

1. Prueba aislada 22, antes que nada: mover con `moveBefore()`, con `appendChild` y a otra ventana el anfitrión de un portal de React, Preact, Vue y Solid (1 y 2), pulsar allí un botón suyo y desmontarlo allí; con Preact 10 y 11. La prueba 5 movió raíces propias, no portales. Si alguno falla, ese marco usa raíz propia con el contexto pasado a mano, y se trae a mykl
2. Núcleo y capa DOM: `content`, `ctx.fail`, `mounted` y `onMounted`, aviso de doble montaje, `@tessellae/dom/adapter` y los huecos 1, 3, 5 a 7, 11 y 13; con pruebas de desmontar y volver a montar. El 5 se reproduce antes de arreglarlo
3. `element`
4. `react` y `preact`; después `vue`, `solid`, `solid-1`, `svelte` y `angular`
5. App de ensayo: disposición «Frameworks», con un panel de cada marco en el mismo dock (A), y una página por marco con su `TessellaeDock`. El panel de Angular compila en el navegador (JIT, con `eval`), solo aquí
6. Angular compilado de verdad: una app en `pruebas/`, aparte, porque `@angular/compiler-cli` 22.3.4 pide TypeScript 6.0 y el proyecto usa el 7.0.2. Responde al pendiente de `diseno.md`, 2. Otra para la 20 y otra para la 21, cada una con el compilador y el TypeScript que pida, y una de ellas con `zone.js`
7. Recorridos completos con Playwright sobre la app de ensayo (hueco 16)
8. Guías en `docs/guias/`, en inglés: una por marco, HTML y elemento. Lo público, con TSDoc (mykl; `diseno.md`, 2)
9. Documentos: `prd.md`, `spec-dom.md` 10, `diseno.md` 2 y 7, `pruebas.md` 22, `investigacion.md` y `state.md`. Sin lienzo: no hay interfaz nueva

Pruebas:
- Una misma batería para todos los adaptadores y el elemento, en Chromium, Firefox y WebKit: montar, desmontar y volver; contexto de la app; estado y visibilidad vivos; título y marcas; mover conservando estado y foco; ventana aparte; fallo al montar y después, con «Try again»; espera; cerrar un documento; huecos de cabecera; cambio de idioma; `LayoutButton`; axe
- React, además, con `StrictMode`, y con la 18 y la 19; Preact con la 10 y la 11; Angular con la 20, la 21 y la 22
- Cambiar la clase del elemento de la app sin que el dock pierda sus estilos, y poner una variable `--tsl-*` en `:root`, en un envoltorio y en ella: la siguen el dock, el botón «Layout» y las ventanas aparte (hueco 1); dos docks en la página (J)
- Volver a pintar con un `panels` nuevo sin que ningún panel pierda su estado (hueco 17)
- Pulsar un botón del marco dentro de una ventana aparte, en todos
- Los huecos 3 a 14, cada uno con su prueba; `<Activity>` y `<KeepAlive>`
- Las mismas pasadas que la capa DOM: alto contraste, movimiento reducido, derecha a izquierda y 320 px
- Importar cada paquete y pintar en el servidor, en Node, sin `window`, y que el proceso termine
- Tipos: los ejemplos de las guías se comprueban con `tsc`

## 6. Al construir

### Decisiones al construir

Aceptadas por mykl el 2026-12-19, de la A1 a la A12.

A1. React y Preact reciben los avisos del panel como opciones de `usePanel({ onClose, onBeforeMove, onAfterMove })`; en los demás se registran con `panel.onClose(fn)`. En React el componente se vuelve a llamar en cada pintado, y registrar en cada llamada los repetiría

A2. El estado, a la manera de cada marco: valor en React y Preact, `ref` en Vue, función en Solid, señal en Angular, propiedades vivas en Svelte (`panel.state`) y `current` en su `useDockState`

A3. Vue: los fallos por `@error` y el montaje por `@mount`; los huecos son ranuras, `header-actions`, `entry-actions` y `empty`

A4. Svelte: los huecos son componentes con `group` o `instance` y `dock`, con los tipos `GroupProps` y `EntryProps`

A5. Angular: los huecos preguntan de quién son con `injectDockSlot()`. `panel(componente, inyector)` pide el inyector de una app, también como promesa

A6. `LayoutButton` es un `<span>` con los atributos de la app y dentro el botón del dock, que solo está mientras el dock está montado

A7. Lo que pinta cada hueco y cada icono va en un nodo propio sin caja, para que el marco no comparta nodo con el dock

A8. La batería común es un paquete privado, `packages/conformance`, que no se publica

A9. Solid 2 usa `registerDelegatedContainer` y `getDelegatedRoot`, que `@solidjs/web` exporta, para escuchar en el anfitrión de cada panel

A10. Guías: `docs/guias/start.md` reúne lo común (crear el dock, estilos, opciones, ventanas, servidor) para no repetirlo en cada una. `docs/guias/check.mjs` (`pnpm guides`) comprueba los ejemplos

A11. Preact 10 se admite desde la 10.11.0, la más baja con la que se han pasado las pruebas. Las anteriores de la 10 no se han probado

A12. La prueba 23 con Angular 22 pide Node 24.15.0 en su `package.json` (`devEngines`), y pnpm lo descarga solo para esa carpeta. El Node de la máquina no cambia

### Fallos encontrados

En la capa DOM, anteriores a los adaptadores, arreglados con su prueba:
- Un repintado que llegaba en mitad de un traslado daba `NotFoundError` en `insertBefore`. Salió con Angular 20 y `zone.js` en Chromium al cerrar una ventana aparte: el `blur` que Chromium manda dentro de `insertBefore` hace correr las microtareas. El repintado espera ahora a que acabe el traslado (`render/reconcile.ts`, `view.ts`)
- El texto del botón «Layout» no seguía los cambios de `messages`

En el adaptador de Solid 2:
- Los botones de un panel no respondían en una ventana aparte si el panel se había pintado dentro de la página. Lo vieron los recorridos completos y no la batería, donde el icono del panel lo tapaba. Arreglado, con su prueba

En las pruebas:
- Firefox daba `NS_ERROR_CONNECTION_REFUSED` en un recorrido, distinto cada vez, por pasada completa. Con `127.0.0.1` en vez de `localhost` (`packages/ensayo/playwright.config.ts`), ninguno en siete pasadas de Firefox. Es el mismo caso que el de Vitest del 2026-12-12 (`state.md`)
- `pnpm test` de `solid-1` terminaba en error con todas las pruebas en verde: su plugin de Vite pide `jsdom` si no se dice el entorno. Se dice en `packages/conformance/src/config.ts`

### Construido

- Una batería común por adaptador, en Chromium, Firefox y WebKit. Con la versión más baja de cada marco (3, Q) y con la actual: React 19.3.1, Preact 11.3.0, Vue 3.5.48, Svelte 5.61.1, Solid 2.0.5 y 1.9.21, y Angular 22.3.4. Angular, compilado en el navegador
- Angular 20, 21 y 22 compilados antes, con CSP estricta y Trusted Types (`pruebas.md`, 23)
- Cada paquete importado y usado en Node sin `window`
- Recorridos completos sobre la app de ensayo compilada: cinco por marco, más uno con los siete marcos en el mismo dock (`packages/ensayo/test/journeys.spec.ts`)
- Los ejemplos de las guías, con `tsc`; las plantillas de Vue y Svelte, con su compilador; las de Angular, una vez a mano con `ngc` 22 y `strictTemplates`
- Responde al pendiente de `diseno.md`, 2: el adaptador de Angular sin decoradores se usa desde una app con decoradores y plantillas, compilada con `ng build`, sin ng-packagr

## 7. Fuentes

- Tipos y código instalados en `pruebas/node_modules`: React 19.3.1, Preact 11.2.0, Vue 3.5.46, Svelte 5.59.2, Solid 2.0.4, Angular 22.3.0
- Descargas por versión, https://api.npmjs.org/versions/react/last-week y https://api.npmjs.org/versions/solid-js/last-week, 2026-12-18
- Las mismas cuentas de descargas para `preact` y `@angular/core`, 2026-12-18
- Paquetes publicados leídos el 2026-12-18: `@angular/core` 20.3.36 y 21.2.28 (tipos), `solid-js` 1.9.21 (`web/dist/web.js`)
- Registro de npm, 2026-12-18: React 19.3.1, Preact 11.3.0, Vue 3.5.48, Svelte 5.61.1, Solid 2.0.5, Angular 22.3.4
- Svelte, `{@attach}` desde la 5.29 (resumen de búsqueda): https://svelte.dev/docs/svelte/@attach
- Angular, las bibliotecas con decoradores se publican en compilación parcial (resumen de búsqueda): https://angular.dev/tools/libraries/angular-package-format
- `package.json` de Spectra-visio, nona, sadhana, titulus, scaena y compositio
