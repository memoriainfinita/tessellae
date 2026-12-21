// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What another tab saved, taken in without moving what this one shows
 * (`diseno-ajustes.md`, H2).
 *
 * Three-way: against `base`, the last document this tab read or wrote, each
 * layout, preference, instance and width entry goes to the side that changed
 * it; if neither did, both have the same. This tab's active layout stays as
 * it is, even if the other removed it, until this tab switches away. With no
 * `base`, everything not shown is taken from the other.
 */
import type { DockDocument, DockState, Id, Instance, Layout } from '../model/types.ts';

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Per key: the side that changed it since `base`; mine if both did. Absent means removed. */
function pick<T>(base: Readonly<Record<string, T>> | undefined, mine: Readonly<Record<string, T>>, theirs: Readonly<Record<string, T>>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base ?? {})])) {
    const changedByMe = base !== undefined && !same(mine[k], base[k]);
    const v = changedByMe ? mine[k] : theirs[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Join what this tab changed with what another one saved since `base`, the last document both had. The layout on screen stays as it is here. */
export function mergeDocuments(base: DockDocument | undefined, mine: DockDocument, theirs: DockDocument, shown: Id, widthClass: string): DockDocument {
  const cur = mine.layouts[shown];
  const layouts: Record<Id, Layout> = pick(base?.layouts, mine.layouts, theirs.layouts);
  if (cur) layouts[shown] = cur;
  const orderChanged = base !== undefined && !same(mine.order, base.order);
  const order = (orderChanged ? mine.order : theirs.order).filter((id) => layouts[id]);
  for (const id of [...mine.order, ...theirs.order]) if (layouts[id] && !order.includes(id)) order.push(id);
  const instances: Record<Id, Instance> = pick(base?.instances, mine.instances, theirs.instances);
  // Every instance a layout places stays: either side may place one the other no longer has.
  for (const l of Object.values(layouts)) {
    for (const n of Object.values(l.nodes)) {
      if (n.kind !== 'panel' || instances[n.instance]) continue;
      const i = mine.instances[n.instance] ?? theirs.instances[n.instance];
      if (i) instances[n.instance] = i;
    }
  }
  // The shown layout's panels as this tab has them.
  for (const n of Object.values(cur?.nodes ?? {})) {
    if (n.kind === 'panel' && mine.instances[n.instance]) instances[n.instance] = mine.instances[n.instance] as Instance;
  }
  const byWidth: Record<string, Id> = {};
  for (const [w, id] of Object.entries(pick(base?.byWidth, mine.byWidth, theirs.byWidth))) if (layouts[id]) byWidth[w] = id;
  if (cur) byWidth[widthClass] = shown;
  const prefs = pick(base?.prefs as Record<string, unknown> | undefined, mine.prefs as Record<string, unknown>, theirs.prefs as Record<string, unknown>) as DockDocument['prefs'];
  return { ...mine, layouts, order, byWidth, prefs, instances };
}

/** The other tab's document taken into this tab's state; the same state if nothing changes. */
export function mergeExternal(state: DockState, other: DockDocument, base?: DockDocument): DockState {
  const doc = mergeDocuments(base, state.doc, other, state.view.layout, state.view.widthClass);
  if (same(doc, state.doc)) return state;
  return { ...state, doc };
}
