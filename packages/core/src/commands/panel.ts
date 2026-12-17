// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanup } from '../cleanup.ts';
import type { Env } from '../env.ts';
import { Draft, groupOf, panelNode } from '../model/nodes.ts';
import type { DockState, Id, Instance, Layout, PanelNode, TabsNode } from '../model/types.ts';
import { hostChain, nestedRoot, panelsInside } from '../queries/levels.ts';
import { activeLayout, checkTarget, ownTile, type Target } from '../queries/targets.ts';
import { isKnown } from '../queries/view.ts';
import { allows, typeVersion } from '../registry.ts';
import { moveGroup } from './group.ts';
import { shareNew, tileParams } from './mosaic.ts';
import { ensureDocks, revealHosts, unhide } from './nested.ts';
import { attach, commit, defaultTarget, reveal, typeOfInstance, withInstance } from './ops.ts';
import { reject, type Applied, type CommandOf, type Outcome } from './types.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

/** Place an instance that is not in the active layout at a target (or its default, in the dock of `within` if given). */
function placeNew(state: DockState, env: Env, instance: Id, at: Target | undefined, within?: Id): Outcome {
  const type = typeOfInstance(state, env, instance);
  const layout = activeLayout(state);
  if (!at && within !== undefined && !nestedRoot(layout, within)) return reject('missing', `no dock inside ${within}`);
  const target = at ?? defaultTarget(state, env, instance, within);
  if (!target) return reject('invalid-target', 'no place for the panel');
  if (at) {
    if (at.kind === 'group' && (layout.nodes[at.group] as TabsNode | undefined)?.locked) return reject('locked-group');
    if (!checkTarget(state, env, { instance }, at, { ignoreLock: true })) return reject('invalid-target');
  }
  const d = new Draft(layout);
  const node: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance };
  d.set(node);
  const group = attach(d, env, node, target, type?.insert, type?.board);
  if (type?.insert === 'hidden') d.set({ ...(d.need(node.id) as PanelNode), hidden: true });
  const committed = commit(state, env, d);
  const shared = target.kind === 'tile' ? shareNew(state, committed, env, target.mosaic, type?.insert) : committed;
  const placed = type?.hostsDock ? ensureDocks(shared, env) : shared;
  const s = type?.insert === 'hidden' ? placed : revealHosts(placed, env, group);
  return done({ ...s, view: { ...s.view, activeGroup: group } }, 'panel.open', { instance, group, target: target.kind, ...(target.kind === 'tile' ? tileParams(s, env, group) : {}) });
}

export function open(state: DockState, env: Env, c: CommandOf<'panel.open'>): Outcome {
  const type = env.types.get(c.panelType);
  if (!type) return reject('unknown-type', c.panelType);
  const instance = c.instance ?? (type.single ? type.id : env.ids());
  const existing = state.doc.instances[instance];
  if (existing) {
    if (existing.type !== type.id) return reject('invalid', `instance ${instance} has another type`);
    return show(state, env, { type: 'panel.show', instance }, c.at, c.within);
  }
  const record: Instance = {
    type: type.id,
    stateVersion: typeVersion(type),
    ...(c.state !== undefined ? { state: c.state } : {}),
    ...(c.title !== undefined ? { title: c.title } : {}),
  };
  const s0 = withInstance(state, instance, type.id, typeVersion(type));
  const s1: DockState = { ...s0, doc: { ...s0.doc, instances: { ...s0.doc.instances, [instance]: record } } };
  return placeNew(s1, env, instance, c.at, c.within);
}

