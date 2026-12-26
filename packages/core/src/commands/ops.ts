// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanup } from '../cleanup.ts';
import type { Env } from '../env.ts';
import { Draft, childrenOf, mainRoot, panelNode, rootsOf, tabGroups } from '../model/nodes.ts';
import type {
  Axis,
  DockState,
  EdgeSide,
  GridNode,
  Id,
  Layout,
  LayoutNode,
  PanelNode,
  Rect,
  RootNode,
  SheetHeight,
  SheetNode,
  SplitNode,
  TabsNode,
} from '../model/types.ts';
import { dockRoot, hostChain, nestedDockIn, nestedRoot } from '../queries/levels.ts';
import { activeLayout, checkTarget, type Movable, type Target } from '../queries/targets.ts';
import { readingOrder } from '../queries/view.ts';
import type { BoardHints, PanelType } from '../registry.ts';
import { boardSize, clampCell, firstFree, hiddenWidgets, settle } from '../model/board.ts';
import { DEFAULT_FLOAT } from '../model/windows.ts';
import { foldedAt } from '../queries/mosaic.ts';
import { expandChild } from '../sizing.ts';
import { openTile, shareNew } from './mosaic.ts';
import { bringOver, ensureDocks, revealHosts, type Back } from './nested.ts';

/** Type of an instance, if registered. */
export function typeOfInstance(state: DockState, env: Env, instance: Id): PanelType | undefined {
  const i = state.doc.instances[instance];
  return i ? env.types.get(i.type) : undefined;
}

/** State with one layout replaced. */
export function withLayout(state: DockState, layout: Layout): DockState {
  return { ...state, doc: { ...state.doc, layouts: { ...state.doc.layouts, [layout.id]: layout } } };
}

/** Finish a draft of the active layout: cleanup, then put it in the state. */
export function commit(state: DockState, env: Env, d: Draft, extra?: Partial<Layout>): DockState {
  return withLayout(state, cleanup(d.finish(extra), env));
}

/** Axis along which groups line up in an edge. */
export function edgeAxis(side: EdgeSide): Axis {
  return side.startsWith('inline') ? 'block' : 'inline';
}

function nextZ(d: Draft): number {
  let z = 0;
  for (const r of d.roots) {
    const n = d.get(r);
    if (n?.kind === 'root' && n.place.type === 'floating') z = Math.max(z, n.place.z + 1);
  }
  return z;
}

/** Rect of a new floating window: cascaded from the default, one step per floating window there is. */
export function floatRect(d: Draft): Rect {
  const k = d.roots.filter((r) => {
    const n = d.get(r);
    return n?.kind === 'root' && n.place.type === 'floating';
  }).length;
  return { ...DEFAULT_FLOAT, x: DEFAULT_FLOAT.x + 24 * k, y: DEFAULT_FLOAT.y + 24 * k };
}

function mainPresentation(d: Draft): string {
  for (const r of d.roots) {
    const n = d.get(r);
    if (n?.kind === 'root' && n.place.type === 'main') return n.presentation;
  }
  return 'free';
}

/** Wrap a detached panel in a new tab group (not attached anywhere yet). */
function makeGroup(d: Draft, env: Env, panel: PanelNode): TabsNode {
  const id = env.ids();
  const g: TabsNode = { kind: 'tabs', id, parent: '', children: [panel.id] };
  d.set(g);
  d.set({ ...panel, parent: id });
  d.setActive(id, panel.instance);
  return g;
}

function addRoot(d: Draft, env: Env, place: RootNode['place'], child: LayoutNode): Id {
  const id = env.ids();
  d.set({ kind: 'root', id, parent: null, children: [child.id], place, presentation: mainPresentation(d) });
  d.set({ ...child, parent: id } as LayoutNode);
  d.roots = [...d.roots, id];
  return id;
}

/**
 * Attach a detached panel or tab group at a target. Returns the tab group it
 * landed in. The target must have been checked.
 */
