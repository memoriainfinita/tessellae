# Getting started

An app with tessellae has two parts:

- The **dock**: an object with the panels there are and where each one is. You create it once, with `@tessellae/core`. It knows nothing of the page
- What **paints** it: the adapter of your framework, the custom element, or `mountDock`

## Install

The core, the DOM layer and your adapter. The packages are not on npm: build them from this repository and add them as files. With React:

```sh
# in this repository
pnpm install
pnpm build
cd packages/core  && pnpm pack --pack-destination ../../dist-packs && cd ../..
cd packages/dom   && pnpm pack --pack-destination ../../dist-packs && cd ../..
cd packages/react && pnpm pack --pack-destination ../../dist-packs && cd ../..
```

In your app, tell pnpm where `@tessellae/core` and `@tessellae/dom` come from, because the other packages ask for them by name. In `pnpm-workspace.yaml`:

```yaml
overrides:
  "@tessellae/core": "file:../tessellae/dist-packs/tessellae-core-0.3.0.tgz"
  "@tessellae/dom": "file:../tessellae/dist-packs/tessellae-dom-0.3.0.tgz"
```

Then add the three:

```sh
pnpm add ../tessellae/dist-packs/tessellae-core-0.3.0.tgz ../tessellae/dist-packs/tessellae-dom-0.3.0.tgz ../tessellae/dist-packs/tessellae-react-0.3.0.tgz
```

The core and the DOM layer are peer dependencies: an app must have a single copy of each.

Without a bundler or a package manager, with HTML and JavaScript served as they are or opened from the disk: [Without a build step](no-build.md).

## Create the dock

```ts
// dock.ts
import { build, createDock } from '@tessellae/core';
import { en, indexedDbStorage, type DomPanelType } from '@tessellae/dom';

const types: DomPanelType[] = [
  { id: 'mixer', name: 'Mixer', single: true },
  { id: 'help', name: 'Help', single: true },
  { id: 'note', name: 'Note', document: true, rename: true },
];

export const dock = createDock({
  types,
  storage: indexedDbStorage({ name: 'main' }),
  mobileName: en.mobile.layoutName,
  layouts: [
    {
      id: 'desktop',
      name: 'Desktop',
      widths: ['medium', 'expanded'],
      main: build.split(
        'inline',
        [1, build.tabs(['mixer', 'help'], { id: 'side' })],
        [2, build.tabs([], { id: 'docs', role: 'documents' })],
      ),
    },
    {
      id: 'phone',
      name: 'Phone',
      presentation: 'mobile',
      widths: ['compact'],
      main: build.tabs(['mixer', 'help']),
    },
  ],
});
```

- `types`: the kinds of panel. `single`: there is only one, and its id is the type's. `document`: closing it removes it, and it may ask before; other panels are hidden and can be opened again
- `layouts`: where things are the first time. `widths` says for which widths of the dock each one is the default
- `storage`: where the layout, the user's own layouts and the state of each panel are saved. Leave it out to save nothing. Two docks in one app need two names

The dock belongs to the app. Taking it off the page leaves it as it is, ready to be put back. `dock.dispose()` closes it for good.

## Style sheet and size

Import the style sheet once, and give the element of the dock a height: it fills the size it is given.

```ts
// styles.ts
import '@tessellae/dom/styles.css';
```

```css
.dock { height: 100vh; }
```

Everything in the sheet is inside `@layer tessellae`, so any rule of yours outside a layer wins over it.

Colours and sizes are `--tsl-*` variables. Set them on `:root`, on anything around the dock or on the dock itself:

```css
:root {
  --tsl-accent: #b45309;
  --tsl-font: "Inter", sans-serif;
}
```

| Variable | What it is |
|---|---|
| `--tsl-font` | Font of the dock's own texts |
| `--tsl-bg`, `--tsl-fg` | Background and text |
| `--tsl-header-bg`, `--tsl-tab-active-bg` | Headers, and the active tab |
| `--tsl-border`, `--tsl-muted` | Lines, and secondary text |
| `--tsl-accent` | The active tab, the front window and the drop preview |
| `--tsl-focus-color`, `--tsl-focus-width`, `--tsl-focus-offset` | Focus ring |
| `--tsl-target` | Smallest size of what can be pressed |
| `--tsl-grip`, `--tsl-float-grip`, `--tsl-strip` | Separators, window borders and edge strips; larger with a coarse pointer |
| `--tsl-menu-bg` | Menus |
| `--tsl-group-blue`… | Colours of tab groups |
| `--tsl-board-gap` | Gap between widgets of a board |

The defaults are system colours: they follow the `color-scheme` of your page.

## Change the dock from the app

```ts
// commands.ts
import { dock } from './dock';

export function newNote(): void {
  dock.commands.panel.open({ panelType: 'note', state: { text: '' } });
}

export function undo(): void {
  if (dock.history.canUndo()) dock.commands.history.undo();
}

// What is not a change of state comes as an event.
dock.events.on('loadFailed', ({ reason }) => console.warn('The saved layout could not be read:', reason));
dock.events.on('saveFailed', ({ error }) => console.warn('The layout could not be saved:', error));
```

A save that fails is tried again by itself a few times, and with the next change; `saveFailed` comes once for each change. `dock.dispose()` saves what is still to be saved.

A function of yours that throws, given to `dock.subscribe` or `dock.events.on`, does not stop the dock: its error is reported as an uncaught one.

## Options

The same in every adapter, with the same names:

