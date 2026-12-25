// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { Draft, groupOf, mainRoot, panelNode, rootOf, tabGroups } from '../model/nodes.ts';
import { closedHolds, closedInstances, subtree } from '../model/closed.ts';
import type { Cell, ClosedWindow, DockState, FloatOrigin, GridNode, Id, Layout, LayoutNode, PanelNode, Rect, RootNode, TabsNode } from '../model/types.ts';
import { dockRoot, hostAbove, outerRoot } from '../queries/levels.ts';
import { activeLayout, checkTarget, type Movable, type Target } from '../queries/targets.ts';
import { detachGroup } from './group.ts';
import { revealHosts } from './nested.ts';
import { floatingFromWindow, newWindowPlace, windowFromFloating } from '../model/windows.ts';
import { allows } from '../registry.ts';
import { attach, boardHintsOf, commit, edgeAxis, edgeRootOf, floatRect, groupTargets, openSheet, typeOfInstance, withLayout } from './ops.ts';
import { constraintOf, fitSizes, resizeChild, splitConstraints } from '../sizing.ts';
import { boardSize, hiddenWidgets, settle, type BoardSize } from '../model/board.ts';
import { reject, type Applied, type CommandOf, type Outcome } from './types.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

function rootNode(layout: Layout, id: Id): RootNode | undefined {
  const r = layout.nodes[id];
  return r?.kind === 'root' ? r : undefined;
}

function nextZ(layout: Layout): number {
  let z = 0;
  for (const r of layout.roots) {
    const n = layout.nodes[r];
    if (n?.kind === 'root' && n.place.type === 'floating') z = Math.max(z, n.place.z + 1);
  }
  return z;
}

/** Move a panel or a group to a target (the shared path of float, detach and dock). */
function moveTo(state: DockState, env: Env, what: Movable, t: Target, key: Applied['announce']['key']): Outcome {
  if (!checkTarget(state, env, what, t)) return reject('invalid-target');
  const layout = activeLayout(state);
  const d = new Draft(layout);
  let node: PanelNode | TabsNode;
  let insert: import("../registry.ts").InsertSizing | undefined;
  const board = boardHintsOf(state, env, layout, what);
  if ('instance' in what) {
    const p = panelNode(layout, what.instance);
    if (!p) return reject('missing');
    d.detach(p.id);
    const { hidden: _h, ...shown } = p;
    node = shown;
    d.set(node);
    insert = typeOfInstance(state, env, what.instance)?.insert;
  } else {
    const g = layout.nodes[what.group];
    if (g?.kind !== 'tabs') return reject('missing');
    // A zoned stack leaves its zone behind (`diseno-presentaciones.md`, 2).
    detachGroup(d, env, g);
    node = d.need(g.id) as TabsNode;
  }
  const group = attach(d, env, node, t, insert, board);
  const s = commit(state, env, d);
  return done({ ...s, view: { ...s.view, activeGroup: group } }, key, { group, target: t.kind });
}

