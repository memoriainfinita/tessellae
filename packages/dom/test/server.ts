// SPDX-License-Identifier: GPL-3.0-or-later
import { build, createDock } from '@tessellae/core';
import { indexedDbStorage } from '../src/index.ts';
import * as adapter from '../src/adapter.ts';

const dock = createDock({
  types: [{ id: 'main', name: 'Main' }],
  layouts: [{ id: 'desktop', main: build.tabs(['main']) }],
  storage: indexedDbStorage({ name: 'server' }),
});
await dock.ready;
if (!adapter.createMounter) throw new Error('no adapter');
console.log('server ok');
