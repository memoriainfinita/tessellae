# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Until 1.0.0, a minor version may change the API.

## [Unreleased]

## [0.3.1] - 2026-12-28

### Fixed

- `dock.dispose()` saves what was still to be saved, an open gesture included. A change right before it was lost.
- A save that fails is tried again by itself, after 1, 5 and 30 seconds, and with the next change. Before, what changed stayed unsaved until something else changed. `saveFailed` comes once for each change, not for each try.
- The dock writes one document at a time. With a slow storage, a preference changed and put back at once returned to the value in between, and with a storage of only `save` an older document could land over a newer one.
- A stored document with damage in its shape (a record that is not one, a node without a field it needs) is backed up and the factory layout loads. Some of these left the dock loading for ever, and others failed later. Importing one says `importFailed` instead of throwing. Damage with an answer of its own does not refuse the document: a preference or an optional field that is not one is dropped, and a floating window without a usable rect opens where new ones do.
- A function given to `dock.subscribe` or `dock.events.on` that throws no longer keeps the others from being called, or the change from being saved. Its error is reported as an uncaught one (`reportError`; the console where there is none).
- Commands refuse numbers that are not one (`invalid`), and endless ones in rects and preferences. `size.grow`, `window.setRect` and others kept them, and the next load refused the document. An endless `by` still goes to the limit.
- `indexedDbStorage` opens the database again after the browser closes it, as when the site's data is cleared. Every save failed until the page was loaded again.

## [0.3.0] - 2026-12-26

### Added

- Boards with `compact: 'flow'`: a widget rises to the one above it and never past it, the widget moved rises too once the others made room, and a hidden widget leaves no gap. Shown again it goes back to its cell, and the others go down in their order. `compact: true` stays as it was.
- `board: { fit: true }` in a panel type: its widget is drawn as tall as its content, up to the rows of its cell, and on a compact board the ones below close up. The layout keeps its cells. A panel whose content scrolls says its height with `contentHeight()`, new in what `create` returns. While something is dragged over it, the board is drawn with its own cells. `MountedDock.setBoardFit(on)` turns it off and on.
- `board` in the options of `mountDock` and of every adapter: `stackBelow`, the width under which widgets go one under another, and `twoColumnsBelow`, the one under which they go in two columns.
- `MountedDock.openPanelMenu(anchor, instance)`: the menu of a panel by a button of the app.
- The core exports `fitCells`, `pairCells`, `hiddenWidgets` and `FIT_MIN_ROWS`, for an app that paints its own board.

### Fixed

- Undoing «Reset layout» keeps the layout marked as changed. It lost the mark, and the next version of the app's factory layout replaced it.
- On the handle of a board widget, Delete takes it off the board and Alt+Shift+F floats it, as its menu says. They did nothing.

### Changed

- The least row height of a board can be set from the app's style sheet, with `grid-auto-rows` on `.tsl-board`: dragging follows what is drawn.

## [0.2.1] - 2026-12-25

### Added

- A sixth preference, `closedWindow`: a separate window the user closes, from the system or with «Back to main window», floats in the page (the default, as before) or goes back to its place. The app sets its default with `prefs`; Preferences shows it where the dock opens separate windows, and `hiddenPrefs` can hide it. `window.attach` takes `back: 'place'` to do it in one step of the history. A locked layout still brings it back floating.
- With `closedWindow: 'place'`, separate windows that cannot stay open go back to their place too: on loading the page, on coming back to a layout, or after an undo that cannot open them. «Reopen N windows» stays, and opens each one as it was, groups and splits included, at its place on the screen; closed again, it goes back there. Once one of its panels closes or leaves the dock it went back to (for a floating or separate window or an edge), it is no longer offered; moved within that dock, nested docks included, it still is. Layouts keep these windows in an optional `closed` field, which exported layouts leave out. `dock.reopenSpot(root)` says where one was on the screen.
- A Spanish catalog: `import { es } from '@tessellae/dom/messages/es'`, and `es` in the single files. Contributed from titulus.

### Fixed

- Docking a window back beside others no longer leaves a neighbour under its minimum size. In a measured split, a child under its minimum stayed there, at any width and after reloading, while the one with priority took the space.
- A window docked back beside others comes back at the size it had in its row, as far as its neighbours can give within their minimums.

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

[Unreleased]: https://github.com/memoriainfinita/tessellae/compare/v0.3.1...HEAD
[0.3.1]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.3.1
[0.3.0]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.3.0
[0.2.1]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.2.1
[0.2.0]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.2.0
[0.1.0]: https://github.com/memoriainfinita/tessellae/releases/tag/v0.1.0
