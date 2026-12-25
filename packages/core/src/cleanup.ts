// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from './env.ts';
import { Draft, childrenOf } from './model/nodes.ts';
import { hiddenWidgets, settle, settled } from './model/board.ts';
import { hiddenGroup, normalMosaic } from './model/mosaic.ts';
import type { Id, Layout, LayoutNode, SplitNode, TabsNode } from './model/types.ts';
import { nestedDockIn } from './queries/levels.ts';
import { dropStaleClosed } from './model/closed.ts';

/**
 * Pure cleanup run at the end of every command:
 * - empty containers go, except the documents zone and the main and nested roots
 * - a split with one child collapses into it; nested splits on the same axis flatten
 * - floating, window and edge roots without content go; nested roots whose host is gone go
 * - pinned tabs first; tab groups and active tabs kept consistent
 * - closed windows whose panels moved elsewhere or closed are not reopened
 * Presentations may add a pass that only hardens these rules.
 */
export function cleanup(layout: Layout, env: Env): Layout {
  const d = new Draft(layout);
  for (let pass = 0; pass < 50; pass++) {
    const swept = sweepUnreachable(d);
    if (!cleanupPass(d) && !swept) break;
  }
  for (const r of d.roots) {
    const root = d.get(r);
    if (root?.kind !== 'root') continue;
    env.presentations.get(root.presentation)?.cleanup?.(d, r);
  }
  syncGroups(d);
  // A maximized group that is gone, or in another dock now, fills nothing (`diseno-presentaciones.md`, 10, 11).
  for (const r of d.roots) {
    const root = d.get(r);
    if (root?.kind !== 'root' || root.maximized === undefined) continue;
    if (root.place.type === 'nested' && d.get(root.maximized)?.kind === 'tabs' && nestedDockIn(d, root.maximized) === r) continue;
    const { maximized: _gone, ...rest } = root;
    d.set(rest);
  }
  let maximized = layout.maximized;
  if (maximized !== undefined && (d.get(maximized)?.kind !== 'tabs' || nestedDockIn(d, maximized) !== undefined)) maximized = undefined;
  const out = dropStaleClosed(d.finish());
  if (maximized === layout.maximized) return out;
  const { maximized: _drop, ...rest } = out;
  return maximized === undefined ? rest : { ...rest, maximized };
}

function cleanupPass(d: Draft): boolean {
  let changed = false;
  for (const id of d.ids()) {
    const n = d.get(id);
    if (!n) continue;
    switch (n.kind) {
      case 'root': {
        const place = n.place;
        const t = place.type;
        if (place.type === 'nested') {
          const hostPresent = d.all().some((x) => x.kind === 'panel' && x.instance === place.host);
          // One dock per host: the first (`diseno-presentaciones.md`, 10, hueco 16).
          const first = d.roots.find((r) => {
            const x = d.get(r);
            return x?.kind === 'root' && x.place.type === 'nested' && x.place.host === place.host;
          });
          if (!hostPresent || (first !== undefined && first !== id)) {
            d.dropSubtree(id);
            changed = true;
          }
        } else if (t !== 'main' && n.children.length === 0) {
          d.remove(id);
          changed = true;
        }
        break;
      }
      case 'tabs':
        // A zone never goes: its last stack stays empty, unpainted and taking no space (`diseno-presentaciones.md`, 2).
        if (n.children.length === 0 && n.role !== 'documents' && !lastOfZone(d, n)) {
          removeFromParent(d, id);
          changed = true;
        }
        break;
      case 'grid': {
        // A board stays when it empties: it shows its empty state and takes new widgets (`diseno-presentaciones.md`, 8, C).
        const parent = n.parent !== null ? d.get(n.parent) : undefined;
        if (n.children.length === 0 && parent?.kind !== 'root') {
          removeFromParent(d, id);
          changed = true;
        } else if (!settled(n, hiddenWidgets(n, (k) => d.get(k)))) {
          // Cells inside the columns and not overlapping; risen when compact (hueco 23).
          d.set({ ...n, cells: settle(n, undefined, hiddenWidgets(n, (k) => d.get(k))) });
          changed = true;
        }
        break;
      }
      case 'mosaic': {
        // With one group it is still a mosaic; empty, it stays on top of the main root or a nested one, with the dock's empty state (`diseno-presentaciones.md`, 9, 17).
        const parent = n.parent !== null ? d.get(n.parent) : undefined;
        const fixed = normalMosaic(n, (g) => hiddenGroup(g, (k) => d.get(k)));
        if (n.children.length === 0 && !(parent?.kind === 'root' && (parent.place.type === 'main' || parent.place.type === 'nested'))) {
          removeFromParent(d, id);
          changed = true;
        } else if (fixed !== n) {
          d.set(fixed);
          changed = true;
        }
        break;
      }
      case 'stack':
      case 'sheet':
        if (n.children.length === 0) {
          removeFromParent(d, id);
          changed = true;
        }
        break;
      case 'split':
        if (n.children.length === 0) {
          removeFromParent(d, id);
          changed = true;
        } else if (n.children.length === 1) {
          const only = d.need(n.children[0] as Id);
          d.replace(id, only);
          d.remove(id);
          changed = true;
        } else if (flatten(d, n)) {
          changed = true;
        }
        break;
      case 'panel':
        break;
    }
  }
  return changed;
}

