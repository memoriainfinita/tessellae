// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Paint the layout tree of the roots this renderer knows (the main root) with
 * sizes computed from the top by the core (`diseno-dom.md`, 3). Each node goes
 * through the renderer of the root's presentation, which uses the built-in
 * views here (`render/renderers.ts`). Nodes no view paints get a named
 * placeholder.
 */
import { coverOf, foldedIn, isCovered, mainRoot, rootOf, type DockState, type Id, type Layout, type LayoutNode, type SplitNode, type StackNode, type TabsNode } from '@tessellae/core';
import type { DockView } from '../view.ts';
import { paintEmpty } from '../views/empty.ts';
import { GroupView } from '../views/group.ts';
import { StackView } from '../views/stack.ts';
import { renderSeparator, renderSeparatorButton } from '../views/separator.ts';
import { renderStrip } from '../views/strip.ts';
import type { Reconciler } from './reconcile.ts';
import type { RenderCtx, Renderer } from './renderers.ts';

export interface Pass {
  readonly v: DockView;
  readonly r: Reconciler;
  readonly l: Layout;
  readonly s: DockState;
  readonly sizes: ReadonlyMap<Id, readonly number[]>;
  /** Element keys reached in this render. */
  readonly seen: Set<string>;
  /** Instances placed in a group in this render. */
  readonly placed: Set<Id>;
  /** The renderer of the main root, and of its windows, edges and sheets; a nested dock has its own (`diseno-presentaciones.md`, 10, 3). */
  readonly renderer: Renderer;
  /** Elements made regions in this render. */
  readonly regions: Set<HTMLElement>;
  /** Ids of other hidden texts in use (descriptions), kept like region names. */
  readonly labels: Set<string>;
  /**
   * Groups painted out of sight by their root: a hidden group not peeking, a closed sheet.
   * Their panels stay mounted and get the hidden notice (huecos 19 and 30).
   */
  readonly concealed: Set<Id>;
}

/** A group hidden in an edge: painted in its peek, not in the edge's docked tree. */
export function hiddenInEdge(l: Layout, id: Id): boolean {
  const n = l.nodes[id];
  if (n?.kind !== 'tabs' || !n.autoHide) return false;
  const r = l.nodes[rootOf(l, id) ?? ''];
  return r?.kind === 'root' && r.place.type === 'edge';
}

/** Paint a node through the presentation's renderer. */
export function renderNode(p: Pass, id: Id): HTMLElement {
  const ctx: RenderCtx = {
    layout: p.l,
    state: p.s,
    messages: p.v.messages,
    node: (n) => builtin(p, n),
    region: (el, name) => {
      if (name === null) return;
      el.setAttribute('role', 'region');
      // Named from a hidden text the dock owns, with the dock's language; `lang` on the
      // region itself would mark the app's panels inside (WCAG 3.1.2).
      el.setAttribute('aria-labelledby', p.v.regionLabel(el.dataset.tslNode ?? id, name));
      el.dataset.tslRegion = '';
      p.regions.add(el);
    },
  };
  const root = p.l.nodes[rootOf(p.l, id) ?? ''];
  const renderer = root?.kind === 'root' && root.place.type === 'nested' ? p.v.rendererOf(root.presentation) : p.renderer;
  return renderer.paint(ctx, id);
}

/** Painted: it holds a panel the user sees, or it is the documents stack, which shows its empty state. */
export function shownNode(v: DockView, l: Layout, id: Id): boolean {
  const n = l.nodes[id];
  if (!n) return false;
  if (n.kind === 'panel') return !n.hidden && v.isKnown(n.instance);
  if (n.kind === 'tabs' && n.role === 'documents') return true;
  if (hiddenInEdge(l, id)) return false;
  return 'children' in n && n.children.some((c) => shownNode(v, l, c));
}

/** Cleanups of the app's own empty state in a root. */
const emptyCleanups = new WeakMap<HTMLElement, () => void>();

function dockEmpty(p: Pass, key: string, root: Id): HTMLElement {
  const { v, r } = p;
  p.seen.add(key);
  const el = r.el(key, () => {
    const e = v.doc.createElement('div');
    e.className = 'tsl-empty tsl-dock-empty';
    e.dataset.tsl = 'dock-empty';
    e.setAttribute('role', 'group');
    e.tabIndex = 0;
    return e;
  });
  const cleanup = paintEmpty(v, el, root, emptyCleanups.has(el));
  if (cleanup)
    emptyCleanups.set(el, () => {
      emptyCleanups.delete(el);
      cleanup();
    });
  return el;
}

