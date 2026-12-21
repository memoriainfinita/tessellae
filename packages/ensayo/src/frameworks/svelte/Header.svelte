<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import type { GroupProps } from '@tessellae/svelte';
  import { newNote } from '../dock.ts';

  let { group, dock }: GroupProps = $props();
</script>

{#if group === 'docs'}<button type="button" onclick={() => newNote(dock)}>Add note</button>{/if}