| Option | What it does | When it changes |
|---|---|---|
| `lang`, `messages` | Language and texts. The dock brings English, and Spanish in `@tessellae/dom/messages/es` (`import { es } from '@tessellae/dom/messages/es'`, then `lang: 'es', messages: es`); `messages` replaces any of them | At once |
| `onError` | Errors of panels and of your own slots; the console by default | Always the latest |
| `onAnnounce` | Each text the dock says to the screen reader, as it says it | Always the latest |
| `entry` | Takes files and other things dropped on the dock | Always the latest |
| `print`, `exportState`, `windowSetup` | What is printed; the state that goes into an exported file; each separate window as it opens | Always the latest |
| `panels` | The component of each type of panel | For panels created from then on |
| `icons`, `dockIcons` | Icons for the panels, and the dock's own | When it is mounted |
| `stackHeadingLevel`, `renderers`, `exportName`, `hiddenPrefs`, `board` | See their comments in the types | When it is mounted |

Keep `panels` and `messages` outside of what paints: written inline they are new objects every time. A panel never changes component, so an inline one would not lose its state, but it would not see the new one either. Give panels their data through your framework's context.

## A board

A layout with `presentation: 'board'` places its widgets in cells, with `build.board({ columns, rowHeight, compact }, …)`.

- **How they close up.** With `compact: 'flow'` each widget goes up to the one above it, and a hidden one leaves no gap: for a page of panels. With `compact: true` it goes up into any room there is, past others, and a hidden one keeps its room: for a dashboard. Without it, nothing moves unless something needs its place
- **As tall as what they show.** `board: { fit: true }` in the type draws its widget with the rows its content needs, never more than its cell has. If the content scrolls or fills the panel, `create` returns `contentHeight`, the height it needs in px. `mounted.setBoardFit(false)` draws every widget with its own rows, for a presentation or a phone
- **Narrow boards.** Widgets go one under another when a column gets under 40 px. The option `board: { stackBelow: 721, twoColumnsBelow: 1001 }` sets the width yourself, and adds two columns between both. The layout does not change
- **One menu button.** To open the menu of a panel from your own button, such as one in `headerActions`: `mounted.openPanelMenu(button, instance)`

**Page zoom.** CSS `zoom` on an element that holds the dock displaces what is dragged and the windows that open. Put it on the content of your panels instead.

## Announcements

The dock tells the screen reader every change, in the language of its texts. Something of your app's that happens at the same moment, such as «Saved», can cover what the dock says, or the other way round. Say it through the dock's queue instead: said in the same moment, both come out as one.

```ts
// announce.ts
import { mounted, type MountOptions } from '@tessellae/dom';
import { dock } from './dock';

// Translated by you, like the rest of your texts.
export function saved(name: string): void {
  mounted(dock)?.announce(`${name} saved`);
}

// Everything the dock says, for captions or a visible log. Pass it as `onAnnounce` when you mount.
const log = document.createElement('ol');
export const onAnnounce: MountOptions['onAnnounce'] = (text) => {
  const item = document.createElement('li');
  item.textContent = text;
  log.append(item);
};
```

`dock.events.on('announce', …)` hears only what the commands have to say, untranslated: it is how the core speaks to the DOM layer, and all there is for an app that paints the dock itself.

## Separate windows

A panel can go to a window of its own and back, keeping its state. The adapters copy your style sheets there, also the `<style>` and `<link>` you add later. Two cases need a call:

- Rules added with `insertRule`, as some CSS-in-JS libraries do in production, are not noticed. Call `syncWindowStyles()` after adding them
- An element that a library puts in `document.body`, such as a menu or a tooltip, appears in the main window. Use the document of the panel instead: `element.ownerDocument.body`

```ts
// windows.ts
import { mounted } from '@tessellae/dom';
import { dock } from './dock';

/** Call it after adding rules with `insertRule`. */
export const syncStyles = (): void => mounted(dock)?.syncWindowStyles();
```

`mounted(dock)` is the handle of the dock while it is on the page, or null. It also has `openIn`, `openLayoutMenu`, `openPanelMenu`, `setBoardFit`, `restorePanels` and `requestPersistence`.

On loading the page again, the panels that had a window float inside the dock, and a button offers to open the windows again: browsers only open them when the user asks.

When the user closes a window, from the system or with «Back to main window», its panels float inside the dock. With the preference `closedWindow: 'place'` they go back where they were instead, as «Dock» does, except while the layout is locked. The user chooses it in Preferences; your app chooses its default in `createDock`, with `prefs: { closedWindow: 'place' }`, and can hide it with `hiddenPrefs: ['closedWindow']`.

With `closedWindow: 'place'`, windows that could not stay open go back where they were too: on loading the page again, on coming back to a layout, or after an undo that cannot open one. The button to open them again stays, and opens each one as it was, at its place on the screen. Once one of its panels closes or leaves the dock it went back to, for a floating or separate window or an edge, it is no longer offered.

## Iframes

Moving an iframe in the page loads it again in browsers without `moveBefore()`, and moving it to another window does in all of them. The adapters tell the panel before and after, so it can keep what it needs.

## Hot reload

While you develop, a module that creates a dock creates another each time it is replaced. Close the first one, at the end of `dock.ts`. With Vite:

```ts
// dock.ts, at the end
if (import.meta.hot) import.meta.hot.dispose(() => dock.dispose());
```

## On the server

Importing tessellae and creating a dock work on a server; nothing is painted there. The adapters leave the empty element, and the dock appears in the browser.

## Content Security Policy

tessellae uses neither `eval` nor `innerHTML`, so it needs nothing in your policy. Your framework may: its guide says so.
