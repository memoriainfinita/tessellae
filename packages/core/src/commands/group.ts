// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { Draft, rootOf } from '../model/nodes.ts';
import type { DockState, Id, Layout, PanelNode, TabGroup, TabsNode } from '../model/types.ts';
import { hostChain, nestedDockIn } from '../queries/levels.ts';
import { activeLayout, checkTarget } from '../queries/targets.ts';
import { isKnown } from '../queries/view.ts';
import { lastOfZone } from '../cleanup.ts';
import { tileParams } from './mosaic.ts';
import { revealHosts } from './nested.ts';
import { attach, boardHintsOf, commit, unfold } from './ops.ts';
import { reject, type Applied, type CommandOf, type Outcome } from './types.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

function groupNode(layout: Layout, id: Id): TabsNode | undefined {
  const g = layout.nodes[id];
  return g?.kind === 'tabs' ? g : undefined;
}

/**
 * Detach a tab group to move it elsewhere. Its zone stays behind: the last
 * stack of a zone leaves an empty one with its name and role, and the
 * documents role passes to another stack of the zone.
 */
export function detachGroup(d: Draft, env: Env, g: TabsNode): void {
  if (lastOfZone(d, g)) {
    // The zone stays: an empty stack keeps its place, its name and its role.
    const keep: TabsNode = { kind: 'tabs', id: env.ids(), parent: g.parent, children: [], zone: g.zone as string, ...(g.role ? { role: g.role } : {}) };
    d.replace(g.id, keep);
    // The moved stack leaves both behind; beside a zoned stack it takes that zone.
    const { role: _r, zone: _z, ...plain } = d.need(g.id) as TabsNode;
    d.set(plain);
    return;
  }
  d.detach(g.id);
  if (g.zone !== undefined) {
    // The documents role stays in its zone, with another stack of it; new documents keep opening there.
    if (g.role === 'documents') {
      const dock = nestedDockIn(d, g.parent);
      const heir = d.all().find((x): x is TabsNode => x.kind === 'tabs' && x.id !== g.id && x.zone === g.zone && nestedDockIn(d, x.id) === dock);
      if (heir) d.set({ ...heir, role: 'documents' });
    }
    const { role: _r, zone: _z, ...plain } = d.need(g.id) as TabsNode;
    d.set(plain);
  }
}

export function moveGroup(state: DockState, env: Env, c: CommandOf<'group.move'>): Outcome {
  const layout = activeLayout(state);
  const g = groupNode(layout, c.group);
  if (!g) return reject('missing');
  if (!checkTarget(state, env, { group: c.group }, c.to)) return reject('invalid-target');
  const d = new Draft(layout);
  detachGroup(d, env, g);
  const landed = attach(d, env, d.need(g.id) as TabsNode, c.to, undefined, boardHintsOf(state, env, layout, { group: g.id }));
  const s = revealHosts(commit(state, env, d), env, landed);
  const zone = c.to.kind === 'zone' ? c.to.zone : (s.doc.layouts[s.view.layout]?.nodes[landed] as TabsNode | undefined)?.zone;
  return done({ ...s, view: { ...s.view, activeGroup: landed } }, 'group.move', { group: landed, target: c.to.kind, ...(zone !== undefined ? { zone } : {}), ...(c.to.kind === 'tile' ? tileParams(s, env, landed) : {}) });
}

export function maximize(state: DockState, env: Env, c: CommandOf<'group.maximize'>): Outcome {
  const layout = activeLayout(state);
  if (c.group !== null && !groupNode(layout, c.group)) return reject('missing');
  // Each dock has its own: the nested ones in their root, the main one in the layout (`diseno-presentaciones.md`, 10, 11).
  const at = layout.nodes[(c.group !== null ? rootOf(layout, c.group) : c.root) ?? ''];
  if (c.group === null && c.root !== undefined && at?.kind !== 'root') return reject('missing');
  const nested = at?.kind === 'root' && at.place.type === 'nested' ? at : undefined;
  if (((nested ? nested.maximized : layout.maximized) ?? null) === c.group) return reject('no-change');
  let s: DockState;
  if (nested) {
    const { maximized: _m, ...rest } = nested;
    const d = new Draft(layout);
    d.set(c.group === null ? rest : { ...rest, maximized: c.group });
    s = commit(state, env, d);
  } else if (c.group === null) {
    const { maximized: _m, ...rest } = layout;
    s = commit(state, env, new Draft(rest));
  } else s = commit(state, env, new Draft(layout), { maximized: c.group });
  if (c.group === null) return done(s, 'group.maximize', { value: false });
  return done(revealHosts(s, env, c.group), 'group.maximize', { group: c.group, value: true });
}

