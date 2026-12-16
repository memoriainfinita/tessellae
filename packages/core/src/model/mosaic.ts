// SPDX-License-Identifier: GPL-3.0-or-later
// Columns, rows and weights of a mosaic, from numbers alone (`diseno-presentaciones.md`, 9).
import type { Axis, Id, MosaicFold, MosaicNode, Side } from './types.ts';

/** Least column width for the automatic count, in CSS px, when the mosaic does not say. */
export const DEFAULT_MIN_COLUMN = 240;

/** The shape cells get closest to when the columns are automatic. */
const IDEAL = 4 / 3;

/** Least size a group asks for, in both axes. */
export interface Least {
  readonly inline: number;
  readonly block: number;
}

/** Where a shown group goes: the last of an incomplete row takes the columns left. */
export interface Tile {
  readonly group: Id;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
}

/** Place of each of `groups`, by rows. */
export function tilesOf(groups: readonly Id[], columns: number): Tile[] {
  return groups.map((group, i) => {
    const col = i % columns;
    return { group, col, row: Math.floor(i / columns), cols: i === groups.length - 1 ? columns - col : 1 };
  });
}

/**
 * Least size of each track: the largest of its groups. One over several
 * columns limits none of them alone: it has to fit in all together (hueco 49).
 */
export function leastOf(tiles: readonly Tile[], least: readonly Least[], axis: Axis, tracks: number): number[] {
  const out = new Array<number>(tracks).fill(0);
  tiles.forEach((t, i) => {
    const want = least[i]?.[axis] ?? 0;
    if (axis === 'block') out[t.row] = Math.max(out[t.row] ?? 0, want);
    else if (t.cols === 1) out[t.col] = Math.max(out[t.col] ?? 0, want);
  });
  return out;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * How many columns to paint. Equal cells: moving a separator never changes the
 * count. Automatic, of those that fit across and also down, the one with cells
 * closest to 4:3, the larger count when tied; if none fits down, the one that
 * scrolls least. With four groups or more, never one column less than groups:
 * it would leave one alone below. Fixed, as many of them as fit.
 */
export function columnCount(m: Pick<MosaicNode, 'columns' | 'minColumn'>, least: readonly Least[], space: { readonly inline: number; readonly block: number } | undefined): number {
  const n = least.length;
  if (n <= 1) return 1;
  const ids = least.map((_, i) => String(i));
  const minColumn = m.minColumn ?? DEFAULT_MIN_COLUMN;
  if (!space) return m.columns === 'auto' ? Math.ceil(Math.sqrt(n)) : Math.min(m.columns, n);
  const fitsAcross = (c: number, floor: number): boolean => {
    const width = space.inline / c;
    return width >= floor && tilesOf(ids, c).every((t, i) => width * t.cols >= (least[i]?.inline ?? 0));
  };
  if (m.columns !== 'auto') {
    for (let c = Math.min(m.columns, n); c > 1; c--) if (fitsAcross(c, minColumn / 2)) return c;
    return 1;
  }
  let best: { c: number; over: number; off: number } | undefined;
  for (let c = 1; c <= n; c++) {
    if (c > 1 && ((n >= 4 && c === n - 1) || !fitsAcross(c, minColumn))) continue;
    const rows = Math.ceil(n / c);
    const over = Math.max(0, sum(leastOf(tilesOf(ids, c), least, 'block', rows)) - space.block);
    const off = Math.abs(Math.log(space.inline / c / (space.block / rows) / IDEAL));
    if (!best || over < best.over - 1e-6 || (Math.abs(over - best.over) <= 1e-6 && off <= best.off + 1e-9)) best = { c, over, off };
  }
  return best?.c ?? 1;
}

/** Weights of the first `count` tracks; one without its own has the mean. */
export function weightsOf(stored: readonly number[], count: number): number[] {
  const mean = stored.length ? sum(stored) / stored.length : 1;
  return Array.from({ length: count }, (_, i) => stored[i] ?? mean);
}

/**
 * The stored weights with the ones in use replaced by these sizes, at the same
 * sum: the rest keep their share for when they come back. The collapsed ones
 * keep their own. A weight is never 0: a track of no size counts as one px.
 */
export function withWeights(stored: readonly number[], sizes: readonly number[], folded: readonly number[] = []): number[] {
  const now = weightsOf(stored, sizes.length);
  const open = now.filter((_, i) => !folded.includes(i));
  const floored = sizes.map((x) => Math.max(1, x));
  const after = sum(floored.filter((_, i) => !folded.includes(i)));
  const scale = after > 0 ? sum(open) / after : 0;
  return [...now.map((w, i) => (folded.includes(i) || scale === 0 ? w : (floored[i] as number) * scale)), ...stored.slice(sizes.length)];
}

/** True if two lists of weights give the same shares. */
export function sameWeights(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((x, i) => Math.abs(x - (b[i] ?? 0)) <= 1e-9 * Math.max(1, Math.abs(x)));
}

/** What is collapsed now: nothing with another number of columns or other groups than when it was. */
export function foldOf(m: MosaicNode, columns: number, groups: readonly Id[]): MosaicFold | undefined {
  const f = m.folded;
  if (!f || f.columns !== columns || f.groups.length !== groups.length || f.groups.some((g, i) => g !== groups[i])) return undefined;
  return f;
}

/** A group over the columns and rows collapsed: out of sight when its row, or every column it takes, is. */
export function tileFolded(t: Tile, f: Pick<MosaicFold, 'cols' | 'rows'> | undefined): boolean {
  if (!f) return false;
  if (f.rows.includes(t.row)) return true;
  for (let c = t.col; c < t.col + t.cols; c++) if (!f.cols.includes(c)) return false;
  return true;
}

/** The next tile from one, by cells; a wide one counts in every column it takes, and starts from its first. */
export function nextTile(tiles: readonly Tile[], from: Tile, axis: Axis, side: Side, open: (t: Tile) => boolean = () => true): Tile | undefined {
  const ok = tiles.filter((t) => t.group !== from.group && open(t));
  const sign = side === 'end' ? 1 : -1;
  const near =
    axis === 'inline'
      ? ok.filter((t) => t.row === from.row && (t.col - from.col) * sign > 0)
      : ok.filter((t) => from.col >= t.col && from.col < t.col + t.cols && (t.row - from.row) * sign > 0);
  // Down from a column the wide last group reaches into, and up from it, both by its columns.
  return near.sort((a, b) => Math.abs(a[axis === 'inline' ? 'col' : 'row'] - from[axis === 'inline' ? 'col' : 'row']) - Math.abs(b[axis === 'inline' ? 'col' : 'row'] - from[axis === 'inline' ? 'col' : 'row']))[0];
}

/** The tile against the side one comes in from (hueco 34). */
export function entryTile(tiles: readonly Tile[], axis: Axis, side: Side, open: (t: Tile) => boolean): Tile | undefined {
  const key = (t: Tile): [number, number] =>
    axis === 'inline' ? [side === 'end' ? t.col : -(t.col + t.cols), t.row] : [side === 'end' ? t.row : -t.row, t.col];
  return tiles.filter(open).sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1])[0];
}

