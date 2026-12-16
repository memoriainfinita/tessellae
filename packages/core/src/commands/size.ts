// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { Draft } from '../model/nodes.ts';
import type { Axis, DockState, Id, Layout, RootNode, SplitNode, StackNode } from '../model/types.ts';
import { activeLayout } from '../queries/targets.ts';
import { foldedIn } from '../queries/fold.ts';
import { expandChild, resizeChild, splitConstraints, unmarked } from '../sizing.ts';
import { collapseTrack, equalTracks, expandTrack, growTrack, resetTrack, setTracks, trackOf } from './mosaic.ts';
import { commit } from './ops.ts';
import * as win from './window.ts';
import { reject, type Applied, type CommandOf, type Outcome } from './types.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

/** The nearest node, from `id` up, whose parent is a split; with that split and the index. */
function splitSlot(layout: Layout, id: Id): { split: SplitNode; index: number } | undefined {
  let n = layout.nodes[id];
  let guard = 0;
  while (n && n.parent !== null && guard++ < 1000) {
    const p = layout.nodes[n.parent];
    if (p?.kind === 'split') return { split: p, index: p.children.indexOf(n.id) };
    n = p;
  }
  return undefined;
}

/** The column or row of the mosaic a node is in, unless a split is nearer; null when its group takes no place now. */
function trackSlot(state: DockState, env: Env, id: Id, axis: Axis = 'inline'): ReturnType<typeof trackOf> | null {
  const layout = activeLayout(state);
  let n = layout.nodes[id];
  let guard = 0;
  while (n && n.parent !== null && guard++ < 1000) {
    const p = layout.nodes[n.parent];
    if (p?.kind === 'split') return undefined;
    if (p?.kind === 'mosaic') return trackOf(state, env, p, n.id, axis) ?? null;
    n = p;
  }
  return undefined;
}

function sameSizes(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((x, i) => Math.abs(x - (b[i] ?? 0)) < 1e-6);
}

function setSizes(state: DockState, env: Env, split: SplitNode, sizes: number[], key: Applied['announce']['key'], node: Id, extra: Partial<SplitNode> = {}): Outcome {
  const now = activeLayout(state).nodes[split.id];
  if (now?.kind === 'split' && now.saved === split.saved && sameSizes(now.sizes, sizes) && !Object.keys(extra).length) return reject('no-change');
  const d = new Draft(activeLayout(state));
  d.set({ ...split, ...extra, sizes });
  return done(commit(state, env, d), key, { value: Math.round(sizes[split.children.indexOf(node)] ?? 0) });
}

/** An edge root: its thickness changes (`diseno-presentaciones.md`, 7, B). */
function edgeRoot(layout: Layout, id: Id): RootNode | undefined {
  const n = layout.nodes[id];
  return n?.kind === 'root' && n.place.type === 'edge' ? n : undefined;
}

function setEdge(state: DockState, env: Env, r: RootNode, size: number | undefined, key: Applied['announce']['key']): Outcome {
  if (r.place.type !== 'edge') return reject('invalid');
  if (size === undefined) {
    if (r.place.size === undefined) return reject('no-change');
    const { size: _s, ...place } = r.place;
    const d = new Draft(activeLayout(state));
    d.set({ ...r, place });
    return done(commit(state, env, d), key, { root: r.id });
  }
  const r2 = win.edgeSize(state, env, { type: 'edge.size', root: r.id, size });
  return r2.ok ? done(r2.state, key, { root: r.id, value: (r2.announce.params as { value?: number }).value ?? size }) : r2;
}

function grow(state: DockState, env: Env, node: Id, by: number, axis: Axis | undefined, key: 'size.grow' | 'size.shrink'): Outcome {
  const layout = activeLayout(state);
  const track = trackSlot(state, env, node, axis);
  if (track !== undefined) return track ? growTrack(state, env, track, by, key) : reject('invalid', 'not shown');
  const er = edgeRoot(layout, node);
  if (er?.place.type === 'edge') {
    // Without a size yet, the DOM layer sends `edge.size` with what it painted.
    if (er.place.size === undefined) return reject('invalid', 'edge not sized yet');
    return setEdge(state, env, er, er.place.size + by, key);
  }
  const slot = splitSlot(layout, node);
  if (!slot) return reject('invalid', 'not inside a split');
  const { index } = slot;
  const self = slot.split.children[index] as Id;
  if (by <= 0 && foldedIn(slot.split, index)) return reject('no-change');
  // Growing a collapsed child opens it, at its minimum at least.
  const split = unmarked(slot.split, index);
  const cons = splitConstraints(layout, state.doc, env, split);
  const c = cons[index];
  // A type with `snap` collapses on reaching half its minimum, as in VS Code (`prd.md`, Modelo).
  if (by < 0 && split.basis !== null && c?.snap && c.min > 0 && (split.sizes[index] ?? 0) + by <= c.min / 2) {
    const r = collapse(state, env, { type: 'size.collapse', node: self });
    if (r.ok) return r;
  }
  return setSizes(state, env, split, resizeChild(split.sizes, cons, index, by), key, self);
}

export function growNode(state: DockState, env: Env, c: CommandOf<'size.grow'>): Outcome {
  return grow(state, env, c.node, Math.abs(c.by), c.axis, 'size.grow');
}

export function shrinkNode(state: DockState, env: Env, c: CommandOf<'size.shrink'>): Outcome {
  return grow(state, env, c.node, -Math.abs(c.by), c.axis, 'size.shrink');
}

