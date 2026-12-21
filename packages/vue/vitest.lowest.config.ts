// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Vue 3.4, the lowest version supported.
import { aliased, suite } from '../conformance/src/config.ts';

const FLAGS = { __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' };

export default {
  ...suite({ plugins: [aliased({ vue: 'vue-3-4' })], optimize: ['vue'], define: { ...FLAGS, 'import.meta.env.LOWEST': 'true' } }),
  cacheDir: 'node_modules/.vite-lowest',
};
