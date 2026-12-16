// SPDX-License-Identifier: GPL-3.0-or-later
// What is folded away: it leaves a strip in its place and its panels are not on screen.
import type { Id, Layout, SplitNode } from '../model/types.ts';

/** A child of a split collapsed by command: no size, and the one it had remembered. */
export function foldedIn(s: SplitNode, index: number): boolean {
  return s.saved?.[index] != null && (s.sizes[index] ?? 0) <= 0;
}

/** True when a node is folded in its parent. */
export function foldedChild(layout: Layout, id: Id): boolean {
  const p = layout.nodes[layout.nodes[id]?.parent ?? ''];
  return p?.kind === 'split' && foldedIn(p, p.children.indexOf(id));
}

/** The nearest folded node from `id` up, itself included: what hides it. Undefined when nothing does. */
export function foldedAt(layout: Layout, id: Id): Id | undefined {
  let n = layout.nodes[id];
  let guard = 0;
  while (n && n.parent !== null && guard++ < 1000) {
    if (foldedChild(layout, n.id)) return n.id;
    n = layout.nodes[n.parent];
  }
  return undefined;
}
