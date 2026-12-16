// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { childrenOf, levelOf, panelNode, rootOf, rootsOf } from '../model/nodes.ts';
import type { Axis, DockState, GridNode, Id, Layout, LayoutNode, RootNode, Side, TabsNode } from '../model/types.ts';
import { activeLayout } from './targets.ts';
import { readingIndices } from '../model/board.ts';
import { entryTile, nextTile } from '../model/mosaic.ts';
import { foldedTile, isFolded, mosaicNow } from './mosaic.ts';

/** True if an instance's type is registered and its state migrated. */
export function isKnown(state: DockState, env: Env, instance: Id): boolean {
  const i = state.doc.instances[instance];
  return !!i && !i.migrationFailed && env.types.has(i.type);
}

/** True if a node has at least one panel that is not hidden and is known. */
function hasShown(state: DockState, env: Env, layout: Layout, id: Id): boolean {
  const n = layout.nodes[id];
  if (!n) return false;
  if (n.kind === 'panel') return !n.hidden && isKnown(state, env, n.instance);
  // The documents zone counts even when empty: its empty state offers to open panels.
  if (n.kind === 'tabs' && n.role === 'documents') return true;
  return childrenOf(n).some((c) => hasShown(state, env, layout, c));
}

/** True if a root is on screen: nested roots follow their host panel. */
function rootShown(state: DockState, env: Env, layout: Layout, root: RootNode, visible: ReadonlySet<Id>): boolean {
  if (root.place.type !== 'nested') return true;
  return visible.has(root.place.host);
}

/**
 * The group that covers the others of its root: the maximized one, or in focus
 * mode the active group (`spec-dom.md`, 4: focus mode works like maximizing it).
 */
export function coveringGroup(state: DockState): Id | undefined {
  const layout = activeLayout(state);
  if (layout.maximized && layout.nodes[layout.maximized]) return layout.maximized;
  const g = state.view.activeGroup;
  if (layout.focusMode && g && layout.nodes[g]?.kind === 'tabs') return g;
  return undefined;
}

/**
 * True when node `id` is hidden behind the covering group: the others of its
 * root; from a floating window, every other root too (`diseno-presentaciones.md`, 5, 9),
 * except separate windows, which are other windows of the system
 * (`diseno-presentaciones.md`, 6, hueco 2).
 */
export function coveredBy(layout: Layout, cover: Id | undefined, id: Id): boolean {
  if (cover === undefined || id === cover) return false;
  const coverRoot = rootOf(layout, cover);
  const root = rootOf(layout, id);
  if (root === coverRoot) return true;
  const cr = coverRoot ? layout.nodes[coverRoot] : undefined;
  const r = root ? layout.nodes[root] : undefined;
  return cr?.kind === 'root' && cr.place.type === 'floating' && r?.kind === 'root' && r.place.type !== 'nested' && r.place.type !== 'window';
}

/**
 * Instances on screen now: placed, not hidden, known, the active tab of their
 * group (or an expanded stack entry, or a grid widget), in a shown root, not
 * behind a maximized group or one in focus mode, not in a closed sheet, an
 * unpeeked edge or a collapsed part of a split.
 */