/** The only stack left with its zone name in its dock. */
export function lastOfZone(d: Draft, g: TabsNode): boolean {
  if (g.zone === undefined) return false;
  const dock = nestedDockIn(d, g.id);
  return !d.all().some((x) => x.kind === 'tabs' && x.id !== g.id && x.zone === g.zone && nestedDockIn(d, x.id) === dock);
}

/** Drop nodes no root reaches. */
function sweepUnreachable(d: Draft): boolean {
  const seen = new Set<Id>();
  const visit = (id: Id): void => {
    if (seen.has(id)) return;
    const n = d.get(id);
    if (!n) return;
    seen.add(id);
    for (const c of childrenOf(n)) visit(c);
  };
  for (const r of d.roots) visit(r);
  let changed = false;
  for (const id of d.ids()) {
    if (!seen.has(id)) {
      d.remove(id);
      changed = true;
    }
  }
  return changed;
}

function removeFromParent(d: Draft, id: Id): void {
  d.detach(id);
  d.remove(id);
}

/** Splice same-axis child splits into their parent, scaling their sizes into the slot. */
function flatten(d: Draft, s: SplitNode): boolean {
  const i = s.children.findIndex((c) => {
    const n = d.get(c);
    return n?.kind === 'split' && n.axis === s.axis;
  });
  if (i < 0) return false;
  const inner = d.need(s.children[i] as Id) as SplitNode;
  const slot = s.sizes[i] ?? 0;
  const total = inner.sizes.reduce((a, b) => a + b, 0);
  const scaled = inner.sizes.map((x) => (total > 0 ? (x * slot) / total : slot / inner.sizes.length));
  const children = [...s.children.slice(0, i), ...inner.children, ...s.children.slice(i + 1)];
  const sizes = [...s.sizes.slice(0, i), ...scaled, ...s.sizes.slice(i + 1)];
  const next: SplitNode = s.saved
    ? {
        ...s,
        children,
        sizes,
        saved: [...s.saved.slice(0, i), ...inner.children.map(() => null), ...s.saved.slice(i + 1)],
      }
    : { ...s, children, sizes };
  d.set(next);
  for (const c of inner.children) d.set({ ...d.need(c), parent: s.id } as LayoutNode);
  d.remove(inner.id);
  return true;
}

/** Pinned first, tab groups trimmed, active tab valid. */
function syncGroups(d: Draft): void {
  for (const n of d.all()) {
    if (n.kind !== 'tabs') continue;
    let g: TabsNode = n;
    const panels = g.children.map((c) => d.get(c)).filter((p) => p?.kind === 'panel');
    const pinned = panels.filter((p) => p.pinned).map((p) => p.id);
    const rest = panels.filter((p) => !p.pinned).map((p) => p.id);
    const ordered = [...pinned, ...rest];
    if (ordered.some((c, k) => c !== g.children[k])) g = { ...g, children: ordered };
    const present = new Set(panels.map((p) => p.instance));
    if (g.tabGroups) {
      const tg = g.tabGroups
        .map((t) => ({ ...t, members: t.members.filter((m) => present.has(m)) }))
        .filter((t) => t.members.length > 0);
      const same = tg.length === g.tabGroups.length && tg.every((t, k) => t.members.length === g.tabGroups?.[k]?.members.length);
      if (!same) {
        if (tg.length) g = { ...g, tabGroups: tg };
        else {
          const { tabGroups: _t, ...plain } = g;
          g = plain;
        }
      }
    }
    if (g !== n) d.set(g);
    const visible = panels.filter((p) => !p.hidden).map((p) => p.instance);
    const cur = d.active[g.id];
    if (cur === undefined || !visible.includes(cur)) d.setActive(g.id, visible[0]);
  }
  for (const gid of Object.keys(d.active)) {
    if (d.get(gid)?.kind !== 'tabs') d.setActive(gid, undefined);
  }
}

/** Ids of all nodes reachable from the roots. */
export function reachable(layout: Layout): Set<Id> {
  const seen = new Set<Id>();
  const visit = (id: Id): void => {
    if (seen.has(id)) return;
    const n = layout.nodes[id];
    if (!n) return;
    seen.add(id);
    for (const c of childrenOf(n)) visit(c);
  };
  for (const r of layout.roots) visit(r);
  return seen;
}
