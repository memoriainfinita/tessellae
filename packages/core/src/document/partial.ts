// SPDX-License-Identifier: GPL-3.0-or-later
import { ensureDocks, graftDock, type DockSource } from '../commands/nested.ts';
import { attach, commit, defaultTarget } from '../commands/ops.ts';
import type { Env } from '../env.ts';
import { Draft, ancestors, groupOf, panelNode, walk } from '../model/nodes.ts';
import type { DockState, Id, Instance, LayoutNode, PanelNode } from '../model/types.ts';
import { holderOf, hostChain, nestedRoot, panelsInside } from '../queries/levels.ts';
import { activeLayout, targetNode, type Target } from '../queries/targets.ts';
import { settleActive } from '../queries/view.ts';
import { FORMAT } from './load.ts';

/** Some panels saved apart: their records and where each was. */
export interface PartialDocument {
  readonly format: number;
  readonly instances: Readonly<Record<Id, Instance>>;
  /** Per instance: its group and the ancestors above it, nearest first. */
  readonly places: Readonly<Record<Id, { readonly group: Id | null; readonly ancestors: readonly Id[] }>>;
  /** The whole docks of the hosts among them, for where the host is not placed (`diseno-presentaciones.md`, 10, hueco 17). */
  readonly docks?: DockSource;
}

/** What `exportPanels` takes besides the panels. */
export interface ExportOptions {
  /** What goes with a host: every panel in its dock, or only the ones listed. */
  readonly inside?: 'all' | 'listed';
}

/** Save some panels with their places in the active layout; a host, with its dock. */
export function exportPanels(state: DockState, instances: readonly Id[], options: ExportOptions = {}): PartialDocument {
  const layout = activeLayout(state);
  const ids = new Set(instances);
  if (options.inside !== 'listed') for (const id of instances) for (const p of panelsInside(layout, id)) ids.add(p.instance);
  const recs: Record<Id, Instance> = {};
  const places: Record<Id, { group: Id | null; ancestors: Id[] }> = {};
  const nodes: Record<Id, LayoutNode> = {};
  const roots: Id[] = [];
  const active: Record<Id, Id> = {};
  for (const id of ids) {
    const rec = state.doc.instances[id];
    if (!rec) continue;
    recs[id] = rec;
    const g = groupOf(layout, id);
    places[id] = { group: g?.id ?? null, ancestors: g ? ancestors(layout, g.id) : [] };
    const dock = nestedRoot(layout, id);
    if (!dock) continue;
    roots.push(dock.id);
    walk(layout, dock.id, (n) => {
      nodes[n.id] = n;
      const act = layout.active[n.id];
      if (act !== undefined) active[n.id] = act;
    });
  }
  return { format: FORMAT, instances: recs, places, ...(roots.length ? { docks: { nodes, roots, active } } : {}) };
}

/**
 * Where a saved place lands now: its group if it still exists; else the
 * nearest ancestor left (a new group inside it); else where new panels go.
 * The tree is never rebuilt to make room.
 */
function placeTarget(state: DockState, env: Env, instance: Id, place: PartialDocument['places'][string] | undefined): Target | undefined {
  const layout = activeLayout(state);
  if (place?.group && layout.nodes[place.group]?.kind === 'tabs') return { kind: 'group', group: place.group };
  for (const a of place?.ancestors ?? []) {
    const n = layout.nodes[a];
    if (!n) continue;
    if (n.kind === 'tabs') return { kind: 'group', group: a };
    if (n.kind === 'split') {
      const last = n.children[n.children.length - 1];
      if (last !== undefined) return { kind: 'beside', node: last, axis: n.axis, side: 'end' };
    }
    // A new place at the end of its mosaic (`diseno-presentaciones.md`, 9, hueco 10).
    if (n.kind === 'mosaic') return { kind: 'tile', mosaic: a };
    if (n.kind === 'root') {
      const top = n.children[0];
      if (top === undefined) return { kind: 'root', root: a };
      return { kind: 'beside', node: top, axis: 'inline', side: 'end' };
    }
  }
  return defaultTarget(state, env, instance);
}

/** Put the saved panels in order: a host before what its dock holds. */
function outerFirst(partial: PartialDocument): Id[] {
  const ids = Object.keys(partial.instances);
  const docks = partial.docks;
  if (!docks) return ids;
  const holder = new Map<Id, Id>();
  for (const r of docks.roots) {
    const root = docks.nodes[r];
    if (root?.kind !== 'root' || root.place.type !== 'nested') continue;
    const host = root.place.host;
    const visit = (id: Id): void => {
      const n = docks.nodes[id];
      if (n?.kind === 'panel') holder.set(n.instance, host);
      else for (const c of n?.children ?? []) visit(c);
    };
    visit(r);
  }
  const depth = (id: Id): number => {
    let k = 0;
    for (let at = holder.get(id); at !== undefined && k < 100; at = holder.get(at)) k++;
    return k;
  };
  return [...ids].sort((a, b) => depth(a) - depth(b));
}

/**
 * Restore saved panels; returns the state and where each one went, for the
 * announcement. A host that is not placed brings its dock whole, with the
 * panels of it that are somewhere else now; one that is placed keeps the dock
 * it has, and what was inside follows the usual rule.
 */
export function restorePanels(
  state: DockState,
  env: Env,
  partial: PartialDocument,
): { state: DockState; placed: { instance: Id; group: Id | null }[] } {
  let s: DockState = { ...state, doc: { ...state.doc, instances: { ...state.doc.instances, ...partial.instances } } };
  const placed: { instance: Id; group: Id | null }[] = [];
  const came = new Set<Id>();
  for (const id of outerFirst(partial)) {
    if (came.has(id)) {
      placed.push({ instance: id, group: holderOf(activeLayout(s), id)?.id ?? null });
      continue;
    }
    const type = env.types.get(partial.instances[id]?.type ?? '');
    const layout = activeLayout(s);
    const existing = panelNode(layout, id);
    let without = s;
    if (existing) {
      const d0 = new Draft(layout);
      d0.detach(existing.id);
      d0.remove(existing.id);
      without = commit(s, env, d0);
    }
    let t = placeTarget(without, env, id, partial.places[id]);
    // Its saved place can be inside its own dock now: it goes where new panels do.
    const at = t ? targetNode(layout, t) : undefined;
    if (at !== undefined && layout.nodes[at] && hostChain(layout, at).includes(id)) t = defaultTarget(without, env, id);
    if (!t) {
      s = without;
      placed.push({ instance: id, group: null });
      continue;
    }
    // A host already placed moves with its dock, never through a layout without it.
    const carries = !!existing && !!nestedRoot(layout, id);
    const d = new Draft(carries ? layout : activeLayout(without));
    if (carries && existing) {
      d.detach(existing.id);
      d.remove(existing.id);
    }
    const node: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance: id };
    d.set(node);
    const group = attach(d, env, node, t, type?.insert, type?.board);
    if (!existing && partial.docks) {
      const before = new Set(panelsInside(activeLayout(s), id).map((p) => p.instance));
      graftDock(d, env, s.doc, partial.docks, id, { placed: 'come', only: new Set(Object.keys(partial.instances)) });
      s = commit(s, env, d);
      for (const p of panelsInside(activeLayout(s), id)) if (!before.has(p.instance)) came.add(p.instance);
    } else s = commit(carries ? s : without, env, d);
    placed.push({ instance: id, group });
  }
  return { state: settleActive(ensureDocks(s, env), env, state), placed };
}
