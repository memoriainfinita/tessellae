// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { childrenOf, levelOf, panelNode, rootOf, rootsOf } from '../model/nodes.ts';
import type { Axis, DockState, GridNode, Id, Layout, LayoutNode, RootNode, Side, TabsNode } from '../model/types.ts';
import { activeLayout } from './targets.ts';
import { readingIndices } from '../model/board.ts';
import { entryTile, nextTile } from '../model/mosaic.ts';
import { holderOf, hostChain } from './levels.ts';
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

/** What fills each root now: a maximized group, or in focus mode the groups down to the active one. */
interface Covers {
  /** Root id to the group (or accordion) that fills it. */
  readonly byRoot: ReadonlyMap<Id, Id>;
  /** The floating window whose group covers every other root whole (`diseno-presentaciones.md`, 5, 9). */
  readonly over: Id | undefined;
  /** In focus mode, the hosts between the group that fills the dock and the main dock. */
  readonly hosts: ReadonlySet<Id>;
}

const coversCache = new WeakMap<DockState, Covers>();

/** A group with the holders of the hosts above it, from the inside out, each with its root. */
function pathOf(layout: Layout, group: Id): { root: Id; node: Id }[] {
  const out: { root: Id; node: Id }[] = [];
  const add = (node: Id): void => {
    const root = rootOf(layout, node);
    if (root !== undefined) out.push({ root, node });
  };
  add(group);
  for (const host of hostChain(layout, group)) {
    const h = holderOf(layout, host);
    if (h) add(h.id);
  }
  return out;
}

/**
 * Each dock has its own maximized group (`diseno-presentaciones.md`, 10, 11).
 * Focus mode works like maximizing the active group in the whole main dock
 * (`spec-dom.md`, 4): its hosts fill their docks too. A group maximized
 * elsewhere in those docks wins over the active one.
 */
function covers(state: DockState): Covers {
  let c = coversCache.get(state);
  if (c) return c;
  const layout = activeLayout(state);
  const byRoot = new Map<Id, Id>();
  let over: Id | undefined;
  const floating = (root: Id | undefined): void => {
    const r = layout.nodes[root ?? ''];
    if (r?.kind === 'root' && r.place.type === 'floating') over = r.id;
  };
  if (layout.maximized !== undefined && layout.nodes[layout.maximized]) {
    const root = rootOf(layout, layout.maximized);
    if (root !== undefined) byRoot.set(root, layout.maximized);
    floating(root);
  }
  for (const r of rootsOf(layout)) if (r.place.type === 'nested' && r.maximized !== undefined && layout.nodes[r.maximized]) byRoot.set(r.id, r.maximized);
  const hosts = new Set<Id>();
  const active = state.view.activeGroup;
  if (layout.focusMode && active && layout.nodes[active]?.kind === 'tabs') {
    let path = pathOf(layout, active);
    const main = layout.maximized;
    if (main !== undefined && layout.nodes[main] && !path.some((p) => p.node === main)) path = pathOf(layout, main);
    for (const p of [...path].reverse()) {
      const max = byRoot.get(p.root);
      if (max === undefined || max === p.node) continue;
      path = pathOf(layout, max);
      break;
    }
    for (const p of path) byRoot.set(p.root, p.node);
    for (const h of hostChain(layout, path[0]?.node ?? active)) hosts.add(h);
    floating(path[path.length - 1]?.root);
  }
  c = { byRoot, over, hosts };
  coversCache.set(state, c);
  return c;
}

/** The group (in focus mode, also the accordion) that fills a root and covers the rest of it, if any. */
export function coverOf(state: DockState, root: Id): Id | undefined {
  return covers(state).byRoot.get(root);
}

/** In focus mode, true for a host between the group that fills the dock and the main dock: only its nested dock shows. */
export function isPassage(state: DockState, host: Id): boolean {
  return covers(state).hosts.has(host);
}

/**
 * True when a node is behind a group that fills a dock: another of its root,
 * or of any dock its host is in; from a floating window, every other root too
 * (`diseno-presentaciones.md`, 5, 9), except separate windows, which are other
 * windows of the system (`diseno-presentaciones.md`, 6, hueco 2).
 */
