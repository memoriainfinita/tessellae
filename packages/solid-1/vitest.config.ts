// SPDX-License-Identifier: GPL-3.0-or-later
import solid from 'vite-plugin-solid';
import { suite } from '../conformance/src/config.ts';

export default suite({ plugins: [solid({ hot: false })], optimize: ['solid-js', 'solid-js/web', 'solid-js/store'] });
