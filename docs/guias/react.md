# React

For React 18 and 19. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/react` as [Getting started](start.md#install) shows.

## The dock

```tsx
// App.tsx
import '@tessellae/dom/styles.css';
import { LayoutButton, TessellaeDock } from '@tessellae/react';
import { dock } from './dock';
import { Help, Mixer, Note } from './panels';

const panels = { mixer: Mixer, help: Help, note: Note };

export function App() {
  return (
    <>
      <LayoutButton dock={dock} />
      <TessellaeDock dock={dock} panels={panels} className="dock" lang="en" />
    </>
  );
}
```

`className`, `style`, `id`, `dir`, `data-*` and `aria-*` go to the element of the dock, a `<div>`. `LayoutButton` can be anywhere in the app.

## A panel

Panels are components of your app's tree: they see its contexts. `usePanel()` works at any depth inside a panel.

```tsx
// panels.tsx
import { usePanel } from '@tessellae/react';
import { useState } from 'react';

export function Mixer() {
  const panel = usePanel<{ gain: number }>();
  const gain = panel.state?.gain ?? 0;
  return (
    <label>
      Gain
      <input type="range" value={gain} onChange={(e) => panel.setState({ gain: Number(e.target.value) })} />
    </label>
  );
}

export function Help() {
  return <p>Press F6 to go from one group to the next.</p>;
}

export function Note() {
  const { state, setState, setDecorations } = usePanel<{ text: string }>();
  const saved = state?.text ?? '';
  const [text, setText] = useState(saved);

  // Asked before the document closes; `false` keeps it open.
  usePanel({ onClose: () => text === saved || confirm('Close without saving?') });

  return (
    <>
      <textarea
        aria-label="Text"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setDecorations({ modified: e.target.value !== saved });
        }}
      />
      <button
        type="button"
        onClick={() => {
          setState({ text });
          setDecorations({ modified: false });
        }}
      >
        Save
      </button>
    </>
  );
}
```

- `state`: what is saved with the panel. It also changes when something else changes it, such as an import. `setState` saves a plain copy
- `visible`: whether it is shown now. Hidden panels stay mounted; use it to stop what need not run
- `setTitle`, `setIcon`, `setDecorations`: what its tab says
- `fail(error)`: puts the failure panel in its place, with «Try again»
- `signal`: aborted when the panel goes
- `usePanel({ onClose, onBeforeMove, onAfterMove })`: what the dock asks or tells. Call it again after reading `state`, as above: in the same call TypeScript cannot work out the type

## Read the dock

```tsx
// Status.tsx
import { useDockEvent, useDockState } from '@tessellae/react';
import { dock } from './dock';

export function Status() {
  const open = useDockState(dock, (_state, d) => d.visiblePanels().length);
  const canUndo = useDockState(dock, (_state, d) => d.history.canUndo());
  useDockEvent(dock, 'saveFailed', () => alert('The layout could not be saved.'));
  return (
    <p>
      {open} on screen
      <button type="button" disabled={!canUndo} onClick={() => dock.commands.history.undo()}>
        Undo
      </button>
    </p>
  );
}
```

The component paints again only when what the selector returns changes. It is compared one level deep; give a third argument to compare in another way.

## Headers, empty state and icons

```tsx
// Slots.tsx
import { TessellaeDock } from '@tessellae/react';
import { dock } from './dock';
import { Help, Mixer, Note } from './panels';

const panels = { mixer: Mixer, help: Help, note: Note };
const icons = { gain: () => <svg viewBox="0 0 16 16"><path d="M2 14 14 2" stroke="currentColor" /></svg> };
const dockIcons = { close: icons.gain };

export function WithSlots() {
  return (
    <TessellaeDock
      dock={dock}
      panels={panels}
      className="dock"
      icons={icons}
      dockIcons={dockIcons}
      headerActions={(group, d) =>
        group === 'docs' && (
          <button type="button" onClick={() => d.commands.panel.open({ panelType: 'note' })}>
            New note
          </button>
        )
      }
      empty={(group) => (group === 'docs' ? <p>No notes yet</p> : <p>Nothing here</p>)}
    />
  );
}
```

Icons are painted once and copied: they are decoration, without events. A panel picks one with `setIcon('gain')`.

## Errors and waiting

Each panel has its own error boundary. One that breaks while painting shows the failure panel; the rest of the dock goes on. The error goes to `onError`. Errors in event handlers go React's usual way.

Each panel has its own `Suspense` too, so `lazy` works without hiding the dock:

```tsx
// Lazy.tsx
import { TessellaeDock } from '@tessellae/react';
import { lazy } from 'react';
import { dock } from './dock';

const panels = { mixer: lazy(() => import('./panels').then((m) => ({ default: m.Mixer }))) };

export const WithLazy = () => <TessellaeDock dock={dock} panels={panels} loading={<p>Loading…</p>} className="dock" />;
```

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type, painted in a root of its own. It works in a dock painted by any framework. It does not see the contexts of your app.

```tsx
// plugin.tsx
import { panel, usePanel } from '@tessellae/react';
import { dock } from './dock';

function Clock() {
  const { visible } = usePanel();
  return <p>{visible ? new Date().toLocaleTimeString() : null}</p>;
}

dock.registerType({ id: 'clock', name: 'Clock', single: true, create: panel(Clock) });
```

## Good to know

- `StrictMode` is fine: the dock mounts twice in development and keeps its layout and state
- Unmounting `TessellaeDock` keeps the dock: mounted again, every panel is where it was, with its saved state. What only lived in the component is new
- Hiding it with `<Activity>` counts as unmounting
- With Next, the package is already marked `'use client'`
- Mounting the same dock in two places at once throws an error that says so
- To change an option that is read when mounting, give `TessellaeDock` another `key`