export function show(state: DockState, env: Env, c: CommandOf<'panel.show'>, at?: Target, within?: Id): Outcome {
  if (!state.doc.instances[c.instance]) return reject('missing');
  if (!isKnown(state, env, c.instance)) return reject('unknown-type');
  const layout = activeLayout(state);
  const p = panelNode(layout, c.instance);
  if (!p) {
    const r = placeNew(state, env, c.instance, at, within);
    return r.ok ? done(r.state, 'panel.show', r.announce.params as Record<string, unknown>) : r;
  }
  if (hostChain(layout, p.id).some((h) => !isKnown(state, env, h))) {
    // Inside a host of an unknown type nothing shows: the user asked for it, so it goes where new panels do (`diseno-presentaciones.md`, 10, hueco 15).
    const out = new Draft(layout);
    out.detach(p.id);
    out.remove(p.id);
    const r = placeNew(commit(state, env, out), env, c.instance, undefined);
    return r.ok ? done(r.state, 'panel.show', r.announce.params as Record<string, unknown>) : r;
  }
  const d = new Draft(layout);
  // A board widget goes back to its remembered cell; what is there goes down (`diseno-presentaciones.md`, 8, 6).
  unhide(d, p);
  const g = d.need(p.parent);
  if (g.kind === 'tabs') d.setActive(g.id, c.instance);
  // In a closed sheet or an auto-hidden edge group, it comes into view (`diseno-presentaciones.md`, 7, hueco 26).
  const s = reveal(commit(state, env, d), env, p.parent);
  const changed = s !== state || p.hidden;
  if (!changed && layout.active[p.parent] === c.instance) return done(s, 'panel.show', { instance: c.instance, group: p.parent });
  return done({ ...s, view: { ...s.view, activeGroup: g.kind === 'tabs' ? g.id : s.view.activeGroup } }, 'panel.show', {
    instance: c.instance,
    group: p.parent,
  });
}

export function hide(state: DockState, env: Env, c: CommandOf<'panel.hide'>): Outcome {
  const layout = activeLayout(state);
  const p = panelNode(layout, c.instance);
  if (!p) return reject('missing');
  if (p.hidden) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...p, hidden: true });
  return done(commit(state, env, d), 'panel.hide', { instance: c.instance, group: p.parent });
}

/** Remove an instance from the table and from every layout. */
function removeInstance(state: DockState, env: Env, instance: Id): DockState {
  const layouts: Record<Id, Layout> = {};
  for (const [id, l] of Object.entries(state.doc.layouts)) {
    const p = panelNode(l, instance);
    if (!p) {
      layouts[id] = l;
      continue;
    }
    const d = new Draft(l);
    d.detach(p.id);
    d.remove(p.id);
    layouts[id] = cleanup(d.finish(), env);
  }
  const { [instance]: _gone, ...instances } = state.doc.instances;
  return { ...state, doc: { ...state.doc, instances, layouts } };
}

/**
 * The documents that go when an instance closes, in the order they are asked:
 * those in its dock, from the inside out, and itself last. None when closing
 * it only hides it (`diseno-presentaciones.md`, 10, 13).
 */
export function closesWith(state: DockState, env: Env, instance: Id): Id[] {
  if (!typeOfInstance(state, env, instance)?.document) return [];
  const inside = panelsInside(activeLayout(state), instance).map((p) => p.instance);
  return [...inside.filter((i) => typeOfInstance(state, env, i)?.document), instance];
}

/** The document that keeps an instance from closing: itself, or one in its dock, whose type forbids it. */
export function closeBlocker(state: DockState, env: Env, instance: Id): Id | undefined {
  if (!allows(typeOfInstance(state, env, instance), 'close')) return instance;
  return closesWith(state, env, instance).find((i) => !allows(typeOfInstance(state, env, i), 'close'));
}

/** Close: documents are removed for real, with those in their dock; other panels are hidden. The async veto runs in the dock. */
export function close(state: DockState, env: Env, c: CommandOf<'panel.close'>): Outcome {
  const inst = state.doc.instances[c.instance];
  if (!inst) return reject('missing');
  const type = env.types.get(inst.type);
  const blocker = closeBlocker(state, env, c.instance);
  if (blocker !== undefined) return blocker === c.instance ? reject('not-allowed') : reject('not-allowed', `${blocker} cannot close`);
  if (!type?.document) {
    const r = hide(state, env, { type: 'panel.hide', instance: c.instance });
    return r.ok ? done(r.state, 'panel.close', { instance: c.instance, value: false }) : r;
  }
  const layout = activeLayout(state);
  const group = groupOf(layout, c.instance)?.id;
  const going = closesWith(state, env, c.instance);
  const gone = new Set(going);
  // The others in its dock lose their place and stay in «Panels…»; the ones hidden before are not news.
  const hidden = panelsInside(layout, c.instance).filter((p) => !gone.has(p.instance) && !p.hidden && isKnown(state, env, p.instance)).length;
  let s = state;
  for (const i of going) s = removeInstance(s, env, i);
  return done(s, 'panel.close', {
    instance: c.instance,
    ...(group ? { group } : {}),
    value: true,
    ...(going.length > 1 ? { documents: going.length - 1 } : {}),
    ...(hidden > 0 ? { hidden } : {}),
  });
}

