<script>
  import { getContext } from 'svelte';
  const ctx = getContext('ctx');
</script>

<p data-test="nothing">{ctx()}</p>
