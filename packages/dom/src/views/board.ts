// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The board (`diseno-presentaciones.md`, 8): widgets on a CSS grid, one panel
 * each, in the DOM in reading order. A widget moves and changes size one cell
 * at a time from its handle (move mode) or its menu, and with the pointer by
 * its handle, its header or its corner. Each step is said with its position;
 * those pushed down are named.
 */
import { boardSize, DEFAULT_ROW_HEIGHT, readingIndices, type Cell, type Command, type GridNode, type Id, type Placeable } from '@tessellae/core';
import { afterPaint, focusEl } from '../focus.ts';
import type { Direction } from '../messages.ts';
import { renderNode, shownNode, type Pass } from '../render/tree.ts';
import type { DockView } from '../view.ts';
import { AutoScroll } from '../drag/autoscroll.ts';
import type { Point } from '../drag/move.ts';

/** Below this many CSS px per column, widgets go one under another (`diseno-presentaciones.md`, 8, 11). */
const NARROW_COLUMN = 40;

/** A step from the menu or the keys. */
export type BoardStep = Direction | 'wider' | 'narrower' | 'taller' | 'shorter';

let uid = 0;

interface Metrics {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly colStep: number;
  readonly rowTops: readonly number[];
  readonly rowStep: number;
  readonly rtl: boolean;
  readonly columns: number;
}

interface Drag {
  readonly group: Id;
  readonly grid: Id;
  readonly mode: 'move' | 'resize';
  readonly from: Cell;
  readonly grabCol: number;
  readonly grabRow: number;
  readonly merge: string;
  readonly live: boolean;
  cell: Cell;
  ghost: HTMLElement | null;
  /** Out of the board: the usual targets take over (`diseno-presentaciones.md`, 8, hueco 9). */
  handed: boolean;
  applied: boolean;
}

export class Board {
  private readonly v: DockView;
  /** The widget in move mode, and the history key of its steps. */
  private moving: { group: Id; merge: string; steps: number } | null = null;
  private drag: Drag | null = null;
  private readonly observers = new Map<Id, ResizeObserver>();
  private readonly drops = new Map<Id, HTMLElement>();
  private readonly boards = new Map<Id, HTMLElement>();

  /** Out of view cells come into view near the edge (`diseno-presentaciones.md`, 9, fault 4). */
  private readonly scroll = new AutoScroll((at) => this.move(at));

  constructor(v: DockView) {
    this.v = v;
  }

  /** The board element of a grid, once painted. */
  el(grid: Id): HTMLElement | undefined {
    const el = this.boards.get(grid);
    return el?.isConnected ? el : undefined;
  }

  /** The grid a widget sits in, with its cell. */
  slot(group: Id): { grid: GridNode; index: number; cell: Cell } | null {
    const l = this.v.layout();
    const n = l.nodes[group];
    const g = n?.parent ? l.nodes[n.parent] : undefined;
    if (g?.kind !== 'grid') return null;
    const index = g.children.indexOf(group);
    const cell = g.cells[index];
    return cell ? { grid: g, index, cell } : null;
  }

  isWidget(group: Id): boolean {
    return this.slot(group) !== null;
  }

  isMoving(group: Id): boolean {
    return this.moving?.group === group;
  }

  /** A grid: widgets in reading order, each placed by its cell, and the drop spot. */
  paint(p: Pass, n: GridNode): HTMLElement {
    const { v, r, l } = p;
    p.seen.add(n.id);
    const el = r.el(n.id, () => {
      const e = r.make('div', 'tsl-board', n.id);
      e.dataset.tsl = 'board';
      return e;
    });
    this.boards.set(n.id, el);
    this.watch(n.id, el);
    el.style.setProperty('--tsl-columns', String(n.columns));
    el.style.setProperty('--tsl-row-height', `${n.rowHeight ?? DEFAULT_ROW_HEIGHT}px`);
    const kids: HTMLElement[] = [];
    // In the DOM in reading order, so reading and Tab follow what is seen (hueco 7).
    for (const k of readingIndices(n.cells)) {
      const id = n.children[k] as Id;
      const cell = n.cells[k] as Cell;
      const w = renderNode(p, id);
      place(w, cell);
      w.toggleAttribute('data-tsl-gone', !shownNode(v, l, id));
      kids.push(w);
    }
    const dropKey = `${n.id}:drop`;
    p.seen.add(dropKey);
    const drop = r.el(dropKey, () => {
      const d = r.make('div', 'tsl-board-drop', dropKey);
      d.dataset.tsl = 'board-drop';
      d.setAttribute('aria-hidden', 'true');
      d.hidden = true;
      return d;
    });
    this.drops.set(n.id, drop);
    kids.push(drop);
    r.setChildren(el, kids);
    return el;
  }

