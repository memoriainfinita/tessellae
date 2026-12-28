// SPDX-License-Identifier: GPL-3.0-or-later
import { childrenOf } from './model/nodes.ts';
import { hiddenWidgets, overlaps } from './model/board.ts';
import { hiddenGroup, normalMosaic } from './model/mosaic.ts';
import type { DockDocument, Id, Layout, LayoutNode } from './model/types.ts';
import { baseAdmits } from './presentation.ts';

/** The last node going up from one; stops at what is missing or repeated. */
function topOf(layout: Layout, id: Id): Id {
  let at = id;
  for (let guard = 0; guard < 10000; guard++) {
    const up = layout.nodes[at]?.parent;
    if (up === null || up === undefined) return at;
    at = up;
  }
  return at;
}

const within = (layout: Layout, id: Id, root: Id): boolean => topOf(layout, id) === root;

/**
 * Checks that hold in any presentation: no orphans or cycles, each panel once,
 * each node only with the children its kind admits. Returns the problems found.
 */
export function checkLayout(layout: Layout): string[] {
  const problems: string[] = [];
  const seen = new Set<Id>();
  const instances = new Set<Id>();

  const visit = (id: Id, expectedParent: Id | null, path: Set<Id>): void => {
    const n = layout.nodes[id];
    if (!n) {
      problems.push(`missing node ${id}`);
      return;
    }
    if (path.has(id)) {
      problems.push(`cycle at ${id}`);
      return;
    }
    if (seen.has(id)) {
      problems.push(`node ${id} reached twice`);
      return;
    }
    seen.add(id);
    if (n.parent !== expectedParent) problems.push(`node ${id} has parent ${n.parent}, expected ${expectedParent}`);
    if (n.kind === 'panel') {
      if (instances.has(n.instance)) problems.push(`instance ${n.instance} placed twice`);
      instances.add(n.instance);
      return;
    }
    if (n.kind === 'root' && n.children.length > 1) problems.push(`root ${id} has ${n.children.length} children`);
    if (n.kind === 'split') {
      if (n.sizes.length !== n.children.length) problems.push(`split ${id} sizes do not match children`);
      if (n.saved && n.saved.length !== n.children.length) problems.push(`split ${id} saved sizes do not match children`);
      if (n.sizes.some((s) => !Number.isFinite(s) || s < 0)) problems.push(`split ${id} has an invalid size`);
    }
    if (n.kind === 'grid' && n.cells.length !== n.children.length) problems.push(`grid ${id} cells do not match children`);
    if (n.kind === 'grid') {
      // Overlapping or out of the columns: the cleanup would move them (`diseno-presentaciones.md`, 8, hueco 23).
      const hidden = hiddenWidgets(n, (k) => layout.nodes[k]);
      n.cells.forEach((a, i) => {
        if (a.col < 0 || a.row < 0 || a.cols < 1 || a.rows < 1 || a.col + a.cols > n.columns) problems.push(`grid ${id} cell ${i} is out of the board`);
        // A hidden widget's remembered cell may lie under another (`diseno-presentaciones.md`, 8, 6).
        n.cells.slice(i + 1).forEach((b, k) => !hidden.has(i) && !hidden.has(i + k + 1) && overlaps(a, b) && problems.push(`grid ${id} cells ${i} and ${i + k + 1} overlap`));
      });
    }
    // The cleanup corrects it: only a mosaic it has not been through fails (`diseno-presentaciones.md`, 9, hueco 44).
    if (n.kind === 'mosaic' && normalMosaic(n, (g) => hiddenGroup(g, (k) => layout.nodes[k])) !== n) problems.push(`mosaic ${id} has invalid columns, weights or collapsed parts`);
    if (n.kind === 'stack' && n.expanded.length !== n.children.length) problems.push(`stack ${id} flags do not match children`);
    const next = new Set(path).add(id);
    for (const c of childrenOf(n)) {
      const child = layout.nodes[c];
      if (child && !baseAdmits(n.kind, child.kind)) problems.push(`${n.kind} ${id} cannot hold ${child.kind} ${c}`);
      // A sheet lives only in a sheet root, and a sheet root holds only a sheet (`diseno-presentaciones.md`, 7, A).
      if (n.kind === 'root' && child && (child.kind === 'sheet') !== (n.place.type === 'sheet')) {
        problems.push(`root ${id} (${n.place.type}) cannot hold ${child.kind} ${c}`);
      }
      visit(c, id, next);
    }
  };

  for (const r of layout.roots) {
    const n = layout.nodes[r];
    if (n?.kind !== 'root') problems.push(`root ${r} is not a root node`);
    visit(r, null, new Set());
  }
  for (const id of Object.keys(layout.nodes)) if (!seen.has(id)) problems.push(`orphan node ${id}`);
  // One dock per host, its host placed, and never inside itself, through others either (`diseno-presentaciones.md`, 10, hueco 16).
  const docks = new Map<Id, Id>();
  for (const r of layout.roots) {
    const n = layout.nodes[r];
    if (n?.kind !== 'root') continue;
    const main = n.maximized;
    if (main !== undefined && (n.place.type !== 'nested' || layout.nodes[main]?.kind !== 'tabs' || !within(layout, main, r))) problems.push(`root ${r} has an invalid maximized group`);
    if (n.place.type !== 'nested') continue;
    if (docks.has(n.place.host)) problems.push(`instance ${n.place.host} hosts two docks`);
    else docks.set(n.place.host, r);
    if (!instances.has(n.place.host)) problems.push(`the host ${n.place.host} of root ${r} is not placed`);
  }
  for (const host of docks.keys()) {
    const path = new Set<Id>();
    for (let at: Id | undefined = host; at !== undefined; ) {
      if (path.has(at)) {
        problems.push(`the dock of ${host} is inside itself`);
        break;
      }
      path.add(at);
      const p = Object.values(layout.nodes).find((n) => n.kind === 'panel' && n.instance === at);
      const root: LayoutNode | undefined = p ? layout.nodes[topOf(layout, p.id)] : undefined;
      at = root?.kind === 'root' && root.place.type === 'nested' ? root.place.host : undefined;
    }
  }
  for (const [g, inst] of Object.entries(layout.active)) {
    const grp = layout.nodes[g];
    if (grp?.kind !== 'tabs') {
      problems.push(`active entry for non-group ${g}`);
      continue;
    }
    const ok = grp.children.some((c) => {
      const p = layout.nodes[c];
      return p?.kind === 'panel' && p.instance === inst;
    });
    if (!ok) problems.push(`active ${inst} is not in group ${g}`);
  }
  if (!layout.roots.some((r) => {
    const n = layout.nodes[r];
    return n?.kind === 'root' && n.place.type === 'main';
  })) problems.push('no main root');
  return problems;
}

/** Checks for a whole document: every layout, and every placed instance known. */
export function checkDocument(doc: DockDocument): string[] {
  const problems: string[] = [];
  for (const [id, layout] of Object.entries(doc.layouts)) {
    if (layout.id !== id) problems.push(`layout key ${id} holds layout ${layout.id}`);
    for (const p of checkLayout(layout)) problems.push(`${id}: ${p}`);
    for (const n of Object.values(layout.nodes)) {
      if (n.kind === 'panel' && !Object.hasOwn(doc.instances, n.instance)) problems.push(`${id}: unknown instance ${n.instance}`);
    }
  }
  for (const [w, l] of Object.entries(doc.byWidth)) if (!Object.hasOwn(doc.layouts, l)) problems.push(`width ${w} points to missing layout ${l}`);
  for (const l of doc.order) if (!Object.hasOwn(doc.layouts, l)) problems.push(`order lists missing layout ${l}`);
  if (Object.keys(doc.layouts).length === 0) problems.push('no layouts');
  return problems;
}
