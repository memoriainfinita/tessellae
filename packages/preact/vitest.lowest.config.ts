// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Preact 10, the lowest version supported.
import { aliased, suite } from '../conformance/src/config.ts';

export default {
  ...suite({
    plugins: [aliased({ preact: 'preact-10' })],
    define: { 'import.meta.env.LOWEST': 'true' },
    optimize: ['preact', 'preact/compat', 'preact/compat/client', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'],
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
