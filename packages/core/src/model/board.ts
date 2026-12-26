// SPDX-License-Identifier: GPL-3.0-or-later
// Board cells (`diseno-presentaciones.md`, 8).
import type { BoardHints } from '../registry.ts';
import type { Cell, GridNode } from './types.ts';

/** Least row height of a board, in CSS px, when the grid does not say. */
export const DEFAULT_ROW_HEIGHT = 80;

/** Widget size limits of a type on a board of `columns` columns, defaults filled in. */
export interface BoardSize {
  readonly cols: number;
  readonly rows: number;
  readonly minCols: number;
  readonly minRows: number;
  readonly maxCols: number;
  readonly maxRows: number;
}

/** The size a widget starts with on a board of so many columns. */
export function boardSize(hints: BoardHints | undefined, columns: number): BoardSize {
  const maxCols = Math.max(1, Math.min(columns, hints?.maxCols ?? columns));
  const minCols = Math.max(1, Math.min(maxCols, hints?.minCols ?? 1));
  const maxRows = Math.max(1, hints?.maxRows ?? Number.POSITIVE_INFINITY);
  const minRows = Math.max(1, Math.min(maxRows, hints?.minRows ?? 1));
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(v)));
  return {
    cols: clamp(hints?.cols ?? 4, minCols, maxCols),
    rows: clamp(hints?.rows ?? 2, minRows, maxRows),
    minCols,
    minRows,
    maxCols,
    maxRows,
  };
}

/** Whether two widgets of a board share a cell. */
export function overlaps(a: Cell, b: Cell): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

/** Cell indices in reading order: by row, then from start to end, then by index. */
export function readingIndices(cells: readonly Cell[]): number[] {
  return cells.map((_, i) => i).sort((a, b) => {
    const x = cells[a] as Cell;
    const y = cells[b] as Cell;
    return x.row - y.row || x.col - y.col || a - b;
  });
}

/** A cell inside the board's columns, whole numbers, at least 1 × 1. */
export function clampCell(c: Cell, columns: number): Cell {
  const cols = Math.max(1, Math.min(columns, Math.round(c.cols)));
  const rows = Math.max(1, Math.round(c.rows));
  const col = Math.max(0, Math.min(columns - cols, Math.round(c.col)));
  const row = Math.max(0, Math.round(c.row));
  return col === c.col && row === c.row && cols === c.cols && rows === c.rows ? c : { col, row, cols, rows };
}

/**
 * Place `c` among `placed`: up as far as it can when compacting, then down past
 * anything it overlaps. `kept` (hidden widgets' cells) are never moved into,
 * but a widget already on one stays: only the user puts it there.
 */
function fit(c: Cell, placed: readonly Cell[], compact: boolean, kept: readonly Cell[]): Cell {
  let cur = c;
  if (compact) {
    for (let r = 0; r < cur.row; r++) {
      const up = { ...cur, row: r };
      if (!placed.some((p) => overlaps(up, p)) && !kept.some((p) => overlaps(up, p))) {
        cur = up;
        break;
      }
    }
  }
  const at = (x: Cell): Cell | undefined => placed.find((p) => overlaps(x, p)) ?? (x === c ? undefined : kept.find((p) => overlaps(x, p)));
  let guard = 0;
  let hit = at(cur);
  while (hit && guard++ < 10000) {
    cur = { ...cur, row: hit.row + hit.rows };
    hit = at(cur);
  }
  return cur;
}

/**
 * Cells with nothing overlapping: `first` (if given) stays where it is asked to
 * be and the others, in reading order, go down past what they overlap
 * (mykl, 2026-12-12) or, with `compact`, rise while there is room.
 */
