<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { studio } from './studio.ts';

  let s = $state(studio.get());
  $effect(() => studio.subscribe(() => (s = studio.get())));
</script>

<div class="box">
  {#each s.tracks as t (t.id)}
    <label class="fader" class:muted-track={t.muted}>
      <span><span class="name">{t.name}</span>{#if t.muted}<span class="sr">, muted</span>{/if}</span>
      <input type="range" min="0" max="100" value={t.level} oninput={(e) => studio.level(t.id, e.currentTarget.valueAsNumber)} />
      <output class="mono">{t.level}%</output>
    </label>
  {/each}
  <p class="muted made">Made with Svelte</p>
</div>
