// SPDX-License-Identifier: GPL-3.0-or-later
import { suite } from '../conformance/src/config.ts';

const FLAGS = { __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' };

export default suite({ optimize: ['vue'], define: FLAGS });