export function attach(
  d: Draft,
  env: Env,
  node: PanelNode | TabsNode,
  t: Target,
  sizing?: PanelType['insert'],
  /** Widget size on a board, from the type of what lands (`diseno-presentaciones.md`, 8, 3). */
  board?: BoardHints,
): Id {
  const asGroup = (): TabsNode => (node.kind === 'tabs' ? node : makeGroup(d, env, node));
  switch (t.kind) {
    case 'cell': {
      const grp = asGroup();
      const g = d.need(t.grid) as GridNode;
      const size = boardSize(board, g.columns);
      // On a `flow` board a hidden widget holds no room.
      const gone = g.compact === 'flow' ? hiddenWidgets(g, (k) => d.get(k)) : undefined;
      const free = gone ? { ...g, cells: g.cells.filter((_, i) => !gone.has(i)) } : g;
      const cell = clampCell(t.cell ?? firstFree(free, size.cols, size.rows), g.columns);
      d.insert(g.id, grp, g.children.length);
      const after = d.need(g.id) as GridNode;
      const cells = [...after.cells];
      cells[cells.length - 1] = cell;
      d.set({ ...after, cells: settle({ ...after, cells }, cells.length - 1, hiddenWidgets(after, (k) => d.get(k))) });
      return grp.id;
    }
    case 'tile': {
      const grp = asGroup();
      const m = d.need(t.mosaic);
      d.insert(m.id, grp, t.index ?? childrenOf(m).length);
      return grp.id;
    }
    case 'zone': {
      const g = d.all().find((n): n is TabsNode => n.kind === 'tabs' && n.zone === t.zone && nestedDockIn(d, n.id) === t.root);
      if (!g) throw new Error(`tessellae: no zone ${t.zone}`);
      return attach(d, env, node, { kind: 'group', group: g.id }, sizing);
    }
    case 'group': {
      const g = d.need(t.group) as TabsNode;
      const at = t.index ?? g.children.length;
      if (node.kind === 'panel') {
        d.insert(g.id, node, at);
        d.setActive(g.id, node.instance);
        return g.id;
      }
      const act = d.active[node.id];
      node.children.forEach((c, k) => d.insert(g.id, d.need(c), at + k));
      d.remove(node.id);
      if (act !== undefined) d.setActive(g.id, act);
      return g.id;
    }
    case 'beside': {
      const n = d.need(t.node);
      // A new stack beside a zoned one is in that zone (`diseno-presentaciones.md`, 2).
      const zone = n.kind === 'tabs' ? n.zone : undefined;
      let grp = asGroup();
      if (zone !== undefined && grp.zone !== zone) {
        grp = { ...(d.need(grp.id) as TabsNode), zone };
        d.set(grp);
      }
      const parent = n.parent !== null ? d.get(n.parent) : undefined;
      if (parent?.kind === 'split' && parent.axis === t.axis) {
        const i = parent.children.indexOf(n.id);
        const at = t.side === 'end' ? i + 1 : i;
        const sizes = [...parent.sizes];
        let size: number;
        // Beside a collapsed group there is nothing to halve: the largest gives.
        if (sizing === 'auto' || (sizes[i] ?? 1) <= 0) {
          const big = sizes.indexOf(Math.max(...sizes));
          size = (sizes[big] ?? 1) / 2;
          sizes[big] = (sizes[big] ?? 1) - size;
        } else {
          size = (sizes[i] ?? 1) / 2;
          sizes[i] = (sizes[i] ?? 1) - size;
        }
        d.set({ ...parent, sizes });
        d.insert(parent.id, grp, at, size);
        if (sizing === 'distribute') {
          const p = d.need(parent.id) as SplitNode;
          const total = p.sizes.reduce((a, b) => a + b, 0);
          d.set({ ...p, sizes: p.sizes.map(() => total / p.sizes.length) });
        }
      } else {
        const sid = env.ids();
        const children = t.side === 'end' ? [n.id, grp.id] : [grp.id, n.id];
        const split: SplitNode = { kind: 'split', id: sid, parent: n.parent ?? '', axis: t.axis, children, sizes: [1, 1], basis: null };
        d.replace(n.id, split);
        d.set({ ...d.need(n.id), parent: sid } as LayoutNode);
        d.set({ ...d.need(grp.id), parent: sid } as LayoutNode);
      }
      return grp.id;
    }
    case 'float': {
      const grp = asGroup();
      addRoot(d, env, { type: 'floating', rect: t.rect ?? floatRect(d), z: nextZ(d) }, grp);
      return grp.id;
    }
    case 'window': {
      const grp = asGroup();
      addRoot(d, env, { type: 'window' }, grp);
      return grp.id;
    }
    case 'edge': {
      const grp = asGroup();
      const edge = d.roots
        .map((r) => d.get(r))
        .find((r): r is RootNode => r?.kind === 'root' && r.place.type === 'edge' && r.place.side === t.side);
      if (!edge) {
        addRoot(d, env, { type: 'edge', side: t.side }, grp);
        return grp.id;
      }
      const top = edge.children[0];
      if (top === undefined) {
        d.insert(edge.id, grp, 0);
        return grp.id;
      }
      const axis = edgeAxis(t.side);
      const c = d.need(top);
      if (c.kind === 'split' && c.axis === axis) d.insert(c.id, grp, c.children.length);
      else attach(d, env, grp, { kind: 'beside', node: c.id, axis, side: 'end' });
      return grp.id;
    }
    case 'root': {
      const grp = asGroup();
      d.insert(t.root, grp, 0);
      return grp.id;
    }
    case 'sheet': {
      const grp = asGroup();
      const sheet: SheetNode = { kind: 'sheet', id: env.ids(), parent: '', children: [grp.id], height: 'closed' };
      d.set(sheet);
      d.set({ ...(d.need(grp.id) as TabsNode), parent: sheet.id });
      addRoot(d, env, { type: 'sheet' }, sheet);
      openSheet(d, sheet.id, 'half');
      return grp.id;
    }
  }
}

