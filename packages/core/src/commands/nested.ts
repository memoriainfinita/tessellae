// SPDX-License-Identifier: GPL-3.0-or-later
// Nested docks: how the dock of a host is made, copied and kept (`diseno-presentaciones.md`, 10).
import type { Env } from '../env.ts';
import { hiddenWidgets, readingIndices, settle } from '../model/board.ts';
import { buildLayout, type BuildNode, type PanelRef } from '../model/build.ts';
import { Draft, childrenOf, panelNode, rootsOf } from '../model/nodes.ts';
import type { DockDocument, DockState, Id, Instance, Layout, LayoutNode, PanelNode, RootNode, TabsNode } from '../model/types.ts';
import { holderOf, hostChain, nestedPresentation, nestedRoot } from '../queries/levels.ts';
import { activeLayout } from '../queries/targets.ts';
import { isKnown } from '../queries/view.ts';
import { typeVersion, type PanelType } from '../registry.ts';
import { attach, commit, defaultTarget, edgeRootOf, openSheet, sheetOf, typeOfInstance, unfold } from './ops.ts';

/** Where the dock of a host is copied from: a layout, or a piece of one. */
export type DockSource = Pick<Layout, 'nodes' | 'roots' | 'active'>;

export interface GraftOptions {
  /** What happens with a panel that is already placed: it stays where it is, or it comes here. */
  readonly placed: 'stay' | 'come';
  /** Only these panels; all when omitted. */
  readonly only?: ReadonlySet<Id>;
}

function mainPresentation(d: Draft): string {
  const m = d.roots.map((r) => d.get(r)).find((n) => n?.kind === 'root' && n.place.type === 'main');
  return m?.kind === 'root' ? m.presentation : 'free';
}

function hasNested(d: Draft, host: Id): boolean {
  return d.all().some((n) => n.kind === 'root' && n.place.type === 'nested' && n.place.host === host);
}

function sourceRoot(from: DockSource, host: Id): RootNode | undefined {
  return from.roots.map((r) => from.nodes[r]).find((n): n is RootNode => n?.kind === 'root' && n.place.type === 'nested' && n.place.host === host);
}

/** A node with every id it names changed. */
function renamed(n: LayoutNode, id: (x: Id) => Id): LayoutNode {
  const base = { id: id(n.id), parent: n.parent === null ? null : id(n.parent) };
  if (n.kind === 'panel') return { ...n, ...base } as PanelNode;
  const children = n.children.map(id);
  if (n.kind === 'root') return { ...n, ...base, children, ...(n.maximized !== undefined ? { maximized: id(n.maximized) } : {}) } as RootNode;
  if (n.kind === 'mosaic' && n.folded) return { ...n, ...base, children, folded: { ...n.folded, children: n.folded.children.map(id), groups: n.folded.groups.map(id) } } as LayoutNode;
  return { ...n, ...base, children } as LayoutNode;
}

/**
 * Put a copy of the dock of a host in a draft, the docks of the hosts inside
 * it included. Ids already in use change; panels without a record, or left out,
 * go. Does nothing if the host has its dock there. The cleanup comes later.
 */