/** Where something comes from, for «Dock» to put it back (`diseno-presentaciones.md`, 5, A). */
function originOf(layout: Layout, what: Movable): FloatOrigin | undefined {
  let g: LayoutNode | undefined;
  if ('instance' in what) {
    const p = panelNode(layout, what.instance);
    if (!p) return undefined;
    const parent = layout.nodes[p.parent];
    if (parent?.kind === 'stack') return { kind: 'stack', stack: parent.id, index: parent.children.indexOf(p.id) };
    if (parent?.kind === 'tabs' && parent.children.length > 1) return { kind: 'group', group: parent.id, index: parent.children.indexOf(p.id) };
    g = parent;
  } else g = layout.nodes[what.group];
  if (g?.kind !== 'tabs') return undefined;
  // A zone stays when its last stack leaves.
  if (g.zone !== undefined) {
    const dock = dockRoot(layout, g.id);
    return { kind: 'zone', zone: g.zone, ...(dock?.place.type === 'nested' ? { root: dock.id } : {}) };
  }
  const parent = g.parent !== null ? layout.nodes[g.parent] : undefined;
  if (parent?.kind === 'split') {
    const i = parent.children.indexOf(g.id);
    const next = parent.children[i + 1];
    const prev = parent.children[i - 1];
    const total = parent.sizes.reduce((a, b) => a + b, 0);
    const share = total > 0 ? { share: (parent.sizes[i] ?? 0) / total } : {};
    if (next !== undefined) return { kind: 'beside', node: next, axis: parent.axis, side: 'start', ...share };
    if (prev !== undefined) return { kind: 'beside', node: prev, axis: parent.axis, side: 'end', ...share };
  }
  if (parent?.kind === 'grid') return { kind: 'cell', grid: parent.id, cell: parent.cells[parent.children.indexOf(g.id)] as Cell };
  if (parent?.kind === 'mosaic') {
    const i = parent.children.indexOf(g.id);
    const next = parent.children[i + 1];
    const prev = parent.children[i - 1];
    const near = next !== undefined ? { group: next, side: 'start' as const } : prev !== undefined ? { group: prev, side: 'end' as const } : undefined;
    return { kind: 'tile', mosaic: parent.id, index: i, ...(near ? { near } : {}) };
  }
  if (parent?.kind === 'root') return { kind: 'root', root: parent.id };
  return undefined;
}

/**
 * The target an origin stands for now. «Beside» a group that is in a mosaic
 * since is a place before or after it; a place in a mosaic that is gone, beside
 * the group that was next to it (`diseno-presentaciones.md`, 9, hueco 46).
 */
function originTarget(layout: Layout, o: Exclude<FloatOrigin, { kind: 'stack' }>): Target | undefined {
  if (o.kind === 'tile') {
    const m = layout.nodes[o.mosaic];
    if (m?.kind === 'mosaic') return { kind: 'tile', mosaic: m.id, index: Math.min(o.index, m.children.length) };
    return o.near ? originTarget(layout, { kind: 'beside', node: o.near.group, axis: 'inline', side: o.near.side }) : undefined;
  }
  if (o.kind === 'beside') {
    const m = layout.nodes[layout.nodes[o.node]?.parent ?? ''];
    if (m?.kind === 'mosaic') return { kind: 'tile', mosaic: m.id, index: m.children.indexOf(o.node) + (o.side === 'end' ? 1 : 0) };
    const { share: _share, ...target } = o;
    return target;
  }
  return o;
}

export function float(state: DockState, env: Env, c: CommandOf<'window.float'>): Outcome {
  const layout = activeLayout(state);
  const origin = originOf(layout, c.what);
  const r = moveTo(state, env, c.what, c.rect ? { kind: 'float', rect: c.rect } : { kind: 'float' }, 'window.float');
  if (!r.ok || !origin) return r;
  // Keep the origin on the new window's root.
  const l2 = activeLayout(r.state);
  const group = r.state.view.activeGroup;
  const root = group ? l2.nodes[rootOf(l2, group) ?? ''] : undefined;
  if (root?.kind !== 'root' || root.place.type !== 'floating') return r;
  const d = new Draft(l2);
  d.set({ ...root, place: { ...root.place, origin } });
  return { ...r, state: commit(r.state, env, d) };
}

/** The window's tab groups, in reading order. */
function groupsIn(layout: Layout, root: Id): TabsNode[] {
  return tabGroups(layout).filter((g) => rootOf(layout, g.id) === root);
}

