// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Paint the layout tree of the roots this renderer knows (the free
 * presentation: the main root) with sizes computed from the top by the core
 * (`diseno-dom.md`, 3). Nodes it cannot paint get a named placeholder.
 */
import { coveringGroup, rootOf, type DockState, type Id, type Layout, type LayoutNode, type SplitNode, type TabsNode } from '@tessellae/core';
import type { DockView } from '../view.ts';
import { GroupView } from '../views/group.ts';
import { renderSeparator, renderSeparatorButton } from '../views/separator.ts';
import type { Reconciler } from './reconcile.ts';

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
}

export function renderNode(p: Pass, id: Id): HTMLElement {
  const { v, r, l, s } = p;
  const n = l.nodes[id] as LayoutNode;
  p.seen.add(id);
  switch (n.kind) {
    case 'root': {
      const el = r.el(id, () => r.make('div', 'tsl-root', id));
      const cover = coveringGroup(s);
      el.toggleAttribute('data-tsl-maximized', !!cover && rootOf(l, cover) === n.id);
      r.setChildren(
        el,
        n.children.map((c) => renderNode(p, c)),
      );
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
      const cover = coveringGroup(s);
      const covered = !!cover && cover !== id && rootOf(l, cover) === rootOf(l, id);
      g.update(n as TabsNode, l, s, covered, cover === id, p.placed);
      return g.el;
    }
    default:
      // Not part of the free presentation: a named placeholder, so nothing is silently lost.
      return r.el(id, () => r.make('div', 'tsl-unsupported', id));
  }
}

function renderSplit(p: Pass, n: SplitNode): HTMLElement {
  const { v, r } = p;
  const el = r.el(n.id, () => r.make('div', 'tsl-split', n.id));
  el.dataset.axis = n.axis;
  const px = p.sizes.get(n.id) ?? n.sizes;
  const list: HTMLElement[] = [];
  n.children.forEach((c, i) => {
    if (i > 0) {
      const key = `${n.id}|${i}`;
      p.seen.add(key);
      const sep = r.el(key, () => r.make('div', 'tsl-separator', key));
      renderSeparator(v, sep, n, i, px);
      const menuKey = `${key}|menu`;
      p.seen.add(menuKey);
      const btn = r.el(menuKey, () => r.make('button', 'tsl-sep-menu', menuKey));
      renderSeparatorButton(v, btn, sep, n, i);
      list.push(sep, btn);
    }
    const child = renderNode(p, c);
    const size = px[i] ?? 0;
    child.style.flex = `${size} 1 0px`;
    child.toggleAttribute('data-tsl-collapsed', size <= 0);
    list.push(child);
  });
  r.setChildren(el, list);
  return el;
}
