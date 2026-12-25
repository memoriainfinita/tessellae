// SPDX-License-Identifier: GPL-3.0-or-later
import { checkLayout } from '../checks.ts';
import { outerRoot } from '../queries/levels.ts';
import { childrenOf, panelNode } from './nodes.ts';
import type { ClosedWindow, Id, Layout, LayoutNode } from './types.ts';

/** A root and every node under it. */
export function subtree(layout: Layout, root: Id): Record<Id, LayoutNode> {
  const out: Record<Id, LayoutNode> = {};
  const visit = (id: Id): void => {
    const n = layout.nodes[id];
    if (!n || id in out) return;
    out[id] = n;
    for (const c of childrenOf(n)) visit(c);
  };
  visit(root);
  return out;
}

/** The panels of a closed window, in reading order. */
export function closedInstances(rec: ClosedWindow): Id[] {
  const out: Id[] = [];
  const visit = (id: Id): void => {
    const n = rec.nodes[id];
    if (!n) return;
    if (n.kind === 'panel') out.push(n.instance);
    else for (const c of childrenOf(n)) visit(c);
  };
  visit(rec.root);
  return out;
}

/** The shape a stored record must have; anything else is dropped at load. */
export function isClosedWindow(x: unknown): x is ClosedWindow {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  if (typeof r.root !== 'string' || typeof r.into !== 'string' || typeof r.nodes !== 'object' || r.nodes === null) return false;
  const nodes = r.nodes as Record<string, unknown>;
  for (const [id, n] of Object.entries(nodes)) {
    if (typeof n !== 'object' || n === null || (n as { id?: unknown }).id !== id) return false;
    const kids = (n as { children?: unknown }).children;
    if (kids !== undefined && (!Array.isArray(kids) || kids.some((k) => typeof k !== 'string' || !(k in nodes)))) return false;
  }
  const root = nodes[r.root] as LayoutNode | undefined;
  if (root?.kind !== 'root' || root.place.type !== 'floating') return false;
  // The same checks as a layout's, but for the main root it does not have.
  const problems = checkLayout({ id: '', nodes: nodes as Layout['nodes'], roots: [r.root], active: {} });
  return problems.every((p) => p === 'no main root');
}

/**
 * Whether «Reopen» still applies: its root is not in the layout, and every one
 * of its panels is still in the root it went back to. Moved elsewhere or
 * closed, the user chose another place for it.
 */
export function closedHolds(layout: Layout, rec: ClosedWindow): boolean {
  if (layout.nodes[rec.root]) return false;
  const insts = closedInstances(rec);
  if (insts.length === 0) return false;
  return insts.every((i) => {
    const p = panelNode(layout, i);
    return !!p && outerRoot(layout, p.id)?.id === rec.into;
  });
}

/** The layout without the records that no longer hold. */
export function dropStaleClosed(layout: Layout): Layout {
  const closed = layout.closed;
  if (!closed) return layout;
  const kept = closed.filter((r) => closedHolds(layout, r));
  if (kept.length === closed.length) return layout;
  const { closed: _c, ...rest } = layout;
  return kept.length ? { ...rest, closed: kept } : rest;
}