/** Where a group goes when its origin is gone: as new panels would, never back into the same window. */
function fallbackTarget(state: DockState, env: Env, group: Id, root: Id): Target | undefined {
  const layout = activeLayout(state);
  const g = layout.nodes[group];
  if (g?.kind !== 'tabs') return undefined;
  const what: Movable = { group };
  const elsewhere = (id: Id): boolean => outerRoot(layout, id)?.id !== root;
  const usable = (x: TabsNode): boolean => !x.locked && elsewhere(x.id);
  const cands: Target[] = [];
  const docsOnly = g.children.every((c) => {
    const p = layout.nodes[c];
    return p?.kind === 'panel' && !!typeOfInstance(state, env, p.instance)?.document;
  });
  const docs = tabGroups(layout).find((x) => x.role === 'documents' && hostAbove(layout, x.id) === undefined);
  if (docsOnly && docs && usable(docs)) cands.push({ kind: 'group', group: docs.id });
  cands.push(...groupTargets(state, env, (x) => elsewhere(x.id)));
  const main = mainRoot(layout);
  const empty = layout.nodes[main?.children[0] ?? ''];
  if (empty?.kind === 'mosaic' && empty.children.length === 0) cands.unshift({ kind: 'tile', mosaic: empty.id });
  if (main && main.children.length === 0) cands.push({ kind: 'root', root: main.id });
  const top = main?.children[0];
  if (top !== undefined) cands.push({ kind: 'beside', node: top, axis: 'inline', side: 'end' });
  return cands.find((t) => checkTarget(state, env, what, t));
}

/**
 * The split a group docked into: the group at the share it had, as far as its
 * siblings can give, and no child under its minimum once measured. Halving the
 * neighbour left it under its minimum (reported from titulus, 2026-12-25).
 */
function settleDocked(state: DockState, env: Env, group: Id, share: number | undefined): DockState {
  const l = activeLayout(state);
  const parent = l.nodes[l.nodes[group]?.parent ?? ''];
  if (parent?.kind !== 'split') return state;
  const i = parent.children.indexOf(group);
  const cons = splitConstraints(l, state.doc, env, parent);
  let sizes: number[];
  if (parent.basis === null) {
    // Not measured yet, the sizes are proportions: limits in px do not apply.
    const free = cons.map((c) => ({ ...c, min: 0, max: Infinity }));
    sizes = [...parent.sizes];
    if (share !== undefined) sizes = resizeChild(sizes, free, i, share * sizes.reduce((a, b) => a + b, 0) - (sizes[i] ?? 0));
  } else {
    // From the px it shows, which are within every limit, to its share of them.
    sizes = fitSizes(parent.sizes, cons, parent.basis);
    if (share !== undefined) sizes = resizeChild(sizes, cons, i, share * parent.basis - (sizes[i] ?? 0));
  }
  const d = new Draft(l);
  d.set({ ...parent, sizes });
  return commit(state, env, d);
}

/** «Dock»: the window's content back where it came from (`diseno-presentaciones.md`, 5, A). */
export function dockBack(state: DockState, env: Env, c: CommandOf<'window.dock'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'floating') return reject('missing');
  const groups = groupsIn(layout, r.id);
  if (groups.length === 0) return reject('missing');
  const origin = r.place.origin;

  // Back into an accordion stack: the panels go in where they were, as the app placed them.
  const stack = origin?.kind === 'stack' ? layout.nodes[origin.stack] : undefined;
  if (origin?.kind === 'stack' && stack?.kind === 'stack') {
    const d = new Draft(layout);
    let at = origin.index;
    let first: Id | undefined;
    for (const g of groups)
      for (const c of g.children) {
        const p = d.need(c);
        if (p.kind !== 'panel') continue;
        first ??= p.instance;
        d.detach(p.id);
        d.insert(stack.id, p, at++);
      }
    return done(revealHosts(commit(state, env, d), env, stack.id), 'window.dock', { root: r.id, ...(first !== undefined ? { instance: first } : {}), target: 'group' });
  }

  const fromOrigin = origin === undefined || origin.kind === 'stack' ? undefined : originTarget(layout, origin);
  let s = state;
  let landed: Id | undefined;
  let kind: Target['kind'] | undefined;
  for (const g of groups) {
    // After the first, the others join the group it landed in.
    let t: Target | undefined = landed ? { kind: 'group', group: landed } : fromOrigin;
    // Its own place passes even where the presentation offers no such target (fixed): the app had it there.
    if (!t || !checkTarget(s, env, { group: g.id }, t, { ignoreFilter: !landed })) t = fallbackTarget(s, env, g.id, r.id);
    if (!t) return reject('invalid-target');
    const l = activeLayout(s);
    const d = new Draft(l);
    d.detach(g.id);
    const at = attach(d, env, d.need(g.id) as TabsNode, t, undefined, boardHintsOf(s, env, l, { group: g.id }));
    s = commit(s, env, d);
    if (!landed && t.kind === 'beside') s = settleDocked(s, env, at, t === fromOrigin && origin?.kind === 'beside' ? origin.share : undefined);
    landed ??= at;
    kind ??= t.kind;
  }
  if (landed !== undefined && hostAbove(activeLayout(s), landed) !== undefined) s = revealHosts(s, env, landed);
  return done({ ...s, view: { ...s.view, activeGroup: landed ?? null } }, 'window.dock', { root: r.id, ...(landed ? { group: landed } : {}), ...(kind ? { target: kind } : {}) });
}

