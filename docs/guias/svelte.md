# Svelte

For Svelte 5.29 or later, the first with `{@attach}`. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/svelte` as [Getting started](start.md#install) shows.

## The dock

```svelte
<!-- App.svelte -->
<script lang="ts">
  import '@tessellae/dom/styles.css';
  import { createDockAttachment, layoutButton } from '@tessellae/svelte';
  import { dock } from './dock';
  import Header from './Header.svelte';
  import Help from './Help.svelte';
  import Mixer from './Mixer.svelte';
  import Note from './Note.svelte';

  let lang = $state('en');
  const here = createDockAttachment(() => ({
    dock,
    lang,
    panels: { mixer: Mixer, help: Help, note: Note },
    headerActions: Header,
    onError: (error) => console.error(error),
  }));
</script>

<span {@attach layoutButton(dock)}></span>
<div class="dock" {@attach here}></div>
```

Create the attachment in `<script>`: the panels get the contexts of that component. The options go in a function, so that when something it reads changes, the dock follows without mounting again.

A class in a component's `<style>` works for the `<div>`. `layoutButton` can be anywhere in the app.

## A panel

Panels are components with the contexts of the one that made the attachment. Call `getPanel()` in `<script>`, at any depth inside a panel.

```svelte
<!-- Mixer.svelte -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';

  const panel = getPanel<{ gain: number }>();
</script>

<label>
  Gain
  <input type="range" value={panel.state?.gain ?? 0} oninput={(e) => panel.setState({ gain: Number(e.currentTarget.value) })} />
</label>
```

```svelte
<!-- Note.svelte -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';

  const panel = getPanel<{ text: string }>();
  const saved = $derived(panel.state?.text ?? '');
  let text = $state(panel.state?.text ?? '');

  $effect(() => panel.setDecorations({ modified: text !== saved }));
  // Asked before the document closes; `false` keeps it open.
  panel.onClose(() => text === saved || confirm('Close without saving?'));
</script>

<textarea bind:value={text} aria-label="Text"></textarea>
<button type="button" onclick={() => panel.setState({ text })}>Save</button>
```

```svelte
<!-- Help.svelte -->
<p>Press F6 to go from one group to the next.</p>
```

- `panel.state`: what is saved with the panel. It also changes when something else changes it, such as an import. `setState` saves a plain copy, so it takes `$state` objects
- `panel.visible`: whether it is shown now. Hidden panels stay mounted; use it to stop what need not run
- Read those two from `panel`, not into variables: taken apart they stop being live
- `setTitle`, `setIcon`, `setDecorations`: what its tab says
- `fail(error)`: puts the failure panel in its place, with «Try again»
- `signal`: aborted when the panel goes
- `onClose`, `onBeforeMove`, `onAfterMove`: what the dock asks or tells, until the component goes

## Read the dock

```svelte
<!-- Status.svelte -->
<script lang="ts">
  import { useDockEvent, useDockState } from '@tessellae/svelte';
  import { dock } from './dock';

  const open = useDockState(dock, (_state, d) => d.visiblePanels().length);
  const canUndo = useDockState(dock, (_state, d) => d.history.canUndo());
  useDockEvent(dock, 'saveFailed', () => alert('The layout could not be saved.'));
</script>

<p>
  {open.current} on screen
  <button type="button" disabled={!canUndo.current} onclick={() => dock.commands.history.undo()}>Undo</button>
</p>
```

`current` changes only when what the selector returns does. It is compared one level deep; give a third argument to compare in another way.

## Headers, empty state and icons

`headerActions` and `empty` are components that get `group` and `dock`; `entryActions`, for the header of each panel of a stack, gets `instance` and `dock`:

```svelte
<!-- Header.svelte -->
<script lang="ts">
  import type { GroupProps } from '@tessellae/svelte';

  let { group, dock }: GroupProps = $props();
</script>

{#if group === 'docs'}
  <button type="button" onclick={() => dock.commands.panel.open({ panelType: 'note' })}>New note</button>
{/if}
```

`icons` and `dockIcons` take components too: they are painted once and copied, as decoration, without events.

## Errors

A panel that breaks while it is created shows the failure panel; the rest of the dock goes on, and the error goes to `onError`. For what breaks later, Svelte's boundary is part of a template, so it goes in yours. Tell the dock from it:

```svelte
<!-- Safe.svelte -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';
  import Mixer from './Mixer.svelte';

  const panel = getPanel();
</script>

<svelte:boundary onerror={(error) => panel.fail(error)}>
  <Mixer />
</svelte:boundary>
```

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type, with nothing of your app's. It works in a dock painted by any framework. `context` gives it contexts.

```ts
// plugin.ts
import { panel } from '@tessellae/svelte';
import { dock } from './dock';
import Help from './Help.svelte';

dock.registerType({ id: 'guide', name: 'Guide', single: true, create: panel(Help, { context: new Map([['project', 'Atlas']]) }) });
```

## Good to know

- Taking the `<div>` away keeps the dock: back again, every panel is where it was, with its saved state. What only lived in the component is new
- Mounting the same dock in two places at once throws an error that says so
- To change an option that is read when mounting, wrap the `<div>` in `{#key}`
- With Trusted Types, Svelte asks for the policy `svelte-trusted-html`: add it to your `trusted-types` directive
