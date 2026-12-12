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

- `[PENDIENTE: segunda tanda: API del núcleo, interfaz de las presentaciones y registro de paneles de otras apps]`
