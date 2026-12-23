// SPDX-License-Identifier: GPL-3.0-or-later
// 24: what NVDA hears from the dock as built, one case per page:
//   rejilla     a mosaic grid: a separator and its value as the arrows change it
//   anidado     a dock inside a panel: F6 into it and out of it
//   ventana     a panel to a separate window, from «Move…»
//   adaptador   a panel made with Preact: its tab and its button
//   juntos      the app and the dock speaking at the same moment
//   ajustes     the Layout button, for probe 25 (the settings windows)
import { build, cmd, createDock, type FactoryLayout } from '../../packages/core/src/index.ts';
import { mountDock, type DomPanelType } from '../../packages/dom/src/index.ts';
import { panel as preactPanel } from '../../packages/preact/src/index.ts';
import { h } from '../../packages/preact/node_modules/preact/dist/preact.mjs';

const caso = new URLSearchParams(location.search).get('caso') ?? 'rejilla';

const tipo = (id: string, name: string, extra: Partial<DomPanelType> = {}): DomPanelType => ({
  id,
  name,
  single: true,
  create: (ctx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${name} button`;
    ctx.host.append(b);
  },
  ...extra,
});

const NOMBRES = ['Meters', 'Scope', 'Mixer', 'Notes', 'Cues', 'Log'];
let types: DomPanelType[] = NOMBRES.map((n) => tipo(n.toLowerCase(), n));
let layout: FactoryLayout;

if (caso === 'rejilla') {
  layout = { id: 'p', main: build.mosaic({ columns: 3 }, ...NOMBRES.map((n) => build.tabs([n.toLowerCase()], { id: `g-${n.toLowerCase()}` }))) };
} else if (caso === 'anidado') {
  types = [...types, tipo('timeline', 'Timeline', { hostsDock: true, create: undefined })];
  layout = {
    id: 'p',
    main: build.split('inline', [1, build.tabs(['meters'], { id: 'side' })], [3, build.tabs(['timeline'], { id: 'main' })]),
    nested: [{ host: 'timeline', node: build.split('inline', [1, build.tabs(['scope'], { id: 'in-a' })], [1, build.tabs(['mixer'], { id: 'in-b' })]) }],
  };
} else if (caso === 'adaptador') {
  function Counter() {
    return h('button', { type: 'button', onClick: () => {} }, 'Add one');
  }
  types = [...types, { id: 'counter', name: 'Counter', single: true, create: preactPanel(Counter) }];
  layout = { id: 'p', main: build.split('inline', [1, build.tabs(['meters'], { id: 'side' })], [2, build.tabs(['counter'], { id: 'main' })]) };
} else {
  layout = { id: 'p', main: build.split('inline', [1, build.tabs(['meters', 'notes'], { id: 'side' })], [2, build.tabs(['scope'], { id: 'main' })]) };
}

// What the dock said, through the option the app has: what NVDA should hear.
const dicho: string[] = [];
const dock = createDock({ types, layouts: [{ ...layout, name: 'Write' }] });
const mounted = mountDock(dock, document.getElementById('dock') as HTMLElement, { onAnnounce: (t) => dicho.push(t) });

// Probe 25: the settings windows, from the Layout button before the dock.
if (caso === 'ajustes') document.body.prepend(mounted.layoutButton());

if (caso === 'juntos') {
  const app = document.getElementById('app') as HTMLButtonElement;
  app.hidden = false;
  app.addEventListener('click', () => {
    dock.dispatch(cmd.panel.hide({ instance: 'notes' }));
    mounted.announce('Draft saved');
  });
}

// What the page saw since the last call, and what the dock said.
const teclas: string[] = [];
addEventListener('keydown', (e) => teclas.push(e.key), true);
(window as unknown as { prueba: unknown }).prueba = {
  estado: () => {
    const a = document.activeElement as HTMLElement | null;
    return {
      foco: a?.dataset.tsl || a?.getAttribute('role') || a?.tagName.toLowerCase() || '',
      texto: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(),
      valor: a?.getAttribute('aria-valuetext') ?? null,
      teclas: teclas.splice(0),
    };
  },
  dicho: () => dicho.splice(0),
};