export function set(state: DockState, env: Env, c: CommandOf<'size.set'>): Outcome {
  const s = activeLayout(state).nodes[c.split];
  if (s?.kind === 'mosaic') return setTracks(state, env, s, c.axis, c.sizes);
  if (s?.kind !== 'split') return reject('missing');
  if (c.sizes.length !== s.children.length || c.sizes.some((x) => !Number.isFinite(x) || x < 0)) return reject('invalid');
  const total = c.sizes.reduce((a, b) => a + b, 0);
  const open = c.sizes.reduce((x, size, i) => (size > 0 ? unmarked(x, i) : x), s);
  return setSizes(state, env, open, [...c.sizes], 'size.set', s.children[0] as Id, { basis: total });
}

export function reset(state: DockState, env: Env, c: CommandOf<'size.reset'>): Outcome {
  const layout = activeLayout(state);
  const er = edgeRoot(layout, c.node);
  if (er) return setEdge(state, env, er, undefined, 'size.reset');
  const track = trackSlot(state, env, c.node, c.axis);
  if (track !== undefined) return track ? resetTrack(state, env, track) : reject('invalid', 'not shown');
  const slot = splitSlot(layout, c.node);
  if (!slot) return reject('invalid', 'not inside a split');
  const { index } = slot;
  const split = unmarked(slot.split, index);
  const cons = splitConstraints(layout, state.doc, env, split);
  const total = split.sizes.reduce((a, b) => a + b, 0);
  const preferred = cons[index]?.preferred ?? total / split.sizes.length;
  const sizes = resizeChild(split.sizes, cons, index, preferred - (split.sizes[index] ?? 0));
  return setSizes(state, env, split, sizes, 'size.reset', split.children[index] as Id);
}

export function equalize(state: DockState, env: Env, c: CommandOf<'size.equalize'>): Outcome {
  const s = activeLayout(state).nodes[c.split];
  if (s?.kind === 'mosaic') return equalTracks(state, env, s, c.axis);
  if (s?.kind !== 'split') return reject('missing');
  const total = s.sizes.reduce((a, b) => a + b, 0);
  // What is collapsed stays so.
  const open = s.sizes.filter((_, i) => !foldedIn(s, i)).length;
  return setSizes(state, env, s, s.sizes.map((_, i) => (foldedIn(s, i) ? 0 : total / open)), 'size.equalize', s.children[0] as Id);
}

function stackSlot(layout: Layout, id: Id): { stack: StackNode; index: number } | undefined {
  const n = layout.nodes[id];
  const p = n?.parent ? layout.nodes[n.parent] : undefined;
  return p?.kind === 'stack' ? { stack: p, index: p.children.indexOf(id) } : undefined;
}

/** False when a panel inside says it never collapses (`size.collapse: false` of its type). */
export function collapsible(state: DockState, env: Env, node: Id): boolean {
  const layout = activeLayout(state);
  const walk = (id: Id): boolean => {
    const n = layout.nodes[id];
    if (!n) return true;
    if (n.kind === 'panel') {
      const inst = state.doc.instances[n.instance];
      return env.types.get(inst?.type ?? '')?.size?.collapse !== false;
    }
    return 'children' in n ? n.children.every(walk) : true;
  };
  return walk(node);
}

function setExpanded(state: DockState, env: Env, slot: { stack: StackNode; index: number }, on: boolean, key: 'size.collapse' | 'size.expand'): Outcome {
  if (slot.stack.expanded[slot.index] === on) return reject('no-change');
  const d = new Draft(activeLayout(state));
  d.set({ ...slot.stack, expanded: slot.stack.expanded.map((x, i) => (i === slot.index ? on : x)) });
  return done(commit(state, env, d), key, { value: on });
}

/** Collapse a view: in a stack, fold it; in a split, size 0 remembering the size. */
export function collapse(state: DockState, env: Env, c: CommandOf<'size.collapse'>): Outcome {
  const layout = activeLayout(state);
  if (!collapsible(state, env, c.node)) return reject('invalid', 'does not collapse');
  const st = stackSlot(layout, c.node);
  if (st) return setExpanded(state, env, st, false, 'size.collapse');
  const track = trackSlot(state, env, c.node, c.axis);
  if (track !== undefined) return track ? collapseTrack(state, env, track) : reject('invalid', 'not shown');
  const slot = splitSlot(layout, c.node);
  if (!slot) return reject('invalid', 'not inside a split');
  const { split, index } = slot;
  if (foldedIn(split, index)) return reject('no-change');
  const cur = split.sizes[index] ?? 0;
  const sizes = [...split.sizes];
  sizes[index] = 0;
  // Its space goes to the nearest one open, the following ones first; the last one open does not collapse.
  const open = sizes.map((_, i) => i).filter((i) => i !== index && !foldedIn(split, i));
  const neighbour = open.find((i) => i > index) ?? open[open.length - 1];
  if (neighbour === undefined) return reject('invalid', 'the last one open');
  sizes[neighbour] = (sizes[neighbour] ?? 0) + cur;
  const saved = (split.saved ?? split.children.map(() => null)).map((x, i) => (i === index ? cur : x));
  return setSizes(state, env, split, sizes, 'size.collapse', split.children[index] as Id, { saved });
}

export function expand(state: DockState, env: Env, c: CommandOf<'size.expand'>): Outcome {
  const layout = activeLayout(state);
  const st = stackSlot(layout, c.node);
  if (st) return setExpanded(state, env, st, true, 'size.expand');
  const track = trackSlot(state, env, c.node, c.axis);
  if (track !== undefined) return track ? expandTrack(state, env, track) : reject('invalid', 'not shown');
  const slot = splitSlot(layout, c.node);
  if (!slot) return reject('invalid', 'not inside a split');
  const { split, index } = slot;
  if (split.saved?.[index] == null) return reject('no-change');
  const open = expandChild(layout, state.doc, env, split, index);
  return setSizes(state, env, open, [...open.sizes], 'size.expand', split.children[index] as Id);
}