export function settle(grid: Pick<GridNode, 'cells' | 'columns' | 'compact'>, first?: number, hidden: ReadonlySet<number> = NONE): Cell[] {
  if (grid.compact === 'flow') return flow(grid, first, hidden);
  const cells = grid.cells.map((c) => clampCell(c, grid.columns));
  const placed: Cell[] = [];
  // A hidden widget keeps its cell and takes no room until it comes back (`diseno-presentaciones.md`, 8, 6).
  const order = readingIndices(cells).filter((i) => i !== first && !hidden.has(i));
  if (first !== undefined && cells[first]) placed.push(cells[first] as Cell);
  // Its cell still stops the others: nobody rises or settles into it on their own.
  const kept = [...hidden].filter((i) => i !== first && cells[i]).map((i) => cells[i] as Cell);
  for (const i of order) {
    const next = fit(cells[i] as Cell, placed, !!grid.compact, kept);
    cells[i] = next;
    placed.push(next);
  }
  return cells.map((c, i) => (sameCell(c, grid.cells[i]) ? (grid.cells[i] as Cell) : c));
}

/**
 * `compact: 'flow'`: each widget rises to the one above it in its columns and
 * never past it, `first` included once the others made room, and hidden widgets
 * hold no room: those below them close up.
 */
function flow(grid: Pick<GridNode, 'cells' | 'columns'>, first: number | undefined, hidden: ReadonlySet<number>): Cell[] {
  let cells = grid.cells.map((c) => clampCell(c, grid.columns));
  const pass = (from: readonly Cell[], lead?: number): Cell[] => {
    const next = [...from];
    const done: number[] = lead !== undefined && next[lead] ? [lead] : [];
    for (const i of readingIndices(from)) {
      if (i === lead || hidden.has(i)) continue;
      const c = from[i] as Cell;
      // Those above it before the pass, where they are now: one pushed down keeps the ones below it below.
      const above = done.filter((k) => {
        const p = from[k] as Cell;
        return p.col < c.col + c.cols && c.col < p.col + p.cols && p.row + p.rows <= c.row;
      });
      const bottom = (ks: readonly number[]): number => ks.reduce((m, k) => Math.max(m, (next[k] as Cell).row + (next[k] as Cell).rows), 0);
      let cur: Cell = { ...c, row: bottom(above) };
      for (let hits = done.filter((k) => overlaps(cur, next[k] as Cell)); hits.length; hits = done.filter((k) => overlaps(cur, next[k] as Cell))) cur = { ...cur, row: bottom(hits) };
      next[i] = cur;
      done.push(i);
    }
    return next;
  };
  if (first !== undefined) cells = pass(cells, first);
  // Without overlaps a pass only raises, so it ends; the guard is for cells no pass has seen.
  for (let guard = 0; guard < 1000; guard++) {
    const next = pass(cells);
    const same = next.every((c, i) => sameCell(c, cells[i]));
    cells = next;
    if (same) break;
  }
  return cells.map((c, i) => (sameCell(c, grid.cells[i]) ? (grid.cells[i] as Cell) : c));
}

/** Fewest rows a widget fitted to its content is drawn with, unless its cell has fewer. */
export const FIT_MIN_ROWS = 3;

/**
 * The cells as drawn when some widgets take the height of their content: each
 * in `rows` gets those rows, never more than its cell, and on a compact board
 * the ones below close up. The layout keeps the cells it has.
 */
export function fitCells(grid: Pick<GridNode, 'cells' | 'columns' | 'compact'>, rows: ReadonlyMap<number, number>, hidden: ReadonlySet<number> = NONE): readonly Cell[] {
  const cells = grid.cells.map((c, i) => {
    const want = rows.get(i);
    if (want === undefined || hidden.has(i)) return c;
    const n = Math.min(c.rows, Math.max(FIT_MIN_ROWS, Math.ceil(want)));
    return n === c.rows ? c : { ...c, rows: n };
  });
  if (cells.every((c, i) => c === grid.cells[i])) return grid.cells;
  return grid.compact ? settle({ cells, columns: grid.columns, compact: 'flow' }, undefined, hidden) : cells;
}

/**
 * The cells of a board drawn in two columns, for a page too narrow for all of
 * them: in reading order, a widget wider than half the board takes both, and the
 * others go in pairs, both as tall as the taller; one left alone takes both.
 * The layout keeps the cells it has.
 */
