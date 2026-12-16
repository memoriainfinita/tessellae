// SPDX-License-Identifier: GPL-3.0-or-later
// 21: a real dock with two groups side by side, to hear its separator as built.
import { build, createDock } from '../../packages/core/src/index.ts';
import { mountDock, type DomPanelType } from '../../packages/dom/src/index.ts';
import { prepararEstado } from './estado.js';

const tipo = (id: string, name: string): DomPanelType => ({
  id,
  name,
  single: true,
  create: (ctx) => {
    ctx.host.textContent = `${name} content`;
  },
});

const dock = createDock({
  types: [tipo('meters', 'Meters'), tipo('scope', 'Scope')],
  layouts: [
    {
      id: 'prueba',
      main: build.split('inline', [2, build.tabs(['meters'], { id: 'a' })], [3, build.tabs(['scope'], { id: 'b' })]),
    },
  ],
});
mountDock(dock, document.getElementById('dock') as HTMLElement);
prepararEstado();
