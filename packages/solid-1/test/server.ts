// SPDX-License-Identifier: GPL-3.0-or-later
import { check, serverDock } from '@tessellae/conformance/server';
import { createComponent, type JSX } from 'solid-js';
import { renderToString } from 'solid-js/web';
import { LayoutButton, TessellaeDock, useDockEvent, useDockState } from '../src/index.ts';

const { dock, left } = serverDock();
const Main = (): JSX.Element => 'Panel of the app';
function App(): JSX.Element {
  const n = useDockState(dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(dock, 'announce', () => {});
  return [createComponent(LayoutButton, { dock }), `${n()} visible`, createComponent(TessellaeDock, { dock, panels: { main: Main }, class: 'mine' })];
}
check(renderToString(() => createComponent(App, {})), left());