export function graftDock(d: Draft, env: Env, doc: DockDocument, from: DockSource, host: Id, options: GraftOptions): void {
  const src = sourceRoot(from, host);
  if (!src || hasNested(d, host)) return;
  const main = mainPresentation(d);
  const ids: Id[] = [];
  const collect = (id: Id): void => {
    const n = from.nodes[id];
    if (!n) return;
    ids.push(id);
    for (const c of childrenOf(n)) collect(c);
  };
  collect(src.id);
  const names = new Map(ids.map((id) => [id, d.has(id) ? env.ids() : id]));
  const nameOf = (id: Id): Id => names.get(id) ?? id;
  // A host above this one cannot come inside it.
  // A copy: the draft goes on changing its table, and the queries keep an index per table.
  const now = d.finish();
  const here: Layout = { ...now, nodes: { ...now.nodes } };
  const at = panelNode(here, host);
  const above = new Set([host, ...(at ? hostChain(here, at.id) : [])]);
  const drop: Id[] = [];
  const came: Id[] = [];
  for (const id of ids) {
    const n = from.nodes[id] as LayoutNode;
    if (n.kind === 'panel') {
      const usable = n.instance in doc.instances && (!options.only || options.only.has(n.instance)) && !above.has(n.instance);
      const there = panelNode(here, n.instance);
      if (!usable || (there && options.placed === 'stay')) drop.push(nameOf(id));
      else {
        if (there) {
          d.detach(there.id);
          d.remove(there.id);
        }
        came.push(n.instance);
      }
    }
    d.set(renamed(n, nameOf));
    const act = from.active[id];
    if (n.kind === 'tabs' && act !== undefined) d.setActive(nameOf(id), act);
  }
  for (const id of drop) {
    d.detach(id);
    d.remove(id);
  }
  const type = env.types.get(doc.instances[host]?.type ?? '');
  const wanted = src.presentation === 'mobile' ? type?.nested?.presentation : src.presentation;
  const rid = nameOf(src.id);
  d.set({ ...(d.need(rid) as RootNode), presentation: nestedPresentation(main, wanted) });
  d.roots = [...d.roots, rid];
  if (main === 'mobile') flatten(d, env, doc, rid);
  for (const inst of came) graftDock(d, env, doc, from, inst, options);
}

/** In the mobile view a nested dock is one group with every panel, in reading order (`diseno-presentaciones.md`, 10, 18). */
function flatten(d: Draft, env: Env, doc: DockDocument, root: Id): void {
  const r = d.need(root) as RootNode;
  const top = d.get(r.children[0] ?? '');
  if (!top || top.kind === 'tabs') return;
  const panels: PanelNode[] = [];
  let first: TabsNode | undefined;
  const collect = (id: Id): void => {
    const n = d.get(id);
    if (!n) return;
    if (n.kind === 'panel') panels.push(n);
    else if (n.kind === 'grid') for (const k of readingIndices(n.cells)) collect(n.children[k] as Id);
    else {
      if (n.kind === 'tabs' && n.children.length) first ??= n;
      for (const c of childrenOf(n)) collect(c);
    }
  };
  collect(top.id);
  const keep = panels.filter((p) => {
    const where = env.types.get(doc.instances[p.instance]?.type ?? '')?.containers;
    return !where || where.includes('tabs');
  });
  const id = first?.id ?? env.ids();
  const active = first ? d.active[first.id] : undefined;
  d.dropSubtree(top.id);
  const { maximized: _m, ...plain } = r;
  if (!keep.length) {
    d.set({ ...plain, children: [] });
    return;
  }
  d.set({ ...plain, children: [id] });
  d.set({ kind: 'tabs', id, parent: root, children: keep.map((p) => p.id) });
  for (const p of keep) d.set({ ...p, parent: id });
  d.setActive(id, active);
}

/** The starting content a type gives to the dock of one host: its own instances and groups, named after it (`diseno-presentaciones.md`, 10, hueco 48). */
function ownContent(b: BuildNode, host: Id, env: Env): BuildNode {
  const own = (id: Id): Id => `${host}/${id}`;
  const idOf = (id: Id, type: Id): Id => (env.types.get(type)?.single ? type : own(id));
  const ref = (r: PanelRef): PanelRef => {
    const full = typeof r === 'string' ? { id: r, type: r } : { ...r, type: r.type ?? r.id };
    return { ...full, id: idOf(full.id, full.type) };
  };
  const visit = (n: BuildNode): BuildNode => {
    if ('split' in n) return { ...n, children: n.children.map(([w, c]) => [w, visit(c)] as const) };
    if ('stack' in n) return { ...n, stack: n.stack.map(ref) };
    if ('grid' in n) return { ...n, grid: n.grid.map(([cell, c]) => [cell, visit(c)] as const) };
    if ('mosaic' in n) return { ...n, mosaic: n.mosaic.map(visit) };
    if ('sheet' in n) return { ...n, sheet: visit(n.sheet) };
    const act = n.tabs.find((r) => (typeof r === 'string' ? r : r.id) === n.active);
    const { active: _a, id: _i, ...rest } = n;
    return {
      ...rest,
      tabs: n.tabs.map(ref),
      ...(n.id !== undefined ? { id: own(n.id) } : {}),
      ...(act !== undefined ? { active: (ref(act) as { id: Id }).id } : {}),
    };
  };
  return visit(b);
}

