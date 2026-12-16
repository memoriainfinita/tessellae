// SPDX-License-Identifier: GPL-3.0-or-later
import { attach, commit, defaultTarget } from '../commands/ops.ts';
import type { Env } from '../env.ts';
import { Draft, ancestors, groupOf, panelNode } from '../model/nodes.ts';
import type { DockState, Id, Instance, PanelNode } from '../model/types.ts';
import { activeLayout, type Target } from '../queries/targets.ts';
import { FORMAT } from './load.ts';

/** Some panels saved apart: their records and where each was. */
export interface PartialDocument {
  readonly format: number;
  readonly instances: Readonly<Record<Id, Instance>>;
  /** Per instance: its group and the ancestors above it, nearest first. */
  readonly places: Readonly<Record<Id, { readonly group: Id | null; readonly ancestors: readonly Id[] }>>;
}

/** Save some panels with their places in the active layout. */
export function exportPanels(state: DockState, instances: readonly Id[]): PartialDocument {
  const layout = activeLayout(state);
  const recs: Record<Id, Instance> = {};
  const places: Record<Id, { group: Id | null; ancestors: Id[] }> = {};
  for (const id of instances) {
    const rec = state.doc.instances[id];
    if (!rec) continue;
    recs[id] = rec;
    const g = groupOf(layout, id);
    places[id] = { group: g?.id ?? null, ancestors: g ? ancestors(layout, g.id) : [] };
  }
  return { format: FORMAT, instances: recs, places };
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

/** Restore saved panels; returns the state and where each one went, for the announcement. */
export function restorePanels(
  state: DockState,
  env: Env,
  partial: PartialDocument,
): { state: DockState; placed: { instance: Id; group: Id | null }[] } {
  let s = state;
  const placed: { instance: Id; group: Id | null }[] = [];
  for (const [id, rec] of Object.entries(partial.instances)) {
    s = { ...s, doc: { ...s.doc, instances: { ...s.doc.instances, [id]: rec } } };
    const layout = activeLayout(s);
    const existing = panelNode(layout, id);
    const d0 = new Draft(layout);
    if (existing) {
      d0.detach(existing.id);
      d0.remove(existing.id);
      s = commit(s, env, d0);
    }
    const t = placeTarget(s, env, id, partial.places[id]);
    if (!t) {
      placed.push({ instance: id, group: null });
      continue;
    }
    const d = new Draft(activeLayout(s));
    const node: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance: id };
    d.set(node);
    const group = attach(d, env, node, t, env.types.get(rec.type)?.insert, env.types.get(rec.type)?.board);
    s = commit(s, env, d);
    placed.push({ instance: id, group });
  }
  return { state: s, placed };
}
