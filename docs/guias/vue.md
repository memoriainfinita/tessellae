# Vue

For Vue 3.4 or later. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/vue` as [Getting started](start.md#install) shows.

## The dock

```vue
<!-- App.vue -->
<script setup lang="ts">
import '@tessellae/dom/styles.css';
import { LayoutButton, TessellaeDock } from '@tessellae/vue';
import { dock } from './dock';
import Help from './Help.vue';
import Mixer from './Mixer.vue';
import Note from './Note.vue';

const panels = { mixer: Mixer, help: Help, note: Note };
</script>

<template>
  <LayoutButton :dock="dock" />
  <TessellaeDock :dock="dock" :panels="panels" class="dock" lang="en" />
</template>
```

`class`, `style`, `id`, `dir`, `data-*` and `aria-*` go to the element of the dock, a `<div>`. `LayoutButton` can be anywhere in the app.

The dock may go in a `ref` or a `reactive`: Vue does not wrap it.

## A panel

Panels are components of your app's tree: they see what it provides. Call `usePanel()` in `setup`, at any depth inside a panel.

```vue
<!-- Mixer.vue -->
<script setup lang="ts">
import { usePanel } from '@tessellae/vue';
import { computed } from 'vue';

const { state, setState } = usePanel<{ gain: number }>();
const gain = computed({
  get: () => state.value?.gain ?? 0,
  set: (value: number) => setState({ gain: value }),
});
</script>

<template>
  <label>Gain <input v-model.number="gain" type="range" /></label>
</template>
```

```vue
<!-- Note.vue -->
<script setup lang="ts">
import { usePanel } from '@tessellae/vue';
import { computed, ref, watch } from 'vue';

const panel = usePanel<{ text: string }>();
const saved = computed(() => panel.state.value?.text ?? '');
const text = ref(saved.value);

watch([text, saved], () => panel.setDecorations({ modified: text.value !== saved.value }));
// Asked before the document closes; `false` keeps it open.
panel.onClose(() => text.value === saved.value || confirm('Close without saving?'));
</script>

<template>
  <textarea v-model="text" aria-label="Text"></textarea>
  <button type="button" @click="panel.setState({ text })">Save</button>
</template>
```

```vue
<!-- Help.vue -->
<template>
  <p>Press F6 to go from one group to the next.</p>
</template>
```

- `state`, a ref: what is saved with the panel. It also changes when something else changes it, such as an import. `setState` saves a plain copy, so it takes reactive objects
- `visible`, a ref: whether it is shown now. Hidden panels stay mounted; use it to stop what need not run
- `setTitle`, `setIcon`, `setDecorations`: what its tab says
- `fail(error)`: puts the failure panel in its place, with «Try again»
- `signal`: aborted when the panel goes
- `onClose`, `onBeforeMove`, `onAfterMove`: what the dock asks or tells, until the component goes

## Read the dock

```vue
<!-- Status.vue -->
<script setup lang="ts">
import { useDockEvent, useDockState } from '@tessellae/vue';
import { dock } from './dock';

const open = useDockState(dock, (_state, d) => d.visiblePanels().length);
const canUndo = useDockState(dock, (_state, d) => d.history.canUndo());
useDockEvent(dock, 'saveFailed', () => alert('The layout could not be saved.'));
</script>

<template>
  <p>
    {{ open }} on screen
    <button type="button" :disabled="!canUndo" @click="dock.commands.history.undo()">Undo</button>
  </p>
</template>
```

The ref changes only when what the selector returns does. It is compared one level deep; give a third argument to compare in another way.

## Headers, empty state and events

They are slots, and `mount` and `error` are events:

```vue
<!-- Slots.vue -->
<script setup lang="ts">
import type { MountedDock } from '@tessellae/dom';
import { TessellaeDock } from '@tessellae/vue';
import { dock } from './dock';
import Mixer from './Mixer.vue';
import Note from './Note.vue';

const panels = { mixer: Mixer, note: Note };
const ready = (mounted: MountedDock) => void mounted.requestPersistence();
const report = (error: unknown) => console.error(error);
</script>

<template>
  <TessellaeDock :dock="dock" :panels="panels" class="dock" @mount="ready" @error="report">
    <template #header-actions="{ group, dock: d }">
      <button v-if="group === 'docs'" type="button" @click="d.commands.panel.open({ panelType: 'note' })">New note</button>
    </template>
    <template #empty="{ group }">
      <p>{{ group === 'docs' ? 'No notes yet' : 'Nothing here' }}</p>
    </template>
  </TessellaeDock>
</template>
```

`entry-actions` is the same for the header of each panel of a stack. `icons` and `dockIcons` take components: they are painted once and copied, as decoration, without events.

## Errors and waiting

A panel that breaks in `setup`, while painting or in a lifecycle hook shows the failure panel; the rest of the dock goes on. The error goes to `@error`. Errors in event handlers and watchers go Vue's usual way.

For a component that loads later, use `defineAsyncComponent`, which brings its own loading notice.

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type, painted in a Vue app of its own. It works in a dock painted by any framework. It does not see what your app provides; the second argument prepares that app.

```ts
// plugin.ts
import { panel } from '@tessellae/vue';
import { dock } from './dock';
import Help from './Help.vue';

dock.registerType({ id: 'guide', name: 'Guide', single: true, create: panel(Help, (app) => app.provide('project', 'Atlas')) });
```

## Good to know

- Unmounting `TessellaeDock` keeps the dock: mounted again, every panel is where it was, with its saved state. What only lived in the component is new
- Inside `<KeepAlive>`, leaving counts as unmounting
- Mounting the same dock in two places at once throws an error that says so
- To change an option that is read when mounting, give `TessellaeDock` another `key`
- With Trusted Types, Vue asks for the policy `vue`: add it to your `trusted-types` directive
