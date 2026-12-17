// SPDX-License-Identifier: GPL-3.0-or-later
// Nested docks: which dock a node is in, and the hosts between it and the main dock (`diseno-presentaciones.md`, 10).
import { mainRoot, panelNode, rootOf, rootsOf, walk, type Draft } from '../model/nodes.ts';
import type { Id, Layout, LayoutNode, PanelNode, RootNode, StackNode, TabsNode } from '../model/types.ts';

/** The nested root a host's panel carries. */
export function nestedRoot(layout: Layout, host: Id): RootNode | undefined {
  return rootsOf(layout).find((r) => r.place.type === 'nested' && r.place.host === host);
}

/** The root a node is in. */
function rootNode(layout: Layout, id: Id): RootNode | undefined {
  const r = layout.nodes[rootOf(layout, id) ?? ''];
  return r?.kind === 'root' ? r : undefined;
}

/** Host of the dock a node is in; undefined in the main dock. */
export function hostAbove(layout: Layout, id: Id): Id | undefined {
  const r = rootNode(layout, id);
  return r?.place.type === 'nested' ? r.place.host : undefined;
}

/** Instances hosting the docks a node is in, nearest first. Empty in the main dock. */
export function hostChain(layout: Layout, id: Id): Id[] {
  const out: Id[] = [];
  let host = hostAbove(layout, id);
  while (host !== undefined && !out.includes(host)) {
    out.push(host);
    const p = panelNode(layout, host);
    host = p ? hostAbove(layout, p.id) : undefined;
  }
  return out;
}

/** The tab group or accordion that holds a placed instance. */
export function holderOf(layout: Layout, instance: Id): TabsNode | StackNode | undefined {
  const p = panelNode(layout, instance);
  const g = p ? layout.nodes[p.parent] : undefined;
  return g?.kind === 'tabs' || g?.kind === 'stack' ? g : undefined;
}

/** The root of the whole a node is in: the main one, or a window, an edge or a sheet of the main dock. */
export function outerRoot(layout: Layout, id: Id): RootNode | undefined {
  const chain = hostChain(layout, id);
  const last = chain[chain.length - 1];
  if (last === undefined) return rootNode(layout, id);
  const p = panelNode(layout, last);
  return p ? rootNode(layout, p.id) : undefined;
}

/**
 * The root that stands for the dock a node is in: its nested root, or the main
 * one, also from the windows, edges and sheets of the main dock.
 */
export function dockRoot(layout: Layout, id: Id): RootNode | undefined {
  const r = rootNode(layout, id);
  return r?.place.type === 'nested' ? r : mainRoot(layout);
}

/** Same as `dockRoot`, over a draft: the id of the nested root, or undefined in the main dock. */
export function nestedDockIn(d: Draft, id: Id): Id | undefined {
  let n: LayoutNode | undefined = d.get(id);
  let guard = 0;
  while (n && n.parent !== null && guard++ < 10000) n = d.get(n.parent);
  return n?.kind === 'root' && n.place.type === 'nested' ? n.id : undefined;
}

/** Panels in the dock of a host, at every depth: those of a dock inside come before their own host. */
export function panelsInside(layout: Layout, host: Id, seen: Set<Id> = new Set()): PanelNode[] {
  const root = nestedRoot(layout, host);
  if (!root || seen.has(host)) return [];
  seen.add(host);
  const out: PanelNode[] = [];
  walk(layout, root.id, (n) => {
    if (n.kind !== 'panel') return;
    out.push(...panelsInside(layout, n.instance, seen), n);
  });
  return out;
}

/** The maximized group of the dock a node is in. */
export function maximizedIn(layout: Layout, id: Id): Id | undefined {
  const r = rootNode(layout, id);
  return r?.place.type === 'nested' ? r.maximized : layout.maximized;
}

/** Presentation of a nested dock: what is asked, else fixed inside fixed and free elsewhere; in the mobile view, always mobile. */
export function nestedPresentation(main: string, wanted: string | undefined): string {
  if (main === 'mobile') return 'mobile';
  if (wanted !== undefined && wanted !== 'mobile') return wanted;
  return main === 'fixed' ? 'fixed' : 'free';
}
