<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';
  import { getContext } from 'svelte';

  const panel = getPanel<number>();
  const project = getContext<(() => string) | undefined>('project') ?? (() => '(none)');
</script>

<div class="panel">
  <p>Svelte. Project: {project()}</p>
  <p>Count: <output>{panel.state ?? 0}</output></p>
  <button type="button" onclick={() => panel.setState((panel.state ?? 0) + 1)}>Add one</button>
  <label>Not saved <input /></label>
</div>