export function setRect(state: DockState, env: Env, c: CommandOf<'window.setRect'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || (r.place.type !== 'floating' && r.place.type !== 'window')) return reject('missing');
  const d = new Draft(layout);
  d.set({ ...r, place: { ...r.place, rect: c.rect } });
  return done(commit(state, env, d), 'window.setRect', { root: c.root });
}

export function raise(state: DockState, env: Env, c: CommandOf<'window.raise'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'floating') return reject('missing');
  const z = nextZ(layout);
  if (r.place.z === z - 1) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...r, place: { ...r.place, z } });
  return done(commit(state, env, d), 'window.raise', { root: c.root });
}

export function detach(state: DockState, env: Env, c: CommandOf<'window.detach'>): Outcome {
  const layout = activeLayout(state);
  if (!('root' in c.what)) {
    const origin = originOf(layout, c.what);
    const r = moveTo(state, env, c.what, { kind: 'window' }, 'window.detach');
    if (!r.ok) return r;
    // Keep where it came from and where it opened (`diseno-presentaciones.md`, 6, A).
    const l2 = activeLayout(r.state);
    const group = r.state.view.activeGroup;
    const root = group ? l2.nodes[rootOf(l2, group) ?? ''] : undefined;
    if (root?.kind !== 'root' || root.place.type !== 'window') return r;
    const d = new Draft(l2);
    d.set({ ...root, place: newWindowPlace(c.rect, origin) });
    return { ...r, state: commit(r.state, env, d), announce: { ...r.announce, params: { ...r.announce.params, root: root.id } } as Applied['announce'] };
  }
  const r = rootNode(layout, c.what.root);
  if (!r || r.place.type !== 'floating') return reject('invalid', 'only a floating window can be detached as a whole');
  const main = layout.roots.map((x) => layout.nodes[x]).find((x) => x?.kind === 'root' && x.place.type === 'main') as RootNode | undefined;
  if (!main || !env.presentations.get(main.presentation)?.windows) return reject('presentation');
  // The type's float permission covers separate windows too (`diseno-nucleo.md`, 5).
  for (const g of groupsIn(layout, r.id))
    for (const ch of g.children) {
      const p = layout.nodes[ch];
      if (p?.kind === 'panel' && !allows(typeOfInstance(state, env, p.instance), 'float')) return reject('not-allowed');
    }
  const d = new Draft(layout);
  d.set({ ...r, place: windowFromFloating(r.place, c.rect) });
  return done(commit(state, env, d), 'window.detach', { root: r.id });
}

/**
 * Back to the main window as a floating window, at its floating rect, keeping
 * where it was on the screen. Allowed while locked: closing a window from the
 * system cannot be refused (`diseno-presentaciones.md`, 6, C).
 */
export function attachBack(state: DockState, env: Env, c: CommandOf<'window.attach'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'window') return reject('missing');
  const d = new Draft(layout);
  d.set({ ...r, place: floatingFromWindow(r.place, nextZ(layout), false, floatRect(d)) });
  const floated = commit(state, env, d);
  if (c.back === 'place' && !layout.locked) {
    const back = dockBack(floated, env, { type: 'window.dock', root: r.id });
    // Said as «Dock» says it: where it went.
    if (back.ok) return back;
  }
  return done(floated, 'window.attach', { root: r.id });
}

/**
 * «Reopen»: a floating window that was a separate window, open as one again
 * where it was; or one put back in its place, whose panels leave it for a
 * window as it was.
 */
