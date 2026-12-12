// SPDX-License-Identifier: GPL-3.0-or-later
import type {
  Id,
  Layout,
  LayoutNode,
  PanelNode,
  ParentNode,
  RootNode,
  SplitNode,
  TabsNode,
} from './types.ts';

/** Children of a node; empty for panels. */
export function childrenOf(node: LayoutNode): readonly Id[] {
  return node.kind === 'panel' ? [] : node.children;
}

/** True for nodes that hold children. */
export function isParent(node: LayoutNode): node is ParentNode {
  return node.kind !== 'panel';
}

/**
 * Copy-on-write editor over a layout's node table. Unchanged nodes keep their
 * identity, so snapshots share structure.
 */
export class Draft {
  private nodes: Record<Id, LayoutNode>;
  private copied = false;
  roots: Id[];
  active: Record<Id, Id>;
  private activeCopied = false;

  readonly base: Layout;

  constructor(base: Layout) {
    this.base = base;
    this.nodes = base.nodes as Record<Id, LayoutNode>;
    this.roots = [...base.roots];
    this.active = base.active as Record<Id, Id>;
  }

  get(id: Id): LayoutNode | undefined {
    return this.nodes[id];
  }

  /** Get a node that must exist. */
  need(id: Id): LayoutNode {
    const n = this.nodes[id];
    if (!n) throw new Error(`tessellae: missing node ${id}`);
    return n;
  }

  has(id: Id): boolean {
    return id in this.nodes;
  }

  set(node: LayoutNode): void {
    if (!this.copied) {
      this.nodes = { ...this.nodes };
      this.copied = true;
    }
    this.nodes[node.id] = node;
  }

  remove(id: Id): void {
    if (!(id in this.nodes)) return;
    if (!this.copied) {
      this.nodes = { ...this.nodes };
      this.copied = true;
    }
    delete this.nodes[id];
    this.roots = this.roots.filter((r) => r !== id);
    if (id in this.active) this.setActive(id, undefined);
  }

  setActive(group: Id, instance: Id | undefined): void {
    if (this.active[group] === instance) return;
    if (!this.activeCopied) {
      this.active = { ...this.active };
      this.activeCopied = true;
    }
    if (instance === undefined) delete this.active[group];
    else this.active[group] = instance;
  }

  ids(): Id[] {
    return Object.keys(this.nodes);
  }

  all(): LayoutNode[] {
    return Object.values(this.nodes);
  }

  /** Remove a subtree, nodes included. Does not touch the parent. */
  dropSubtree(id: Id): void {
    const n = this.get(id);
    if (!n) return;
    for (const c of childrenOf(n)) this.dropSubtree(c);
    this.remove(id);
  }

  /** Detach a node from its parent, keeping it in the table with a stale parent. */
  detach(id: Id): void {
    const n = this.need(id);
    if (n.parent === null) {
      this.roots = this.roots.filter((r) => r !== id);
      return;
    }
    const p = this.need(n.parent) as ParentNode;
    const i = p.children.indexOf(id);
    if (i < 0) return;
    this.set(withoutChildAt(p, i));
  }

  /** Insert `child` into `parentId` at `index` (clamped), setting its parent. */
  insert(parentId: Id, child: LayoutNode, index: number, size?: number): void {
    const p = this.need(parentId) as ParentNode;
    const at = Math.max(0, Math.min(index, p.children.length));
    this.set({ ...child, parent: parentId } as LayoutNode);
    this.set(withChildAt(p, at, child.id, size));
  }

  /** Put `next` where `old` is in its parent (or in the roots), keeping its size slot. */
  replace(oldId: Id, next: LayoutNode): void {
    const old = this.need(oldId);
    if (old.parent === null) {
      const i = this.roots.indexOf(oldId);
      this.roots = [...this.roots];
      if (i >= 0) this.roots[i] = next.id;
      this.set({ ...next, parent: null } as LayoutNode);
      return;
    }
    const p = this.need(old.parent) as ParentNode;
    const children = p.children.map((c) => (c === oldId ? next.id : c));
    this.set({ ...p, children } as LayoutNode);
    this.set({ ...next, parent: old.parent } as LayoutNode);
  }

  /** The finished layout; returns the base itself when nothing changed. */
  finish(extra?: Partial<Layout>): Layout {
    const rootsSame =
      this.roots.length === this.base.roots.length && this.roots.every((r, i) => r === this.base.roots[i]);
    if (!this.copied && rootsSame && !this.activeCopied && !extra) return this.base;
    return {
      ...this.base,
      ...extra,
      nodes: this.nodes,
      roots: rootsSame ? this.base.roots : this.roots,
      active: this.active,
    };
  }
}

