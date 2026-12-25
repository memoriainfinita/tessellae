// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from './env.ts';
import { Draft, childrenOf } from './model/nodes.ts';
import type { Axis, DockDocument, Id, Layout, LayoutNode, SplitNode } from './model/types.ts';
import { foldedChild, foldedIn } from './queries/fold.ts';
import { nestedRoot } from './queries/levels.ts';

/** Size constraints of a node along an axis, in CSS px. */
export interface Constraint {
  readonly min: number;
  readonly max: number;
  readonly priority: number;
  readonly snap: boolean;
  /** Preferred size, if any type gives one. */
  readonly preferred: number | undefined;
  /** False when everything inside is hidden. */
  readonly visible: boolean;
}

const NONE: Constraint = { min: 0, max: Infinity, priority: 0, snap: false, preferred: undefined, visible: false };

/** Constraints of a node along `axis`, from the size hints of the types of its visible panels. */
export function constraintOf(layout: Layout, doc: DockDocument, env: Env, id: Id, axis: Axis): Constraint {
  const n = layout.nodes[id];
  if (!n) return NONE;
  if (n.kind === 'panel') {
    if (n.hidden) return NONE;
    const inst = doc.instances[n.instance];
    const type = inst ? env.types.get(inst.type) : undefined;
    const hints = type?.size;
    let min = hints?.min ?? 0;
    // A host asks at least for what its dock does, with what is around it; the largest size inside does not limit it (`diseno-presentaciones.md`, 10, 17).
    const dock = type?.hostsDock ? nestedRoot(layout, n.instance) : undefined;
    if (dock) min = Math.max(min, constraintOf(layout, doc, env, dock.id, axis).min + (env.around?.get(n.instance)?.[axis] ?? 0));
    return {
      min,
      max: Math.max(min, hints?.max ?? Infinity),
      priority: hints?.priority ?? 0,
      snap: hints?.snap ?? false,
      preferred: hints?.default,
      visible: true,
    };
  }
  const all = childrenOf(n).map((c) => ({ id: c, k: constraintOf(layout, doc, env, c, axis) })).filter((c) => c.k.visible);
  // What is collapsed asks for nothing; its strip keeps the place.
  const kids = all.filter((c) => !foldedChild(layout, c.id)).map((c) => c.k);
  // The documents zone keeps its space when empty: it shows its empty state.
  if (kids.length === 0) return all.length > 0 || (n.kind === 'tabs' && n.role === 'documents') ? { ...NONE, visible: true } : NONE;
  const along = n.kind === 'split' && n.axis === axis;
  const min = along ? kids.reduce((a, c) => a + c.min, 0) : Math.max(...kids.map((c) => c.min));
  // A mosaic has no largest size of its own, and collapses by columns and rows, not whole (`diseno-presentaciones.md`, 9, 7).
  const mosaic = n.kind === 'mosaic';
  const maxRaw = mosaic ? Infinity : along ? kids.reduce((a, c) => a + c.max, 0) : Math.min(...kids.map((c) => c.max));
  const prefs = kids.map((c) => c.preferred).filter((p): p is number => p !== undefined);
  return {
    min,
    max: Math.max(min, maxRaw),
    priority: Math.max(...kids.map((c) => c.priority)),
    snap: !mosaic && kids.some((c) => c.snap),
    preferred: prefs.length ? (along ? prefs.reduce((a, b) => a + b, 0) : Math.max(...prefs)) : undefined,
    visible: true,
  };
}

/** Constraints of each child of a split along its axis. One collapsed by command neither gives nor takes space. */
export function splitConstraints(layout: Layout, doc: DockDocument, env: Env, s: SplitNode): Constraint[] {
  return s.children.map((c, i) => {
    const k = constraintOf(layout, doc, env, c, s.axis);
    return foldedIn(s, i) ? { ...k, visible: false } : k;
  });
}

