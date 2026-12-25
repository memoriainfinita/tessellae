// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Layouts as files (`diseno-ajustes.md`, A and S): a file holds the active
 * layout with the dock document's shape; importing adds its layouts as own
 * ones, leaving everything else as it is.
 */
import { checkDocument } from '../checks.ts';
import { cleanup } from '../cleanup.ts';
import { activate } from '../commands/layout.ts';
import { attach, commit, defaultTarget } from '../commands/ops.ts';
import type { Env } from '../env.ts';
import { Draft, panelNode } from '../model/nodes.ts';
import { settleLayout } from '../model/settle.ts';
import type { DockDocument, DockState, Id, Instance, Layout, LayoutNode, PanelNode } from '../model/types.ts';
import { activeLayout, placeFits } from '../queries/targets.ts';
import { textOf } from '../registry.ts';
import { FORMAT, migrateDocument, type AppVersioning, type LoadFailure } from './load.ts';

/** Lets the app change or drop a panel's state before it leaves the device. */
export type ExportState = (instance: Id, type: Id, state: unknown) => unknown;

function isDocument(env: Env, rec: Instance | undefined): boolean {
  return !!rec && !!env.types.get(rec.type)?.document;
}

/** Remove the panel nodes of some instances from a layout, and what that leaves empty. */
function withoutPanels(layout: Layout, env: Env, drop: (instance: Id) => boolean): Layout {
  const d = new Draft(layout);
  let any = false;
  for (const n of Object.values(layout.nodes)) {
    if (n.kind !== 'panel' || !drop(n.instance)) continue;
    d.detach(n.id);
    d.remove(n.id);
    any = true;
  }
  return any ? cleanup(d.finish(), env) : layout;
}

/**
 * The active layout as a file: the document's shape with that layout only,
 * without lock or touched mark, and the records of the panels it places,
 * documents left out. An own layout carries its name; a factory copy, its
 * origin, so the importing app names it.
 */
export function exportLayout(state: DockState, env: Env, exportState?: ExportState): DockDocument {
  const cur = activeLayout(state);
  const kept = withoutPanels(cur, env, (i) => isDocument(env, state.doc.instances[i]));
  const instances: Record<Id, Instance> = {};
  for (const n of Object.values(kept.nodes)) {
    if (n.kind !== 'panel') continue;
    const rec = state.doc.instances[n.instance];
    if (!rec) continue;
    if (exportState && rec.state !== undefined) {
      const s = exportState(n.instance, rec.type, rec.state);
      const { state: _s, ...rest } = rec;
      instances[n.instance] = s === undefined ? rest : { ...rest, state: s };
    } else instances[n.instance] = rec;
  }
  // A factory copy keeps its origin: the importing app names it in its own language (`diseno-ajustes.md`, S).
  const { touched: _t, locked: _l, closed: _c, ...layout } = kept;
  return { format: FORMAT, appVersion: state.doc.appVersion, instances, layouts: { [layout.id]: layout }, order: [layout.id], byWidth: {}, prefs: {} };
}

/** What importing a file gives: the new state and what came, or why it could not be read. */
export type ImportResult =
  | { readonly ok: true; readonly state: DockState; readonly layouts: readonly Id[]; readonly moved: readonly { instance: Id; group: Id | null }[] }
  | { readonly ok: false; readonly reason: LoadFailure; readonly problems?: readonly string[]; readonly error?: unknown };

/** A name not used by any layout, compared without case and outer spaces: «Live show (2)». */
export function freeName(state: DockState, env: Env, name: string): string {
  const used = new Set(Object.keys(state.doc.layouts).map((id) => layoutName(state, env, id)?.trim().toLowerCase()));
  const base = name.trim();
  if (!used.has(base.toLowerCase())) return base;
  for (let k = 2; ; k++) {
    const n = `${base} (${k})`;
    if (!used.has(n.toLowerCase())) return n;
  }
}

/** Shown name of a layout: its own, or its factory's. */
export function layoutName(state: DockState, env: Env, id: Id): string | undefined {
  const l = state.doc.layouts[id];
  if (l?.name) return l.name;
  const f = env.factories.get(l?.origin?.factory ?? id);
  return f?.name === undefined ? undefined : textOf(f.name);
}

/**
 * Panels of the active layout that their type's rules do not allow where they
 * are go where new panels go (`diseno-ajustes.md`, R). Returns where each went.
 */
