// SPDX-License-Identifier: GPL-3.0-or-later
import { settleGrids } from './board.ts';
import { hiddenGroup, normalMosaic } from './mosaic.ts';
import type { MosaicNode } from './types.ts';

/**
 * A layout with its boards settled and its mosaics corrected: on load and from
 * factory layouts, before the checks (`diseno-presentaciones.md`, 8, hueco 23,
 * and 9, hueco 44). Same layout if nothing changes.
 */
export function settleLayout<L extends { readonly nodes: Readonly<Record<string, unknown>> }>(layout: L): L {
  const l = settleGrids(layout);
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