export function isCovered(state: DockState, id: Id): boolean {
  const layout = activeLayout(state);
  const { byRoot, over, hosts } = covers(state);
  let at = id;
  for (let guard = 0; guard < 1000; guard++) {
    const root = rootOf(layout, at);
    const r = layout.nodes[root ?? ''];
    if (r?.kind !== 'root') return false;
    const cover = byRoot.get(r.id);
    if (at !== r.id && cover !== undefined && cover !== at) return true;
    if (r.place.type !== 'nested') return over !== undefined && over !== r.id && r.place.type !== 'window';
    const host = r.place.host;
    const holder = holderOf(layout, host);
    if (!holder) return false;
    // In focus mode an accordion fills its dock with the host's section only.
    if (hosts.size > 0 && holder.kind === 'stack' && byRoot.get(rootOf(layout, holder.id) ?? '') === holder.id && !hosts.has(host)) return true;
    at = holder.id;
  }
  return false;
}

/** True when a host's panel is on screen: placed, not hidden, known, the active tab or an open section, in a holder on screen. */
export function hostOnScreen(state: DockState, env: Env, host: Id): boolean {
  const layout = activeLayout(state);
  const p = panelNode(layout, host);
  const h = holderOf(layout, host);
  if (!p || p.hidden || !h || !isKnown(state, env, host)) return false;
  if (h.kind === 'tabs' ? layout.active[h.id] !== host : !h.expanded[h.children.indexOf(p.id)]) return false;
  return onScreen(state, env, h.id);
}

/**
 * True when a container's place is on screen: not covered, not collapsed, not
 * in a closed sheet or an unpeeked edge, and with every host above it on
 * screen. Whether it has something to show is another matter.
 */
export function onScreen(state: DockState, env: Env, id: Id): boolean {
  const layout = activeLayout(state);
  if (!layout.nodes[id] || isCovered(state, id)) return false;
  let n: LayoutNode | undefined = layout.nodes[id];
  let root: RootNode | undefined;
  for (let guard = 0; n && guard < 10000; guard++) {
    if (n.kind === 'root') {
      root = n;
      break;
    }
    if (n.kind === 'sheet' && n.height === 'closed') return false;
    if (n.kind === 'tabs' && n.autoHide && state.view.peek !== n.id) {
      const r = layout.nodes[rootOf(layout, n.id) ?? ''];
      if (r?.kind === 'root' && r.place.type === 'edge') return false;
    }
    if (isFolded(state, env, n.id)) return false;
    n = layout.nodes[n.parent];
  }
  if (!root) return false;
  return root.place.type !== 'nested' || hostOnScreen(state, env, root.place.host);
}

/**
 * The active group after a change: one inside a nested dock whose host went out
 * of sight, closed or got covered passes to the nearest host group still on
 * screen (`diseno-presentaciones.md`, 10, hueco 50). `before`: the state the
 * change started from, for a group that is gone.
 */
export function settleActive(state: DockState, env: Env, before: DockState = state): DockState {
  const g = state.view.activeGroup;
  const layout = state.doc.layouts[state.view.layout];
  if (g === null || !layout) return state;
  const here = !!layout.nodes[g];
  const was = before.doc.layouts[before.view.layout];
  const source = here ? layout : was?.id === layout.id && was.nodes[g] ? was : undefined;
  if (!source) return state;
  const chain = hostChain(source, g);
  if (!chain.length || (here && hostOnScreen(state, env, chain[0] as Id))) return state;
  let last: Id | undefined;
  for (const host of chain) {
    // A closed host is gone from the layout: its group is the one it had.
    const h = holderOf(layout, host) ?? holderOf(source, host);
    if (h?.kind !== 'tabs' || layout.nodes[h.id]?.kind !== 'tabs') continue;
    last = h.id;
    if (onScreen(state, env, h.id)) break;
  }
  return { ...state, view: { ...state.view, activeGroup: last ?? null } };
}

