<script>
  import { control } from '@tessellae/conformance';
  import { getPanel } from '../../src/index.ts';
  getPanel().onClose(() => control.mayClose);
</script>

<p data-test="doc">A document</p>
