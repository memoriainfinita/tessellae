// SPDX-License-Identifier: GPL-3.0-or-later
// Commands of a mosaic (`diseno-presentaciones.md`, 9).
import type { Env } from '../env.ts';
import { Draft, childrenOf, rootOf } from '../model/nodes.ts';
import { nextTile, sameWeights, weightsOf, withWeights, type Tile } from '../model/mosaic.ts';
import type { Axis, DockState, Id, Layout, LayoutNode, MosaicFold, MosaicNode, SplitNode } from '../model/types.ts';
import { admits } from '../presentation.ts';
import { foldedTile, mosaicNow, viewMosaic, type MosaicView, type Tracks } from '../queries/mosaic.ts';
import { activeLayout, movingInstances, type Target } from '../queries/targets.ts';
import type { InsertSizing } from '../registry.ts';
import { resizeChild } from '../sizing.ts';
import { commit, typeOfInstance, withLayout } from './ops.ts';
import { reject, type Applied, type CommandOf, type Outcome, type Rejected } from './types.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

/** Where a group is in a mosaic, for announcements: its row and column, from 1. Nothing when it is not in one. */
export function tileParams(state: DockState, env: Env, group: Id): { row?: number; column?: number } {
  const layout = activeLayout(state);
  const p = layout.nodes[layout.nodes[group]?.parent ?? ''];
  const t = p?.kind === 'mosaic' ? mosaicNow(state, env, p.id)?.tiles.find((x) => x.group === group) : undefined;
  return t ? { row: t.row + 1, column: t.col + 1 } : {};
}

// ---- Columns, order ----

export function columns(state: DockState, env: Env, c: CommandOf<'mosaic.columns'>): Outcome {
  const layout = activeLayout(state);
  const m = layout.nodes[c.mosaic];
  if (m?.kind !== 'mosaic') return reject('missing');
  if (c.columns !== 'auto' && (!Number.isInteger(c.columns) || c.columns < 1)) return reject('invalid');
  if (m.columns === c.columns) return reject('no-change');
  const d = new Draft(layout);
  d.set({ ...m, columns: c.columns });
  const s = commit(state, env, d);
  return done(s, 'mosaic.columns', { value: c.columns, count: mosaicNow(s, env, m.id)?.inline.sizes.length ?? 1 });
}

/** Swap a group with its neighbour; the others do not move (`diseno-presentaciones.md`, 9, 13). */
export function swap(state: DockState, env: Env, c: CommandOf<'mosaic.swap'>): Outcome {
  const layout = activeLayout(state);
  const m = layout.nodes[layout.nodes[c.group]?.parent ?? ''];
  if (m?.kind !== 'mosaic') return reject('missing');
  const v = mosaicNow(state, env, m.id);
  const from = v?.tiles.find((t) => t.group === c.group);
  const to = v && from && nextTile(v.tiles, from, c.axis, c.side);
  if (!to) return reject('no-change', 'no group on that side');
  const i = m.children.indexOf(c.group);
  const k = m.children.indexOf(to.group);
  // Both change place: each type has its say, for the cell it goes to (hueco 26).
  for (const [group, index] of [[c.group, k], [to.group, i]] as const) {
    const g = layout.nodes[group];
    const instances = g?.kind === 'tabs' ? movingInstances(layout, { group }) : g ? childrenOf(g).flatMap((p) => {
      const n = layout.nodes[p];
      return n?.kind === 'panel' ? [n.instance] : [];
    }) : [];
    const target: Target = { kind: 'tile', mosaic: m.id, index };
    for (const instance of instances) {
      const type = typeOfInstance(state, env, instance);
      if (type?.canMove && !type.canMove({ state, instance, target })) return reject('not-allowed');
    }
  }
  const children = [...m.children];
  children[i] = to.group;
  children[k] = c.group;
  const d = new Draft(layout);
  d.set({ ...m, children });
  const s = commit(state, env, d);
  const active = layout.nodes[c.group]?.kind === 'tabs' ? c.group : s.view.activeGroup;
  return done({ ...s, view: { ...s.view, activeGroup: active } }, 'mosaic.swap', { group: c.group, ...tileParams(s, env, c.group) });
}