function builtin(p: Pass, id: Id): HTMLElement {
  const { v, r, l, s } = p;
  const n = l.nodes[id] as LayoutNode;
  p.seen.add(id);
  switch (n.kind) {
    case 'root': {
      const el = r.el(id, () => r.make('div', 'tsl-root', id));
      el.toggleAttribute('data-tsl-maximized', coverOf(s, n.id) !== undefined);
      const kids = n.children.map((c) => renderNode(p, c));
      // Nothing left on screen (every panel hidden): the dock's own empty state,
      // with the command to open panels. The children stay painted, out of sight.
      // A separate window with every panel hidden stays open and shows it too (`diseno-presentaciones.md`, 6, hueco 3).
      // So does a nested dock, whose empty state opens panels inside it (`diseno-presentaciones.md`, 10, hueco 21).
      const nothing = (mainRoot(l)?.id === n.id || n.place.type === 'window' || n.place.type === 'nested') && !n.children.some((c) => shownNode(v, l, c));
      el.toggleAttribute('data-tsl-empty', nothing);
      const key = `${id}:empty`;
      if (nothing) kids.push(dockEmpty(p, key, id));
      else emptyCleanups.get(r.get(key) as HTMLElement)?.();
      r.setChildren(el, kids);
      return el;
    }
    case 'split':
      return renderSplit(p, n);
    case 'tabs': {
      let g = v.groups.get(id);
      if (!g) {
        g = new GroupView(v, id);
        v.groups.set(id, g);
        r.set(id, g.el);
      }
      // A group maximized in a floating window covers every root (`diseno-presentaciones.md`, 5, 9);
      // each nested dock has its own maximized group (10, 11).
      g.update(n as TabsNode, l, s, isCovered(s, id), coverOf(s, rootOf(l, id) ?? '') === id, p.placed, p.concealed.has(id) || v.dock.foldedAt(id) !== null);
      return g.el;
    }
    case 'stack': {
      let st = v.stacks.get(id);
      if (!st) {
        st = new StackView(v, id);
        v.stacks.set(id, st);
        r.set(id, st.el);
      }
      st.update(n as StackNode, l, s, isCovered(s, id), p.placed, p.concealed.has(id) || v.dock.foldedAt(id) !== null);
      return st.el;
    }
    case 'grid':
      return v.board.paint(p, n);
    case 'mosaic':
      return v.mosaics.paint(p, n);
    default:
      // No built-in view: a named placeholder, so nothing is silently lost.
      return r.el(id, () => r.make('div', 'tsl-unsupported', id));
  }
}

/**
 * A split. A child with nothing to show (an empty zone, a stack of hidden
 * panels) takes no space and has no separator. A child collapsed by command
 * leaves a strip that expands it: vertical across an inline split, a bar with
 * its name across a block split (`diseno-presentaciones.md`, 2).
 */
function renderSplit(p: Pass, n: SplitNode): HTMLElement {
  const { v, r, l } = p;
  const el = r.el(n.id, () => r.make('div', 'tsl-split', n.id));
  el.dataset.axis = n.axis;
  // Under a group that fills its own root, as a grid does (`views/mosaic.ts`); the splits of other docks go on as they are.
  el.toggleAttribute('data-tsl-still', coverOf(p.s, rootOf(l, n.id) ?? '') !== undefined);
  const px = p.sizes.get(n.id) ?? n.sizes;
  const list: HTMLElement[] = [];
  let prev = -1;
  n.children.forEach((c, i) => {
    // A group hidden in the edge lives in its peek (`views/edge.ts`).
    if (hiddenInEdge(l, c)) return;
    const child = renderNode(p, c);
    const shown = shownNode(v, l, c);
    child.toggleAttribute('data-tsl-gone', !shown);
    if (!shown) {
      child.style.flex = '0 0 0px';
      child.removeAttribute('data-tsl-collapsed');
      list.push(child);
      return;
    }
    if (prev >= 0) {
      const key = `${n.id}|${i}`;
      p.seen.add(key);
      const sep = r.el(key, () => r.make('div', 'tsl-separator', key));
      renderSeparator(v, sep, n, prev + 1, px, i);
      const menuKey = `${key}|menu`;
      p.seen.add(menuKey);
      const btn = r.el(menuKey, () => r.make('button', 'tsl-sep-menu', menuKey));
      renderSeparatorButton(v, btn, sep, n, prev + 1, i);
      list.push(sep, btn);
    }
    prev = i;
    const size = px[i] ?? 0;
    child.style.flex = `${size} 1 0px`;
    child.toggleAttribute('data-tsl-collapsed', size <= 0);
    if (foldedIn(n, i)) {
      list.push(
        renderStrip(p, {
          key: `${c}|strip`,
          axis: n.axis,
          label: v.nodeNames(c),
          fallback: v.nodeName(c),
          nodes: [c],
          expand: () => {
            if (v.act({ type: 'size.expand', node: c }).status === 'applied') v.focusNode(c);
          },
        }),
      );
    }
    list.push(child);
  });
  r.setChildren(el, list);
  return el;
}
