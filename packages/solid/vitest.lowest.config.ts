// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Solid 2.0.0, the lowest version supported.
import solid from '@solidjs/vite-plugin';
import { aliased, suite } from '../conformance/src/config.ts';

export default {
  ...suite({
    plugins: [aliased({ '@solidjs/web': 'solidjs-web-2-0', 'solid-js': 'solid-js-2-0' }), solid({ refresh: false })].flat(),
    optimize: ['solid-js', '@solidjs/web'],
    define: { 'import.meta.env.LOWEST': 'true' },
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