// ---- In and out ----

function presentationAt(layout: Layout, env: Env, id: Id) {
  const r = layout.nodes[rootOf(layout, id) ?? ''];
  return r?.kind === 'root' ? env.presentations.get(r.presentation) : undefined;
}

/** What `mosaic.arrange` would put in a mosaic: the groups under a node, in reading order, and the containers that go. */
export function arrangeable(state: DockState, env: Env, node: Id): { readonly groups: readonly Id[]; readonly inner: readonly Id[] } | Rejected {
  const layout = activeLayout(state);
  const n = layout.nodes[node];
  const parent = layout.nodes[n?.parent ?? ''];
  if (!n || !parent || n.kind === 'panel') return reject('missing');
  if (n.kind === 'mosaic') return reject('no-change');
  const pres = presentationAt(layout, env, n.id);
  if (!admits(pres, parent.kind, 'mosaic')) return reject('presentation');
  const groups: Id[] = [];
  const inner: Id[] = [];
  const visit = (id: Id): boolean => {
    const x = layout.nodes[id];
    if (!x) return true;
    if (x.kind === 'tabs' || x.kind === 'stack') {
      groups.push(id);
      return admits(pres, 'mosaic', x.kind);
    }
    if (x.kind !== 'split' && x.kind !== 'mosaic') return false;
    inner.push(id);
    return x.children.every(visit);
  };
  if (!visit(n.id) || !groups.length) return reject('invalid', 'it has parts a grid cannot hold');
  return { groups, inner };
}

/** Every group under a node into an automatic mosaic in its place; what was collapsed opens (hueco 46). */
export function arrange(state: DockState, env: Env, c: CommandOf<'mosaic.arrange'>): Outcome {
  const what = arrangeable(state, env, c.node);
  if ('ok' in what) return what;
  const { groups, inner } = what;
  const layout = activeLayout(state);
  const n = layout.nodes[c.node] as LayoutNode;
  const d = new Draft(layout);
  const m: MosaicNode = { kind: 'mosaic', id: env.ids(), parent: n.parent as Id, children: groups, columns: 'auto', cols: [], rows: [] };
  d.replace(n.id, m);
  for (const id of inner) d.remove(id);
  for (const g of groups) d.set({ ...d.need(g), parent: m.id } as LayoutNode);
  return done(commit(state, env, d), 'mosaic.arrange', { count: groups.length });
}

/** A mosaic into a split by rows, with the columns and sizes it shows. */
export function split(state: DockState, env: Env, c: CommandOf<'mosaic.split'>): Outcome {
  const layout = activeLayout(state);
  const m = layout.nodes[c.mosaic];
  const parent = layout.nodes[m?.parent ?? ''];
  if (m?.kind !== 'mosaic' || !parent) return reject('missing');
  if (!m.children.length) return reject('invalid', 'the grid is empty');
  const pres = presentationAt(layout, env, m.id);
  if (!admits(pres, parent.kind, 'split') || !m.children.every((g) => admits(pres, 'split', layout.nodes[g]?.kind ?? 'tabs'))) return reject('presentation');
  const space = state.view.spaces[m.id];
  // Open: a collapsed column has no like in a split by rows.
  const v = viewMosaic(layout, state.doc, env, m, space, true);
  const at = new Map<Id, Tile>(v.tiles.map((t) => [t.group, t]));
  const mean = v.inline.sizes.reduce((a, b) => a + b, 0) / Math.max(1, v.inline.sizes.length);
  const rows: { id: Id; size: number }[][] = v.block.sizes.map(() => []);
  let row = 0;
  for (const id of m.children) {
    const t = at.get(id);
    if (t) row = t.row;
    // A hidden group stays by the one before it, with an average share for when it comes back.
    const size = t ? v.inline.sizes.slice(t.col, t.col + t.cols).reduce((a, b) => a + b, 0) : mean;
    rows[row]?.push({ id, size });
  }
  const d = new Draft(layout);
  const box = (axis: Axis, parts: readonly { id: Id; size: number }[], basis: number | undefined): Id => {
    const [only] = parts;
    if (parts.length === 1 && only) return only.id;
    const s: SplitNode = { kind: 'split', id: env.ids(), parent: '', axis, children: parts.map((p) => p.id), sizes: parts.map((p) => p.size), basis: basis ?? null };
    d.set(s);
    for (const p of parts) d.set({ ...d.need(p.id), parent: s.id } as LayoutNode);
    return s.id;
  };
  const lines = rows.map((parts, i) => ({ parts, size: v.block.sizes[i] ?? 1 })).filter((r) => r.parts.length);
  const top = box('block', lines.map((r) => ({ id: box('inline', r.parts, space?.inline), size: r.size })), space?.block);
  d.replace(m.id, d.need(top));
  d.remove(m.id);
  return done(commit(state, env, d), 'mosaic.split', { count: m.children.length });
}

