// SPDX-License-Identifier: GPL-3.0-or-later
import { serverDock } from '@tessellae/conformance/server';
import { defineDockElement } from '../src/index.ts';

serverDock();
// Nothing to define it in: it does nothing.
defineDockElement();
console.log('server ok');