export function visiblePanels(state: DockState, env: Env): Id[] {
  const layout = activeLayout(state);
  const out = new Set<Id>();
  const cover = coveringGroup(state);

  const visit = (id: Id, root: RootNode): void => {
    const n = layout.nodes[id];
    if (!n) return;
    // A group maximized in a floating window covers the other roots whole.
    if (n.kind === 'root' && cover !== undefined && rootOf(layout, cover) !== n.id && coveredBy(layout, cover, n.id)) return;
    switch (n.kind) {
      case 'tabs': {
        if (coveredBy(layout, cover, n.id)) return;
        if (root.place.type === 'edge' && n.autoHide && state.view.peek !== n.id) return;
        const act = layout.active[n.id];
        if (act === undefined || !isKnown(state, env, act)) return;
        const p = panelNode(layout, act);
        if (p && !p.hidden) out.add(act);
        return;
      }
      case 'stack':
        n.children.forEach((c, i) => {
          const p = layout.nodes[c];
          if (p?.kind === 'panel' && n.expanded[i] && !p.hidden && isKnown(state, env, p.instance)) out.add(p.instance);
        });
        return;
      case 'sheet':
        if (n.height === 'closed') return;
        break;
      default:
        break;
    }
    for (const c of childrenOf(n)) if (!isFolded(state, env, c)) visit(c, root);
  };

  const roots = rootsOf(layout);
  // Outer roots first, then nested roots once their host is known to be visible.
  for (const r of roots) if (r.place.type !== 'nested') visit(r.id, r);
  let added = true;
  const done = new Set<Id>();
  while (added) {
    added = false;
    for (const r of roots) {
      if (r.place.type !== 'nested' || done.has(r.id)) continue;
      if (rootShown(state, env, layout, r, out)) {
        done.add(r.id);
        visit(r.id, r);
        added = true;
      }
    }
  }
  return [...out];
}

/** A tab group in reading order, with its nesting level. */
export interface OrderedGroup {
  readonly group: Id;
  readonly level: number;
}

const ROOT_ORDER = ['edge:block-start', 'edge:inline-start', 'main', 'sheet', 'edge:inline-end', 'edge:block-end', 'floating', 'window'];

function rootRank(r: RootNode): [number, number] {
  const p = r.place;
  const key = p.type === 'edge' ? `edge:${p.side}` : p.type;
  return [ROOT_ORDER.indexOf(key), p.type === 'floating' ? p.z : 0];
}

/**
 * Tab groups in document order across all roots and levels, skipping groups
 * with nothing shown (the documents zone always counts) and groups behind a
 * maximized one or one in focus mode. A nested dock's groups follow the group of its host. F6 walks
 * this list.
 */
export function readingOrder(state: DockState, env: Env): OrderedGroup[] {
  const layout = activeLayout(state);
  const roots = rootsOf(layout);
  const nestedByHost = new Map<Id, RootNode>();
  for (const r of roots) if (r.place.type === 'nested') nestedByHost.set(r.place.host, r);
  const out: OrderedGroup[] = [];
  // Behind a maximized group (or one in focus mode), the other groups of its root are not shown.
  const cover = coveringGroup(state);

  const visit = (id: Id): void => {
    const n = layout.nodes[id];
    if (!n) return;
    // A closed sheet is not on screen (`diseno-presentaciones.md`, 7, hueco 24).
    if (n.kind === 'sheet' && n.height === 'closed') return;
    if (n.kind === 'tabs') {
      // An auto-hidden edge group counts only while it peeks; the strip is a stop of the DOM layer.
      const unpeeked = n.autoHide && state.view.peek !== n.id;
      const covered = coveredBy(layout, cover, n.id);
      if (!covered && !unpeeked && hasShown(state, env, layout, n.id)) out.push({ group: n.id, level: levelOf(layout, n.id) });
      if (unpeeked) return;
      for (const c of n.children) {
        const p = layout.nodes[c];
        if (p?.kind !== 'panel' || p.hidden) continue;
        const nested = nestedByHost.get(p.instance);
        if (nested) visit(nested.id);
      }
      return;
    }
    // A board in reading order: by row, then from start to end (`diseno-presentaciones.md`, 8, 5).
    if (n.kind === 'grid') for (const k of readingIndices(n.cells)) visit(n.children[k] as Id);
    // A collapsed part is not on screen; its strip is a stop of the DOM layer.
    else for (const c of childrenOf(n)) if (!isFolded(state, env, c)) visit(c);
  };

  const outer = roots.filter((r) => r.place.type !== 'nested');
  outer.sort((a, b) => {
    const [ra, za] = rootRank(a);
    const [rb, zb] = rootRank(b);
    return ra - rb || za - zb;
  });
  for (const r of outer) visit(r.id);
  return out;
}

function shownChild(state: DockState, env: Env, layout: Layout, n: LayoutNode, from: 'first' | 'last'): Id | undefined {
  const kids = childrenOf(n).filter((c) => hasShown(state, env, layout, c) && !isFolded(state, env, c));
  return from === 'first' ? kids[0] : kids[kids.length - 1];
}

