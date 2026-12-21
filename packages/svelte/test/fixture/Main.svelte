<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script>
  import { getContext } from 'svelte';
  import { getPanel, useDockState } from '../../src/index.ts';
  const p = getPanel();
  const ctx = getContext('ctx') ?? (() => '');
  const seen = useDockState(p.dock, (_s, d) => d.visiblePanels());
  let local = $state(0);
  // Reactive state, as an app would hold it: what is saved is a plain copy.
  let held = $state({ n: 0 });
  p.setIcon('star');
  function add() {
    held.n = (p.state?.n ?? 0) + 1;
    p.setState(held);
  }
</script>

<div>
  <span data-test="ctx">{ctx()}</span>
  <span data-test="count">{p.state?.n ?? 0}</span>
  <button data-test="add" onclick={add}>Add</button>
  <span data-test="local">{local}</span>
  <button data-test="bump" onclick={() => local++}>Bump</button>
  <input data-test="field" aria-label="Field" />
  <span data-test="visible">{p.visible ? 'yes' : 'no'}</span>
  <span data-test="seen">{seen.current.join(' ')}</span>
  <button data-test="rename" onclick={() => p.setTitle('Renamed')}>Rename</button>
  <button data-test="mark" onclick={() => p.setDecorations({ modified: true })}>Mark</button>
</div>