  /** Narrow boards stack their widgets (hueco 11). */
  private watch(grid: Id, el: HTMLElement): void {
    if (this.observers.has(grid)) return;
    const win = this.v.winOf(el);
    const ro = new win.ResizeObserver(() => {
      const n = this.v.layout().nodes[grid];
      const cols = n?.kind === 'grid' ? n.columns : 12;
      el.toggleAttribute('data-tsl-stacked', el.clientWidth > 0 && el.clientWidth / cols < NARROW_COLUMN);
    });
    ro.observe(el);
    this.observers.set(grid, ro);
  }

  stacked(group: Id): boolean {
    const s = this.slot(group);
    return !!s && !!this.el(s.grid.id)?.hasAttribute('data-tsl-stacked');
  }

  /** «column 5, row 2, 4 by 1», counted from 1. */
  position(group: Id): string {
    const s = this.slot(group);
    if (!s) return '';
    const c = s.cell;
    return this.v.messages.board.position(c.col + 1, c.row + 1, c.cols, c.rows, this.v.lang);
  }

  name(group: Id): string {
    return this.v.groupName(group);
  }

  /** Why a step cannot be taken now, or null (the menu greys it out; hueco 18). */
  why(group: Id, step: BoardStep): string | null {
    const v = this.v;
    const s = this.slot(group);
    if (!s) return null;
    const resize = step === 'wider' || step === 'narrower' || step === 'taller' || step === 'shorter';
    if (v.lockedOut(resize ? 'grid.resize' : 'grid.move')) return v.messages.rejected('locked');
    if (this.stacked(group)) return v.messages.rejected('presentation');
    const c = s.cell;
    const name = this.name(group);
    if (!resize) {
      const dir = step as Direction;
      const [dc, dr] = this.delta(dir);
      if ((dc < 0 && c.col === 0) || (dc > 0 && c.col + c.cols >= s.grid.columns) || (dr < 0 && c.row === 0)) return v.messages.board.atEdge(name, dir);
      return null;
    }
    const lim = v.dock.boardLimits(group);
    if (!lim) return null;
    if (step === 'wider' && (c.cols >= lim.maxCols || c.col + c.cols >= s.grid.columns)) return v.messages.board.atLimit(name);
    if (step === 'narrower' && c.cols <= lim.minCols) return v.messages.board.atLimit(name);
    if (step === 'taller' && c.rows >= lim.maxRows) return v.messages.board.atLimit(name);
    if (step === 'shorter' && c.rows <= lim.minRows) return v.messages.board.atLimit(name);
    return null;
  }

  /** Physical direction to cells: right is the inline end in left to right. */
  private delta(dir: Direction): [number, number] {
    const rtl = this.v.rtl();
    if (dir === 'above') return [0, -1];
    if (dir === 'below') return [0, 1];
    return [(dir === 'right') !== rtl ? 1 : -1, 0];
  }

  /**
   * One step: a cell, or a cell of size from the end. Said with the new
   * position and who went down; when it cannot, why.
   */
  step(group: Id, step: BoardStep, merge?: string): boolean {
    const v = this.v;
    const s = this.slot(group);
    if (!s) return false;
    const reason = this.why(group, step);
    if (reason) {
      v.announcer.say(reason);
      return false;
    }
    const c = s.cell;
    let cmd: Command;
    if (step === 'wider' || step === 'narrower' || step === 'taller' || step === 'shorter') {
      const dc = step === 'wider' ? 1 : step === 'narrower' ? -1 : 0;
      const dr = step === 'taller' ? 1 : step === 'shorter' ? -1 : 0;
      cmd = { type: 'grid.resize', node: group, cols: c.cols + dc, rows: c.rows + dr };
    } else {
      const [dc, dr] = this.delta(step);
      cmd = { type: 'grid.move', node: group, col: c.col + dc, row: c.row + dr };
    }
    return this.apply(group, cmd, merge ? { merge } : {});
  }

