<script>
  import { createDockAttachment } from '../../src/index.ts';
  import Boom from './Boom.svelte';
  import Doc from './Doc.svelte';
  import Fails from './Fails.svelte';
  import Header from './Header.svelte';
  import Main from './Main.svelte';
  import Nothing from './Nothing.svelte';
  import Other from './Other.svelte';
  import Star from './Star.svelte';
  let { at } = $props();
  const slots = { none: {}, fine: { headerActions: Header, empty: Nothing }, fail: { headerActions: Boom, empty: Boom } };
  const here = createDockAttachment(() => ({
    dock: at.dock,
    // New each time, as a map written inside the function.
    panels: at.rev >= 0 ? { main: (...a) => Main(...a), other: Other, doc: Doc, fails: Fails } : {},
    icons: { star: Star },
    lang: at.lang,
    messages: at.messages,
    onError: at.onError,
    onMount: at.onMount,
    ...slots[at.slots],
  }));
</script>

<div class={at.className} {@attach here}></div>
