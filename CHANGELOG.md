# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Until 1.0.0, a minor version may change the API.

## [Unreleased]

## [0.2.0] - 2026-12-25

### Added

- `MountedDock.announce(text)`: the app says something through the dock's queue, joined with what the dock says at the same moment so neither covers the other.
- `onAnnounce` in the options of `mountDock` and of every adapter: each text the dock says, as it says it, also in separate windows.
- Single files for pages without a build step: `tessellae.js` (an ES module without imports), `tessellae.global.js` (a classic script with the global `tessellae`) and `tessellae.css`, with `LICENSE` and `SHA256SUMS`. Built by `packages/standalone` and committed, so jsDelivr serves them from a tag; guide in `docs/guias/no-build.md`.

### Fixed

- The hover delay in Preferences no longer drops to 0 when the browser cannot read what was typed, such as a decimal comma in Firefox where the dock's language writes a point: it keeps the delay it had.
- In forced colours, Layout menu items that are off, such as Reset while the layout is locked, look apart from the rest.
- Screen readers no longer read the marks drawn by the stylesheet: the check before the chosen layout (heard as «✓ Write»), the «!» before an error or on a tab with a warning, and the dot on a modified tab. The arrow on a menu item that opens another is now drawn with borders, with no character to read. They are still drawn; the name, description or state already says each one.

### Changed

- The [live demo](https://memoriainfinita.github.io/tessellae/) is now a gallery with an example of each feature; the rehearsal app moves to [`ensayo/`](https://memoriainfinita.github.io/tessellae/ensayo/). The README and guide pictures come from the gallery.

## [0.1.0] - 2026-12-22

First release. The packages are not published on npm: build them from this repository ([Getting started](docs/guias/start.md)).

### Added

- `@tessellae/core`: panel registry with each panel mounted once, layouts with versioned formats and migrations, factory and saved layouts, commands shared by keyboard, menus and drag, undo and redo, saving through a storage the app chooses (IndexedDB included), export and import.
- `@tessellae/dom`: the DOM layer, with presentations that an app can choose or combine:
  - fixed panels that collapse, zones by corner, and a free tree of splits;
  - floating windows, separate browser windows and edges that peek;
  - a phone layout with a bottom bar and sheets;
  - a board of widgets, a grid, and docks nested inside a panel.
- Tabs with pinning, renaming, tab groups and three ways to show tabs that don't fit.
- «Move…» menus that reach every place a drag can, with a preview before choosing.
- WAI-ARIA tabs, sliders, menus and accordions; announcements for every change; F6 between groups; default shortcuts the user can change.
- Right-to-left layouts, an English message catalogue, `Intl` numbers and plurals.
- Adapters for React, Preact, Vue, Svelte, Solid 2, Solid 1.9 and Angular, and the `<tessellae-dock>` custom element.
- `@tessellae/conformance`: the tests every adapter passes.
- The rehearsal app, published as the [live demo](https://memoriainfinita.github.io/tessellae/).
- A [guide for users](docs/guide/README.md) and [guides for developers](docs/guias/README.md).

[Unreleased]: https://github.com/memoriainfinita/tessellae/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.2.0
[0.1.0]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.1.0
