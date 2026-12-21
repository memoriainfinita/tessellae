// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Solid 1.9.0, the lowest version supported.
import solid from 'vite-plugin-solid';
import { aliased, suite } from '../conformance/src/config.ts';

export default {
  ...suite({
    plugins: [aliased({ 'solid-js': 'solid-js-1-9' }), solid({ hot: false })],
    optimize: ['solid-js', 'solid-js/web', 'solid-js/store'],
    define: { 'import.meta.env.LOWEST': 'true' },
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