export function pairCells(grid: Pick<GridNode, 'cells' | 'columns'>, hidden: ReadonlySet<number> = NONE): Cell[] {
  const out = [...grid.cells];
  const order = readingIndices(grid.cells).filter((i) => !hidden.has(i));
  const wide = (i: number): boolean => (grid.cells[i] as Cell).cols > grid.columns / 2;
  let row = 0;
  for (let k = 0; k < order.length; k++) {
    const a = order[k] as number;
    const b = order[k + 1];
    const { rows } = grid.cells[a] as Cell;
    if (b === undefined || wide(a) || wide(b)) {
      out[a] = { col: 0, row, cols: 2, rows };
      row += rows;
      continue;
    }
    const tall = Math.max(rows, (grid.cells[b] as Cell).rows);
    out[a] = { col: 0, row, cols: 1, rows: tall };
    out[b] = { col: 1, row, cols: 1, rows: tall };
    row += tall;
    k++;
  }
  return out;
}

function sameCell(a: Cell, b: Cell | undefined): boolean {
  return !!b && a.col === b.col && a.row === b.row && a.cols === b.cols && a.rows === b.rows;
}

const NONE: ReadonlySet<number> = new Set();

/** True if `settle` would change nothing. */
export function settled(grid: Pick<GridNode, 'cells' | 'columns' | 'compact'>, hidden: ReadonlySet<number> = NONE): boolean {
  const next = settle(grid, undefined, hidden);
  return next.every((c, i) => c === grid.cells[i]);
}

/**
 * Indices of the widgets with every panel hidden, from a node lookup: their
 * cells are remembered and take no room (`diseno-presentaciones.md`, 8, 6).
 */
export function hiddenWidgets(grid: Pick<GridNode, 'children'>, get: (id: string) => unknown): Set<number> {
  const out = new Set<number>();
  grid.children.forEach((id, k) => {
    const g = get(id) as { kind?: string; children?: readonly string[] } | undefined;
    if (g?.kind !== 'tabs' || !g.children?.length) return;
    if (g.children.every((p) => (get(p) as { hidden?: boolean } | undefined)?.hidden === true)) out.add(k);
  });
  return out;
}

/**
 * A layout with every grid's cells settled: on load and from factory layouts,
 * before the checks (`diseno-presentaciones.md`, 8, hueco 23). Same layout if
 * nothing moves.
 */
export function settleGrids<L extends { readonly nodes: Readonly<Record<string, unknown>> }>(layout: L): L {
  let nodes: Record<string, unknown> | undefined;
  for (const [id, n] of Object.entries(layout.nodes)) {
    const g = n as Partial<GridNode>;
    if (g.kind !== 'grid' || !Array.isArray(g.cells) || !Array.isArray(g.children) || typeof g.columns !== 'number') continue;
    const grid = g as GridNode;
    const hidden = hiddenWidgets(grid, (k) => layout.nodes[k]);
    if (settled(grid, hidden)) continue;
    nodes ??= { ...layout.nodes };
    nodes[id] = { ...grid, cells: settle(grid, undefined, hidden) };
  }
  return nodes ? { ...layout, nodes } : layout;
}

/** First spot where a `cols` × `rows` widget fits, top to bottom and start to end; below everything if none. */
export function firstFree(grid: Pick<GridNode, 'cells' | 'columns'>, cols: number, rows: number): Cell {
  const w = Math.max(1, Math.min(grid.columns, cols));
  const h = Math.max(1, rows);
  const bottom = grid.cells.reduce((m, c) => Math.max(m, c.row + c.rows), 0);
  for (let row = 0; row <= bottom; row++) {
    for (let col = 0; col + w <= grid.columns; col++) {
      const c = { col, row, cols: w, rows: h };
      if (!grid.cells.some((x) => overlaps(c, x))) return c;
    }
  }
  return { col: 0, row: bottom, cols: w, rows: h };
}