/** A split whose child `index` is no longer marked as collapsed; its sizes do not change. */
export function unmarked(s: SplitNode, index: number): SplitNode {
  const { saved, ...rest } = s;
  if (saved?.[index] == null) return s;
  const next = saved.map((x, i) => (i === index ? null : x));
  return next.every((x) => x === null) ? rest : { ...rest, saved: next };
}

/** Open a collapsed child of a split at the size it had, as far as its siblings can give. */
export function expandChild(layout: Layout, doc: DockDocument, env: Env, s: SplitNode, index: number): SplitNode {
  const prev = s.saved?.[index];
  if (prev == null) return s;
  const open = unmarked(s, index);
  const cons = splitConstraints(layout, doc, env, open);
  // Not measured yet, the sizes are proportions: limits in px do not apply.
  const limits = open.basis === null ? cons.map((c) => ({ ...c, min: 0, max: Infinity })) : cons;
  return { ...open, sizes: resizeChild(open.sizes, limits, index, prev - (open.sizes[index] ?? 0)) };
}

function clamp(v: number, c: Constraint): number {
  return Math.min(c.max, Math.max(c.min, v));
}

/**
 * Share a change of available space among children: higher priority absorbs
 * first, within min and max. Hidden children keep size 0. Pure.
 */
export function distribute(sizes: readonly number[], cons: readonly Constraint[], available: number): number[] {
  const out = sizes.map((s, i) => (cons[i]?.visible === false ? 0 : s));
  let delta = available - out.reduce((a, b) => a + b, 0);
  const priorities = [...new Set(cons.filter((c) => c.visible).map((c) => c.priority))].sort((a, b) => b - a);
  for (const p of priorities) {
    let open = out.map((_, i) => i).filter((i) => cons[i]?.visible && cons[i]?.priority === p);
    let guard = 0;
    while (Math.abs(delta) > 1e-6 && open.length && guard++ < 100) {
      const share = delta / open.length;
      const still: number[] = [];
      for (const i of open) {
        const c = cons[i] as Constraint;
        const before = out[i] as number;
        const after = clamp(before + share, c);
        out[i] = after;
        delta -= after - before;
        if (after === before + share) still.push(i);
      }
      open = still;
    }
  }
  if (Math.abs(delta) > 1e-6) {
    const last = out.map((_, i) => i).filter((i) => cons[i]?.visible !== false).pop();
    if (last !== undefined) out[last] = Math.max(0, (out[last] as number) + delta);
  }
  return out;
}

/**
 * Grow child `index` by `delta` px (negative shrinks), taking from or giving to
 * its siblings: the following ones first, then the preceding ones. Pure.
 */
export function resizeChild(sizes: readonly number[], cons: readonly Constraint[], index: number, delta: number): number[] {
  const out = [...sizes];
  const self = cons[index];
  if (!self || out[index] === undefined) return out;
  const target = clamp((out[index] as number) + delta, self);
  let need = target - (out[index] as number);
  const order = [
    ...out.map((_, i) => i).filter((i) => i > index),
    ...out.map((_, i) => i).filter((i) => i < index).reverse(),
  ].filter((i) => cons[i]?.visible !== false);
  let moved = 0;
  for (const i of order) {
    if (Math.abs(need) < 1e-6) break;
    const c = cons[i] as Constraint;
    const before = out[i] as number;
    // A sibling gives down to its minimum (or keeps what it has if already below)
    // and takes up to its maximum; never below zero.
    const floor = Math.max(0, Math.min(before, c.min));
    const ceil = Math.max(before, c.max);
    const after = Math.min(ceil, Math.max(floor, before - need));
    out[i] = after;
    const gave = before - after;
    need -= gave;
    moved += gave;
  }
  out[index] = Math.max(0, (out[index] as number) + moved);
  return out;
}

/** Space of a root in CSS px. */
export interface Space {
  readonly inline: number;
  readonly block: number;
}

/**
 * Effective px sizes of every split under a root for the given space: stored
 * proportions are scaled, measured sizes are redistributed by priority when the
 * space changed. A query: the state does not change.
 */