export function focusMode(state: DockState, env: Env, c: CommandOf<'group.focusMode'>): Outcome {
  const layout = activeLayout(state);
  if (!!layout.focusMode === c.on) return reject('no-change');
  const s = commit(state, env, new Draft(layout), { focusMode: c.on });
  // The active group fills the root: it cannot stay collapsed.
  const active = state.view.activeGroup;
  return done(c.on && active ? unfold(s, env, active) : s, 'group.focusMode', { value: c.on });
}

function editGroup(state: DockState, env: Env, id: Id, edit: (g: TabsNode) => TabsNode | null): DockState | null {
  const layout = activeLayout(state);
  const g = groupNode(layout, id);
  if (!g) return null;
  const next = edit(g);
  if (!next || next === g) return null;
  const d = new Draft(layout);
  d.set(next);
  return commit(state, env, d);
}

export function lock(state: DockState, env: Env, c: CommandOf<'group.lock'>): Outcome {
  const g = groupNode(activeLayout(state), c.group);
  if (!g) return reject('missing');
  if (!!g.locked === c.locked) return reject('no-change');
  const s = editGroup(state, env, c.group, (x) => {
    if (c.locked) return { ...x, locked: true };
    const { locked: _l, ...rest } = x;
    return rest;
  });
  return s ? done(s, 'group.lock', { group: c.group, value: c.locked }) : reject('no-change');
}

export function header(state: DockState, env: Env, c: CommandOf<'group.header'>): Outcome {
  const g = groupNode(activeLayout(state), c.group);
  if (!g) return reject('missing');
  if ((g.header ?? 'block-start') === c.position) return reject('no-change');
  const s = editGroup(state, env, c.group, (x) => ({ ...x, header: c.position }));
  return s ? done(s, 'group.header', { group: c.group, value: c.position }) : reject('no-change');
}

export function singleTab(state: DockState, env: Env, c: CommandOf<'group.singleTab'>): Outcome {
  const g = groupNode(activeLayout(state), c.group);
  if (!g) return reject('missing');
  if (!!g.singleTab === c.on) return reject('no-change');
  const s = editGroup(state, env, c.group, (x) => {
    if (c.on) return { ...x, singleTab: true };
    const { singleTab: _s, ...rest } = x;
    return rest;
  });
  return s ? done(s, 'group.singleTab', { group: c.group, value: c.on }) : reject('no-change');
}

/** Tabs a user can reach in a group: placed, not hidden, known. */
function reachableTabs(state: DockState, env: Env, layout: Layout, g: TabsNode): Id[] {
  return g.children.flatMap((c) => {
    const p = layout.nodes[c];
    return p?.kind === 'panel' && !p.hidden && isKnown(state, env, p.instance) ? [p.instance] : [];
  });
}

function activateIn(state: DockState, env: Env, group: Id, pick: (tabs: Id[], cur: number) => number, key: 'group.tab' | 'group.nextTab' | 'group.prevTab'): Outcome {
  const layout = activeLayout(state);
  const g = groupNode(layout, group);
  if (!g) return reject('missing');
  const tabs = reachableTabs(state, env, layout, g);
  if (!tabs.length) return reject('missing');
  const cur = tabs.indexOf(layout.active[g.id] ?? '');
  const i = pick(tabs, cur);
  const instance = tabs[i];
  if (instance === undefined) return reject('missing');
  const d = new Draft(layout);
  d.setActive(g.id, instance);
  const set = commit(state, env, d);
  const s = hostChain(layout, g.id).length ? revealHosts(set, env, g.id) : set;
  return done({ ...s, view: { ...s.view, activeGroup: g.id } }, key, { group: g.id, instance, index: i });
}