/**
 * Instances on screen now: placed, not hidden, known, the active tab of their
 * group (or an expanded stack entry, or a grid widget), in a shown root, not
 * behind a maximized group or one in focus mode, not in a closed sheet, an
 * unpeeked edge or a collapsed part of a split. Inside a nested dock, only
 * while its host is one of them.
 */
export function visiblePanels(state: DockState, env: Env): Id[] {
  const layout = activeLayout(state);
  const out = new Set<Id>();

  const visit = (id: Id, root: RootNode): void => {
    const n = layout.nodes[id];
    if (!n) return;
    if (n.kind === 'root' && isCovered(state, n.id)) return;
    switch (n.kind) {
      case 'tabs': {
        if (isCovered(state, n.id)) return;
        if (root.place.type === 'edge' && n.autoHide && state.view.peek !== n.id) return;
        const act = layout.active[n.id];
        if (act === undefined || !isKnown(state, env, act)) return;
        const p = panelNode(layout, act);
        if (p && !p.hidden) out.add(act);
        return;
      }
      case 'stack': {
        if (isCovered(state, n.id)) return;
        const filled = coverOf(state, root.id) === n.id;
        n.children.forEach((c, i) => {
          const p = layout.nodes[c];
          if (p?.kind !== 'panel' || (filled && !isPassage(state, p.instance))) return;
          if (n.expanded[i] && !p.hidden && isKnown(state, env, p.instance)) out.add(p.instance);
        });
        return;
      }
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
  const left = new Set(roots.filter((r) => r.place.type === 'nested'));
  for (let added = true; added; ) {
    added = false;
    for (const r of left) {
      if (r.place.type !== 'nested' || !out.has(r.place.host)) continue;
      left.delete(r);
      visit(r.id, r);
      added = true;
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
 * maximized one or one in focus mode. The groups of a nested dock follow the
 * group, section or widget of its host, while the host is on screen. F6 walks
 * this list.
 */
export function readingOrder(state: DockState, env: Env): OrderedGroup[] {
  const layout = activeLayout(state);
  const roots = rootsOf(layout);
  const nestedByHost = new Map<Id, RootNode>();
  for (const r of roots) if (r.place.type === 'nested' && !nestedByHost.has(r.place.host)) nestedByHost.set(r.place.host, r);
  const out: OrderedGroup[] = [];
  const entered = new Set<Id>();

  const into = (host: Id): void => {
    const nested = nestedByHost.get(host);
    if (!nested || entered.has(host) || !hostOnScreen(state, env, host)) return;
    entered.add(host);
    visit(nested.id);
  };

  const visit = (id: Id): void => {
    const n = layout.nodes[id];
    if (!n) return;
    // A closed sheet is not on screen (`diseno-presentaciones.md`, 7, hueco 24).
    if (n.kind === 'sheet' && n.height === 'closed') return;
    if (n.kind === 'tabs') {
      // An auto-hidden edge group counts only while it peeks; the strip is a stop of the DOM layer.
      const unpeeked = n.autoHide && state.view.peek !== n.id;
      if (unpeeked || isCovered(state, n.id)) return;
      if (hasShown(state, env, layout, n.id)) out.push({ group: n.id, level: levelOf(layout, n.id) });
      const act = layout.active[n.id];
      if (act !== undefined) into(act);
      return;
    }
    if (n.kind === 'stack') {
      for (const c of n.children) {
        const p = layout.nodes[c];
        if (p?.kind === 'panel') into(p.instance);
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
 * sibling on that side, then down to the closest group. At the edge of a
 * nested dock it goes on from the group of its host; it never lands inside
 * one (`diseno-presentaciones.md`, 10, 8).
 */
export function neighbor(state: DockState, env: Env, group: Id, axis: Axis, side: Side): Id | null {
  const layout = activeLayout(state);
  let cur = layout.nodes[group];
  let guard = 0;
  while (cur && guard++ < 1000) {
    if (cur.kind === 'root') {
      if (cur.place.type !== 'nested') return null;
      cur = holderOf(layout, cur.place.host);
      continue;
    }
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
