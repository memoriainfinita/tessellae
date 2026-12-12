---
created: 2026-12-12
last_updated: 2026-12-12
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
  - `ensayo`: la app de ensayo, sin publicar (`prd.md`, App de ensayo)
- Nombres con ámbito, como `@tessellae/core`; publicar queda para cuando lo diga mykl (mykl)
- Sin dependencias en tiempo de ejecución y con `sideEffects: false`: importar no ejecuta nada (mykl; `prd.md`, Empaquetado)
- Cada adaptador declara su marco como `peerDependency` (mykl)
- Adaptadores en TypeScript plano, sin compiladores de plantillas: cada uno monta en el nodo anfitrión y avisa del ciclo de vida, con la API de su marco (`createPortal`, `Teleport`, `mount`, `Portal`, `createComponent`) (mykl; `investigacion.md`, Empaquetado y marcos de interfaz)

## 3. Herramientas

- TypeScript estricto, con la configuración base de Simulacrum: `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules` (mykl; `0_draft\simulacrum\tsconfig.base.json`)
- Sin linter aparte (mykl)
- Compilación con `tsc`: solo ESM y declaraciones, sin empaquetador. tsdown sigue en 0.x, con cambios que rompen entre versiones menores (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Vite, solo para la app de ensayo (mykl)

## 4. Pruebas

- Núcleo: Vitest en Node (mykl)
- Capa DOM: Vitest en modo navegador con Playwright, en Chromium, Firefox y WebKit; estable desde Vitest 4 (mykl; `investigacion.md`, Herramientas de compilación y pruebas)
- Recorridos completos: Playwright sobre la app de ensayo (mykl)
- Lectores de pantalla, móvil y teclado real: como en `pruebas/` (mykl; `pruebas.md`)
- WebKit no es Safari: lo que diga hay que confirmarlo en Safari real (`pruebas.md`, Reglas)

## 5. Navegadores

- Versiones actuales de Chrome, Edge, Firefox y Safari, sin lista de versiones mínimas (mykl; `prd.md`, Principios)
- Lo que falte en alguno se detecta al ejecutar y tiene vía de reserva, como `moveBefore()` en Safari (mykl; `spec-dom.md`, 1)

## 6. Orden de construcción

- Antes de construir ninguna presentación, aprobada la interfaz que comparten todas (restricciones y renderizador) y el registro de paneles de otras apps: segunda tanda, la API (mykl; `prd.md`, Principios; Disposiciones)
- Cada contenedor se construye entero de una vez: marcado, ARIA, teclado, anuncios, textos traducibles y su orden por menú sin arrastre. El arrastre con puntero va después; su alternativa, no (mykl; `prd.md`, Principios)
- Orden (mykl):
  1. Núcleo: modelo, órdenes, destinos, historial, guardado y migraciones, con sus pruebas
  2. Capa DOM con la presentación de árbol libre (pestañas y divisiones), la que Simulacrum usa hoy de dockview (`investigacion.md`, Simulacrum)
  3. Arrastre con puntero y con dedo
  4. Las demás presentaciones y contenedores: fija, zonas, móvil, tablero, flotantes, borde y hoja
  5. Ventanas aparte y guardado en IndexedDB
  6. Adaptadores y elemento personalizado
- La app de ensayo crece con cada paso; los paneles de cada marco, con los adaptadores (mykl; `prd.md`, App de ensayo)

## 7. API pública

Lo ya fijado en `spec.md` no se repite aquí: órdenes como datos y métodos que las construyen, `destinos()`, intercepción síncrona, `subscribe`, descriptor de tipo con `create(contexto)`, reglas y `canMove`, tres cadenas de migraciones, mapa de atajos como datos y anuncios por clave (`spec.md`, 2 a 4).

### Entrada

- `createDock(opciones)` en `@tessellae/core`: el objeto dock, que funciona sin DOM (mykl; `prd.md`, Empaquetado)
- `mountDock(dock, nodo, opciones)` en `@tessellae/dom`: lo pinta y devuelve un manejador con `dispose()` (mykl)
- Opciones de `createDock` (mykl):
  - Tipos de panel
  - Disposiciones de fábrica
  - Presentaciones
  - Adaptador de guardado
  - Cadena de migraciones de la app (`spec.md`, 3)
  - Límite del historial (`spec.md`, 4)
  - Intercepción (`spec.md`, 4)
  - Atajos de la app (`spec.md`, 4)
- Textos e idioma, en las opciones de `mountDock`: son de la capa DOM (mykl; `spec.md`, 4)

### Órdenes y estado

- `dock.dispatch(orden)` devuelve aplicada, rechazada con su motivo, o pendiente con una promesa; pendiente solo al cerrar un documento (mykl; `spec.md`, 4)
- Una función que construye cada orden y un método en el dock por cada entrada del catálogo (mykl; `spec.md`, 4)
- Ids de orden con espacio de nombres, como `panel.move` o `group.maximize`: el mismo id en el mapa de atajos, en la intercepción y como raíz de la clave de su anuncio (mykl)
- `dock.state`: la foto inmutable (mykl; `spec.md`, 1)
- Consultas como funciones puras exportadas que reciben la foto (destinos, vecinos, orden de lectura, paneles visibles), con atajos en el dock (mykl; `spec.md`, 1 y 4)
- `dock.events.on(tipo, fn)` para lo que no es estado: fallo al cargar, `persist()` concedido o no, cierre pendiente, anuncio, ventana bloqueada por falta de gesto. `subscribe` solo para los cambios de estado (mykl; `spec.md`, 3 y 4)

### Registro

- `dock.registerType(descriptor)` en cualquier momento; devuelve la función que lo quita. Vale para complementos de otras apps (mykl; `prd.md`, Disposiciones)
- Al registrarse un tipo, sus instancias desconocidas migran su estado y pasan a normales (mykl; `spec.md`, 2 y 3)
- Id de instancia: lo puede dar la app; si no, lo genera el dock. Un tipo marcado `single` usa su id como id de instancia (mykl; `spec.md`, 2)
- Nombre del tipo y título de la instancia: texto, o función sin argumentos que la capa DOM vuelve a llamar al cambiar de idioma (mykl; `spec.md`, 2)
- Un tipo marcado `hostsDock` contiene un dock anidado: el mismo objeto dock, como subárbol del mismo estado (mykl; `spec.md`, 1)

### Presentaciones

- Punto de extensión público: las presentaciones de serie usan la misma interfaz que cualquiera de fuera (mykl; `prd.md`, Principios)
- En el núcleo, reglas: contenedores admitidos y cómo se anidan, limpieza más estricta, órdenes permitidas y un filtro de destinos (mykl; `spec.md`, 1)
- En la capa DOM, un renderizador con el mismo id que compone vistas de contenedor reutilizables; cada vista crea, actualiza y destruye su elemento fijo por id de nodo (mykl; `spec-dom.md`, 2)

### Guardado

- Adaptador `{ load, save, persisted? }` con promesas (mykl; `spec.md`, 3)
- El de IndexedDB, de serie en `@tessellae/dom`, porque es del navegador; el núcleo acepta cualquiera (mykl; `prd.md`, Guardado)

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
