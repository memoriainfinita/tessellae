# tessellae guides

Start with [Getting started](start.md): the dock itself is the same for every framework. Then go to yours.

| You write with | Package | Guide |
|---|---|---|
| React 18 or 19 | `@tessellae/react` | [React](react.md) |
| Preact 10.11 or later, or 11 | `@tessellae/preact` | [Preact](preact.md) |
| Vue 3.4 or later | `@tessellae/vue` | [Vue](vue.md) |
| Svelte 5.29 or later | `@tessellae/svelte` | [Svelte](svelte.md) |
| Solid 2 | `@tessellae/solid` | [Solid](solid.md) |
| Solid 1.9 | `@tessellae/solid-1` | [Solid](solid.md) |
| Angular 20 or later | `@tessellae/angular` | [Angular](angular.md) |
| HTML, or another framework | `@tessellae/element` | [Custom element](element.md) |
| JavaScript alone | `@tessellae/dom` | [Without a framework](html.md) |
| No build step: files served as they are, or opened from the disk | `tessellae.js` or `tessellae.global.js` | [Without a build step](no-build.md) |

Panels made with several frameworks fit in one dock: each adapter has a `panel()` for it. [See it in the demo](https://memoriainfinita.github.io/tessellae/#frameworks).
