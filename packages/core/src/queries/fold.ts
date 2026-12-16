// SPDX-License-Identifier: GPL-3.0-or-later
// What is collapsed in a split: it leaves a strip in its place. In any container, `queries/mosaic.ts`.
import type { Id, Layout, SplitNode } from '../model/types.ts';

/** A child of a split collapsed by command: no size, and the one it had remembered. */
export function foldedIn(s: SplitNode, index: number): boolean {
  return s.saved?.[index] != null && (s.sizes[index] ?? 0) <= 0;
}

/** True when a node is collapsed in the split it is in. */
export function foldedChild(layout: Layout, id: Id): boolean {
  const p = layout.nodes[layout.nodes[id]?.parent ?? ''];
  return p?.kind === 'split' && foldedIn(p, p.children.indexOf(id));
}
