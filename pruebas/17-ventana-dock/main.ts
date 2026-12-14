// SPDX-License-Identifier: GPL-3.0-or-later
// 17: a dock with a text panel (font check) and the six frameworks of test 05,
// created for the first time inside a separate window (hueco 13).
import { build, createDock } from '../../packages/core/src/index.ts';
import { mountDock, type DomPanelType } from '../../packages/dom/src/index.ts';

const MARCOS = ['react', 'preact', 'vue', 'svelte', 'solid', 'angular'];

const r = {
  errores: [] as string[],
  creados: {} as Record<string, string>,
  violaciones: [] as string[],
  violacionesVentana: [] as string[],
};
(window as unknown as { r: typeof r }).r = r;
document.addEventListener('securitypolicyviolation', (e) => r.violaciones.push(`${e.violatedDirective} ${e.blockedURI}`));

// Every window the dock opens, with the CSP reports of its document.
const popups: Window[] = [];
const open0 = window.open.bind(window);
window.open = ((...a: Parameters<typeof window.open>) => {
  const w = open0(...a);
  if (w) {
    popups.push(w);
    w.document.addEventListener('securitypolicyviolation', (e) => r.violacionesVentana.push(`${e.violatedDirective} ${e.blockedURI}`));
  }
  return w;
}) as typeof window.open;

const texto: DomPanelType = {
  id: 'texto',
  name: 'Text',
  single: true,
  create: (ctx) => {
    const p = ctx.host.ownerDocument.createElement('p');
    p.className = 'prueba-fuente';
    p.textContent = 'Font test';
    ctx.host.append(p);
  },
};
const vacio: DomPanelType = { id: 'vacio', name: 'Empty', single: true, create: () => {} };
const marcos: DomPanelType[] = MARCOS.map((m) => ({
  id: m,
  name: m,
  single: true,
  create: async (ctx) => {
    try {
      const mod = await import(/* @vite-ignore */ `/pruebas/05-marcos/dist/${m}.js`);
      await mod.montar(ctx.host);
      r.creados[m] = ctx.host.ownerDocument === document ? 'principal' : 'ventana';
    } catch (err) {
      r.errores.push(`${m}: ${err}`);
    }
  },
}));

const dock = createDock({
  types: [texto, vacio, ...marcos],
  layouts: [
    {
      id: 'prueba',
      main: build.split('inline', [1, build.tabs(['texto'], { id: 'a' })], [1, build.tabs(['vacio', ...MARCOS], { id: 'b' })]),
    },
  ],
});
const view = mountDock(dock, document.getElementById('dock') as HTMLElement);
(window as unknown as { t: unknown }).t = { dock, view, popups };
