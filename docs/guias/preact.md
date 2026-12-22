# Preact

For Preact 10.11 or later, and 11. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/preact` as [Getting started](start.md#install) shows.

The adapter uses `preact/compat` by itself. Your app needs no alias from `react` to it.

Everything in the [React guide](react.md) is the same here, with `@tessellae/preact` as the package and the hooks from `preact/hooks`. An app in short:

```tsx
// App.tsx
import '@tessellae/dom/styles.css';
import { LayoutButton, TessellaeDock, useDockState, usePanel } from '@tessellae/preact';
import { useState } from 'preact/hooks';
import { dock } from './dock';

function Mixer() {
  const panel = usePanel<{ gain: number }>();
  const gain = panel.state?.gain ?? 0;
  return (
    <label>
      Gain
      <input type="range" value={gain} onInput={(e) => panel.setState({ gain: Number(e.currentTarget.value) })} />
    </label>
  );
}

const Help = () => <p>Press F6 to go from one group to the next.</p>;

function Note() {
  const { state, setState } = usePanel<{ text: string }>();
  const saved = state?.text ?? '';
  const [text, setText] = useState(saved);
  usePanel({ onClose: () => text === saved || confirm('Close without saving?') });
  return (
    <>
      <textarea aria-label="Text" value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button type="button" onClick={() => setState({ text })}>Save</button>
    </>
  );
}

const panels = { mixer: Mixer, help: Help, note: Note };

export function App() {
  const open = useDockState(dock, (_state, d) => d.visiblePanels().length);
  return (
    <>
      <LayoutButton dock={dock} /> {open} on screen
      <TessellaeDock
        dock={dock}
        panels={panels}
        className="dock"
        headerActions={(group, d) =>
          group === 'docs' && (
            <button type="button" onClick={() => d.commands.panel.open({ panelType: 'note' })}>
              New note
            </button>
          )
        }
      />
    </>
  );
}
```

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type, painted in a root of its own, for a dock painted by any framework:

```tsx
// plugin.tsx
import { panel } from '@tessellae/preact';
import { dock } from './dock';

dock.registerType({ id: 'about', name: 'About', single: true, create: panel(() => <p>Made with Preact.</p>) });
```