/** Give a host its dock: the content its type gives, or empty. */
function createDockOf(state: DockState, env: Env, host: Id, type: PanelType): DockState {
  const layout = activeLayout(state);
  const d = new Draft(layout);
  const built = buildLayout({
    id: layout.id,
    presentation: mainPresentation(d),
    main: null,
    nested: [{ host, node: type.nested?.node ? ownContent(type.nested.node, host, env) : null, ...(type.nested?.presentation !== undefined ? { presentation: type.nested.presentation } : {}) }],
  });
  const instances: Record<Id, Instance> = { ...state.doc.instances };
  for (const [id, t] of Object.entries(built.instances)) {
    const known = env.types.get(t);
    instances[id] ??= { type: t, stateVersion: known ? typeVersion(known) : 1 };
  }
  const s: DockState = { ...state, doc: { ...state.doc, instances } };
  graftDock(d, env, s.doc, built.layout, host, { placed: 'stay' });
  return commit(s, env, d);
}

/**
 * Every host placed in the active layout has its dock, whatever way it came in;
 * the dock of a type that no longer hosts one goes, its panels left unplaced
 * (`diseno-presentaciones.md`, 10, huecos 14 y 15).
 */
export function ensureDocks(state: DockState, env: Env): DockState {
  let s = state;
  for (let guard = 0; guard < 1000; guard++) {
    const layout = activeLayout(s);
    const lost = rootsOf(layout).find((r) => {
      if (r.place.type !== 'nested') return false;
      const t = typeOfInstance(s, env, r.place.host);
      return !!t && !t.hostsDock;
    });
    if (lost) {
      const d = new Draft(layout);
      d.dropSubtree(lost.id);
      s = commit(s, env, d);
      continue;
    }
    const docks = new Set(rootsOf(layout).flatMap((r) => (r.place.type === 'nested' ? [r.place.host] : [])));
    let next: { host: Id; type: PanelType } | undefined;
    for (const n of Object.values(layout.nodes)) {
      if (n.kind !== 'panel' || docks.has(n.instance)) continue;
      const type = typeOfInstance(s, env, n.instance);
      if (type?.hostsDock) {
        next = { host: n.instance, type };
        break;
      }
    }
    if (!next) break;
    s = createDockOf(s, env, next.host, next.type);
  }
  return s;
}

/** An undo, a redo or a reset, for what opened since and stays (`diseno-presentaciones.md`, 10, D and hueco 49). */
export interface Back {
  /** Panels whose saved place went with a closed host: they stay where they are. */
  readonly lost: ReadonlySet<Id>;
  /** What the step undone had placed: it goes, a host too. */
  readonly placed?: Id;
}

/**
 * What was open in another arrangement and this one lacks, each in its place:
 * a document that was inside a host goes to that host's dock if it is here,
 * and a host that arrives brings a copy of its dock (`diseno-presentaciones.md`,
 * 10, C and hueco 51). With `back`, the hosts opened since stay, documents or
 * not, with their docks as they are.
 */
