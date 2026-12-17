// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The mosaic, «Grid» for the user (`diseno-presentaciones.md`, 9): groups in
 * columns and rows common to all, on a CSS grid whose tracks alternate with
 * the lines of the separators. The core says how many columns, where each
 * group goes and how large everything is; here it is painted, with a separator
 * per cut, a cross where two meet and a strip for what is collapsed. A change
 * of columns moves no group in the DOM, only its cell.
 */
import { coverOf, foldedTile, isCovered, nextTile, ownTile, rootOf, type Axis, type Id, type MosaicNode, type MosaicView, type Placeable, type Side, type Target, type Tile, type Tracks } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import type { Direction } from '../messages.ts';
import { renderNode, type Pass } from '../render/tree.ts';
import type { DockView } from '../view.ts';
import { paintSeparator, paintSeparatorButton, separatorAt } from './separator.ts';
import { separatorDrag } from './separator-drag.ts';
import { renderStrip, type NodeNames } from './strip.ts';

/** `column` or `row`, for texts and attributes. */
export type TrackKind = 'column' | 'row';

export const kindOf = (axis: Axis): TrackKind => (axis === 'inline' ? 'column' : 'row');

/** First grid line of a track: the odd ones are columns or rows, the even ones separators. */
const line = (index: number): number => 2 * index + 1;
/** First grid line of the separator after a track. */
const cutLine = (index: number): number => 2 * index + 2;

/** What scrolls to show a group: a grid, a nested dock, and the panel that holds one (`diseno-presentaciones.md`, 10, 17). */
const SCROLLERS = '.tsl-mosaic, .tsl-nested-body, .tsl-tabpanel[data-tsl-hosting]';

interface Cross {
  readonly mosaic: Id;
  readonly col: number;
  readonly row: number;
}

/** What focus was on, when it is something a change may take away. */
export interface FocusHint {
  readonly mosaic?: { readonly id: Id; readonly axis: Axis; readonly index: number };
  /** The node it belonged to. */
  readonly node: Id | null;
}

export class Mosaics {
  private readonly v: DockView;
  private readonly els = new Map<Id, HTMLElement>();
  private readonly crosses = new WeakMap<HTMLElement, Cross>();
  /** Scroll kept while a group is maximized over it (hueco 42). */
  private readonly kept = new Map<Id, { readonly top: number; readonly left: number }>();
  /** Columns and order as painted last: a change keeps the active group in view. */
  private readonly shapes = new Map<Id, string>();
  private changed: Id[] = [];

  constructor(v: DockView) {
    this.v = v;
  }

  /** The element of a mosaic, once painted. */
  el(mosaic: Id): HTMLElement | undefined {
    const el = this.els.get(mosaic);
    return el?.isConnected ? el : undefined;
  }

  /** The mosaic a group is in, as it is now, with its cell; null when it is in none or is not shown. */
  slot(group: Id): { readonly view: MosaicView; readonly tile: Tile } | null {
    const l = this.v.layout();
    const m = l.nodes[l.nodes[group]?.parent ?? ''];
    const view = m?.kind === 'mosaic' ? this.v.dock.mosaic(m.id) : null;
    const tile = view?.tiles.find((t) => t.group === group);
    return view && tile ? { view, tile } : null;
  }

