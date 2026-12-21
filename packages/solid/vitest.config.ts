// SPDX-License-Identifier: GPL-3.0-or-later
import solid from '@solidjs/vite-plugin';
import { suite } from '../conformance/src/config.ts';

export default suite({ plugins: [solid({ refresh: false })].flat(), optimize: ['solid-js', '@solidjs/web'] });
