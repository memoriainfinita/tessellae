// SPDX-License-Identifier: GPL-3.0-or-later
import { check, serverDock } from '@tessellae/conformance/server';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { LayoutButton, TessellaeDock, useDockEvent, useDockState } from '../src/index.ts';

const { dock, left } = serverDock();
const Main = defineComponent({ setup: () => () => 'Panel of the app' });
const App = defineComponent({
  setup() {
    const n = useDockState(dock, (_s, d) => d.visiblePanels().length);
    useDockEvent(dock, 'announce', () => {});
    return () => [h(LayoutButton, { dock }), h('p', `${n.value} visible`), h(TessellaeDock, { dock, panels: { main: Main }, class: 'mine' })];
  },
});
check(await renderToString(createSSRApp(App)), left());