  paint(p: Pass, n: MosaicNode): HTMLElement {
    const { v, r, l, s } = p;
    p.seen.add(n.id);
    const el = r.el(n.id, () => {
      const e = r.make('div', 'tsl-mosaic', n.id);
      e.dataset.tsl = 'mosaic';
      // It may scroll: not a Tab stop of its own in Firefox (hueco 31).
      e.tabIndex = -1;
      return e;
    });
    this.els.set(n.id, el);
    const view = v.dock.mosaic(n.id) as MosaicView;
    const cols = view.inline.sizes.length;
    const rows = view.block.sizes.length;
    // Rows that do not fit at their least size keep it, and the whole scrolls.
    const tall = view.space !== undefined && view.block.sizes.reduce((a, b) => a + b, 0) > view.space.block + 0.5;
    el.style.gridTemplateColumns = template(view.inline, false);
    el.style.gridTemplateRows = template(view.block, tall);
    this.still(n.id, el, coverOf(s, rootOf(l, n.id) ?? '') !== undefined);

    const shape = `${cols}:${view.tiles.map((t) => t.group).join(' ')}`;
    if (this.shapes.has(n.id) && this.shapes.get(n.id) !== shape) this.changed.push(n.id);
    this.shapes.set(n.id, shape);

    const at = new Map(view.tiles.map((t) => [t.group, t]));
    const end = view.tiles[view.tiles.length - 1];
    const kids: HTMLElement[] = [];
    const groups = new Set<Element>();
    // Every group is made first: the separators name and point to all of them.
    const cells = n.children.map((id) => [id, renderNode(p, id)] as const);
    for (const [id, cell] of cells) {
      groups.add(cell);
      const t = at.get(id);
      cell.toggleAttribute('data-tsl-gone', !t);
      if (!t) {
        cell.removeAttribute('data-tsl-collapsed');
        kids.push(cell);
        continue;
      }
      cell.style.setProperty('--tsl-col', `${line(t.col)} / ${cutLine(t.col + t.cols - 1)}`);
      cell.style.setProperty('--tsl-row', String(line(t.row)));
      cell.toggleAttribute('data-tsl-collapsed', foldedTile(view, t));
      // In reading order: the row's separator and strip before its first group; a column's beside its first (WCAG 2.4.3).
      if (t.col === 0 && t.row > 0) kids.push(...this.separator(p, view, 'block', t.row - 1, rows));
      if (t.col === 0 && view.block.folded.includes(t.row)) kids.push(this.strip(p, view, 'block', t.row, '1 / -1'));
      if (t.row === 0 && view.inline.folded.includes(t.col)) {
        // A last group still seen over this column: its strip ends where that row starts (hueco 49).
        const over = end && end.cols > 1 && end.col <= t.col && !foldedTile(view, end);
        kids.push(this.strip(p, view, 'inline', t.col, `1 / ${over ? cutLine(rows - 2) : cutLine(rows - 1)}`));
      }
      kids.push(cell);
      if (t.row === 0 && t.col < cols - 1) kids.push(...this.separator(p, view, 'inline', t.col, rows, end));
    }
    for (let c = 0; c < cols - 1; c++) for (let w = 0; w < rows - 1; w++) kids.push(this.cross(p, n.id, c, w));
    // Groups stay where they are in the DOM; only what is around them moves (huecos 1 and 30).
    r.setStable(el, kids, (x) => groups.has(x));
    return el;
  }

  /** The separator after a column or a row, and its menu button. */
  private separator(p: Pass, view: MosaicView, axis: Axis, index: number, rows: number, end?: Tile): HTMLElement[] {
    const { v, r } = p;
    const key = sepKey(view.mosaic, axis, index);
    p.seen.add(key);
    const el = r.el(key, () => r.make('div', 'tsl-separator', key));
    const kind = kindOf(axis);
    el.dataset.tslTrack = kind;
    if (axis === 'inline') {
      // Only in the rows where the cut exists: not across a last group over both columns.
      const whole = !end || end.cols === 1 || index < end.col;
      el.style.gridColumn = String(cutLine(index));
      el.style.gridRow = `1 / ${cutLine(whole ? rows - 1 : rows - 2)}`;
    } else {
      el.style.gridColumn = '1 / -1';
      el.style.gridRow = String(cutLine(index));
    }
    const { sizes, folded } = view[axis];
    el.toggleAttribute('data-tsl-beside-strip', folded.includes(index) || folded.includes(index + 1));
    const total = sizes.reduce((a, b) => a + b, 0);
    const share = total > 0 ? (sizes[index] ?? 0) / total : 0;
    const m = v.messages.mosaic;
    const where = { mosaic: view.mosaic, axis, index };
    paintSeparator(v, el, where, {
      axis,
      node: groupsOf(view, axis, index)[0] as Id,
      share,
      label: m.separator(kind, index + 1, this.trackName(view, axis, index), this.trackName(view, axis, index + 1), v.lang),
      value: m.value(kind, index + 1, v.messages.percent(share, v.lang), v.lang),
      controls: groupsOf(view, axis, index).map((g) => v.nodeEl(g)),
    });
    const menuKey = `${key}|menu`;
    p.seen.add(menuKey);
    const btn = r.el(menuKey, () => r.make('button', 'tsl-sep-menu', menuKey));
    // In the middle of its first open stretch: at half the line it would fall on the cross (hueco 52).
    const cross = axis === 'inline' ? 'block' : 'inline';
    const first = view[cross].sizes.findIndex((_, i) => !view[cross].folded.includes(i));
    const along = view.tiles.find((t) => t.cols === 1 && (axis === 'inline' ? t.row : t.col) === first) ?? view.tiles.find((t) => (axis === 'inline' ? t.row : t.col) === first);
    paintSeparatorButton(v, btn, el, where, axis, m.separatorMenu(kind, index + 1, v.lang), along ? v.nodeEl(along.group) : null);
    return [el, btn];
  }

