// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Resizing with the pointer (`diseno-arrastre.md`; `prd.md`, Separadores).
 * Starts on press, also with a finger. Live: each move resizes, the whole
 * drag one history step. On release: a dashed line follows the pointer and
 * the size changes when it is let go. Escape leaves everything as it was.
 * Sizes go through `size.grow` and `size.shrink`, as with the keyboard, so the
 * core's limits apply; each move aims at the size measured after the last one.
 * The cross of a mosaic moves two separators, one of each axis, at once
 * (`diseno-presentaciones.md`, 9, hueco 37).
 */
import type { Axis } from '@tessellae/core';
import { gesture } from '../drag/gesture.ts';
import type { DockView } from '../view.ts';
import { cutOf, type Cut, type SepWhere } from './cut.ts';

interface Part {
  readonly where: SepWhere;
  readonly axis: Axis;
  readonly sign: number;
  readonly origin: number;
  readonly from: number;
  /** It was collapsed when the drag began. */
  readonly folded: boolean;
  readonly line: HTMLElement | null;
  /** Bounds of the whole along the axis, in client px, for the line. */
  readonly min: number;
  readonly max: number;
  last: number;
}

interface Drag {
  readonly parts: readonly Part[];
  readonly live: boolean;
  readonly key: string;
  /** The layout's nodes when it began, to know if a cancelled drag left something. */
  readonly nodes: unknown;
  frame: number;
}

const pos = (e: PointerEvent, axis: Axis): number => (axis === 'inline' ? e.clientX : e.clientY);

export function separatorDrag(v: DockView, el: HTMLElement, where: () => readonly SepWhere[]): () => void {
  let d: Drag | null = null;
  let n = 0;

  const resizeTo = (p: Part, want: number, merge?: string): void => {
    v.flush();
    const c = cutOf(v, p.where);
    if (!c) return;
    const diff = Math.round(want - c.measure());
    if (!diff) return;
    // Collapsed, it opens once the pointer passes half its minimum: the same point at which a type with `snap` collapses.
    if (c.folded && want <= c.min / 2) return;
    v.dock.dispatch(c.command(diff > 0 ? 'size.grow' : 'size.shrink', Math.abs(diff)), merge ? { merge, gesture: true } : { gesture: true });
  };

  const placeLine = (p: Part, at: number): void => {
    if (!p.line) return;
    const c = v.surfaceOf(el).container.getBoundingClientRect();
    const x = Math.min(p.max, Math.max(p.min, at));
    if (p.axis === 'inline') p.line.style.left = `${x - c.left}px`;
    else p.line.style.top = `${x - c.top}px`;
  };

  const begin = (e: PointerEvent, c: Cut, live: boolean): Part => {
    const { axis } = c;
    const boxEl = v.nodeEl(c.box);
    const box = boxEl?.getBoundingClientRect();
    let line: HTMLElement | null = null;
    if (!live) {
      line = v.layer('tsl-resize-line', el);
      line.dataset.axis = axis;
      // Along the separator; from a cross, along the whole grid.
      const r = 'split' in c.where ? el.getBoundingClientRect() : (box ?? el.getBoundingClientRect());
      const o = v.surfaceOf(el).container.getBoundingClientRect();
      Object.assign(line.style, axis === 'inline' ? { top: `${r.top - o.top}px`, height: `${r.height}px` } : { left: `${r.left - o.left}px`, width: `${r.width}px` });
    }
    const part: Part = {
      where: c.where,
      axis,
      sign: axis === 'inline' && v.rtl() ? -1 : 1,
      origin: pos(e, axis),
      from: c.measure(),
      folded: c.folded,
      line,
      min: box ? (axis === 'inline' ? box.left : box.top) : -Infinity,
      max: box ? (axis === 'inline' ? box.right : box.bottom) : Infinity,
      last: pos(e, axis),
    };
    placeLine(part, part.origin);
    return part;
  };

  const wanted = (p: Part): number => p.from + (p.last - p.origin) * p.sign;

  return gesture(
    el,
    {
      start(e) {
        v.flush();
        const cuts = where().flatMap((w) => cutOf(v, w) ?? []);
        if (!cuts.length) return false;
        if (v.lockedOut('size.grow')) {
          v.announcer.say(v.messages.rejected('locked'));
          return false;
        }
        const live = v.dock.prefs().resize !== 'release';
        v.dragging(true);
        v.dock.history.seal();
        d = {
          parts: cuts.map((c) => begin(e, c, live)),
          live,
          key: `sep-drag:${cuts.map((c) => c.key).join('+')}:${++n}`,
          nodes: v.layout().nodes,
          frame: 0,
        };
        return true;
      },
      move(e) {
        if (!d) return;
        for (const p of d.parts) p.last = pos(e, p.axis);
        if (!d.live) {
          for (const p of d.parts) placeLine(p, p.last);
          return;
        }
        if (d.frame) return;
        d.frame = v.winOf(el).requestAnimationFrame(() => {
          if (!d) return;
          d.frame = 0;
          for (const p of d.parts) resizeTo(p, wanted(p), d.key);
        });
      },
      end(_e, cancelled) {
        const x = d;
        if (!x) return;
        d = null;
        if (x.frame) v.winOf(el).cancelAnimationFrame(x.frame);
        for (const p of x.parts) p.line?.remove();
        v.dragging(false);
        if (!x.live) {
          // Two axes let go at once are one step too.
          if (!cancelled) for (const p of x.parts) resizeTo(p, wanted(p), x.parts.length > 1 ? x.key : undefined);
        } else if (!cancelled) for (const p of x.parts) resizeTo(p, wanted(p), x.key);
        else if ('mosaic' in (x.parts[0] as Part).where) {
          // Weights do not come back exactly by resizing: what changed is undone (hueco 37).
          v.dock.history.seal();
          if (JSON.stringify(v.layout().nodes) !== JSON.stringify(x.nodes)) v.dock.dispatch({ type: 'history.undo' });
        } else
          for (const p of x.parts) {
            const c = cutOf(v, p.where);
            if (c && p.folded) v.dock.dispatch(c.command('size.collapse'), { merge: x.key, gesture: true });
            else resizeTo(p, p.from, x.key);
          }
        v.dock.history.seal();
      },
    },
    { immediate: true },
  );
}
