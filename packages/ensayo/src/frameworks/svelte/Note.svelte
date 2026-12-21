<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { getPanel } from '@tessellae/svelte';
  import type { NoteState } from '../dock.ts';

  const panel = getPanel<NoteState>();
  const saved = $derived(panel.state?.text ?? '');
  let text = $state(panel.state?.text ?? '');
  $effect(() => panel.setDecorations({ modified: text !== saved }));
  panel.onClose(() => text === saved || confirm('Close without saving?'));
</script>

<div class="panel">
  <textarea bind:value={text} aria-label="Note text"></textarea>
  <button type="button" onclick={() => panel.setState({ text })}>Save</button>
</div>
