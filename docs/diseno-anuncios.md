# Diseño: el canal de anuncios

Propuesta del 2026-12-22 para la pregunta abierta de `state.md` («Canal de anuncios a medias»). Aprobada por mykl el 2026-12-23 y construida ese día (ver «Construido»).

## Cómo está

- El núcleo emite el evento público `announce` con `{ key, params }` cuando una orden o la carga tienen algo que decir (`packages/core/src/dock.ts`, `announce` y las líneas de `restore.placed` y `load.failed`)
- La capa DOM escucha ese evento, lo traduce con su catálogo y lo dice (`packages/dom/src/view.ts`, `dock.events.on('announce', …)`)
- Además, la capa DOM dice por su cuenta lo que el núcleo no sabe: el arrastre, el tablero, el nivel de los docks anidados, los rechazos. Son 80 llamadas a `.say(` en `packages/dom/src` (`grep`, 2026-12-22)
- Todas acaban en un solo sitio: `view.announcer.say`, que junta en un anuncio los de la misma microtarea y usa `ariaNotify()` o una región `status` (`packages/dom/src/announce.ts`)
- La app no tiene ni cómo oír lo que dice el dock entero ni cómo decir algo por la misma cola

## El problema

- Quien escucha `announce` en el núcleo oye una parte: lo de las órdenes, no lo de la capa DOM. Su comentario («the DOM layer translates it») no avisa de que es una parte
- Una app que anuncia lo suyo usa su propia región viva. Si coincide con un anuncio del dock, uno puede tapar al otro en el lector. `[PENDIENTE: sin comprobar con un lector]`
- El PRD no pide que la app conozca los anuncios (`docs/prd.md`, Anuncios e idiomas). Sí pide que todo se anuncie y sea traducible, y eso ya se cumple

## Propuesta

Recomendación: abrir el punto donde ya confluye todo, en la capa DOM, y dejar el evento del núcleo como lo que es.

1. `MountedDock.announce(text)`: la app dice algo por la misma cola del dock. Si coincide con un anuncio del dock en la misma microtarea, salen juntos en uno, sin pisarse
2. `MountOptions.onAnnounce?(text)`: la app oye el texto final de todo lo que dice el dock, venga del núcleo o de la capa DOM. Sirve para subtítulos, para un registro visible o para probar. No cambia lo que oye el lector
3. El evento `announce` del núcleo se queda como está, documentado como «lo que dicen las órdenes, sin traducir». Es el canal entre núcleo y capa DOM, y una app sin DOM lo puede usar
4. Pruebas: una de cada cosa en la capa DOM (la app y el dock en la misma microtarea salen en un anuncio; `onAnnounce` recibe un anuncio del núcleo y uno de la capa DOM); los adaptadores reciben la opción como las demás de `MountOptions`
5. Guías: una sección en `docs/guias/README.md` o en la del HTML

Las 80 llamadas no cambian: pasan ya por `view.announcer.say`.

## Alternativas

- **Llevar los 80 anuncios al evento del núcleo.** Descartada en la recomendación: muchos hablan de estados que el núcleo no conoce (el puntero sobre un grupo, el nivel del foco), y el núcleo no tiene DOM
- **Quitar el evento del núcleo de la API pública.** Pierde la única forma de oír los anuncios para una app sin DOM, y rompe la API de 0.1.0 sin ganar nada
- **Solo documentar.** Deja sin resolver que la app y el dock se pisen

## Qué se pierde con la propuesta

- Dos nombres más en la API de la capa DOM, que hay que mantener

## Construido

El 2026-12-23, tal como la propuesta:

- `MountedDock.announce(text)` y `MountOptions.onAnnounce` en `packages/dom/src/mount.ts`. El anunciador llama a `onAnnounce` con cada texto que sale, ya juntado (`packages/dom/src/announce.ts`), en la ventana principal y en las aparte (`packages/dom/src/views/separate.ts`). Si la función de la app lanza, va a `onError` y el anuncio sale igual (`packages/dom/src/view.ts`, `heard`)
- Los adaptadores la reciben por la lista común de opciones (`packages/dom/src/adapter.ts`, `OPTION_NAMES` y `passOn`)
- El comentario del evento `announce` del núcleo dice que es una parte y quién oye el resto (`packages/core/src/events.ts`)
- Pruebas: `packages/dom/test/dom.test.ts` (la cola común, lo que oye `onAnnounce`, una función que lanza), `adapter.test.ts` (la opción por un adaptador) y `separate.test.ts` (una ventana aparte)
- Guía: sección «Announcements» y fila de la tabla de opciones en `docs/guias/start.md`; CHANGELOG, Unreleased
- Sigue `[PENDIENTE: sin comprobar con un lector que dos anuncios juntados en uno se lean bien]`