export function bringOver(state: DockState, env: Env, from: Layout, back?: Back): DockState {
  let s = state;
  if (back) {
    const bare = rootsOf(from).flatMap((r) => (r.place.type === 'nested' ? [r.place.host] : [])).filter((h) => panelNode(activeLayout(s), h) && !nestedRoot(activeLayout(s), h));
    for (const host of bare) {
      const d = new Draft(activeLayout(s));
      graftDock(d, env, s.doc, from, host, { placed: 'stay' });
      s = commit(s, env, d);
    }
  }
  const panels = Object.values(from.nodes)
    .filter((n): n is PanelNode => n.kind === 'panel')
    .map((p) => ({ p, hosts: hostChain(from, p.id) }))
    .sort((a, b) => a.hosts.length - b.hosts.length);
  for (const { p, hosts } of panels) {
    const layout = activeLayout(s);
    if (panelNode(layout, p.instance) || !isKnown(s, env, p.instance)) continue;
    const type = typeOfInstance(s, env, p.instance) as PanelType;
    const lost = back?.lost.has(p.instance);
    if (!type.document && !lost && !(back && type.hostsDock && back.placed !== p.instance)) continue;
    const host = hosts.find((h) => nestedRoot(layout, h));
    const same = layout.nodes[p.parent];
    // Back in the group it is in now, if it is still in the same dock.
    const here = back && (lost || host !== undefined || !type.document) && same?.kind === 'tabs' && hostChain(layout, same.id)[0] === hosts[0];
    const target = here
      ? ({ kind: 'group', group: same.id } as const)
      : ((host !== undefined ? defaultTarget(s, env, p.instance, host) : undefined) ?? defaultTarget(s, env, p.instance, null));
    if (!target) continue;
    const d = new Draft(layout);
    const node: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance: p.instance };
    d.set(node);
    attach(d, env, node, target, type.insert, type.board);
    if (p.hidden && !type.document) d.set({ ...(d.need(node.id) as PanelNode), hidden: true });
    if (type.hostsDock) graftDock(d, env, s.doc, from, p.instance, { placed: 'stay' });
    s = commit(s, env, d);
  }
  return s;
}

/** A hidden panel shown again in its place; a board widget in its cell, pushing down what is there (`diseno-presentaciones.md`, 8, 6). */
export function unhide(d: Draft, p: PanelNode): void {
  if (!p.hidden) return;
  const { hidden: _h, ...rest } = p;
  d.set(rest);
  const g = d.need(p.parent);
  const board = g.parent ? d.get(g.parent) : undefined;
  if (board?.kind === 'grid') d.set({ ...board, cells: settle(board, board.children.indexOf(g.id), hiddenWidgets(board, (k) => d.get(k))) });
}

/**
 * Bring into view the hosts of the docks a node is in, and what is collapsed
 * around it at every level: each host shown, its tab active or its section
 * open, its sheet open or its edge group peeking (`diseno-presentaciones.md`, 10, 9).
 */
export function revealHosts(state: DockState, env: Env, node: Id): DockState {
  let s = state;
  for (const host of hostChain(activeLayout(s), node)) {
    const layout = activeLayout(s);
    const p = panelNode(layout, host);
    const h = holderOf(layout, host);
    if (!p || !h) continue;
    const d = new Draft(layout);
    unhide(d, p);
    if (h.kind === 'tabs') d.setActive(h.id, host);
    else if (!h.expanded[h.children.indexOf(p.id)]) d.set({ ...h, expanded: h.children.map((c, i) => c === p.id || !!h.expanded[i]) });
    const sheet = sheetOf(layout, h.id);
    if (sheet?.height === 'closed') openSheet(d, sheet.id, 'half');
    if (d.finish() !== layout) s = commit(s, env, d);
    if (h.kind === 'tabs' && h.autoHide && edgeRootOf(layout, h.id) && s.view.peek !== h.id) s = { ...s, view: { ...s.view, peek: h.id } };
  }
  return unfold(s, env, node);
}
