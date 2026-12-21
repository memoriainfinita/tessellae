<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import type { Dock } from '@tessellae/core';
  import { createDockAttachment, layoutButton, useDockState } from '@tessellae/svelte';
  import { setContext } from 'svelte';
  import { newNote, onScreen } from '../dock.ts';
  import About from './About.svelte';
  import Counter from './Counter.svelte';
  import Header from './Header.svelte';
  import Note from './Note.svelte';

  let { dock }: { dock: Dock } = $props();
  let project = $state('Atlas');
  let shown = $state(true);
  setContext('project', () => project);
  const n = useDockState(() => dock, (_state, d) => onScreen(d));
  const here = createDockAttachment(() => ({
    dock,
    panels: { counter: Counter, about: About, note: Note },
    headerActions: Header,
  }));
</script>

<div class="bar">
  <span {@attach layoutButton(dock)}></span>
  <button type="button" onclick={() => newNote(dock)}>New note</button>
  <label>Project <input bind:value={project} /></label>
  <label><input type="checkbox" bind:checked={shown} /> Show the dock</label>
  <span>On screen: <output>{n.current}</output></span>
</div>
<main>
  {#if shown}<div class="dock" {@attach here}></div>{/if}
</main>
