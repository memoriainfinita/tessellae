<script>
  import { control } from '@tessellae/conformance';
  import { setContext } from 'svelte';
  import { layoutButton, useDockEvent, useDockState } from '../../src/index.ts';
  import Dock from './Dock.svelte';
  let { at } = $props();
  setContext('ctx', () => at.ctx);
  const outside = useDockState(() => at.dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(() => at.dock, 'announce', () => control.heard.push('announce'));
</script>

<header>
  <span {@attach layoutButton(at.dock)}></span>
  <span data-test="outside">{outside.current}</span>
</header>
{#if at.show}<Dock {at} />{/if}
