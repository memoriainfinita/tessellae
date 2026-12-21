// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with React 18, the lowest version supported.
import { aliased, suite } from '../conformance/src/config.ts';

export default {
  ...suite({
    plugins: [aliased({ react: 'react-18', 'react-dom': 'react-dom-18' })],
    define: { 'import.meta.env.LOWEST': 'true' },
    optimize: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