export function tab(state: DockState, env: Env, c: CommandOf<'group.tab'>): Outcome {
  return activateIn(state, env, c.group, () => c.index, 'group.tab');
}

export function nextTab(state: DockState, env: Env, c: CommandOf<'group.nextTab'>): Outcome {
  return activateIn(state, env, c.group, (t, cur) => (cur + 1) % t.length, 'group.nextTab');
}

export function prevTab(state: DockState, env: Env, c: CommandOf<'group.prevTab'>): Outcome {
  return activateIn(state, env, c.group, (t, cur) => (cur <= 0 ? t.length - 1 : cur - 1), 'group.prevTab');
}

function instancesOf(layout: Layout, g: TabsNode): Id[] {
  return g.children.flatMap((c) => {
    const p = layout.nodes[c];
    return p?.kind === 'panel' ? [p.instance] : [];
  });
}

export function createTabGroup(state: DockState, env: Env, c: CommandOf<'tabGroup.create'>): Outcome {
  const layout = activeLayout(state);
  const g = groupNode(layout, c.group);
  if (!g) return reject('missing');
  const present = instancesOf(layout, g);
  const members = present.filter((i) => c.members.includes(i));
  if (!members.length || members.length !== new Set(c.members).size) return reject('invalid', 'members must be tabs of the group');
  const id = env.ids();
  const others = (g.tabGroups ?? []).map((t) => ({ ...t, members: t.members.filter((m) => !members.includes(m)) }));
  // Members become adjacent, starting at the first one.
  const panels = g.children.map((ch) => layout.nodes[ch] as PanelNode);
  const firstAt = panels.findIndex((p) => members.includes(p.instance));
  const inGroup = panels.filter((p) => members.includes(p.instance));
  const rest = panels.filter((p) => !members.includes(p.instance));
  const before = rest.filter((p) => panels.indexOf(p) < firstAt);
  const after = rest.filter((p) => panels.indexOf(p) > firstAt);
  const children = [...before, ...inGroup, ...after].map((p) => p.id);
  const tg: TabGroup = { id, name: c.name, color: c.color, members };
  const d = new Draft(layout);
  d.set({ ...g, children, tabGroups: [...others, tg] });
  return done(commit(state, env, d), 'tabGroup.create', { group: g.id, value: id });
}

function editTabGroup(state: DockState, env: Env, group: Id, tg: Id, edit: (t: TabGroup) => TabGroup | null): DockState | null {
  return editGroup(state, env, group, (g) => {
    const list = g.tabGroups ?? [];
    const i = list.findIndex((t) => t.id === tg);
    const cur = list[i];
    if (!cur) return null;
    const next = edit(cur);
    if (next === cur) return null;
    const tabGroups = next ? list.map((t, k) => (k === i ? next : t)) : list.filter((_, k) => k !== i);
    if (tabGroups.length) return { ...g, tabGroups };
    const { tabGroups: _t, ...plain } = g;
    return plain;
  });
}

export function updateTabGroup(state: DockState, env: Env, c: CommandOf<'tabGroup.update'>): Outcome {
  const s = editTabGroup(state, env, c.group, c.tabGroup, (t) => ({
    ...t,
    ...(c.name !== undefined ? { name: c.name } : {}),
    ...(c.color !== undefined ? { color: c.color } : {}),
  }));
  return s ? done(s, 'tabGroup.update', { group: c.group, value: c.tabGroup }) : reject('missing');
}

export function collapseTabGroup(state: DockState, env: Env, c: CommandOf<'tabGroup.collapse'>): Outcome {
  const s = editTabGroup(state, env, c.group, c.tabGroup, (t) => {
    if (!!t.collapsed === c.collapsed) return t;
    if (c.collapsed) return { ...t, collapsed: true };
    const { collapsed: _c, ...rest } = t;
    return rest;
  });
  return s ? done(s, 'tabGroup.collapse', { group: c.group, value: c.collapsed }) : reject('no-change');
}

export function ungroup(state: DockState, env: Env, c: CommandOf<'tabGroup.ungroup'>): Outcome {
  const s = editTabGroup(state, env, c.group, c.tabGroup, () => null);
  return s ? done(s, 'tabGroup.ungroup', { group: c.group, value: c.tabGroup }) : reject('missing');
}
