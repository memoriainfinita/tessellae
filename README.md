# tessellae

Docking layouts for web apps: the people who use the app choose what to see and where, as in VS Code, from the mouse, the keyboard, a touch screen or a screen reader.

[![Live demo](https://img.shields.io/badge/demo-live-34d399?style=flat)](https://memoriainfinita.github.io/tessellae/)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat)](https://www.typescriptlang.org/)

**Live:** https://memoriainfinita.github.io/tessellae/, a gallery with an example of each feature ([rehearsal app](https://memoriainfinita.github.io/tessellae/ensayo/) for testing) · **For users:** [how to arrange the panels](docs/guide/README.md) · **For developers:** [guides](docs/guias/README.md)

![tessellae in the demo's code editor: groups of tabs, a floating preview window, a terminal at the bottom and the Outline hidden in the right edge](docs/tessellae-demo.png)

## What it does

- **Tabs and groups**: drag a tab beside or into any group; pin, rename, reorder; three ways to show tabs that don't fit.
- **Separators** that drag, collapse to a strip and have a menu to resize without dragging.
- **Floating windows**, **separate browser windows** for a second screen, and **edges** that hide groups and let them peek out.
- **Presentations** an app can choose or combine: fixed panels, zones, a free tree of splits, a board of widgets, a grid, a phone layout with sheets, and layouts nested inside a panel.
- **Layouts**: factory and saved ones, export and import, lock, undo and redo, preferences.
- Saved between visits, with versioned formats and migrations.

![The board: widgets with a handle, a name and a menu, laid on columns](docs/tessellae-board.png)

## Accessible

Every move works without dragging: «Move…» lists every place a panel can go and previews it before you choose. Tabs, separators, menus and floating windows follow the WAI-ARIA patterns, every change is announced, and the focus never gets lost. F6 goes between groups; the default shortcuts can be changed by the user, and the menus show them for their keyboard layout.

Right-to-left layouts are mirrored, and every label comes from a message catalogue an app can translate. It brings English and Spanish.

![The same layout right to left: tabs, groups, the floating window and the edge, mirrored](docs/tessellae-rtl.png)

On a phone, one panel fills the screen and the rest are tabs at the bottom or sheets.

![The phone layout](docs/tessellae-phone.png)

## Any framework

The core knows nothing of the page. The DOM layer paints it, and an adapter lets each panel be a component of your framework. Panels from several frameworks can share one dock.

| Package | For |
|---|---|
| `@tessellae/core` | The model: panels, layouts, commands, history, saving |
| `@tessellae/dom` | The DOM layer, with no framework |
| `@tessellae/react` | React 18 and 19 |
| `@tessellae/preact` | Preact 10.11 and later, and 11 |
| `@tessellae/vue` | Vue 3.4 and later |
| `@tessellae/svelte` | Svelte 5.29 and later |
| `@tessellae/solid`, `@tessellae/solid-1` | Solid 2, and Solid 1.9 |
| `@tessellae/angular` | Angular 20 and later |
| `@tessellae/element` | `<tessellae-dock>`, for HTML or any other framework |

The packages are not published on npm. [Getting started](docs/guias/start.md) shows how to build them from this repository and add them to an app.

Without a build step, for HTML and JavaScript served as they are or opened from the disk: `tessellae.js` (an ES module), `tessellae.global.js` (a classic script) and `tessellae.css`, in [`packages/standalone/dist/`](packages/standalone/dist/) and in each release, also from jsDelivr: `https://cdn.jsdelivr.net/gh/memoriainfinita/tessellae@v0.2.0/packages/standalone/dist/tessellae.global.js`. See [Without a build step](docs/guias/no-build.md).

## Develop

```sh
pnpm install
pnpm --filter @tessellae/demo dev      # the showcase, on port 5183
pnpm --filter @tessellae/ensayo dev    # the rehearsal app, on port 5181
pnpm typecheck
pnpm test                              # core, DOM layer in Chromium, Firefox and WebKit, adapters
```

The DOM tests need the Playwright browsers: `pnpm --filter @tessellae/dom exec playwright install`.

Changes are listed in the [changelog](CHANGELOG.md).

## License

[GPL-3.0-or-later](LICENSE).

## Credits

Made by [memoriainfinita](https://github.com/memoriainfinita). Ideas from [dockview](https://dockview.dev/), VS Code, Qt and the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/).
