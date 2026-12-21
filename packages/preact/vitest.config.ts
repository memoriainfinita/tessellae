// SPDX-License-Identifier: GPL-3.0-or-later
import { suite } from '../conformance/src/config.ts';

export default suite({ optimize: ['preact', 'preact/compat', 'preact/compat/client', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'] });