export function resolveSizes(layout: Layout, doc: DockDocument, env: Env, root: Id, space: Space): Map<Id, number[]> {
  const out = new Map<Id, number[]>();
  walkSpaces(layout, doc, env, root, space, (n, _s, px) => {
    if (px) out.set(n.id, px);
  });
  return out;
}

/** Visit the nodes under a root with the space each one has; splits come with the px of their children. Groups of a mosaic are not told apart. */
export function walkSpaces(layout: Layout, doc: DockDocument, env: Env, root: Id, space: Space, at: (n: LayoutNode, space: Space, px?: number[]) => void): void {
  const visit = (id: Id, s: Space): void => {
    const n = layout.nodes[id];
    if (!n) return;
    if (n.kind === 'split') {
      const avail = n.axis === 'inline' ? s.inline : s.block;
      const px = sizesFor(n, splitConstraints(layout, doc, env, n), avail);
      at(n, s, px);
      n.children.forEach((c, i) => visit(c, n.axis === 'inline' ? { ...s, inline: px[i] ?? 0 } : { ...s, block: px[i] ?? 0 }));
      return;
    }
    at(n, s);
    for (const c of childrenOf(n)) visit(c, s);
  };
  visit(root, space);
}

/**
 * Measured sizes within their limits first, then shared to fill `available` by
 * priority. Without the first step, a child left under its minimum stayed
 * there while the one with priority took all the space (reported from titulus,
 * 2026-12-25). Pure.
 */
export function fitSizes(sizes: readonly number[], cons: readonly Constraint[], available: number): number[] {
  return distribute(
    sizes.map((s, i) => {
      const c = cons[i];
      return c?.visible ? clamp(s, c) : s;
    }),
    cons,
    available,
  );
}

function sizesFor(n: SplitNode, cons: readonly Constraint[], avail: number): number[] {
  const visible = n.sizes.map((s, i) => (cons[i]?.visible === false ? 0 : s));
  if (n.basis === null) {
    const total = visible.reduce((a, b) => a + b, 0);
    // Clamp each share to its type's min and max first, then share what is
    // left over or missing by priority.
    const scaled = visible.map((s, i) => {
      const c = cons[i];
      const v = total > 0 ? (s * avail) / total : 0;
      return c?.visible ? clamp(v, c) : v;
    });
    return distribute(scaled, cons, avail);
  }
  return fitSizes(visible, cons, avail);
}

/**
 * First measurement: turn proportion sizes (`basis: null`) under a root into px
 * for the given space. Outside history; measured splits are left alone.
 */
export function materializeSizes(layout: Layout, doc: DockDocument, env: Env, root: Id, space: Space): Layout {
  const resolved = resolveSizes(layout, doc, env, root, space);
  const d = new Draft(layout);
  const visit = (id: Id, s: Space): void => {
    const n = d.get(id);
    if (!n) return;
    if (n.kind === 'split') {
      const avail = n.axis === 'inline' ? s.inline : s.block;
      const px = resolved.get(id) ?? [...n.sizes];
      if (n.basis === null) {
        // Visible children take their resolved px, within their min and max.
        // Hidden ones are scaled, so a hidden view keeps its share.
        const total = n.sizes.reduce((a, b) => a + b, 0);
        const shown = n.children.map((c) => constraintOf(layout, doc, env, c, n.axis).visible);
        const sizes = n.sizes.map((x, i) =>
          shown[i] && px[i] !== undefined ? px[i] : total > 0 ? (x * avail) / total : avail / n.sizes.length,
        );
        // Sizes saved before a collapse were proportions too.
        const saved = n.saved?.map((x) => (x === null ? null : total > 0 ? (x * avail) / total : x));
        d.set(saved ? { ...n, sizes, saved, basis: avail } : { ...n, sizes, basis: avail });
      }
      n.children.forEach((c, i) => visit(c, n.axis === 'inline' ? { ...s, inline: px[i] ?? 0 } : { ...s, block: px[i] ?? 0 }));
      return;
    }
    for (const c of childrenOf(n)) visit(c, s);
  };
  visit(root, space);
  return d.finish();
}
