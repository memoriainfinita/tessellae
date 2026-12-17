// SPDX-License-Identifier: GPL-3.0-or-later
// A mosaic as painted in a space, and what is collapsed in any container (`diseno-presentaciones.md`, 9).
import type { Env } from '../env.ts';
import { childrenOf, rootOf } from '../model/nodes.ts';
import { columnCount, foldOf, leastOf, tileFolded, tilesOf, weightsOf, type Tile } from '../model/mosaic.ts';
import type { Axis, DockDocument, DockState, Id, Layout, MosaicNode } from '../model/types.ts';
import { constraintOf, distribute, walkSpaces, type Constraint, type Space } from '../sizing.ts';
import { foldedChild } from './fold.ts';
import { holderOf } from './levels.ts';

/** The columns or the rows of a mosaic. */
export interface Tracks {
  /** Size of each: px when the space is known, weights when it is not. A collapsed one has 0. */
  readonly sizes: readonly number[];
  /** Indices of the collapsed ones. */
  readonly folded: readonly number[];
  /** Constraints of each, from the types of its groups. */
  readonly limits: readonly Constraint[];
}

/** A mosaic in a space: where each shown group goes, and the size of its columns and rows. */
export interface MosaicView {
  readonly mosaic: Id;
  /** The space it was worked out for, if known. */
  readonly space: Space | undefined;
  readonly tiles: readonly Tile[];
  readonly inline: Tracks;
  readonly block: Tracks;
}

function placedShown(layout: Layout, doc: DockDocument, env: Env, id: Id): boolean {
  const n = layout.nodes[id];
  if (!n) return false;
  if (n.kind === 'panel') {
    const i = doc.instances[n.instance];
    return !n.hidden && !!i && !i.migrationFailed && env.types.has(i.type);
  }
  if (n.kind === 'tabs' && n.autoHide) {
    // Hidden in an edge: it leaves its place for the strip of the edge (hueco 18).
    const r = layout.nodes[rootOf(layout, id) ?? ''];
    if (r?.kind === 'root' && r.place.type === 'edge') return false;
  }
  if (n.kind === 'tabs' && n.role === 'documents') return true;
  return childrenOf(n).some((c) => placedShown(layout, doc, env, c));
}

/** The groups of a mosaic that take a place: the ones with something to show. */
export function shownGroups(layout: Layout, doc: DockDocument, env: Env, m: MosaicNode): Id[] {
  return m.children.filter((c) => placedShown(layout, doc, env, c));
}

const finiteMax = (xs: readonly number[]): number => (xs.length ? Math.min(...xs) : Infinity);

function limitsOf(tiles: readonly Tile[], cons: readonly Constraint[], mins: readonly number[], axis: Axis): Constraint[] {
  return mins.map((min, k) => {
    const own = cons.filter((_, i) => (axis === 'inline' ? tiles[i]?.col : tiles[i]?.row) === k);
    // The wide last group limits no column's largest size (hueco 49).
    const single = cons.filter((_, i) => (axis === 'inline' ? tiles[i]?.col === k && tiles[i]?.cols === 1 : tiles[i]?.row === k));
    const prefs = own.map((c) => c.preferred).filter((p): p is number => p !== undefined);
    return {
      min,
      max: Math.max(min, finiteMax(single.map((c) => c.max))),
      priority: Math.max(0, ...own.map((c) => c.priority)),
      snap: own.some((c) => c.snap),
      preferred: prefs.length ? Math.max(...prefs) : undefined,
      visible: true,
    };
  });
}

const total = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** `wide`: the last group over several columns, with the least it asks of them together. */
function tracks(weights: readonly number[], limits: readonly Constraint[], folded: readonly number[], space: number | undefined, wide?: { readonly from: number; readonly min: number }): Tracks {
  const open = limits.map((c, i) => (folded.includes(i) ? { ...c, visible: false } : c));
  const used = weights.map((w, i) => (folded.includes(i) ? 0 : w));
  if (space === undefined) return { sizes: used, folded, limits };
  const spanned = wide ? open.map((_, i) => i).filter((i) => i >= wide.from && open[i]?.visible) : [];
  const last = spanned[spanned.length - 1];
  const mins = open.map((c) => (c.visible ? c.min : 0));
  const missing = wide && last !== undefined ? Math.max(0, wide.min - total(spanned.map((i) => mins[i] ?? 0))) : 0;
  // When the least sizes do not fit, the mosaic scrolls.
  const room = Math.max(space, total(mins) + missing);
  const sum = total(used);
  const scaled = used.map((w, i) => {
    const c = open[i] as Constraint;
    return c.visible && sum > 0 ? Math.min(c.max, Math.max(c.min, (w * room) / sum)) : 0;
  });
  const sizes = distribute(scaled, open, room);
  if (!wide || last === undefined) return { sizes, folded, limits };
  // What the wide group misses, the last of its columns gets from the ones outside (hueco 49).
  const short = wide.min - total(spanned.map((i) => sizes[i] ?? 0));
  let out = sizes;
  if (short > 1e-6) {
    const grown = sizes.map((x, i) => (i === last ? x + short : x));
    const hold = open.map((c, i) => (spanned.includes(i) ? { ...c, min: grown[i] as number, max: Math.max(c.max, grown[i] as number) } : c));
    out = distribute(grown, hold, room);
  }
  const rest = total(spanned.filter((i) => i !== last).map((i) => out[i] ?? 0));
  return {
    sizes: out,
    folded,
    limits: limits.map((c, i) => {
      const min = i === last ? Math.max(c.min, wide.min - rest) : c.min;
      return min === c.min ? c : { ...c, min, max: Math.max(min, c.max) };
    }),
  };
}