/**
 * Nearest tab group from `group` in a logical direction, computed from the
 * model without measuring: up to the first split on that axis with a shown
 * sibling on that side, then down to the closest group.
 */
export function neighbor(state: DockState, env: Env, group: Id, axis: Axis, side: Side): Id | null {
  const layout = activeLayout(state);
  let cur = layout.nodes[group];
  let guard = 0;
  while (cur && cur.parent !== null && guard++ < 1000) {
    const parent: LayoutNode | undefined = layout.nodes[cur.parent];
    if (!parent) return null;
    if (parent.kind === 'grid') {
      const near = gridNeighbor(state, env, layout, parent, cur.id, axis, side);
      if (near) return descend(state, env, layout, near, axis, side);
    }
    if (parent.kind === 'mosaic') {
      const from = cur.id;
      const v = mosaicNow(state, env, parent.id);
      const t = v?.tiles.find((x) => x.group === from);
      const near = v && t && nextTile(v.tiles, t, axis, side, (x) => !foldedTile(v, x));
      if (near) return descend(state, env, layout, near.group, axis, side);
    }
    if (parent.kind === 'split' && parent.axis === axis) {
      const i = parent.children.indexOf(cur.id);
      const step = side === 'end' ? 1 : -1;
      for (let k = i + step; k >= 0 && k < parent.children.length; k += step) {
        const sib = parent.children[k] as Id;
        if (hasShown(state, env, layout, sib) && !isFolded(state, env, sib)) return descend(state, env, layout, sib, axis, side);
      }
    }
    cur = parent;
  }
  return null;
}

/**
 * On a board, by the cells: the closest shown widget on that side that
 * overlaps it on the other axis; ties go to the one nearest the start
 * (`diseno-presentaciones.md`, 8, 5).
 */
function gridNeighbor(state: DockState, env: Env, layout: Layout, grid: GridNode, from: Id, axis: Axis, side: Side): Id | undefined {
  const i = grid.children.indexOf(from);
  const a = grid.cells[i];
  if (!a) return undefined;
  let best: { id: Id; gap: number; off: number } | undefined;
  grid.children.forEach((id, k) => {
    const b = grid.cells[k];
    if (k === i || !b || !hasShown(state, env, layout, id)) return;
    const inline = axis === 'inline';
    const [aStart, aLen, bStart, bLen] = inline ? [a.col, a.cols, b.col, b.cols] : [a.row, a.rows, b.row, b.rows];
    const [aCross, aCrossLen, bCross, bCrossLen] = inline ? [a.row, a.rows, b.row, b.rows] : [a.col, a.cols, b.col, b.cols];
    if (!(aCross < bCross + bCrossLen && bCross < aCross + aCrossLen)) return;
    const gap = side === 'end' ? bStart - (aStart + aLen) : aStart - (bStart + bLen);
    if (gap < 0) return;
    const off = bCross;
    if (!best || gap < best.gap || (gap === best.gap && off < best.off)) best = { id, gap, off };
  });
  return best?.id;
}

function descend(state: DockState, env: Env, layout: Layout, id: Id, axis: Axis, side: Side): Id | null {
  let n = layout.nodes[id];
  let guard = 0;
  while (n && n.kind !== 'tabs' && guard++ < 1000) {
    const pick: 'first' | 'last' = n.kind === 'split' && n.axis === axis && side === 'start' ? 'last' : 'first';
    // Into a mosaic, by the side one comes from (`diseno-presentaciones.md`, 9, hueco 34).
    const v = n.kind === 'mosaic' ? mosaicNow(state, env, n.id) : undefined;
    const next: Id | undefined = v ? entryTile(v.tiles, axis, side, (t) => !foldedTile(v, t))?.group : shownChild(state, env, layout, n, pick);
    n = next ? layout.nodes[next] : undefined;
  }
  return n?.kind === 'tabs' ? (n as TabsNode).id : null;
}