export function fixRules(state: DockState, env: Env): { state: DockState; moved: { instance: Id; group: Id | null }[] } {
  let s = state;
  const moved: { instance: Id; group: Id | null }[] = [];
  for (const n of Object.values(activeLayout(state).nodes)) {
    if (n.kind !== 'panel' || placeFits(s, env, n.instance)) continue;
    const layout = activeLayout(s);
    const node = panelNode(layout, n.instance);
    if (!node) continue;
    const d0 = new Draft(layout);
    d0.detach(node.id);
    d0.remove(node.id);
    const without = commit(s, env, d0);
    const t = defaultTarget(without, env, n.instance, null);
    if (!t) {
      s = without;
      moved.push({ instance: n.instance, group: null });
      continue;
    }
    const d = new Draft(activeLayout(without));
    const type = env.types.get(s.doc.instances[n.instance]?.type ?? '');
    const fresh: PanelNode = { kind: 'panel', id: env.ids(), parent: '', instance: n.instance };
    d.set(fresh);
    const group = attach(d, env, fresh, t, type?.insert, type?.board);
    s = commit(without, env, d);
    moved.push({ instance: n.instance, group });
  }
  return { state: s, moved };
}

/** Rename the instances a layout names, everywhere it names them. */
function renameInstances(layout: Layout, map: ReadonlyMap<Id, Id>): Layout {
  if (!map.size) return layout;
  const to = (id: Id): Id => map.get(id) ?? id;
  const nodes: Record<Id, LayoutNode> = {};
  for (const [id, n] of Object.entries(layout.nodes)) {
    if (n.kind === 'panel') nodes[id] = { ...n, instance: to(n.instance) };
    else if (n.kind === 'root' && n.place.type === 'nested') nodes[id] = { ...n, place: { ...n.place, host: to(n.place.host) } };
    else nodes[id] = n;
  }
  const active: Record<Id, Id> = {};
  for (const [g, i] of Object.entries(layout.active)) active[g] = to(i);
  return { ...layout, nodes, active };
}

/**
 * Import a file: it goes through both migration chains and the checks; each of
 * its layouts comes in as an own one, with a free name, without the file's
 * documents and with instance ids that clash renamed. The first one becomes
 * active; the result is checked as a whole. `fallbackName` names a layout
 * that has none and whose factory layout the app does not have.
 */
export function importLayouts(state: DockState, env: Env, app: AppVersioning, raw: unknown, fallbackName: string): ImportResult {
  const r = migrateDocument(raw, app);
  if (!r.ok) return r;
  const file = r.doc;
  const ids = file.order.filter((id) => file.layouts[id]);
  if (!ids.length) return { ok: false, reason: 'invalid' };
  for (const id of ids) {
    const l = file.layouts[id] as Layout;
    for (const n of Object.values(l.nodes)) if (n.kind === 'root' && !env.presentations.has(n.presentation)) return { ok: false, reason: 'presentation' };
  }
  let s = state;
  const added: Id[] = [];
  for (const id of ids) {
    const src = file.layouts[id] as Layout;
    const kept = withoutPanels(src, env, (i) => isDocument(env, file.instances[i]));
    const map = new Map<Id, Id>();
    const instances: Record<Id, Instance> = { ...s.doc.instances };
    for (const n of Object.values(kept.nodes)) {
      if (n.kind !== 'panel') continue;
      const rec = file.instances[n.instance];
      if (!rec || map.has(n.instance)) continue;
      const type = env.types.get(rec.type);
      // A single type keeps its one instance: the one here, if there is one.
      if (type?.single) {
        if (!instances[n.instance]) instances[n.instance] = rec;
        continue;
      }
      if (instances[n.instance]) {
        const fresh = env.ids();
        map.set(n.instance, fresh);
        instances[fresh] = rec;
      } else instances[n.instance] = rec;
    }
    const newId = env.ids();
    const base = src.name ?? (src.origin ? layoutName(s, env, src.origin.factory) : undefined) ?? fallbackName;
    const { origin: _o, touched: _t, locked: _l, closed: _c, ...rest } = renameInstances(kept, map);
    const layout: Layout = settleLayout({ ...rest, id: newId, name: freeName(s, env, base) });
    s = { ...s, doc: { ...s.doc, instances, layouts: { ...s.doc.layouts, [newId]: layout }, order: [...s.doc.order, newId] } };
    added.push(newId);
  }
  const problems = checkDocument(s.doc);
  if (problems.length) return { ok: false, reason: 'checks', problems };
  const first = added[0] as Id;
  const fixed = fixRules(activate(s, env, first), env);
  return { ok: true, state: fixed.state, layouts: added, moved: fixed.moved };
}
