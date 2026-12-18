// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Moving and resizing a floating window with the pointer
 * (`diseno-presentaciones.md`, 5, 4 to 6). Live: the frame follows the
 * pointer and one `window.setRect` is given at the drop; Escape puts it back.
 * Its edges snap within 8 px to the dock's and to the other windows', with a
 * dashed guide and its label; Ctrl or Cmd held lets it go free. No compass:
 * it docks with «Dock», «Dock to» or by dragging a tab.
 */
import type { Id, Rect } from '@tessellae/core';
import { clampRect, sameRect, type Edge, type FloatView } from '../views/float.ts';
import type { DockView } from '../view.ts';

/** Snap distance, px. */
export const SNAP = 8;

interface Line {
  /** Logical position along its axis. */
  readonly at: number;
  /** Name of the window it belongs to; null for the dock. */
  readonly of: string | null;
}

interface Drag {
  readonly fv: FloatView;
  readonly edge: Edge | null;
  readonly from: Rect;
  readonly x0: number;
  readonly y0: number;
  readonly min: { inline: number; block: number };
  readonly lines: { readonly inline: Line[]; readonly block: Line[] };
  rect: Rect;
  aligned: (string | null)[];
  guides: HTMLElement[];
  frame: number;
  last: PointerEvent | null;
}

export class WindowDrag {
  private d: Drag | null = null;
  private readonly v: DockView;

  constructor(v: DockView) {
    this.v = v;
  }

  get active(): boolean {
    return this.d !== null;
  }

  startMove(root: Id, e: PointerEvent): boolean {
    return this.start(root, null, e);
  }

  startResize(root: Id, edge: Edge, e: PointerEvent): boolean {
    return this.start(root, edge, e);
  }

  private start(root: Id, edge: Edge | null, e: PointerEvent): boolean {
    const v = this.v;
    const fv = v.floats.views.get(root);
    if (!fv || fv.maximized) return false;
    if (v.lockedOut('window.setRect')) {
      v.lockedRefusal({ x: e.clientX, y: e.clientY }, (e.target as Node | null)?.ownerDocument ?? v.doc);
      return false;
    }
    if (v.menus.isOpen) v.menus.close(false);
    v.floats.raise(root);
    const p = this.point(e);
    // Edges to snap to: the dock's and the other windows' on screen.
    const space = v.areaSpace();
    const lines = { inline: [{ at: 0, of: null }, { at: space.inline, of: null }] as Line[], block: [{ at: 0, of: null }, { at: space.block, of: null }] as Line[] };
    for (const o of v.floats.views.values()) {
      if (o === fv || !o.el.isConnected || o.el.hasAttribute('inert')) continue;
      const r = o.painted;
      const name = o.name();
      lines.inline.push({ at: r.x, of: name }, { at: r.x + r.width, of: name });
      lines.block.push({ at: r.y, of: name }, { at: r.y + r.height, of: name });
    }
    this.d = { fv, edge, from: fv.painted, x0: p.x, y0: p.y, min: v.floats.minSize(root), lines, rect: fv.painted, aligned: [], guides: [], frame: 0, last: null };
    v.dragging(true);
    v.container.toggleAttribute('data-tsl-window-drag', true);
    return true;
  }

  /** Pointer position in the dock's logical coordinates. */
  private point(e: PointerEvent): { x: number; y: number } {
    const r = this.v.floats.logical(new DOMRect(e.clientX, e.clientY, 0, 0));
    return { x: r.x, y: r.y };
  }

  move(e: PointerEvent): void {
    const d = this.d;
    if (!d) return;
    d.last = e;
    if (d.frame) return;
    d.frame = this.v.win.requestAnimationFrame(() => {
      d.frame = 0;
      if (this.d === d && d.last) this.apply(d, d.last);
    });
  }