// ---- Sizes: a group stands for its column (`inline`) or its row (`block`) ----

interface Track {
  readonly m: MosaicNode;
  readonly v: MosaicView;
  readonly axis: Axis;
  readonly tracks: Tracks;
  readonly index: number;
}

const other = (axis: Axis): 'inline' | 'block' => (axis === 'inline' ? 'block' : 'inline');
const foldKey = (axis: Axis): 'cols' | 'rows' => (axis === 'inline' ? 'cols' : 'rows');

/** The column or row of a group of a mosaic, or undefined when the group is not shown. */
export function trackOf(state: DockState, env: Env, m: MosaicNode, group: Id, axis: Axis): Track | undefined {
  const v = mosaicNow(state, env, m.id);
  const t = v?.tiles.find((x) => x.group === group);
  if (!v || !t) return undefined;
  return { m, v, axis, tracks: v[axis], index: axis === 'inline' ? t.col : t.row };
}

function params(t: Pick<Track, 'axis' | 'tracks'>, index: number): Record<string, unknown> {
  const sizes = t.tracks.sizes;
  const total = sizes.reduce((a, b) => a + b, 0);
  return { track: t.axis === 'inline' ? 'column' : 'row', index: index + 1, share: total > 0 ? (sizes[index] ?? 0) / total : 0 };
}

/** The fold with some tracks collapsed, or none when nothing is. */
function foldWith(t: Pick<Track, 'm' | 'v' | 'axis'>, folded: readonly number[]): MosaicFold | undefined {
  const rest = t.v[other(t.axis)].folded;
  if (!folded.length && !rest.length) return undefined;
  const along = [...folded].sort((a, b) => a - b);
  return {
    columns: t.v.inline.sizes.length,
    children: t.m.children,
    groups: t.v.tiles.map((x) => x.group),
    cols: t.axis === 'inline' ? along : rest,
    rows: t.axis === 'block' ? along : rest,
  };
}

function withFold(m: MosaicNode, fold: MosaicFold | undefined): MosaicNode {
  const { folded: _f, ...rest } = m;
  return fold ? { ...rest, folded: fold } : rest;
}

/** Put a mosaic in the state and announce the track that changed. */
function put(state: DockState, env: Env, next: MosaicNode, axis: Axis, index: number, key: Applied['announce']['key']): Outcome {
  const d = new Draft(activeLayout(state));
  d.set(next);
  const s = commit(state, env, d);
  const v = mosaicNow(s, env, next.id);
  return done(s, key, v ? params({ axis, tracks: v[axis] }, index) : {});
}

/** New sizes for the tracks of an axis; `folded` are the ones still collapsed. */
function resized(state: DockState, env: Env, t: Track, sizes: readonly number[], folded: readonly number[], key: Applied['announce']['key']): Outcome {
  const k = foldKey(t.axis);
  if (folded.length === t.tracks.folded.length && sizes.every((x, i) => Math.abs(x - (t.tracks.sizes[i] ?? 0)) < 1e-6)) return reject('no-change');
  const next = { ...withFold(t.m, foldWith(t, folded)), [k]: withWeights(t.m[k], sizes, folded) };
  return put(state, env, next, t.axis, t.index, key);
}