  /** Dispatch a board command and say what happened. */
  private apply(group: Id, cmd: Command, opts: { merge?: string; gesture?: boolean }): boolean {
    const v = this.v;
    const before = this.slot(group);
    const r = v.dock.dispatch(cmd, opts);
    if (r.status !== 'applied') {
      if (r.status === 'rejected') {
        if (r.detail === 'edge' || r.detail === 'limit') v.announcer.say(v.messages.board.atLimit(this.name(group)));
        else if (r.reason !== 'no-change') v.announcer.say(v.messages.rejected(r.reason));
      }
      return false;
    }
    this.say(group, before?.grid);
    v.flush();
    const handle = v.groups.get(group)?.widgetHandle;
    handle?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  /** The position, and the widgets pushed down (`diseno-presentaciones.md`, 8, 8). */
  private say(group: Id, before: GridNode | undefined): void {
    const v = this.v;
    const after = this.slot(group);
    if (!after) return;
    const down: string[] = [];
    if (before) {
      after.grid.children.forEach((id, k) => {
        if (id === group) return;
        const was = before.cells[before.children.indexOf(id)];
        const now = after.grid.cells[k];
        if (was && now && now.row > was.row && shownNode(v, v.layout(), id)) down.push(this.name(id));
      });
    }
    const text = v.messages.board.placed(this.name(group), this.position(group));
    v.announcer.say(down.length ? `${text}, ${v.messages.board.movedDown(down, v.lang)}` : text);
  }

  /** The handle pressed or released (`diseno-presentaciones.md`, 8, 8). */
  toggle(group: Id): void {
    const v = this.v;
    if (this.moving?.group === group) {
      this.release();
      return;
    }
    if (this.moving) this.release();
    if (v.lockedOut('grid.move')) {
      v.announcer.say(v.messages.rejected('locked'));
      return;
    }
    if (this.stacked(group)) {
      v.announcer.say(v.messages.rejected('presentation'));
      return;
    }
    v.dock.history.seal();
    this.moving = { group, merge: `board:${group}:${++uid}`, steps: 0 };
    this.pressed(group, true);
    v.announcer.say(v.messages.board.moving(this.name(group)));
  }

  /** Release the handle, keeping what was done. */
  release(): void {
    const m = this.moving;
    if (!m) return;
    this.moving = null;
    this.v.dock.history.seal();
    this.pressed(m.group, false);
  }

  /** Escape: back where it was, with those that went down (the batch undone), and the handle released. */
  private cancel(): void {
    const v = this.v;
    const m = this.moving;
    if (!m) return;
    this.moving = null;
    v.dock.history.seal();
    if (m.steps > 0) v.dock.dispatch({ type: 'history.undo' });
    this.pressed(m.group, false);
    v.announcer.say(v.messages.board.back(this.name(m.group)));
  }

  private pressed(group: Id, on: boolean): void {
    const h = this.v.groups.get(group)?.widgetHandle;
    h?.setAttribute('aria-pressed', String(on));
  }

  /** Keys on the handle. Enter and Space press it through its click. */
  onHandleKey(e: KeyboardEvent, group: Id): void {
    const m = this.moving;
    if (e.key === 'Escape' && m?.group === group) {
      e.preventDefault();
      e.stopPropagation();
      this.cancel();
      return;
    }
    if (m?.group !== group) return;
    const dir: Direction | null = e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowUp' ? 'above' : e.key === 'ArrowDown' ? 'below' : null;
    if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    let step: BoardStep = dir;
    if (e.shiftKey) {
      const [dc, dr] = this.delta(dir);
      step = dc > 0 ? 'wider' : dc < 0 ? 'narrower' : dr > 0 ? 'taller' : 'shorter';
    }
    if (this.step(group, step, m.merge)) m.steps++;
  }

  /** The handle lost focus: released, keeping what was done. */
  onHandleBlur(group: Id): void {
    if (this.moving?.group === group) this.release();
  }

  // Pointer ---------------------------------------------------------------

  private metrics(board: HTMLElement, columns: number): Metrics {
    const cs = board.ownerDocument.defaultView?.getComputedStyle(board);
    const rect = board.getBoundingClientRect();
    const padL = parseFloat(cs?.paddingLeft ?? '0') || 0;
    const padR = parseFloat(cs?.paddingRight ?? '0') || 0;
    const padT = parseFloat(cs?.paddingTop ?? '0') || 0;
    const colGap = parseFloat(cs?.columnGap ?? '0') || 0;
    const rowGap = parseFloat(cs?.rowGap ?? '0') || 0;
    const left = rect.left + board.clientLeft + padL;
    const right = rect.left + board.clientLeft + board.clientWidth - padR;
    const width = right - left;
    const tracks = (cs?.gridTemplateRows ?? '').split(/\s+/).map(parseFloat).filter((x) => Number.isFinite(x));
    const top = rect.top + board.clientTop + padT - board.scrollTop;
    const rowTops: number[] = [];
    let y = top;
    for (const t of tracks) {
      rowTops.push(y);
      y += t + rowGap;
    }
    const n = this.v.layout().nodes[board.dataset.tslNode ?? ''];
    const rh = n?.kind === 'grid' ? (n.rowHeight ?? DEFAULT_ROW_HEIGHT) : DEFAULT_ROW_HEIGHT;
    return { left, right, top, colStep: (width + colGap) / columns, rowTops, rowStep: rh + rowGap, rtl: this.v.rtl(), columns };
  }

  private colAt(m: Metrics, x: number): number {
    const off = m.rtl ? m.right - x : x - m.left;
    return Math.floor(off / m.colStep);
  }

  private rowAt(m: Metrics, y: number): number {
    if (y < m.top) return -1;
    for (let i = m.rowTops.length - 1; i >= 0; i--) if (y >= (m.rowTops[i] as number)) {
      const last = m.rowTops.length - 1;
      if (i < last) return i;
      // Past the last track: rows of the least height.
      const base = m.rowTops[last] as number;
      return last + Math.floor((y - base) / m.rowStep);
    }
    return Math.floor((y - m.top) / m.rowStep);
  }

  /** A press on a widget's handle, header or corner starts dragging it. */
  start(group: Id, mode: 'move' | 'resize', e: Point): boolean {
    const v = this.v;
    const s = this.slot(group);
    if (!s) return false;
    const board = this.el(s.grid.id);
    if (!board) return false;
    if (v.lockedOut(mode === 'move' ? 'grid.move' : 'grid.resize')) {
      v.lockedRefusal({ x: e.clientX, y: e.clientY }, board.ownerDocument);
      return false;
    }
    if (this.stacked(group)) return false;
    if (v.menus.isOpen) v.menus.close(false);
    this.release();
    const m = this.metrics(board, s.grid.columns);
    const live = mode === 'resize' && v.dock.prefs().resize !== 'release';
    this.drag = {
      group,
      grid: s.grid.id,
      mode,
      from: s.cell,
      cell: s.cell,
      grabCol: this.colAt(m, e.clientX) - s.cell.col,
      grabRow: this.rowAt(m, e.clientY) - s.cell.row,
      merge: `board-drag:${group}:${++uid}`,
      live,
      ghost: null,
      handed: false,
      applied: false,
    };
    v.dock.history.seal();
    v.dragging(true);
    if (mode === 'move') {
      const ghost = v.layer('tsl-ghost', board);
      ghost.lang = v.lang;
      const title = v.doc.createElement('strong');
      title.textContent = this.name(group);
      ghost.append(title);
      this.drag.ghost = ghost;
    }
    this.move(e);
    return true;
  }

  move(e: Point): void {
    const d = this.drag;
    if (!d) return;
    const v = this.v;
    if (d.handed) {
      v.moveDrag.move(e);
      return;
    }
    const board = this.el(d.grid);
    const n = v.layout().nodes[d.grid];
    if (!board || n?.kind !== 'grid') return;
    if (d.ghost) {
      const c = v.surfaceOf(board).container.getBoundingClientRect();
      Object.assign(d.ghost.style, { left: `${e.clientX - c.left + 12}px`, top: `${e.clientY - c.top + 12}px` });
    }
    const br = board.getBoundingClientRect();
    const out = e.clientX < br.left - 24 || e.clientX > br.right + 24 || e.clientY < br.top - 24 || e.clientY > br.bottom + 24;
    // Out of the board, the usual targets: edges, floating (hueco 9).
    if (out && d.mode === 'move') {
      this.hideDrop(d.grid);
      d.ghost?.remove();
      d.ghost = null;
      d.handed = v.moveDrag.start({ group: d.group }, e);
      if (d.handed) {
        this.scroll.stop();
        return;
      }
    }
    this.scroll.over(board, e);
    const m = this.metrics(board, n.columns);
    let cell: Cell;
    if (d.mode === 'move') {
      const col = Math.max(0, Math.min(n.columns - d.from.cols, this.colAt(m, e.clientX) - d.grabCol));
      const row = Math.max(0, this.rowAt(m, e.clientY) - d.grabRow);
      cell = { ...d.from, col, row };
    } else {
      const lim = v.dock.boardLimits(d.group) ?? boardSize(undefined, n.columns);
      const cols = Math.max(lim.minCols, Math.min(lim.maxCols, n.columns - d.from.col, this.colAt(m, e.clientX) - d.from.col + 1));
      const rows = Math.max(lim.minRows, Math.min(lim.maxRows, this.rowAt(m, e.clientY) - d.from.row + 1));
      cell = { ...d.from, cols, rows };
    }
    if (sameCell(cell, d.cell) && (d.applied || !d.live || sameCell(cell, d.from))) {
      if (!d.live) this.showDrop(d.grid, cell);
      return;
    }
    d.cell = cell;
    if (d.live) {
      // Live: the widget changes and the others go down while dragging (hueco 2).
      const r = v.dock.dispatch({ type: 'grid.resize', node: d.group, cols: cell.cols, rows: cell.rows }, { merge: d.merge, gesture: true });
      if (r.status === 'applied') d.applied = true;
      return;
    }
    this.showDrop(d.grid, cell);
  }

  end(e: PointerEvent | null, cancelled: boolean): void {
    const d = this.drag;
    if (!d) return;
    const v = this.v;
    this.drag = null;
    this.scroll.stop();
    if (d.handed) {
      v.moveDrag.end(cancelled, e);
      return;
    }
    d.ghost?.remove();
    this.hideDrop(d.grid);
    v.dragging(false);
    if (cancelled) {
      if (d.live && d.applied) {
        v.dock.history.seal();
        v.dock.dispatch({ type: 'history.undo' });
      }
      return;
    }
    if (d.live) {
      v.dock.history.seal();
      if (d.applied) this.say(d.group, undefined);
    } else if (!sameCell(d.cell, d.from)) {
      const cmd: Command =
        d.mode === 'move'
          ? { type: 'grid.move', node: d.group, col: d.cell.col, row: d.cell.row }
          : { type: 'grid.resize', node: d.group, cols: d.cell.cols, rows: d.cell.rows };
      this.apply(d.group, cmd, { gesture: true });
    }
    afterPaint(v.activeWin(), () => focusEl(v.groups.get(d.group)?.widgetHandle));
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  private showDrop(grid: Id, cell: Cell): void {
    const drop = this.drops.get(grid);
    if (!drop) return;
    place(drop, cell);
    drop.hidden = false;
  }

  hideDrop(grid: Id): void {
    const drop = this.drops.get(grid);
    if (drop) drop.hidden = true;
  }

  /**
   * A tab or a panel from outside dragged over a board: the cell under the
   * pointer at the size of its type, shown as the drop spot (`diseno-presentaciones.md`, 8, 10).
   */
  dropCell(grid: Id, what: Placeable, at: Point): Cell | null {
    const v = this.v;
    const board = this.el(grid);
    const n = v.layout().nodes[grid];
    if (!board || n?.kind !== 'grid') return null;
    const r = board.getBoundingClientRect();
    if (at.clientX < r.left || at.clientX > r.right || at.clientY < r.top || at.clientY > r.bottom) return null;
    const typeId = 'panelType' in what ? what.panelType : 'instance' in what ? v.dock.state.doc.instances[what.instance]?.type : (() => {
      const g = v.layout().nodes[what.group];
      const first = g?.kind === 'tabs' ? v.layout().nodes[g.children[0] ?? ''] : undefined;
      return first?.kind === 'panel' ? v.dock.state.doc.instances[first.instance]?.type : undefined;
    })();
    const size = boardSize(typeId ? v.dock.type(typeId)?.board : undefined, n.columns);
    const m = this.metrics(board, n.columns);
    const col = Math.max(0, Math.min(n.columns - size.cols, this.colAt(m, at.clientX)));
    const row = Math.max(0, this.rowAt(m, at.clientY));
    const cell = { col, row, cols: size.cols, rows: size.rows };
    this.showDrop(grid, cell);
    return cell;
  }

  /** Every board's drop spot hidden. */
  hideDrops(): void {
    for (const d of this.drops.values()) d.hidden = true;
  }

  /** The widget to focus after one goes: the next in reading order, or the one before (hueco 16). */
  neighbours(group: Id): Id[] {
    const s = this.slot(group);
    if (!s) return [];
    const order = readingIndices(s.grid.cells).map((k) => s.grid.children[k] as Id);
    const i = order.indexOf(group);
    return [...order.slice(i + 1), ...order.slice(0, i).reverse()];
  }

  dispose(): void {
    for (const ro of this.observers.values()) ro.disconnect();
    this.observers.clear();
    this.drag = null;
    this.moving = null;
  }
}

function place(el: HTMLElement, c: Cell): void {
  el.style.setProperty('--tsl-col', String(c.col + 1));
  el.style.setProperty('--tsl-row', String(c.row + 1));
  el.style.setProperty('--tsl-cols', String(c.cols));
  el.style.setProperty('--tsl-rows', String(c.rows));
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row && a.cols === b.cols && a.rows === b.rows;
}