/** True for a group with panels, every one hidden, from a node lookup. */
export function hiddenGroup(id: Id, get: (id: Id) => unknown): boolean {
  const g = get(id) as { role?: string; children?: readonly Id[] } | undefined;
  if (!g?.children?.length || g.role === 'documents') return false;
  return g.children.every((p) => (get(p) as { hidden?: boolean } | undefined)?.hidden === true);
}

const isCount =(x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1;
const isWeight = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;

/**
 * A mosaic with what does not fit corrected, not refused (hueco 44): columns,
 * weights, and what is collapsed. `hidden` tells the groups with every panel
 * hidden: adding, removing, moving, hiding or showing one opens everything.
 * The same node when all is well.
 */
export function normalMosaic(m: MosaicNode, hidden: (group: Id) => boolean): MosaicNode {
  let out = m;
  if (m.columns !== 'auto' && !isCount(m.columns)) out = { ...out, columns: 'auto' };
  if (m.minColumn !== undefined && !isWeight(m.minColumn)) {
    const { minColumn: _m, ...rest } = out;
    out = rest;
  }
  for (const k of ['cols', 'rows'] as const) {
    const list: unknown = m[k];
    if (!Array.isArray(list)) out = { ...out, [k]: [] };
    else if (!list.every(isWeight)) {
      const good = list.filter(isWeight);
      const mean = good.length ? sum(good) / good.length : 1;
      out = { ...out, [k]: list.map((x) => (isWeight(x) ? x : mean)) };
    }
  }
  if (m.folded !== undefined && !goodFold(m, hidden)) {
    const { folded: _f, ...rest } = out;
    out = rest;
  }
  return out;
}

function goodFold(m: MosaicNode, hidden: (group: Id) => boolean): boolean {
  const f = m.folded as Partial<MosaicFold> | null;
  if (!f || !isCount(f.columns) || !Array.isArray(f.groups) || !Array.isArray(f.cols) || !Array.isArray(f.rows)) return false;
  if (!f.cols.length && !f.rows.length) return false;
  const groups: readonly Id[] = f.groups;
  // The same groups in the same order, and none of the shown ones hidden since.
  if (!Array.isArray(f.children) || f.children.length !== m.children.length || m.children.some((c, i) => c !== f.children?.[i])) return false;
  if (!groups.length || groups.some((g) => hidden(g) || !m.children.includes(g))) return false;
  const rows = Math.ceil(groups.length / f.columns);
  const inside = (list: readonly unknown[], tracks: number): boolean =>
    list.length < tracks && new Set(list).size === list.length && list.every((x) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < tracks);
  return (f.cols.length === 0 || inside(f.cols, f.columns)) && (f.rows.length === 0 || inside(f.rows, rows));
}
