# Custom element

`<tessellae-dock>`, for plain HTML and for any framework without an adapter. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/element` as [Getting started](start.md#install) shows.

## The dock

```html
<link rel="stylesheet" href="styles.css">
<span id="layout"></span>
<tessellae-dock class="dock" lang="en">
  <template data-panel="help"><p>Press F6 to go from one group to the next.</p></template>
</tessellae-dock>
```

```ts
// main.ts
import type { PanelContext } from '@tessellae/dom';
import { defineDockElement } from '@tessellae/element';
import { dock } from './dock';
import { mixer } from './mixer';
import { note } from './note';

defineDockElement();

const contents: Record<string, (ctx: PanelContext) => void> = { mixer, note };
const el = document.querySelector('tessellae-dock')!;

el.addEventListener('tessellae-mount', (e) => {
  document.querySelector('#layout')!.replaceChildren(e.detail.layoutButton());
});
el.options = {
  content: (type) => contents[type.id] ?? null,
  onError: (error) => console.error(error),
};
el.dock = dock;
```

Importing the package does nothing by itself: `defineDockElement()` defines the element. It takes another name if you need one, and does nothing on a server or if the name is taken.

- `dock`: the dock to paint. It can be set before or after the element is in the page. Another one takes the place of the first
- `options`: the options of `mountDock`, in [Without a framework](html.md). Set again, the language, the texts and the functions are followed; the rest is read when the dock is mounted
- `mounted`: the handle of the dock, or null while it is not on the page
- `tessellae-mount`: fired each time the dock is mounted, with the handle in `detail`. It bubbles
- `lang`: the language of the dock, also when it changes; `options.lang` wins over it

It has no shadow root: your styles reach its panels.

## The content of a panel

There are three ways, and the first that answers wins:

1. `create` in the type of the panel
2. `options.content`, a function that gives the `create` of each type
3. `<template data-panel="id">` inside the element. Its content is copied each time a panel of that type is created

```ts
// mixer.ts
import type { PanelContext } from '@tessellae/dom';

export function mixer(ctx: PanelContext): void {
  const range = document.createElement('input');
  range.type = 'range';
  range.setAttribute('aria-label', 'Gain');
  range.value = String((ctx.state as { gain: number } | undefined)?.gain ?? 0);
  range.addEventListener('input', () => ctx.setState({ gain: range.valueAsNumber }));
  ctx.host.append(range);
}
```

```ts
// note.ts
import type { PanelContext, PanelHandle } from '@tessellae/dom';

export function note(ctx: PanelContext): PanelHandle {
  const area = document.createElement('textarea');
  area.setAttribute('aria-label', 'Text');
  area.value = (ctx.state as { text: string } | undefined)?.text ?? '';
  area.addEventListener('input', () => ctx.setState({ text: area.value }));
  ctx.host.append(area);
  // Asked before the document closes; `false` keeps it open.
  return { close: () => area.value === '' || confirm('Close this note?') };
}
```

[Without a framework](html.md) has all that `create` gets and returns.

## Moving the element

- With `moveBefore()`, everything in it stays as it is
- With `append` or `insertBefore`, it stays mounted and the panels keep their state; iframes load again and the focus is lost
- Taken out of the page, the dock is unmounted. Back again, every panel is where it was, with its saved state
