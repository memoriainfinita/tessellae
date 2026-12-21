// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Svelte 5.29, the lowest version supported.
import { aliased, suite } from '../conformance/src/config.ts';
import { svelte } from './test/compiler.ts';

export default {
  ...suite({
    plugins: [aliased({ svelte: 'svelte-5-29' }), svelte('svelte-5-29/compiler')],
    leave: ['svelte', 'svelte-5-29'],
    define: { 'import.meta.env.LOWEST': 'true' },
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