export function reopen(state: DockState, env: Env, c: CommandOf<'window.reopen'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r) {
    const rec = layout.closed?.find((x) => x.root === c.root);
    return rec && closedHolds(layout, rec) ? reopenClosed(state, env, rec, c.rect) : reject('missing');
  }
  if (r.place.type !== 'floating' || !r.place.wasWindow) return reject('missing');
  const d = new Draft(layout);
  d.set({ ...r, place: windowFromFloating(r.place, c.rect) });
  return done(commit(state, env, d), 'window.reopen', { root: r.id });
}

/**
 * A closed window's panels out of where they are, into its window as it was:
 * its splits and groups, at its place on the screen. Where they were now is
 * kept, for closing it to bring them back there.
 */
function reopenClosed(state: DockState, env: Env, rec: ClosedWindow, rect: Rect | undefined): Outcome {
  const layout = activeLayout(state);
  const root = rec.nodes[rec.root];
  if (root?.kind !== 'root' || root.place.type !== 'floating') return reject('missing');
  const insts = closedInstances(rec);
  const first = insts[0] as Id;
  const now = groupOf(layout, first);
  const whole =
    !!now &&
    now.children.length === insts.length &&
    now.children.every((ch) => {
      const p = layout.nodes[ch];
      return p?.kind === 'panel' && insts.includes(p.instance);
    });
  const origin = originOf(layout, whole && now ? { group: now.id } : { instance: first });
  const d = new Draft(layout);
  for (const i of insts) {
    const p = panelNode(layout, i);
    if (!p) return reject('missing');
    d.detach(p.id);
    d.remove(p.id);
  }
  // Its ids as they were, unless something took one since.
  const map = new Map<Id, Id>();
  for (const id of Object.keys(rec.nodes)) map.set(id, d.has(id) ? env.ids() : id);
  const to = (id: Id): Id => map.get(id) ?? id;
  for (const n of Object.values(rec.nodes)) {
    const moved = { ...n, id: to(n.id), parent: n.parent === null ? null : to(n.parent) } as LayoutNode;
    d.set('children' in moved ? ({ ...moved, children: moved.children.map(to) } as LayoutNode) : moved);
  }
  const { origin: _o, ...floating } = root.place;
  const place = windowFromFloating(floating, rect);
  const id = to(rec.root);
  d.set({ ...root, id, parent: null, children: root.children.map(to), place: origin ? { ...place, origin } : place });
  d.roots = [...d.roots, id];
  for (const n of Object.values(rec.nodes)) {
    if (n.kind !== 'tabs') continue;
    const shown = n.children.map((ch) => rec.nodes[ch]).find((p): p is PanelNode => p?.kind === 'panel' && !p.hidden);
    if (shown) d.setActive(to(n.id), shown.instance);
  }
  // The record goes with the cleanup: its root is in the layout again.
  return done(commit(state, env, d), 'window.reopen', { root: id });
}

/**
 * Separate windows that came back floating because they could not stay open,
 * back in their place instead, kept for «Reopen» (`closedWindow: 'place'`,
 * reported from titulus, 2026-12-25). Not while the layout is locked; one that
 * finds no place stays floating. Neither a step of its own nor said: it stands
 * where coming back floating stood.
 */
export function placeClosed(state: DockState, env: Env, roots: readonly Id[]): DockState {
  if (activeLayout(state).locked) return state;
  let s = state;
  for (const id of roots) {
    const before = activeLayout(s);
    const r = rootNode(before, id);
    if (!r || r.place.type !== 'floating' || !r.place.wasWindow) continue;
    const nodes = subtree(before, id);
    const out = dockBack(s, env, { type: 'window.dock', root: id });
    if (!out.ok) continue;
    const after = activeLayout(out.state);
    const rec0: ClosedWindow = { root: id, nodes, into: '' };
    const p = panelNode(after, closedInstances(rec0)[0] ?? '');
    const into = p ? outerRoot(after, p.id)?.id : undefined;
    if (into === undefined) {
      s = { ...out.state, view: { ...out.state.view, activeGroup: s.view.activeGroup } };
      continue;
    }
    const closed = [...(after.closed ?? []).filter((x) => x.root !== id), { ...rec0, into }];
    s = withLayout({ ...out.state, view: { ...out.state.view, activeGroup: s.view.activeGroup } }, { ...after, closed });
  }
  return s;
}