/** Constraints with a track open, if it was collapsed. */
function openLimits(t: Track, folded: readonly number[]) {
  return t.tracks.limits.map((c, i) => (folded.includes(i) ? { ...c, visible: false } : c));
}

export function growTrack(state: DockState, env: Env, t: Track, by: number, key: 'size.grow' | 'size.shrink'): Outcome {
  if (!t.v.space) return reject('invalid', 'not measured yet');
  const closed = t.tracks.folded.includes(t.index);
  if (by <= 0 && closed) return reject('no-change');
  const c = t.tracks.limits[t.index];
  // As in a split; px come from weights here, so within half a px.
  if (by < 0 && c?.snap && c.min > 0 && (t.tracks.sizes[t.index] ?? 0) + by <= c.min / 2 + 0.5) {
    const r = collapseTrack(state, env, t);
    if (r.ok) return r;
  }
  const folded = t.tracks.folded.filter((i) => i !== t.index);
  return resized(state, env, t, resizeChild(t.tracks.sizes, openLimits(t, folded), t.index, by), folded, key);
}

/** The largest default of the types in it; equal parts when none gives one. */
export function resetTrack(state: DockState, env: Env, t: Track): Outcome {
  if (!t.v.space) return reject('invalid', 'not measured yet');
  const folded = t.tracks.folded.filter((i) => i !== t.index);
  const total = t.tracks.sizes.reduce((a, b) => a + b, 0);
  const want = t.tracks.limits[t.index]?.preferred ?? total / (t.tracks.sizes.length - folded.length);
  return resized(state, env, t, resizeChild(t.tracks.sizes, openLimits(t, folded), t.index, want - (t.tracks.sizes[t.index] ?? 0)), folded, 'size.reset');
}

export function collapseTrack(state: DockState, env: Env, t: Track): Outcome {
  const now = t.tracks.folded;
  if (now.includes(t.index)) return reject('no-change');
  if (now.length + 1 >= t.tracks.sizes.length) return reject('invalid', 'the last one open');
  const fold = foldWith(t, [...now, t.index]) as MosaicFold;
  // What goes out of sight must allow it: the groups that start here, and a wide one whose columns are all collapsed.
  const layout = activeLayout(state);
  const next: MosaicView = { ...t.v, inline: { ...t.v.inline, folded: fold.cols }, block: { ...t.v.block, folded: fold.rows } };
  const going = t.v.tiles.filter((x) => (t.axis === 'inline' ? x.col : x.row) === t.index || (foldedTile(next, x) && !foldedTile(t.v, x)));
  const firm = going.some((x) => childrenOf(layout.nodes[x.group] as LayoutNode).some((p) => {
    const n = layout.nodes[p];
    return n?.kind === 'panel' && typeOfInstance(state, env, n.instance)?.size?.collapse === false;
  }));
  if (firm) return reject('invalid', 'does not collapse');
  return put(state, env, withFold(t.m, fold), t.axis, t.index, 'size.collapse');
}

export function expandTrack(state: DockState, env: Env, t: Track): Outcome {
  if (!t.tracks.folded.includes(t.index)) return reject('no-change');
  return put(state, env, withFold(t.m, foldWith(t, t.tracks.folded.filter((i) => i !== t.index))), t.axis, t.index, 'size.expand');
}

/** `size.set` on a mosaic: one size per column or row it has now, px or proportions. */
export function setTracks(state: DockState, env: Env, m: MosaicNode, axis: Axis | undefined, sizes: readonly number[]): Outcome {
  const v = mosaicNow(state, env, m.id);
  if (!v || !axis) return reject('invalid', 'a grid needs an axis');
  if (sizes.length !== v[axis].sizes.length || sizes.some((x) => !Number.isFinite(x) || x < 0) || !sizes.some((x) => x > 0)) return reject('invalid');
  const folded = v[axis].folded.filter((i) => !((sizes[i] ?? 0) > 0));
  const k = foldKey(axis);
  const weights = withWeights(m[k], sizes, folded);
  const same = folded.length === v[axis].folded.length && sameWeights(weights.slice(0, sizes.length), weightsOf(m[k], sizes.length));
  if (same) return reject('no-change');
  return put(state, env, { ...withFold(m, foldWith({ m, v, axis }, folded)), [k]: weights }, axis, 0, 'size.set');
}

