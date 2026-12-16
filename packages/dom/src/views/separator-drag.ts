// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Resizing with the pointer (`diseno-arrastre.md`; `prd.md`, Separadores).
 * Starts on press, also with a finger. Live: each move resizes, the whole
 * drag one history step. On release: a dashed line follows the pointer and
 * the size changes when it is let go. Escape leaves everything as it was.
 * Sizes go through `size.grow` and `size.shrink`, as with the keyboard, so the
 * core's limits apply; each move aims at the size measured after the last one.
 */
import { foldedChild, type Id } from '@tessellae/core';
import { gesture } from '../drag/gesture.ts';
import type { DockView } from '../view.ts';

export interface SepWhere {
  readonly split: Id;
  readonly index: number;
}

interface Drag {
  readonly split: Id;
  readonly start: Id;
  readonly axis: 'inline' | 'block';
  readonly sign: number;
  readonly origin: number;
  readonly from: number;
  /** It was collapsed when the drag began. */
  readonly folded: boolean;
  readonly live: boolean;
  readonly key: string;
  readonly line: HTMLElement | null;
  /** Bounds of the split along the axis, in client px, for the line. */
  readonly min: number;
  readonly max: number;
  last: number;
  frame: number;
}

export function separatorDrag(v: DockView, el: HTMLElement, where: () => SepWhere | undefined): () => void {
  let d: Drag | null = null;
  let n = 0;

  const sizeOf = (node: Id, axis: 'inline' | 'block'): number => {
    v.flush();
    const r = v.nodeEl(node)?.getBoundingClientRect();
    return r ? (axis === 'inline' ? r.width : r.height) : 0;
  };

  const resizeTo = (want: number, merge?: string): void => {
    if (!d) return;
    const diff = Math.round(want - sizeOf(d.start, d.axis));
    if (!diff) return;
    // Collapsed, it opens once the pointer passes half its minimum: the same point at which a type with `snap` collapses.
    if (foldedChild(v.layout(), d.start) && want <= v.dock.minSpace(d.start)[d.axis] / 2) return;
    const c = diff > 0 ? { type: 'size.grow' as const, node: d.start, by: diff } : { type: 'size.shrink' as const, node: d.start, by: -diff };
    v.dock.dispatch(c, merge ? { merge, gesture: true } : { gesture: true });
  };

  const pos = (e: PointerEvent, axis: 'inline' | 'block'): number => (axis === 'inline' ? e.clientX : e.clientY);

  const placeLine = (at: number): void => {
    if (!d?.line) return;
    const c = v.surfaceOf(el).container.getBoundingClientRect();
    const x = Math.min(d.max, Math.max(d.min, at));
    if (d.axis === 'inline') d.line.style.left = `${x - c.left}px`;
    else d.line.style.top = `${x - c.top}px`;
  };

  return gesture(
    el,
    {
      start(e) {
        const w = where();
        const split = w ? v.layout().nodes[w.split] : undefined;
        if (!w || split?.kind !== 'split') return false;
        if (v.lockedOut('size.grow')) {
          v.announcer.say(v.messages.rejected('locked'));
          return false;
        }
        const axis = split.axis;
        const start = split.children[w.index - 1] as Id;
        const live = v.dock.prefs().resize !== 'release';
        const box = v.nodeEl(split.id)?.getBoundingClientRect();
        const min = box ? (axis === 'inline' ? box.left : box.top) : -Infinity;
        const max = box ? (axis === 'inline' ? box.right : box.bottom) : Infinity;
        let line: HTMLElement | null = null;
        if (!live) {
          line = v.layer('tsl-resize-line', el);
          line.dataset.axis = axis;
          const r = el.getBoundingClientRect();
          const c = v.surfaceOf(el).container.getBoundingClientRect();
          Object.assign(line.style, axis === 'inline' ? { top: `${r.top - c.top}px`, height: `${r.height}px` } : { left: `${r.left - c.left}px`, width: `${r.width}px` });
        }
        v.dragging(true);
        v.dock.history.seal();
        d = {
          split: split.id,
          start,
          axis,
          sign: axis === 'inline' && v.rtl() ? -1 : 1,
          origin: pos(e, axis),
          from: sizeOf(start, axis),
          folded: foldedChild(v.layout(), start),
          live,
          key: `sep-drag:${split.id}:${w.index}:${++n}`,
          line,
          min,
          max,
          last: pos(e, axis),
          frame: 0,
        };
        placeLine(d.origin);
        return true;
      },
      move(e) {
        if (!d) return;
        d.last = pos(e, d.axis);
        if (!d.live) {
          placeLine(d.last);
          return;
        }
        if (d.frame) return;
        d.frame = v.winOf(el).requestAnimationFrame(() => {
          if (!d) return;
          d.frame = 0;
          resizeTo(d.from + (d.last - d.origin) * d.sign, d.key);
        });
      },
      end(_e, cancelled) {
        const x = d;
        if (!x) return;
        if (x.frame) v.winOf(el).cancelAnimationFrame(x.frame);
        x.line?.remove();
        v.dragging(false);
        const want = x.from + (x.last - x.origin) * x.sign;
        if (x.live) {
          if (cancelled && x.folded) v.dock.dispatch({ type: 'size.collapse', node: x.start }, { merge: x.key, gesture: true });
          else resizeTo(cancelled ? x.from : want, x.key);
          d = null;
          v.dock.history.seal();
        } else {
          if (!cancelled) resizeTo(want);
          d = null;
        }
      },
    },
    { immediate: true },
  );
}
