// SPDX-License-Identifier: GPL-3.0-or-later
import { check, serverDock } from '@tessellae/conformance/server';
import { Fragment, h, type VNode } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { LayoutButton, TessellaeDock, useDockEvent, useDockState } from '../src/index.ts';

const { dock, left } = serverDock();
const Main = (): VNode => h('p', null, 'Panel of the app');
function App(): VNode {
  const n = useDockState(dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(dock, 'announce', () => {});
  return h(Fragment, null, h(LayoutButton, { dock }), h('p', null, `${n} visible`), h(TessellaeDock, { dock, panels: { main: Main }, className: 'mine' }));
}
check(renderToString(h(App, null)), left());