  private apply(d: Drag, e: PointerEvent): void {
    const v = this.v;
    const p = this.point(e);
    const dx = p.x - d.x0;
    const dy = p.y - d.y0;
    const space = v.areaSpace();
    const free = e.ctrlKey || e.metaKey;
    const f = d.from;
    let r: Rect;
    const aligned: (string | null)[] = [];
    const guides: { axis: 'inline' | 'block'; at: number; of: string | null }[] = [];
    // The closest line within reach of any of the moving edges.
    const snap = (axis: 'inline' | 'block', edges: number[]): number => {
      if (free) return 0;
      let best: { d: number; line: Line } | null = null;
      for (const at of edges)
        for (const line of d.lines[axis]) {
          const diff = line.at - at;
          if (Math.abs(diff) <= SNAP && (!best || Math.abs(diff) < Math.abs(best.d))) best = { d: diff, line };
        }
      if (!best) return 0;
      guides.push({ axis, at: best.line.at, of: best.line.of });
      if (!aligned.includes(best.line.of)) aligned.push(best.line.of);
      return best.d;
    };
    if (!d.edge) {
      let x = f.x + dx;
      let y = f.y + dy;
      x += snap('inline', [x, x + f.width]);
      y += snap('block', [y, y + f.height]);
      r = clampRect({ ...f, x, y }, space);
    } else {
      const ed = d.edge;
      let x0 = f.x;
      let x1 = f.x + f.width;
      let y0 = f.y;
      let y1 = f.y + f.height;
      // Each dragged edge: follows the pointer, snaps, keeps the least size, and stays in the dock, which wins (decision 12).
      if (ed.inline < 0) {
        x0 = Math.max(0, x0 + dx);
        x0 = Math.max(0, Math.min(x0 + snap('inline', [x0]), x1 - d.min.inline));
      }
      if (ed.inline > 0) {
        x1 = Math.min(space.inline, x1 + dx);
        x1 = Math.min(space.inline, Math.max(x1 + snap('inline', [x1]), x0 + d.min.inline));
      }
      if (ed.block < 0) {
        y0 = Math.max(0, y0 + dy);
        y0 = Math.max(0, Math.min(y0 + snap('block', [y0]), y1 - d.min.block));
      }
      if (ed.block > 0) {
        y1 = Math.min(space.block, y1 + dy);
        y1 = Math.min(space.block, Math.max(y1 + snap('block', [y1]), y0 + d.min.block));
      }
      r = { x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
    }
    d.rect = r;
    d.aligned = aligned;
    d.fv.override = r;
    d.fv.place(r);
    // Resizing changes the sizes inside; moving does not.
    if (d.edge) v.invalidate();
    this.drawGuides(d, guides);
  }

  /** Dashed lines across the dock where an edge snapped, with what it lines up with. Decorative. */
  private drawGuides(d: Drag, list: { axis: 'inline' | 'block'; at: number; of: string | null }[]): void {
    const v = this.v;
    for (const g of d.guides) g.remove();
    d.guides = [];
    const box = v.areaBox();
    const c = v.container.getBoundingClientRect();
    const rtl = v.rtl();
    for (const g of list) {
      const el = v.layer('tsl-guide');
      el.dataset.axis = g.axis;
      el.dataset.tsl = 'guide';
      const label = v.doc.createElement('span');
      label.className = 'tsl-guide-label';
      label.lang = v.lang;
      label.textContent = v.messages.window.aligned(g.of);
      el.append(label);
      if (g.axis === 'inline') {
        const px = rtl ? box.right - g.at : box.left + g.at;
        Object.assign(el.style, { left: `${px - c.left}px`, top: `${box.top - c.top}px`, height: `${box.height}px` });
      } else Object.assign(el.style, { top: `${box.top + g.at - c.top}px`, left: `${box.left - c.left}px`, width: `${box.width}px` });
      d.guides.push(el);
    }
  }

  end(e: PointerEvent | null, cancelled: boolean): void {
    const d = this.d;
    if (!d) return;
    const v = this.v;
    if (d.frame) v.win.cancelAnimationFrame(d.frame);
    if (!cancelled && e) this.apply(d, e);
    for (const g of d.guides) g.remove();
    this.d = null;
    d.fv.override = null;
    v.dragging(false);
    v.container.removeAttribute('data-tsl-window-drag');
    if (cancelled || sameRect(d.rect, d.from)) {
      v.invalidate();
      return;
    }
    const r = v.act({ type: 'window.setRect', root: d.fv.id, rect: d.rect }, { gesture: true });
    if (r.status === 'applied' && !d.edge) v.announcer.say(v.messages.window.moved(d.fv.name(), d.aligned));
    v.invalidate();
  }
}
