<script>
  import { getPanel } from '../../src/index.ts';
  const p = getPanel();
</script>

<div>
  <span data-test="plugged">{p.state?.n ?? 0}</span>
  <button data-test="plug-add" onclick={() => p.setState({ n: (p.state?.n ?? 0) + 1 })}>Add</button>
</div>