/** A mosaic in a space, or by weights when the space is not known. `open`: as if nothing were collapsed. */
export function viewMosaic(layout: Layout, doc: DockDocument, env: Env, m: MosaicNode, space: Space | undefined, open = false): MosaicView {
  const groups = shownGroups(layout, doc, env, m);
  const inline = groups.map((g) => constraintOf(layout, doc, env, g, 'inline'));
  const block = groups.map((g) => constraintOf(layout, doc, env, g, 'block'));
  const least = groups.map((_, i) => ({ inline: inline[i]?.min ?? 0, block: block[i]?.min ?? 0 }));
  const columns = columnCount(m, least, space);
  const tiles = tilesOf(groups, columns);
  const rows = Math.max(1, Math.ceil(groups.length / columns));
  const fold = open ? undefined : foldOf(m, columns, groups);
  const end = tiles[tiles.length - 1];
  const wide = end && end.cols > 1 ? { from: end.col, min: least[tiles.length - 1]?.inline ?? 0 } : undefined;
  return {
    mosaic: m.id,
    space,
    tiles,
    inline: tracks(weightsOf(m.cols, columns), limitsOf(tiles, inline, leastOf(tiles, least, 'inline', columns), 'inline'), fold?.cols ?? [], space?.inline, wide),
    block: tracks(weightsOf(m.rows, rows), limitsOf(tiles, block, leastOf(tiles, least, 'block', rows), 'block'), fold?.rows ?? [], space?.block),
  };
}

/** A mosaic of the active layout, in its space as measured last. */
export function mosaicNow(state: DockState, env: Env, id: Id): MosaicView | undefined {
  const layout = state.doc.layouts[state.view.layout];
  const m = layout?.nodes[id];
  return layout && m?.kind === 'mosaic' ? viewMosaic(layout, state.doc, env, m, state.view.spaces[id]) : undefined;
}

/** Space of each mosaic under a root, for the root's space. */
export function mosaicSpaces(layout: Layout, doc: DockDocument, env: Env, root: Id, space: Space): [Id, Space][] {
  const out: [Id, Space][] = [];
  walkSpaces(layout, doc, env, root, space, (n, s) => {
    if (n.kind === 'mosaic') out.push([n.id, s]);
  });
  return out;
}

/** True when a tile of a mosaic is out of sight: its row, or every column it takes, is collapsed. */
export function foldedTile(v: MosaicView, t: Tile): boolean {
  return tileFolded(t, { cols: v.inline.folded, rows: v.block.folded });
}

/** True when a node is collapsed in its parent: in a split, or in a collapsed column or row of a mosaic. */
export function isFolded(state: DockState, env: Env, id: Id): boolean {
  const layout = state.doc.layouts[state.view.layout];
  const p = layout?.nodes[layout.nodes[id]?.parent ?? ''];
  if (!layout || !p) return false;
  if (p.kind !== 'mosaic') return foldedChild(layout, id);
  if (!p.folded) return false;
  const v = mosaicNow(state, env, p.id);
  const t = v?.tiles.find((x) => x.group === id);
  return !!v && !!t && foldedTile(v, t);
}

/** The nearest collapsed node from `id` up, itself included and through the hosts of the docks it is in: what hides it. Undefined when nothing does. */
export function foldedAt(state: DockState, env: Env, id: Id): Id | undefined {
  const layout = state.doc.layouts[state.view.layout];
  let n = layout?.nodes[id];
  let guard = 0;
  while (layout && n && guard++ < 1000) {
    if (n.kind === 'root') {
      n = n.place.type === 'nested' ? holderOf(layout, n.place.host) : undefined;
      continue;
    }
    if (isFolded(state, env, n.id)) return n.id;
    n = layout.nodes[n.parent];
  }
  return undefined;
}