  private strip(p: Pass, view: MosaicView, axis: Axis, index: number, across: string): HTMLElement {
    const { v } = p;
    const nodes = groupsOf(view, axis, index);
    const node = nodes[0] as Id;
    const b = renderStrip(p, {
      key: stripKey(view.mosaic, axis, index),
      axis,
      label: this.trackNames(view, axis, index),
      fallback: v.nodeName(node),
      nodes,
      expand: () => {
        if (v.act({ type: 'size.expand', node, axis }).status === 'applied') v.focusNode(node);
      },
    });
    b.dataset.tslTrack = kindOf(axis);
    b.style.gridColumn = axis === 'inline' ? String(line(index)) : across;
    b.style.gridRow = axis === 'inline' ? across : String(line(index));
    return b;
  }

  /** Where a column cut and a row cut meet: pointer only; its alternative is the two separators (decision C). */
  private cross(p: Pass, mosaic: Id, col: number, row: number): HTMLElement {
    const { v, r } = p;
    const key = `${mosaic}|cross|${col}|${row}`;
    p.seen.add(key);
    const el = r.el(key, () => {
      const e = r.make('div', 'tsl-mosaic-cross', key);
      e.dataset.tsl = 'mosaic-cross';
      e.setAttribute('aria-hidden', 'true');
      const mark = v.doc.createElement('span');
      mark.className = 'tsl-mosaic-cross-mark';
      e.append(mark);
      separatorDrag(v, e, () => {
        const x = this.crosses.get(e);
        return x
          ? [
              { mosaic: x.mosaic, axis: 'inline', index: x.col },
              { mosaic: x.mosaic, axis: 'block', index: x.row },
            ]
          : [];
      });
      return e;
    });
    v.icon(el.firstElementChild as HTMLElement, 'cross', '');
    this.crosses.set(el, { mosaic, col, row });
    el.style.gridColumn = String(cutLine(col));
    el.style.gridRow = String(cutLine(row));
    return el;
  }

  // Names ------------------------------------------------------------------

  /** The first panel of a column or row, and how many more there are. */
  private trackNames(view: MosaicView, axis: Axis, index: number): NodeNames {
    const all = groupsOf(view, axis, index).flatMap((g) => this.v.panelsOf(g));
    return { names: all.slice(0, 1).map((i) => this.v.panelName(i)), more: Math.max(0, all.length - 1) };
  }

  private trackName(view: MosaicView, axis: Axis, index: number): string {
    const { names, more } = this.trackNames(view, axis, index);
    if (names[0]) return this.v.messages.groupLabel([names[0].text], more);
    const g = groupsOf(view, axis, index)[0];
    return g ? this.v.nodeName(g) : '';
  }

  // Sizes ------------------------------------------------------------------

  /** Px of a column or row as painted; 0 when collapsed. */
  trackSize(mosaic: Id, axis: Axis, index: number): number {
    const el = this.el(mosaic);
    if (!el || this.v.dock.mosaic(mosaic)?.[axis].folded.includes(index)) return 0;
    const cs = this.v.winOf(el).getComputedStyle(el);
    const px = (axis === 'inline' ? cs.gridTemplateColumns : cs.gridTemplateRows).split(/\s+/).map(parseFloat);
    return px[2 * index] || 0;
  }

  // Menu steps -------------------------------------------------------------

  /** Why a group cannot go one place that way, or null. */
  why(group: Id, dir: Direction): string | null {
    const v = this.v;
    if (v.lockedOut('mosaic.swap')) return v.messages.rejected('locked');
    const reason = v.dock.check(this.swap(group, dir), { gesture: true });
    if (reason === 'no-change') return v.messages.mosaic.atEdge(v.groupName(group), dir);
    return reason ? v.messages.rejected(reason) : null;
  }

  /** One place that way, changing with the group there. */
  step(group: Id, dir: Direction): void {
    const why = this.why(group, dir);
    if (why !== null) this.v.announcer.say(why);
    else this.v.act(this.swap(group, dir));
  }