export function activate(state: DockState, env: Env, c: CommandOf<'panel.activate'>): Outcome {
  const layout = activeLayout(state);
  const p = panelNode(layout, c.instance);
  if (!p || p.hidden) return reject('missing');
  const g = layout.nodes[p.parent];
  if (g?.kind !== 'tabs') return reject('invalid');
  const d = new Draft(layout);
  d.setActive(g.id, c.instance);
  const s = reveal(commit(state, env, d), env, g.id);
  return done({ ...s, view: { ...s.view, activeGroup: g.id } }, 'panel.activate', { instance: c.instance, group: g.id });
}

export function rename(state: DockState, env: Env, c: CommandOf<'panel.rename'>): Outcome {
  const inst = state.doc.instances[c.instance];
  if (!inst) return reject('missing');
  if (!env.types.get(inst.type)?.rename) return reject('not-allowed');
  const title = c.title?.trim();
  const { title: _t, ...rest } = inst;
  const next: Instance = title ? { ...rest, title } : rest;
  return done(
    { ...state, doc: { ...state.doc, instances: { ...state.doc.instances, [c.instance]: next } } },
    'panel.rename',
    { instance: c.instance, value: title ?? '' },
  );
}

export function pin(state: DockState, env: Env, c: CommandOf<'panel.pin'>): Outcome {
  const layout = activeLayout(state);
  const p = panelNode(layout, c.instance);
  if (!p) return reject('missing');
  if (!allows(typeOfInstance(state, env, c.instance), 'pin')) return reject('not-allowed');
  if (!!p.pinned === c.pinned) return reject('no-change');
  const d = new Draft(layout);
  if (c.pinned) d.set({ ...p, pinned: true });
  else {
    const { pinned: _p, ...rest } = p;
    d.set(rest);
  }
  return done(commit(state, env, d), 'panel.pin', { instance: c.instance, group: p.parent, value: c.pinned });
}

export function move(state: DockState, env: Env, c: CommandOf<'panel.move'>): Outcome {
  if (!state.doc.instances[c.instance]) return reject('missing');
  const layout = activeLayout(state);
  const p = panelNode(layout, c.instance);
  if (!p) {
    const r = placeNew(state, env, c.instance, c.to);
    return r.ok ? done(r.state, 'panel.move', r.announce.params as Record<string, unknown>) : r;
  }
  if (!checkTarget(state, env, { instance: c.instance }, c.to)) return reject('invalid-target');
  // Alone in its group, within its mosaic: the group moves, with its id (`diseno-presentaciones.md`, 9, hueco 27).
  const own = c.to.kind === 'tile' && !p.hidden ? ownTile(layout, { instance: c.instance }, c.to.mosaic) : undefined;
  if (own !== undefined) {
    const r = moveGroup(state, env, { type: 'group.move', group: own, to: c.to });
    return r.ok ? done(r.state, 'panel.move', { ...(r.announce.params as Record<string, unknown>), instance: c.instance }) : r;
  }
  const d = new Draft(layout);
  d.detach(p.id);
  const { hidden: _h, ...shown } = d.need(p.id) as PanelNode;
  d.set(shown);
  const moved = typeOfInstance(state, env, c.instance);
  const group = attach(d, env, shown, c.to, moved?.insert, moved?.board);
  const committed = commit(state, env, d);
  const s = revealHosts(c.to.kind === 'tile' ? shareNew(state, committed, env, c.to.mosaic, moved?.insert) : committed, env, group);
  const zone = (s.doc.layouts[s.view.layout]?.nodes[group] as TabsNode | undefined)?.zone;
  return done({ ...s, view: { ...s.view, activeGroup: group } }, 'panel.move', {
    instance: c.instance,
    group,
    target: c.to.kind,
    // Moving to a zone is announced by the zone's name (`diseno-presentaciones.md`, 2).
    ...(c.to.kind === 'zone' ? { zone: c.to.zone } : zone !== undefined && c.to.kind === 'beside' ? { zone } : {}),
    ...(c.to.kind === 'group' && c.to.index !== undefined ? { index: c.to.index } : {}),
    ...(c.to.kind === 'tile' ? tileParams(s, env, group) : {}),
  });
}

export function removeUnknown(state: DockState, env: Env, c: CommandOf<'panel.removeUnknown'>): Outcome {
  if (!state.doc.instances[c.instance]) return reject('missing');
  if (isKnown(state, env, c.instance)) return reject('not-allowed', 'the panel type is registered');
  return done(removeInstance(state, env, c.instance), 'panel.removeUnknown', { instance: c.instance });
}
