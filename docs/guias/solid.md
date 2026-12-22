# Solid

Solid 2 changed its package and its names, so there is a package for each:

| Solid | Package |
|---|---|
| 2 | `@tessellae/solid` |
| 1.9 | `@tessellae/solid-1` |

They are used the same way. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/solid` (`@tessellae/solid-1` for Solid 1.9) as [Getting started](start.md#install) shows.

## The dock

```tsx
// App.tsx
import '@tessellae/dom/styles.css';
import { LayoutButton, TessellaeDock } from '@tessellae/solid';
import { dock } from './dock';
import { Help, Mixer, Note } from './panels';

const panels = { mixer: Mixer, help: Help, note: Note };

export function App() {
  return (
    <>
      <LayoutButton dock={dock} />
      <TessellaeDock dock={dock} panels={panels} class="dock" lang="en" />
    </>
  );
}
```

`class`, `style`, `id`, `dir`, `data-*` and `aria-*` go to the element of the dock, a `<div>`. `LayoutButton` can be anywhere in the app.

## A panel

Panels are components of your app's tree: they see its contexts. `usePanel()` works at any depth inside a panel.

```tsx
// panels.tsx
import { usePanel } from '@tessellae/solid';
import { createSignal } from 'solid-js';

export function Mixer() {
  const panel = usePanel<{ gain: number }>();
  return (
    <label>
      Gain
      <input type="range" value={panel.state()?.gain ?? 0} onInput={(e) => panel.setState({ gain: Number(e.currentTarget.value) })} />
    </label>
  );
}

export function Help() {
  return <p>Press F6 to go from one group to the next.</p>;
}

export function Note() {
  const panel = usePanel<{ text: string }>();
  const saved = () => panel.state()?.text ?? '';
  let text = saved();
  const [modified, setModified] = createSignal(false);
  const changed = (next: string) => {
    text = next;
    setModified(text !== saved());
    panel.setDecorations({ modified: text !== saved() });
  };
  const save = () => {
    panel.setState({ text });
    setModified(false);
    panel.setDecorations({ modified: false });
  };

  // Asked before the document closes; `false` keeps it open.
  panel.onClose(() => text === saved() || confirm('Close without saving?'));

  return (
    <>
      <textarea aria-label="Text" value={text} onInput={(e) => changed(e.currentTarget.value)} />
      <button type="button" disabled={!modified()} onClick={save}>Save</button>
    </>
  );
}
```

- `state()`: what is saved with the panel. It also changes when something else changes it, such as an import. `setState` saves a plain copy, so it takes stores
- `visible()`: whether it is shown now. Hidden panels stay mounted; use it to stop what need not run
- `setTitle`, `setIcon`, `setDecorations`: what its tab says
- `fail(error)`: puts the failure panel in its place, with «Try again»
- `signal`: aborted when the panel goes
- `onClose`, `onBeforeMove`, `onAfterMove`: what the dock asks or tells, until the component goes

## Read the dock

```tsx
// Status.tsx
import { useDockEvent, useDockState } from '@tessellae/solid';
import { dock } from './dock';

export function Status() {
  const open = useDockState(dock, (_state, d) => d.visiblePanels().length);
  const canUndo = useDockState(dock, (_state, d) => d.history.canUndo());
  useDockEvent(dock, 'saveFailed', () => alert('The layout could not be saved.'));
  return (
    <p>
      {open()} on screen
      <button type="button" disabled={!canUndo()} onClick={() => dock.commands.history.undo()}>Undo</button>
    </p>
  );
}
```

The accessor changes only when what the selector returns does. It is compared one level deep; give a third argument to compare in another way.

## Headers, empty state and icons

```tsx
// Slots.tsx
import { TessellaeDock } from '@tessellae/solid';
import { dock } from './dock';
import { Help, Mixer, Note } from './panels';

const panels = { mixer: Mixer, help: Help, note: Note };
const icons = { gain: () => <svg viewBox="0 0 16 16"><path d="M2 14 14 2" stroke="currentColor" /></svg> };

export function WithSlots() {
  return (
    <TessellaeDock
      dock={dock}
      panels={panels}
      class="dock"
      icons={icons}
      headerActions={(group, d) =>
        group === 'docs' ? <button type="button" onClick={() => d.commands.panel.open({ panelType: 'note' })}>New note</button> : null
      }
      empty={(group) => <p>{group === 'docs' ? 'No notes yet' : 'Nothing here'}</p>}
    />
  );
}
```

Icons are painted once and copied: they are decoration, without events. A panel picks one with `setIcon('gain')`.

## Errors and waiting

Each panel has its own error boundary. One that breaks while painting shows the failure panel; the rest of the dock goes on. The error goes to `onError`. Errors in event handlers go Solid's usual way.

Each panel has its own waiting boundary too, so a component made with `lazy` does not hide the dock. `loading` is what it shows meanwhile; nothing by default.

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type, painted in a root of its own. It works in a dock painted by any framework. It does not see the contexts of your app.

```tsx
// plugin.tsx
import { panel } from '@tessellae/solid';
import { dock } from './dock';

dock.registerType({ id: 'about', name: 'About', single: true, create: panel(() => <p>Made with Solid.</p>) });
```

## Good to know

- Unmounting `TessellaeDock` keeps the dock: mounted again, every panel is where it was, with its saved state. What only lived in the component is new
- Mounting the same dock in two places at once throws an error that says so
- To change an option that is read when mounting, wrap `TessellaeDock` in `<Show keyed>`
- Solid 1 listens to clicks on the main document; the adapter listens in separate windows too, so buttons work there
- With Trusted Types, Solid needs you to give it a policy before painting:

```ts
// trusted.ts
import { setTrustedTypesPolicy } from '@solidjs/web'; // Solid 1: 'solid-js/web'

declare const trustedTypes: { createPolicy(name: string, rules: { createHTML(html: string): string }): Parameters<typeof setTrustedTypesPolicy>[0] };

setTrustedTypesPolicy(trustedTypes.createPolicy('my-app', { createHTML: (html) => html }));
```
