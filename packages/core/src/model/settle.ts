// SPDX-License-Identifier: GPL-3.0-or-later
import { settleGrids } from './board.ts';
import { hiddenGroup, normalMosaic } from './mosaic.ts';
import { Draft } from './nodes.ts';
import type { Layout, MosaicNode } from './types.ts';

/**
 * Without the nested docks that have no host in the layout, nor a second one
 * for the same host: their panels are left unplaced (`diseno-presentaciones.md`, 10, hueco 16).
 */
function settleDocks<L extends { readonly nodes: Readonly<Record<string, unknown>> }>(layout: L): L {
  const l = layout as unknown as Layout;
  if (!Array.isArray(l.roots)) return layout;
  const nested = l.roots.flatMap((r) => {
    const n = l.nodes[r];
    return n?.kind === 'root' && n.place?.type === 'nested' ? [{ id: r, host: n.place.host }] : [];
  });
  if (!nested.length) return layout;
  const d = new Draft(l);
  for (let changed = true; changed; ) {
    changed = false;
    const seen = new Set<string>();
    for (const { id, host } of nested) {
      if (!d.has(id)) continue;
      const here = d.all().some((n) => n.kind === 'panel' && n.instance === host);
      if (here && !seen.has(host)) {
        seen.add(host);
        continue;
      }
      d.dropSubtree(id);
      changed = true;
    }
  }
  return d.finish() as unknown as L;
}

/**
 * A layout with its boards settled, its mosaics corrected and one dock per
 * host: on load and from factory layouts, before the checks
 * (`diseno-presentaciones.md`, 8, hueco 23, 9, hueco 44, and 10, hueco 16).
 * Same layout if nothing changes.
 */
export function settleLayout<L extends { readonly nodes: Readonly<Record<string, unknown>> }>(layout: L): L {
  const l = settleGrids(settleDocks(layout));
  let nodes: Record<string, unknown> | undefined;
  for (const [id, n] of Object.entries(l.nodes)) {
    const m = n as Partial<MosaicNode> | null;
    if (m?.kind !== 'mosaic' || !Array.isArray(m.children)) continue;
    const fixed = normalMosaic(m as MosaicNode, (g) => hiddenGroup(g, (k) => l.nodes[k]));
    if (fixed === m) continue;
    nodes ??= { ...l.nodes };
    nodes[id] = fixed;
  }
  return nodes ? { ...l, nodes } : l;
}