export function screen(state: DockState, env: Env, c: CommandOf<'window.screen'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'window') return reject('missing');
  const { screen: _s, ...place } = r.place;
  const d = new Draft(layout);
  d.set({ ...r, place: c.screen === null ? place : { ...place, screen: c.screen } });
  return done(commit(state, env, d), 'window.screen', { root: r.id, value: c.screen ?? '' });
}

export function onTop(state: DockState, env: Env, c: CommandOf<'window.onTop'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'window') return reject('missing');
  if (!!r.place.onTop === c.onTop) return reject('no-change');
  const { onTop: _o, ...place } = r.place;
  const d = new Draft(layout);
  d.set({ ...r, place: c.onTop ? { ...place, onTop: true } : place });
  return done(commit(state, env, d), 'window.onTop', { root: r.id, value: c.onTop });
}

export function dockEdge(state: DockState, env: Env, c: CommandOf<'edge.dock'>): Outcome {
  const layout = activeLayout(state);
  const g = layout.nodes[c.group];
  if (g?.kind !== 'tabs') return reject('missing');
  const r = moveTo(state, env, { group: c.group }, { kind: 'edge', side: c.side }, 'edge.dock');
  if (!r.ok) return r;
  // Docked open, or hidden in the edge in the same step (`diseno-presentaciones.md`, 7, C).
  const hide = !!c.autoHide;
  const l2 = activeLayout(r.state);
  const g2 = l2.nodes[c.group];
  let s = r.state;
  if (g2?.kind === 'tabs' && !!g2.autoHide !== hide) {
    const d = new Draft(l2);
    if (hide) d.set({ ...g2, autoHide: true });
    else {
      const { autoHide: _a, ...rest } = g2;
      d.set(rest);
    }
    s = commit(r.state, env, d);
  }
  if (s.view.peek === c.group && !hide) s = { ...s, view: { ...s.view, peek: null } };
  return done(s, 'edge.dock', { group: c.group, value: c.side });
}

/** Thickness of a docked edge, never below what its content needs (`diseno-presentaciones.md`, 7, B and hueco 25). */
export function edgeSize(state: DockState, env: Env, c: CommandOf<'edge.size'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (r?.place.type !== 'edge') return reject('missing');
  if (!Number.isFinite(c.size) || c.size <= 0) return reject('invalid');
  const top = r.children[0];
  const axis = edgeAxis(r.place.side) === 'inline' ? 'block' : 'inline';
  const min = top !== undefined ? constraintOf(layout, state.doc, env, top, axis).min : 0;
  const size = Math.round(Math.max(min, c.size));
  if (r.place.size === size) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...r, place: { ...r.place, size } });
  return done(commit(state, env, d), 'edge.size', { root: r.id, value: size });
}

export function autoHide(state: DockState, env: Env, c: CommandOf<'edge.autoHide'>): Outcome {
  const layout = activeLayout(state);
  const g = layout.nodes[c.group];
  if (g?.kind !== 'tabs') return reject('missing');
  if (!edgeRootOf(layout, c.group)) return reject('invalid', 'the group is not in an edge');
  if (!!g.autoHide === c.autoHide) return reject('no-change');
  const d = new Draft(layout);
  if (c.autoHide) d.set({ ...g, autoHide: true });
  else {
    const { autoHide: _a, ...rest } = g;
    d.set(rest);
  }
  const s = commit(state, env, d);
  const view = !c.autoHide && s.view.peek === c.group ? { ...s.view, peek: null } : s.view;
  return done({ ...s, view }, 'edge.autoHide', { group: c.group, value: c.autoHide });
}