  private swap(group: Id, dir: Direction) {
    const inline = dir === 'left' || dir === 'right';
    const end = inline ? (dir === 'right') !== this.v.rtl() : dir === 'below';
    return { type: 'mosaic.swap', group, axis: inline ? 'inline' : 'block', side: end ? 'end' : 'start' } as const;
  }

  /** The group a step that way would change with. */
  toward(group: Id, dir: Direction): Id | null {
    const s = this.slot(group);
    const { axis, side } = this.swap(group, dir);
    return (s && nextTile(s.view.tiles, s.tile, axis, side)?.group) ?? null;
  }

  // Places -----------------------------------------------------------------

  /** The shown groups of a mosaic besides the one that moves, in order; with the index each has among all the others. */
  private others(mosaic: Id, what: Placeable): { readonly group: Id; readonly index: number }[] {
    const l = this.v.layout();
    const m = l.nodes[mosaic];
    if (m?.kind !== 'mosaic') return [];
    const own = ownTile(l, what, mosaic);
    const shown = new Set(this.v.dock.mosaic(mosaic)?.tiles.map((t) => t.group));
    return m.children.filter((c) => c !== own).flatMap((group, index) => (shown.has(group) ? [{ group, index }] : []));
  }

  /** The side of a cell that stands for before or after it: up and down with one column (`diseno-presentaciones.md`, 9, 12). */
  private axisOf(mosaic: Id): Axis {
    return (this.v.dock.mosaic(mosaic)?.inline.sizes.length ?? 1) > 1 ? 'inline' : 'block';
  }

  /** Where a place of a mosaic is seen: before a group, or after the last one. Null in an empty one. */
  beside(mosaic: Id, index: number | undefined, what: Placeable): { readonly group: Id; readonly before: boolean; readonly side: `${Axis}-${Side}` } | null {
    const rest = this.others(mosaic, what);
    const axis = this.axisOf(mosaic);
    const at = index === undefined ? undefined : rest.find((x) => x.index >= index);
    if (at) return { group: at.group, before: true, side: `${axis}-start` };
    const last = rest[rest.length - 1];
    return last ? { group: last.group, before: false, side: `${axis}-end` } : null;
  }

  /** The places at the two sides of a cell, for the compass. */
  sides(group: Id, what: Placeable): { readonly axis: Axis; readonly side: Side; readonly target: Target }[] {
    const s = this.slot(group);
    if (!s) return [];
    const { mosaic } = s.view;
    const rest = this.others(mosaic, what);
    const k = rest.findIndex((x) => x.group === group);
    if (k < 0) return [];
    const axis = this.axisOf(mosaic);
    const next = rest[k + 1];
    return [
      { axis, side: 'start', target: { kind: 'tile', mosaic, index: (rest[k] as { index: number }).index } },
      { axis, side: 'end', target: next ? { kind: 'tile', mosaic, index: next.index } : { kind: 'tile', mosaic } },
    ];
  }

  // Focus and scroll -------------------------------------------------------

  /** Stops of F6 in a mosaic: its groups, and one per collapsed column or row (hueco 35). */
  stops(m: MosaicNode): ({ readonly group: Id } | { readonly fold: string })[] {
    const v = this.v;
    const view = v.dock.mosaic(m.id);
    const out: ({ readonly group: Id } | { readonly fold: string })[] = [];
    if (!view) return out;
    const covered = isCovered(v.dock.state, m.id);
    const said = new Set<string>();
    const fold = (axis: Axis, index: number): void => {
      const key = stripKey(m.id, axis, index);
      if (said.has(key) || covered || !v.folds.has(key)) return;
      said.add(key);
      out.push({ fold: key });
    };
    for (const t of view.tiles) {
      if (t.col === 0 && view.block.folded.includes(t.row)) fold('block', t.row);
      if (t.row === 0 && view.inline.folded.includes(t.col)) fold('inline', t.col);
      if (!foldedTile(view, t)) out.push({ group: t.group });
    }
    return out;
  }

  /** What to go back to if this render takes away the focused element (huecos 1 and 51). */
  hint(a: Element | null): FocusHint | null {
    const v = this.v;
    const sep = a ? separatorAt(a as HTMLElement) : undefined;
    if (sep) {
      const { where, node } = sep;
      return 'split' in where ? { node } : { mosaic: { id: where.mosaic, axis: where.axis, index: where.index }, node };
    }
    const fold = a ? [...v.folds.values()].find((f) => f.el === a) : undefined;
    return fold ? { node: fold.hides[0]?.dataset.tslNode ?? null } : null;
  }

