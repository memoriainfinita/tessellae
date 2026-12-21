<script>
  import { control } from '@tessellae/conformance';
  import { getContext } from 'svelte';
  let { group } = $props();
  const ctx = getContext('ctx');
</script>

<button data-test="header" onclick={() => control.pressed++}>{group} {ctx()}</button>