export function peek(state: DockState, _env: Env, c: CommandOf<'edge.peek'>): Outcome {
  if (state.view.peek === c.group) return reject('no-change');
  if (c.group !== null) {
    const layout = activeLayout(state);
    const g = layout.nodes[c.group];
    if (g?.kind !== 'tabs' || !g.autoHide || !edgeRootOf(layout, c.group)) return reject('invalid', 'only auto-hidden edge groups peek');
  }
  return done({ ...state, view: { ...state.view, peek: c.group } }, 'edge.peek', c.group ? { group: c.group, value: true } : { value: false });
}

export function sheetHeight(state: DockState, env: Env, c: CommandOf<'sheet.height'>): Outcome {
  const layout = activeLayout(state);
  const s = layout.nodes[c.sheet];
  if (s?.kind !== 'sheet') return reject('missing');
  if (s.height === c.height) return reject('no-change');
  const d = new Draft(layout);
  if (c.height === 'closed') d.set({ ...s, height: 'closed' });
  else openSheet(d, s.id, c.height);
  const group = s.children[0];
  return done(commit(state, env, d), 'sheet.height', { value: c.height, ...(group !== undefined ? { group } : {}) });
}

function gridSlot(layout: Layout, node: Id): { grid: GridNode; index: number } | undefined {
  const n = layout.nodes[node];
  const g = n?.parent ? layout.nodes[n.parent] : undefined;
  return g?.kind === 'grid' ? { grid: g, index: g.children.indexOf(node) } : undefined;
}

/** Size limits of a widget: those of the type of its panel (`diseno-presentaciones.md`, 8, 3). */
export function widgetSize(state: DockState, env: Env, layout: Layout, widget: Id, columns: number): BoardSize {
  const g = layout.nodes[widget];
  const first = g?.kind === 'tabs' ? layout.nodes[g.children[0] ?? ''] : undefined;
  const type = first?.kind === 'panel' ? typeOfInstance(state, env, first.instance) : undefined;
  return boardSize(type?.board, columns);
}

/** Put one widget's cell where asked; what it overlaps goes down (mykl, 2026-12-12). */
function placed(state: DockState, env: Env, layout: Layout, slot: { grid: GridNode; index: number }, cell: Cell): DockState {
  const cells = [...slot.grid.cells];
  cells[slot.index] = cell;
  const d = new Draft(layout);
  d.set({ ...slot.grid, cells: settle({ ...slot.grid, cells }, slot.index, hiddenWidgets(slot.grid, (k) => layout.nodes[k])) });
  return commit(state, env, d);
}

export function gridMove(state: DockState, env: Env, c: CommandOf<'grid.move'>): Outcome {
  const layout = activeLayout(state);
  const slot = gridSlot(layout, c.node);
  if (!slot) return reject('missing');
  const cur = slot.grid.cells[slot.index] as Cell;
  const col = Math.max(0, Math.min(Math.round(c.col), slot.grid.columns - cur.cols));
  const row = Math.max(0, Math.round(c.row));
  // `edge`: it is already against the board's edge on that side (`diseno-presentaciones.md`, 8, hueco 18).
  if (col === cur.col && row === cur.row) return reject('no-change', 'edge');
  const s = placed(state, env, layout, slot, { ...cur, col, row });
  return done(s, 'grid.move', { group: c.node, value: `${col},${row}` });
}

export function gridResize(state: DockState, env: Env, c: CommandOf<'grid.resize'>): Outcome {
  const layout = activeLayout(state);
  const slot = gridSlot(layout, c.node);
  if (!slot) return reject('missing');
  const cur = slot.grid.cells[slot.index] as Cell;
  const lim = widgetSize(state, env, layout, c.node, slot.grid.columns);
  const cols = Math.max(lim.minCols, Math.min(Math.round(c.cols), lim.maxCols, slot.grid.columns - cur.col));
  const rows = Math.max(lim.minRows, Math.min(Math.round(c.rows), lim.maxRows));
  // `limit`: the type's limit or the board's edge (`diseno-presentaciones.md`, 8, hueco 18).
  if (cols === cur.cols && rows === cur.rows) return reject('no-change', 'limit');
  const s = placed(state, env, layout, slot, { ...cur, cols, rows });
  return done(s, 'grid.resize', { group: c.node, value: `${cols}x${rows}` });
}


