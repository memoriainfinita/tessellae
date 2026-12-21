<!-- Failures after mounting are the app's to catch, with its own boundary (`docs/diseno-adaptadores.md`, E). -->
<script>
  import { control } from '@tessellae/conformance';
  import { getPanel } from '../../src/index.ts';
  import Fine from './Fine.svelte';
  const p = getPanel();
  if (control.failMade) throw new Error('made badly');
</script>

<svelte:boundary onerror={(e) => p.fail(e)}>
  <Fine />
</svelte:boundary>