/** Equal columns, equal rows, or both without an axis. What is collapsed stays so. */
export function equalTracks(state: DockState, env: Env, m: MosaicNode, axis: Axis | undefined): Outcome {
  const v = mosaicNow(state, env, m.id);
  if (!v) return reject('missing');
  let next = m;
  for (const a of axis ? [axis] : (['inline', 'block'] as const)) {
    const k = foldKey(a);
    const n = v[a].sizes.length;
    const now = weightsOf(m[k], n);
    const mean = now.reduce((x, y) => x + y, 0) / n;
    if (!sameWeights(now, now.map(() => mean))) next = { ...next, [k]: [...now.map(() => mean), ...m[k].slice(n)] };
  }
  if (next === m) return reject('no-change');
  const d = new Draft(activeLayout(state));
  d.set(next);
  return done(commit(state, env, d), 'size.equalize', axis ? { track: axis === 'inline' ? 'column' : 'row' } : {});
}

/** Open what hides a group of a mosaic: its row, and its first column when every one it takes is collapsed. */
export function openTile(state: DockState, env: Env, m: MosaicNode, group: Id): DockState {
  const v = mosaicNow(state, env, m.id);
  const t = v?.tiles.find((x) => x.group === group);
  if (!v || !t || !foldedTile(v, t)) return state;
  const cols = foldedTile({ ...v, block: { ...v.block, folded: [] } }, t) ? v.inline.folded.filter((i) => i !== t.col) : v.inline.folded;
  const rows = v.block.folded.filter((i) => i !== t.row);
  const fold = cols.length || rows.length ? { ...(m.folded as MosaicFold), cols, rows } : undefined;
  const d = new Draft(activeLayout(state));
  d.set(withFold(m, fold));
  return withLayout(state, d.finish());
}

/**
 * Share given to the column or row a new group makes, from the type's `insert`
 * (hueco 25): `distribute` evens the axis, `take` halves the one of the active
 * group, `auto` the largest; without one, its own weight. Nothing changes when
 * the group went into a row with room.
 */
export function shareNew(before: DockState, after: DockState, env: Env, mosaic: Id, insert: InsertSizing | undefined): DockState {
  if (insert !== 'distribute' && insert !== 'take' && insert !== 'auto') return after;
  const was = mosaicNow(before, env, mosaic);
  const layout = activeLayout(after);
  const m = layout.nodes[mosaic];
  const now = m?.kind === 'mosaic' ? viewMosaic(layout, after.doc, env, m, before.view.spaces[mosaic]) : undefined;
  if (!was?.tiles.length || m?.kind !== 'mosaic' || !now) return after;
  let next: MosaicNode = m;
  for (const axis of ['inline', 'block'] as const) {
    const n = now[axis].sizes.length;
    if (n <= was[axis].sizes.length) continue;
    const k = foldKey(axis);
    const w = weightsOf(m[k], n);
    const last = n - 1;
    if (insert === 'distribute') {
      const mean = w.reduce((a, b) => a + b, 0) / n;
      w.fill(mean);
    } else {
      const active = was.tiles.find((t) => t.group === before.view.activeGroup);
      const old = w.slice(0, last);
      const from = insert === 'take' && active ? (axis === 'inline' ? active.col : active.row) : old.indexOf(Math.max(...old));
      const half = (w[from] ?? 1) / 2;
      w[from] = half;
      w[last] = half;
    }
    next = { ...next, [k]: [...w, ...m[k].slice(n)] };
  }
  if (next === m) return after;
  const d = new Draft(layout);
  d.set(next);
  return withLayout(after, d.finish());
}
