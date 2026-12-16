// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * While dragging, what scrolls (a board, a grid with rows out of view) scrolls
 * when the pointer is near its top or bottom, faster the nearer
 * (`diseno-presentaciones.md`, 9, hueco 31 and fault 4). It goes on while the
 * pointer rests there.
 */
import type { Point } from './move.ts';

/** Distance from the edge at which it starts, px; at most a quarter of the height. */
const ZONE = 40;
/** Px per frame at the edge itself. */
const SPEED = 14;

export class AutoScroll {
  private frame = 0;
  private win: Window | null = null;
  private at: Point | null = null;
  private box: HTMLElement | null = null;
  private readonly moved: (at: Point) => void;

  /** `moved`: after each scroll, with the pointer where it was: what is under it changed. */
  constructor(moved: (at: Point) => void) {
    this.moved = moved;
  }

  /** The pointer moved: the box that may scroll under it, or null. */
  over(box: HTMLElement | null, at: Point): void {
    this.at = at;
    this.box = box;
    if (!this.speed()) this.stop();
    else if (!this.frame) this.next();
  }

  stop(): void {
    if (this.frame) this.win?.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private next(): void {
    this.win = this.box?.ownerDocument.defaultView ?? null;
    this.frame = this.win?.requestAnimationFrame(() => this.step()) ?? 0;
  }

  private step(): void {
    this.frame = 0;
    const { box, at } = this;
    const by = this.speed();
    if (!box || !at || !by) return;
    const was = box.scrollTop;
    box.scrollTop += by;
    if (box.scrollTop === was) return;
    // It may call `over` again, which keeps it going; if not, it goes on here.
    this.moved(at);
    if (!this.frame && this.speed()) this.next();
  }

  private speed(): number {
    const { box, at } = this;
    if (!box || !at || box.scrollHeight <= box.clientHeight) return 0;
    const r = box.getBoundingClientRect();
    if (at.clientX < r.left || at.clientX > r.right || at.clientY < r.top || at.clientY > r.bottom) return 0;
    const zone = Math.min(ZONE, r.height / 4);
    const up = at.clientY - r.top;
    const down = r.bottom - at.clientY;
    const part = up < zone ? -(1 - up / zone) : down < zone ? 1 - down / zone : 0;
    return part === 0 ? 0 : Math.sign(part) * Math.max(1, Math.round(Math.abs(part) * SPEED));
  }
}
