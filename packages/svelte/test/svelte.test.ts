// SPDX-License-Identifier: GPL-3.0-or-later
import { battery, type App } from '@tessellae/conformance';
import { flushSync, mount, unmount } from 'svelte';
import pkg from 'svelte/package.json' with { type: 'json' };
import { expect, it } from 'vitest';
import { panel } from '../src/index.ts';
import Root from './fixture/App.svelte';
import Doc from './fixture/Doc.svelte';
import Plug from './fixture/Plug.svelte';
import { live } from './fixture/props.svelte.js';

battery({
  name: 'Svelte',
  plug: panel(Plug),
  mount(node, first): App {
    const at = live({ ...first });
    const app = mount(Root, { target: node, props: { at } });
    flushSync();
    return {
      set(next) {
        Object.assign(at, next);
        flushSync();
      },
      unmount: () => void unmount(app),
    };
  },
});

it('runs with the version it says', () => {
  const lowest = (import.meta as { env?: { LOWEST?: unknown } }).env?.LOWEST;
  expect(pkg.version.startsWith(lowest ? '5.29.' : '5.61.')).toBe(true);
});

it('getPanel outside a panel says so', () => {
  expect(() => mount(Doc, { target: document.createElement('div') })).toThrow('getPanel() works only inside a panel');
});
