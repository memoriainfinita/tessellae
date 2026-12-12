// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { Draft, panelNode } from '../model/nodes.ts';
import type { Cell, DockState, GridNode, Id, Layout, PanelNode, RootNode, TabsNode } from '../model/types.ts';
import { activeLayout, checkTarget, type Movable, type Target } from '../queries/targets.ts';
import { attach, commit, edgeRootOf, typeOfInstance } from './ops.ts';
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
    d.detach(g.id);
    node = g;
  }
  const group = attach(d, env, node, t, insert);
  const s = commit(state, env, d);
  return done({ ...s, view: { ...s.view, activeGroup: group } }, key, { group, target: t.kind });
}

export function float(state: DockState, env: Env, c: CommandOf<'window.float'>): Outcome {
  return moveTo(state, env, c.what, c.rect ? { kind: 'float', rect: c.rect } : { kind: 'float' }, 'window.float');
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
  if (!('root' in c.what)) return moveTo(state, env, c.what, { kind: 'window' }, 'window.detach');
  const layout = activeLayout(state);
  const r = rootNode(layout, c.what.root);
  if (!r || r.place.type !== 'floating') return reject('invalid', 'only a floating window can be detached as a whole');
  const main = layout.roots.map((x) => layout.nodes[x]).find((x) => x?.kind === 'root' && x.place.type === 'main') as RootNode | undefined;
  if (!main || !env.presentations.get(main.presentation)?.windows) return reject('presentation');
  const d = new Draft(layout);
  d.set({ ...r, place: { type: 'window', rect: r.place.rect } });
  return done(commit(state, env, d), 'window.detach', { root: r.id });
}

export function attachBack(state: DockState, env: Env, c: CommandOf<'window.attach'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'window') return reject('missing');
  const rect = r.place.rect ?? { x: 32, y: 32, width: 480, height: 320 };
  const d = new Draft(layout);
  d.set({ ...r, place: { type: 'floating', rect, z: nextZ(layout) } });
  return done(commit(state, env, d), 'window.attach', { root: r.id });
}

export function reopen(state: DockState, env: Env, c: CommandOf<'window.reopen'>): Outcome {
  const layout = activeLayout(state);
  const r = rootNode(layout, c.root);
  if (!r || r.place.type !== 'floating' || !r.place.wasWindow) return reject('missing');
  const d = new Draft(layout);
  d.set({ ...r, place: { type: 'window', rect: r.place.rect } });
  return done(commit(state, env, d), 'window.reopen', { root: r.id });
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
  // Docked open, not auto-hidden.
  const l2 = activeLayout(r.state);
  const g2 = l2.nodes[c.group];
  if (g2?.kind === 'tabs' && g2.autoHide) {
    const { autoHide: _a, ...rest } = g2;
    const d = new Draft(l2);
    d.set(rest);
    return done(commit(r.state, env, d), 'edge.dock', { group: c.group, value: c.side });
  }
  return done(r.state, 'edge.dock', { group: c.group, value: c.side });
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
  d.set({ ...s, height: c.height });
  return done(commit(state, env, d), 'sheet.height', { value: c.height });
}

function overlaps(a: Cell, b: Cell): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

/** Put one cell in place and push overlapping cells down, like a board with gravity off. */
function placeCell(grid: GridNode, index: number, cell: Cell): Cell[] {
  const cells = [...grid.cells];
  cells[index] = cell;
  const settled = new Set([index]);
  let guard = 0;
  let moved = true;
  while (moved && guard++ < 1000) {
    moved = false;
    for (let i = 0; i < cells.length; i++) {
      if (settled.has(i)) continue;
      for (const j of settled) {
        const a = cells[i] as Cell;
        const b = cells[j] as Cell;
        if (overlaps(a, b)) {
          cells[i] = { ...a, row: b.row + b.rows };
          moved = true;
        }
      }
      settled.add(i);
    }
  }
  return cells;
}

function gridSlot(layout: Layout, node: Id): { grid: GridNode; index: number } | undefined {
  const n = layout.nodes[node];
  const g = n?.parent ? layout.nodes[n.parent] : undefined;
  return g?.kind === 'grid' ? { grid: g, index: g.children.indexOf(node) } : undefined;
}

export function gridMove(state: DockState, env: Env, c: CommandOf<'grid.move'>): Outcome {
  const layout = activeLayout(state);
  const slot = gridSlot(layout, c.node);
  if (!slot) return reject('missing');
  const cur = slot.grid.cells[slot.index] as Cell;
  const col = Math.max(0, Math.min(Math.round(c.col), slot.grid.columns - cur.cols));
  const row = Math.max(0, Math.round(c.row));
  if (col === cur.col && row === cur.row) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...slot.grid, cells: placeCell(slot.grid, slot.index, { ...cur, col, row }) });
  return done(commit(state, env, d), 'grid.move', { group: c.node, value: `${col},${row}` });
}

export function gridResize(state: DockState, env: Env, c: CommandOf<'grid.resize'>): Outcome {
  const layout = activeLayout(state);
  const slot = gridSlot(layout, c.node);
  if (!slot) return reject('missing');
  const cur = slot.grid.cells[slot.index] as Cell;
  const cols = Math.max(1, Math.min(Math.round(c.cols), slot.grid.columns - cur.col));
  const rows = Math.max(1, Math.round(c.rows));
  if (cols === cur.cols && rows === cur.rows) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...slot.grid, cells: placeCell(slot.grid, slot.index, { ...cur, cols, rows }) });
  return done(commit(state, env, d), 'grid.resize', { group: c.node, value: `${cols}x${rows}` });
}