/** Open one sheet at a height and close the others: one sheet open at a time (`diseno-presentaciones.md`, 7, A). */
export function openSheet(d: Draft, sheet: Id, height: SheetHeight): void {
  for (const n of d.all()) {
    if (n.kind === 'sheet' && n.id !== sheet && n.height !== 'closed') d.set({ ...n, height: 'closed' });
  }
  const s = d.need(sheet);
  if (s.kind === 'sheet' && s.height !== height) d.set({ ...s, height });
}

/** The sheet node a group sits in, if any. */
export function sheetOf(layout: Layout, group: Id): SheetNode | undefined {
  let n = layout.nodes[group];
  let guard = 0;
  while (n && n.parent !== null && guard++ < 1000) {
    n = layout.nodes[n.parent];
    if (n?.kind === 'sheet') return n;
  }
  return undefined;
}

/** Expand every collapsed part that hides a node, also in a locked layout: the user asked to see it. */
export function unfold(state: DockState, env: Env, node: Id): DockState {
  let s = state;
  let guard = 0;
  for (let at = foldedAt(s, env, node); at !== undefined && guard++ < 1000; at = foldedAt(s, env, node)) {
    const layout = activeLayout(s);
    const p = layout.nodes[layout.nodes[at]?.parent ?? ''];
    if (p?.kind === 'mosaic') s = openTile(s, env, p, at);
    else if (p?.kind === 'split') {
      const d = new Draft(layout);
      d.set(expandChild(layout, s.doc, env, p, p.children.indexOf(at)));
      s = withLayout(s, d.finish());
    } else break;
  }
  return s;
}

/**
 * Bring a group into view: what hides it collapsed expands; an auto-hidden
 * edge group peeks; a closed sheet opens at half height
 * (`diseno-presentaciones.md`, 7, hueco 26); the hosts of the docks it is in show.
 */
export function reveal(state: DockState, env: Env, group: Id): DockState {
  let s = revealHosts(state, env, group);
  const layout = activeLayout(s);
  const g = layout.nodes[group];
  if (g?.kind !== 'tabs') return s;
  const sh = sheetOf(layout, group);
  if (sh && sh.height === 'closed') {
    const d = new Draft(layout);
    openSheet(d, sh.id, 'half');
    s = commit(s, env, d);
  }
  if (g.autoHide && edgeRootOf(layout, group) && s.view.peek !== group) s = { ...s, view: { ...s.view, peek: group } };
  return s;
}

/** State whose doc has an instance added (used to check targets before it exists). */
export function withInstance(state: DockState, instance: Id, type: Id, version: number): DockState {
  if (state.doc.instances[instance]) return state;
  return {
    ...state,
    doc: { ...state.doc, instances: { ...state.doc.instances, [instance]: { type, stateVersion: version } } },
  };
}

/**
 * In one dock (the main one by default, windows and edges included): the
 * active group, then the others in reading order, skipping locked ones and
 * those `usable` leaves out. One in a mosaic stands for a place of its own at
 * the end, also when it is locked: it is a new group (`diseno-presentaciones.md`, 9, 14 and hueco 25).
 */
export function groupTargets(state: DockState, env: Env, usable: (g: TabsNode) => boolean = () => true, dock?: Id): Target[] {
  const layout = activeLayout(state);
  const out: Target[] = [];
  const here = dock ?? mainRoot(layout)?.id;
  const order = readingOrder(state, env).map((o) => o.group);
  // The dock of a host out of sight has no reading order: its groups in the order of its tree.
  const rest = dock !== undefined && !order.some((g) => dockRoot(layout, g)?.id === here) ? tabGroups(layout).map((g) => g.id) : order;
  const ids = [...(state.view.activeGroup ? [state.view.activeGroup] : []), ...rest].filter((id) => dockRoot(layout, id)?.id === here);
  for (const id of ids) {
    const g = layout.nodes[id];
    if (g?.kind !== 'tabs' || !usable(g)) continue;
    if (layout.nodes[g.parent]?.kind === 'mosaic') out.push({ kind: 'tile', mosaic: g.parent });
    if (!g.locked) out.push({ kind: 'group', group: g.id });
  }
  return out;
}

