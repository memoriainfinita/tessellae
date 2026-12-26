# Without a framework

`mountDock` paints a dock in an element of yours. The adapters and the custom element are made with it. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core` and `@tessellae/dom` as [Getting started](start.md#install) shows.

## The dock

```html
<link rel="stylesheet" href="styles.css">
<span id="layout"></span>
<div id="dock" class="dock"></div>
```

```ts
// main.ts
import { mountDock, type DomPanelType } from '@tessellae/dom';
import { dock } from './dock';
import { mixer, note } from './panels';

const contents: Record<string, NonNullable<DomPanelType['create']>> = { mixer, note };

const mounted = mountDock(dock, document.querySelector<HTMLElement>('#dock')!, {
  lang: 'en',
  content: (type) => contents[type.id] ?? null,
  headerActions(group, slot) {
    if (group !== 'docs') return;
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = 'New note';
    add.addEventListener('click', () => dock.commands.panel.open({ panelType: 'note' }));
    slot.append(add);
  },
  onError: (error) => console.error(error),
});

document.querySelector('#layout')!.append(mounted.layoutButton());
```

The content of a panel can also go in its type, as `create`. With `content`, a type with neither shows the failure panel.

`mounted.dispose()` takes the dock off the page and leaves it ready to be mounted again. `mounted.setLanguage(lang, messages)` changes the language.

## A panel

`create` gets the context of the panel and puts the content in `ctx.host`. It runs the first time the panel is shown, and may return a promise.

```ts
// panels.ts
import type { PanelContext, PanelHandle } from '@tessellae/dom';

export function mixer(ctx: PanelContext): PanelHandle {
  const range = document.createElement('input');
  range.type = 'range';
  range.setAttribute('aria-label', 'Gain');
  const read = (state: unknown) => {
    range.value = String((state as { gain: number } | undefined)?.gain ?? 0);
  };
  read(ctx.state);
  range.addEventListener('input', () => ctx.setState({ gain: range.valueAsNumber }));
  ctx.host.append(range);

  // The state may also change from elsewhere, such as an import.
  const stop = ctx.dock.subscribe((now) => read(now.doc.instances[ctx.instance]?.state));
  return { dispose: stop };
}

export function note(ctx: PanelContext): PanelHandle {
  let saved = (ctx.state as { text: string } | undefined)?.text ?? '';
  const area = document.createElement('textarea');
  area.setAttribute('aria-label', 'Text');
  area.value = saved;
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'Save';
  const mark = () => ctx.setDecorations({ modified: area.value !== saved });
  area.addEventListener('input', mark);
  save.addEventListener('click', () => {
    saved = area.value;
    ctx.setState({ text: saved });
    mark();
  });
  ctx.host.append(area, save);
  // Asked before the document closes; `false` keeps it open.
  return { close: () => area.value === saved || confirm('Close without saving?') };
}
```

What the context gives:

| | |
|---|---|
| `host` | The node for the content. It may be in a separate window: create elements that depend on the window from `host.ownerDocument` |
| `instance`, `dock` | Which panel it is, and its dock |
| `state`, `setState(state)` | The state saved with the panel when it was created, and how to replace it |
| `setTitle(title)`, `setIcon(name)`, `setDecorations({ modified, warning })` | What its tab says |
| `fail(error)` | Puts the failure panel in its place, with «Try again» |
| `signal` | Aborted when the content goes |

What `create` may return, all of it optional:

| | |
|---|---|
| `visible(visible)` | It is shown or hidden. Hidden panels stay where they are |
| `beforeMove(info)`, `afterMove(info)` | Around a move that loads iframes again |
| `close()` | Asked before a document closes: `false` keeps it open. It may be a promise |
| `contentHeight()` | The height its content needs, in px, for a board widget drawn as tall as its content |
| `dispose()` | The panel is gone, or the dock unmounted |

## An adapter of your own

`@tessellae/dom/adapter` has what the adapters share: a panel as a component sees it, the latest options, waiting for the framework to paint, and reading a part of the state. With it, `createMounter` gives a list of things to paint and where; your adapter paints each one with its framework.
