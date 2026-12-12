// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Printing: visible panels one after another, without headers or separators
 * (`@media print` in the stylesheet). Before printing, the panels the app
 * chooses are marked; the app prints their content.
 */
import type { Id } from '@tessellae/core';
import type { DockView } from './view.ts';

export function setupPrint(v: DockView): () => void {
  const before = (): void => {
    const visible = v.dock.visiblePanels();
    const chosen: readonly Id[] = v.options.print ? v.options.print(visible) : visible;
    const set = new Set(chosen);
    for (const [id, rec] of v.hosts.recs) rec.panel.toggleAttribute('data-tsl-print', set.has(id));
    v.container.toggleAttribute('data-tsl-printing', true);
  };
  const after = (): void => {
    for (const rec of v.hosts.recs.values()) rec.panel.removeAttribute('data-tsl-print');
    v.container.removeAttribute('data-tsl-printing');
  };
  v.win.addEventListener('beforeprint', before);
  v.win.addEventListener('afterprint', after);
  return () => {
    v.win.removeEventListener('beforeprint', before);
    v.win.removeEventListener('afterprint', after);
  };
}