  /** Focus after its element went: the separator before, or the active tab of the group it belonged to. False when there is neither. */
  recover(h: FocusHint): boolean {
    const v = this.v;
    const l = v.layout();
    if (h.mosaic && l.nodes[h.mosaic.id]) {
      const { id, axis, index } = h.mosaic;
      for (let i = index; i >= 0; i--) {
        const el = v.nodeEl(sepKey(id, axis, i));
        if (el?.isConnected && focusEl(el)) return true;
      }
      const first = v.dock.mosaic(id)?.tiles[0]?.group;
      return first !== undefined && v.focusFront(first);
    }
    return h.node !== null && v.focusFront(h.node);
  }

  /** Scroll as little as needed, from the inside out, every mosaic and nested dock something is in, to show it. */
  reveal(target: Element | null | undefined): void {
    if (!target) return;
    for (let box = target.parentElement?.closest<HTMLElement>(SCROLLERS); box; box = box.parentElement?.closest<HTMLElement>(SCROLLERS)) {
      if (box.hasAttribute('data-tsl-still')) continue;
      const b = box.getBoundingClientRect();
      const t = target.getBoundingClientRect();
      const top = b.top + box.clientTop;
      const bottom = top + box.clientHeight;
      if (t.top < top || t.height > box.clientHeight) box.scrollTop += t.top - top;
      else if (t.bottom > bottom) box.scrollTop += t.bottom - bottom;
      if (box.matches('.tsl-mosaic')) continue;
      // A nested dock and its panel also scroll sideways; what is wider than them shows from its start.
      const left = b.left + box.clientLeft;
      const right = left + box.clientWidth;
      if (t.width > box.clientWidth) box.scrollLeft += this.v.rtl() ? t.right - right : t.left - left;
      else if (t.left < left) box.scrollLeft += t.left - left;
      else if (t.right > right) box.scrollLeft += t.right - right;
    }
  }

  /** While a group covers it, it stays at its start and does not scroll; back where it was afterwards (hueco 42). */
  private still(id: Id, el: HTMLElement, on: boolean): void {
    if (on === el.hasAttribute('data-tsl-still')) return;
    if (on) {
      this.kept.set(id, { top: el.scrollTop, left: el.scrollLeft });
      el.scrollTop = 0;
      el.scrollLeft = 0;
    }
    el.toggleAttribute('data-tsl-still', on);
  }

  /** After the pass: scroll put back, and the active group kept in view when the cells changed. */
  finish(): void {
    const v = this.v;
    for (const [id, at] of [...this.kept]) {
      const el = this.els.get(id);
      if (el?.hasAttribute('data-tsl-still')) continue;
      this.kept.delete(id);
      if (el) el.scrollTo({ top: at.top, left: at.left, behavior: 'instant' });
    }
    for (const id of this.changed) {
      const active = v.dock.state.view.activeGroup;
      if (active && v.layout().nodes[active]?.parent === id) this.reveal(v.nodeEl(active));
    }
    this.changed = [];
    for (const [id, el] of this.els) {
      if (el.isConnected) continue;
      this.els.delete(id);
      this.shapes.delete(id);
      this.kept.delete(id);
    }
  }
}

const sepKey = (mosaic: Id, axis: Axis, index: number): string => `${mosaic}|${axis}|${index}`;
const stripKey = (mosaic: Id, axis: Axis, index: number): string => `${mosaic}|${axis}|${index}|strip`;

/** The groups that start in a column, or are in a row. */
function groupsOf(view: MosaicView, axis: Axis, index: number): Id[] {
  return view.tiles.filter((t) => (axis === 'inline' ? t.col : t.row) === index).map((t) => t.group);
}

/** Tracks of the CSS grid, with a line of 1 px between them. `floor`: none under its least size. */
function template(t: Tracks, floor: boolean): string {
  const total = t.sizes.reduce((a, b) => a + b, 0) || 1;
  return t.sizes
    .map((x, i) => {
      if (t.folded.includes(i)) return 'var(--tsl-strip-size, 32px)';
      const share = Math.max(0.001, (x / total) * 1000);
      return `minmax(${floor ? Math.round(t.limits[i]?.min ?? 0) : 0}px, ${share}fr)`;
    })
    .join(' 1px ');
}