function withoutChildAt(p: ParentNode, i: number): LayoutNode {
  const children = p.children.filter((_, k) => k !== i);
  switch (p.kind) {
    case 'split': {
      const sizes = p.sizes.filter((_, k) => k !== i);
      const saved = p.saved?.filter((_, k) => k !== i);
      return saved ? { ...p, children, sizes, saved } : { ...p, children, sizes };
    }
    case 'grid':
      return { ...p, children, cells: p.cells.filter((_, k) => k !== i) };
    case 'stack':
      return { ...p, children, expanded: p.expanded.filter((_, k) => k !== i) };
    default:
      return { ...p, children } as LayoutNode;
  }
}

function withChildAt(p: ParentNode, at: number, id: Id, size?: number): LayoutNode {
  const children = [...p.children.slice(0, at), id, ...p.children.slice(at)];
  switch (p.kind) {
    case 'split': {
      const s = size ?? evenShare(p);
      const sizes = [...p.sizes.slice(0, at), s, ...p.sizes.slice(at)];
      const saved = p.saved ? [...p.saved.slice(0, at), null, ...p.saved.slice(at)] : undefined;
      return saved ? { ...p, children, sizes, saved } : { ...p, children, sizes };
    }
    case 'grid': {
      const row = p.cells.reduce((m, c) => Math.max(m, c.row + c.rows), 0);
      const cell = { col: 0, row, cols: Math.min(p.columns, 4), rows: 2 };
      return { ...p, children, cells: [...p.cells.slice(0, at), cell, ...p.cells.slice(at)] };
    }
    case 'stack':
      return { ...p, children, expanded: [...p.expanded.slice(0, at), true, ...p.expanded.slice(at)] };
    default:
      return { ...p, children } as LayoutNode;
  }
}

function evenShare(p: SplitNode): number {
  if (p.sizes.length === 0) return p.basis ?? 1;
  return p.sizes.reduce((a, b) => a + b, 0) / p.sizes.length;
}

/** Ancestors from the node's parent up to its root. */
export function ancestors(layout: Layout, id: Id): Id[] {
  const out: Id[] = [];
  let n = layout.nodes[id];
  while (n && n.parent !== null) {
    out.push(n.parent);
    n = layout.nodes[n.parent];
  }
  return out;
}

/** Root id of a node. */
export function rootOf(layout: Layout, id: Id): Id | undefined {
  let n = layout.nodes[id];
  let guard = 0;
  while (n && n.parent !== null && guard++ < 10000) n = layout.nodes[n.parent];
  return n?.kind === 'root' ? n.id : undefined;
}

const panelIndexCache = new WeakMap<object, Map<Id, Id>>();

/** Instance id to panel node id, for one layout. Cached per node table. */
export function panelIndex(layout: Layout): ReadonlyMap<Id, Id> {
  let m = panelIndexCache.get(layout.nodes);
  if (!m) {
    m = new Map();
    for (const n of Object.values(layout.nodes)) if (n.kind === 'panel') m.set(n.instance, n.id);
    panelIndexCache.set(layout.nodes, m);
  }
  return m;
}

/** Panel node of an instance in a layout. */
export function panelNode(layout: Layout, instance: Id): PanelNode | undefined {
  const id = panelIndex(layout).get(instance);
  const n = id ? layout.nodes[id] : undefined;
  return n?.kind === 'panel' ? n : undefined;
}

/** Tab group holding an instance. */
export function groupOf(layout: Layout, instance: Id): TabsNode | undefined {
  const p = panelNode(layout, instance);
  const g = p ? layout.nodes[p.parent] : undefined;
  return g?.kind === 'tabs' ? g : undefined;
}

/** All roots of a layout. */
export function rootsOf(layout: Layout): RootNode[] {
  return layout.roots.map((r) => layout.nodes[r]).filter((n): n is RootNode => n?.kind === 'root');
}

/** Depth-first walk of a subtree, parents before children. */
export function walk(layout: Layout, from: Id, visit: (n: LayoutNode) => void): void {
  const n = layout.nodes[from];
  if (!n) return;
  visit(n);
  for (const c of childrenOf(n)) walk(layout, c, visit);
}

/** Tab groups of a layout, in document order of the main tree first. */
export function tabGroups(layout: Layout): TabsNode[] {
  const out: TabsNode[] = [];
  for (const r of layout.roots) walk(layout, r, (n) => n.kind === 'tabs' && out.push(n));
  return out;
}

/** The main root. */
export function mainRoot(layout: Layout): RootNode | undefined {
  return rootsOf(layout).find((r) => r.place.type === 'main');
}

/** Nesting level of a node: 0 in the outer dock, +1 per nested dock. */
export function levelOf(layout: Layout, id: Id): number {
  let level = 0;
  let root = rootOf(layout, id);
  let guard = 0;
  while (root && guard++ < 100) {
    const r = layout.nodes[root];
    if (r?.kind !== 'root' || r.place.type !== 'nested') break;
    level++;
    const host = panelNode(layout, r.place.host);
    root = host ? rootOf(layout, host.id) : undefined;
  }
  return level;
}
