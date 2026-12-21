// SPDX-License-Identifier: GPL-3.0-or-later
import { suite } from '../conformance/src/config.ts';
import { svelte } from './test/compiler.ts';

export default suite({ plugins: [svelte('svelte/compiler')], leave: ['svelte'] });
