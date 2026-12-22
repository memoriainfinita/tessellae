# Diseño de la demo

Decidido con mykl el 2026-12-22. La publicada hasta ahora es la app de ensayo (`packages/ensayo`), un banco de pruebas.

## 1. Qué es

- Escaparate de tessellae, como la demo de las otras apps de mykl (mykl)
- Recorre todas las funciones, como un manual (mykl)
- Forma: galería de ejemplos (mykl)
- Usa solo lo que la librería ya ofrece; la demo no cambia la librería (mykl)

## 2. Lo que tienen las otras demos

Vistas el 2026-12-22: icon.no, scaena, compositio, nona, titulus, proportio.

- La app completa, no un banco de pruebas
- Aspecto de producto: tema oscuro, acento propio, cabecera con nombre y logo
- Varias abren con ejemplos listos y datos inventados: plantillas en scaena, «Probar con un ejemplo» en compositio, «Ejemplo» en titulus, niveles y puzzle del día en nona
- Sin texto de ayuda junto a los controles; la guía va aparte, en `docs/guide/`

## 3. Galería

- Inicio: una tarjeta por ejemplo, con nombre, una línea de qué enseña y una miniatura
- Miniaturas: esquemas en CSS o SVG con la forma de cada disposición, no capturas
- Al entrar en un ejemplo, el dock ocupa la pantalla; al lado, una columna estrecha y plegable con:
  - una o dos líneas de qué probar
  - el enlace a la sección de la guía que lo explica
  - la vuelta a la galería
- Las explicaciones viven solo en la guía; la columna no las repite
- Un enlace por ejemplo (por ejemplo `/tessellae/#board`): la guía y el README enlazan a cada uno, y atrás del navegador vuelve a la galería
- Al salir de un ejemplo, su dock se desmonta con `dispose()`: un dock solo se monta una vez (`packages/dom/src/mount.ts`, «already mounted»)
- El código de cada marco se carga solo al entrar en el ejemplo de marcos

## 4. Ejemplos

Temas inventados.

| # | Ejemplo | Qué enseña |
|---|---|---|
| 1 | Editor de código, al estilo VS Code | Pestañas: menú, cerrar, renombrar, reordenar, fijar, las que no caben. Grupos y arrastre. Documentos con marca de cambios y aviso al cerrar. Separadores con menú y plegado. Flotante, bordes, deshacer |
| 2 | Control de un directo, presentación fija o de zonas | La app pone los sitios; el usuario pliega y redimensiona. Un vídeo que sigue al mover su panel. Ventana aparte para una segunda pantalla |
| 3 | Tablero de monitorización | Tablero de widgets: asa, nombre, menú, columnas |
| 4 | Rejilla de visores | Rejilla en mosaico |
| 5 | Paneles dentro de paneles | Docks anidados |
| 6 | Móvil | Un panel a pantalla completa, pestañas abajo y hojas, en un marco estrecho dentro del ordenador: tessellae mide su contenedor (`packages/dom/src/measure.ts`) |
| 7 | Sin ratón | «Move…» con vista previa, F6 entre grupos, menú del separador, editor de atajos. Sin registro visible de anuncios: la librería no da todos a la app (`state.md`, TODO «Canal de anuncios a medias») |
| 8 | Disposiciones | Guardar, volver a la de fábrica, bloquear, exportar e importar, preferencias |
| 9 | Derecha a izquierda | Todo espejado, en inglés, hasta consultarlo con quien lea árabe o hebreo (`state.md`, TODO «Árabe o hebreo») |
| 10 | Cualquier marco | Paneles de React, Preact, Vue, Svelte, Angular y Solid en un dock, con los paneles de `packages/ensayo/src/frameworks/` |
| 11 | Traer desde fuera | Soltar un archivo del sistema o un elemento de la página; pulsar y elegir dónde abrir |
| 12 | Tema propio | El mismo dock con apariencias distintas hechas con las variables `--tsl-*` |

## 5. Aspecto

- Oscuro por defecto; claro si el sistema lo pide. Lo pone la página con `color-scheme`: tessellae sigue el de la página (`docs/guias/start.md`)
- Acento jade `#34d399` (mykl): 9,2:1 sobre `#16181d`
- En claro, `#047857`: 5,5:1 sobre blanco
- Respeta colores forzados y movimiento reducido
- En inglés: tessellae trae solo el catálogo `en` (`packages/dom/src/index.ts`)

## 6. Contenido y guardado

- Contenido inventado; nada descargado. Vídeo desde un canvas, como en el ensayo (`packages/ensayo/src/main.ts`)
- Sin sonido, sin analítica, sin fuentes ni recursos externos
- Cada ejemplo guarda su disposición en su almacén, `tessellae-demo-<ejemplo>`; el del ensayo es `ensayo`, y todas las páginas de memoriainfinita comparten origen
- Disposiciones de fábrica con `version`: un cambio en la demo no deja disposiciones viejas guardadas
- Restablecer con «Reset layout», que ya existe (`packages/dom/src/messages.ts`)

## 7. Accesibilidad y móvil

- Zonas de página con nombre, encabezados y título de página por ejemplo
- Al entrar en un ejemplo, el foco va al dock; al salir, vuelve a su tarjeta
- La galería se maneja con teclado
- Cada ejemplo, en un teléfono de verdad: su disposición para ancho compacto o la automática para móvil (`mobileName`, `packages/ensayo/src/main.ts`)
- El ejemplo «Móvil», en un teléfono, se muestra tal cual
- Ventanas aparte y tablero, comprobados en un teléfono

## 8. Dónde vive

- Paquete `packages/demo`, privado
- El ensayo no cambia: sus 123 recorridos van contra su propio `vite preview` en el puerto 5182 (`packages/ensayo/playwright.config.ts`)
- Demo en `https://memoriainfinita.github.io/tessellae/`; ensayo en `/tessellae/ensayo/`, que funciona en subcarpeta por `base: './'` y sus enlaces relativos (`packages/ensayo/vite.config.ts`, `packages/ensayo/framework.html`)
- El CI construye los dos y los junta en una carpeta: hoy sube solo `packages/ensayo/dist` (`.github/workflows/ci.yml`)
- README: «Live» a la demo y un enlace aparte al ensayo

## 9. Pruebas

- Recorridos de la demo con Playwright en Chromium, Firefox y WebKit, como los del ensayo (`packages/ensayo/playwright.config.ts`)
- Cada ejemplo carga sin errores en consola; axe limpio; galería con teclado
- El CI los pasa antes de publicar

## 10. Guía y capturas

- Cada página de `docs/guide/` termina con «Try it in the demo», enlazado a su ejemplo
- Capturas del README y de la guía rehechas desde la demo (mykl): las dos configuraciones de pictura (`configs/tessellae.mjs`, `configs/tessellae-guide.mjs`) pasan a capturar la demo
- La frase de `docs/guide/README.md` que dice que las imágenes salen del ensayo cambia con ellas
