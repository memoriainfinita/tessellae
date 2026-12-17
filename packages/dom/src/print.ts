// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Printing: visible panels one after another, without headers or separators
 * (`@media print` in the stylesheet). Before printing, the panels the app
 * chooses are marked; the app prints their content. Each window prints its
 * own panels (`diseno-presentaciones.md`, 6, 17). A panel with a dock inside
 * prints its own content and then the panels in it, each chosen on its own
 * (10, hueco 24).
 */
import type { Id } from '@tessellae/core';
import type { DockView, Surface } from './view.ts';

export function setupPrint(v: DockView, s: Surface = v.main): () => void {
  const inHere = (el: Element): boolean => el.ownerDocument === s.doc;
  const before = (): void => {
    const visible = v.dock.visiblePanels();
    const chosen: readonly Id[] = v.options.print ? v.options.print(visible) : visible;
    const set = new Set(chosen);
    for (const [id, rec] of v.hosts.recs) if (inHere(rec.panel)) rec.panel.toggleAttribute('data-tsl-print', set.has(id));
    s.container.toggleAttribute('data-tsl-printing', true);
  };
  const after = (): void => {
    for (const rec of v.hosts.recs.values()) if (inHere(rec.panel)) rec.panel.removeAttribute('data-tsl-print');
    s.container.removeAttribute('data-tsl-printing');
  };
  s.win.addEventListener('beforeprint', before);
  s.win.addEventListener('afterprint', after);
  return () => {
    s.win.removeEventListener('beforeprint', before);
    s.win.removeEventListener('afterprint', after);
  };
}
