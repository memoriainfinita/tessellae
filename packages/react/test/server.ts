// SPDX-License-Identifier: GPL-3.0-or-later
import { check, serverDock } from '@tessellae/conformance/server';
import { createElement as h, StrictMode, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { LayoutButton, TessellaeDock, useDockEvent, useDockState } from '../src/index.ts';

const { dock, left } = serverDock();
const Main = (): ReactNode => 'Panel of the app';
function App(): ReactNode {
  const n = useDockState(dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(dock, 'announce', () => {});
  return h(StrictMode, null, h(LayoutButton, { dock }), h('p', null, `${n} visible`), h(TessellaeDock, { dock, panels: { main: Main }, className: 'mine' }));
}
check(renderToString(h(App)), left());