/**
 * Where a new or shown-but-unplaced instance goes by default. The dock of the
 * active group first, then each one outside it up to the main dock; in all of
 * them, the documents zone for documents; then, dock by dock, the active
 * group, the groups in reading order, skipping locked ones, the dock itself if
 * it is empty, and beside everything in it (`diseno-presentaciones.md`, 10, 12).
 * `within`: only in the dock of that host; null: only in the main dock.
 */
export function defaultTarget(state: DockState, env: Env, instance: Id, within?: Id | null): Target | undefined {
  const layout = activeLayout(state);
  const type = typeOfInstance(state, env, instance);
  const what: Movable = { instance };
  const opts = { ignoreLock: true };
  const ok = (t: Target): boolean => checkTarget(state, env, what, t, opts);
  const main = mainRoot(layout);
  const docks: RootNode[] = [];
  if (within != null) {
    const own = nestedRoot(layout, within);
    if (!own) return undefined;
    docks.push(own);
  } else {
    const active = state.view.activeGroup;
    const hosts = within === undefined && active !== null ? hostChain(layout, active) : [];
    for (const h of hosts) {
      const r = nestedRoot(layout, h);
      if (r) docks.push(r);
    }
    if (main) docks.push(main);
  }
  const cands: Target[] = [];
  if (type?.document) {
    for (const dock of docks) {
      const docs = tabGroups(layout).find((g) => g.role === 'documents' && dockRoot(layout, g.id)?.id === dock.id);
      if (docs && !docs.locked) cands.push({ kind: 'group', group: docs.id });
    }
  }
  for (const dock of docks) {
    const top = layout.nodes[dock.children[0] ?? ''];
    // A board takes a new widget in its first free spot, before any group outside it (`diseno-presentaciones.md`, 8, 2).
    if (top?.kind === 'grid') cands.push({ kind: 'cell', grid: top.id });
    if (top?.kind === 'mosaic' && top.children.length === 0) cands.push({ kind: 'tile', mosaic: top.id });
    cands.push(...groupTargets(state, env, undefined, dock.id));
    if (!top) cands.push({ kind: 'root', root: dock.id });
    else if (!layout.locked) cands.push({ kind: 'beside', node: top.id, axis: 'inline', side: 'end' });
  }
  if (within == null && !layout.locked) cands.push({ kind: 'float' });
  return cands.find(ok);
}

/**
 * Activating a layout: placed instances stay; document instances not in it go
 * to their default place in the main dock; the rest stay hidden (unplaced).
 * Every host has its dock. `from`: the arrangement before, for what was inside
 * a host (`diseno-presentaciones.md`, 10, huecos 49 y 51).
 */
export function reconcile(state: DockState, env: Env, from?: Layout, back?: Back): DockState {
  // In an undo, a dock that is missing is the one there is now: before any is made.
  let s = from && back ? bringOver(state, env, from, back) : state;
  s = ensureDocks(s, env);
  if (from && !back) s = ensureDocks(bringOver(s, env, from), env);
  for (const [id, inst] of Object.entries(s.doc.instances)) {
    if (panelNode(activeLayout(s), id)) continue;
    const type = env.types.get(inst.type);
    if (!type?.document || inst.migrationFailed) continue;
    const t = defaultTarget(s, env, id, null);
    if (!t) continue;
    const d = new Draft(activeLayout(s));
    const node: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance: id };
    d.set(node);
    attach(d, env, node, t, type.insert, type.board);
    const placed = commit(s, env, d);
    s = t.kind === 'tile' ? shareNew(s, placed, env, t.mosaic, type.insert) : placed;
    if (type.hostsDock) s = ensureDocks(s, env);
  }
  return s;
}

/** The edge root a group sits in, if any. */
export function edgeRootOf(layout: Layout, group: Id): RootNode | undefined {
  for (const r of rootsOf(layout)) {
    if (r.place.type !== 'edge') continue;
    let n = layout.nodes[group];
    let guard = 0;
    while (n && n.parent !== null && guard++ < 1000) n = layout.nodes[n.parent];
    if (n?.id === r.id) return r;
  }
  return undefined;
}

/** Board size hints of what moves: its type's, or those of the first panel of a group (`diseno-presentaciones.md`, 8, 3). */
export function boardHintsOf(state: DockState, env: Env, layout: Layout, what: Movable): BoardHints | undefined {
  if ('instance' in what) return typeOfInstance(state, env, what.instance)?.board;
  const g = layout.nodes[what.group];
  const first = g?.kind === 'tabs' ? layout.nodes[g.children[0] ?? ''] : undefined;
  return first?.kind === 'panel' ? typeOfInstance(state, env, first.instance)?.board : undefined;
}
