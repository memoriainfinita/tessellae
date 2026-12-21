<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';

  const panel = getPanel();
</script>

<div class="panel">
  <p>A panel made with Svelte.</p>
  <button type="button" onclick={() => panel.fail(new Error('Broken on purpose.'))}>Break it</button>
</div>
