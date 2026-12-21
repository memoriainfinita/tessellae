// SPDX-License-Identifier: GPL-3.0-or-later
import { check, serverDock } from '@tessellae/conformance/server';
import type { Component } from 'svelte';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import * as tessellae from '../src/index.ts';

const { dock, left } = serverDock();
// Compiled here as a server build would, with what it uses handed to it.
const { js } = compile(
  `<script>
    let { dock, tessellae } = $props();
    const here = tessellae.createDockAttachment(() => ({ dock, panels: {} }));
    const n = tessellae.useDockState(dock, (_s, d) => d.visiblePanels().length);
    tessellae.useDockEvent(dock, 'announce', () => {});
  </script>
  <span {@attach tessellae.layoutButton(dock)}></span><p>{n.current} visible</p><div class="mine" {@attach here}></div>`,
  { generate: 'server', filename: 'App.svelte' },
);
const code = js.code.replaceAll(/from (['"])(svelte[^'"]*)\1/g, (_all, _q, name: string) => `from ${JSON.stringify(import.meta.resolve(name))}`);
const App = ((await import(`data:text/javascript,${encodeURIComponent(code)}`)) as { default: Component<any> }).default;
check(render(App, { props: { dock, tessellae } }).body, left());
