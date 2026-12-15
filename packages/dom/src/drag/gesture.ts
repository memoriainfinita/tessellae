// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tells a drag from a click, a scroll or a long press (`diseno-arrastre.md`).
 * Mouse and pen: a drag starts after moving 4 px. Touch: after holding still
 * 350 ms and then moving 8 px; moving earlier pans instead. `immediate`
 * (separators): the drag starts on press. Escape, `pointercancel` or a lost
 * capture cancel. The click after a drag is swallowed.
 */

export const MOUSE_SLOP = 4;
export const TOUCH_SLOP = 8;
export const TOUCH_HOLD = 350;

export interface DragHandlers {
  /** The drag starts; return false to refuse it. */
  /** `pressed`: the element the pointer went down on. */
  start(e: PointerEvent, pressed: Element): boolean | void;
  move(e: PointerEvent): void;
  /** `cancelled`: Escape, pointercancel or a lost capture. */
  end(e: PointerEvent | null, cancelled: boolean): void;
  /** Touch moved before the hold: the dock may scroll instead (tab strip). */
  pan?(dx: number, dy: number): void;
}

export interface GestureOptions {
  readonly immediate?: boolean;
  /** Elements inside that never start a drag (a close button, an input). */
  readonly ignore?: string;
  /** Touch starts after the slop, without the hold: a handle that only drags (`diseno-presentaciones.md`, 8, hueco 5). */
  readonly noHold?: boolean;
}

export function gesture(el: HTMLElement, h: DragHandlers, opts: GestureOptions = {}): () => void {
  const doc = el.ownerDocument;
  const win = doc.defaultView as Window;
  let active: {
    id: number;
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    t: number;
    type: string;
    dragging: boolean;
    panning: boolean;
    pressed: Element;
  } | null = null;

  const swallowClick = (): void => {
    const stop = (e: Event): void => {
      e.stopPropagation();
      e.preventDefault();
    };
    win.addEventListener('click', stop, { capture: true, once: true });
    // If no click follows (pointer up outside), drop the trap.
    win.setTimeout(() => win.removeEventListener('click', stop, { capture: true }), 0);
  };

  // On the document: before the drag starts there is no capture, and the pointer may leave the element.
  const stopListening = (): void => {
    doc.removeEventListener('pointermove', onMove);
    doc.removeEventListener('pointerup', onUp);
    doc.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('lostpointercapture', onLost);
    win.removeEventListener('keydown', onKey, true);
  };

  const finish = (e: PointerEvent | null, cancelled: boolean): void => {
    const a = active;
    active = null;
    stopListening();
    if (a && el.hasPointerCapture?.(a.id)) el.releasePointerCapture(a.id);
    if (a?.dragging) {
      h.end(e, cancelled);
      swallowClick();
    }
  };

  const begin = (e: PointerEvent): void => {
    if (!active) return;
    if (h.start(e, active.pressed) === false) {
      finish(null, true);
      return;
    }
    active.dragging = true;
    try {
      el.setPointerCapture(active.id);
    } catch {
      // The pointer is already gone.
    }
    h.move(e);
  };

  const onDown = (e: PointerEvent): void => {
    if (active || !e.isPrimary || e.button !== 0) return;
    if (opts.ignore && (e.target as Element).closest(opts.ignore)) return;
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, t: e.timeStamp, type: e.pointerType, dragging: false, panning: false, pressed: e.target as Element };
    doc.addEventListener('pointermove', onMove);
    doc.addEventListener('pointerup', onUp);
    doc.addEventListener('pointercancel', onCancel);
    el.addEventListener('lostpointercapture', onLost);
    win.addEventListener('keydown', onKey, true);
    // No capture until the drag starts: capturing on press sends the click elsewhere in Firefox (Mozilla 1912812).
    // No preventDefault: it would stop the mouse events that focus the element. `touch-action` and `user-select` do that job.
    if (opts.immediate) begin(e);
  };

  const onMove = (e: PointerEvent): void => {
    const a = active;
    if (!a || e.pointerId !== a.id) return;
    if (a.dragging) {
      h.move(e);
      return;
    }
    const dist = Math.hypot(e.clientX - a.x, e.clientY - a.y);
    if (a.type === 'touch' && !opts.noHold) {
      const held = e.timeStamp - a.t >= TOUCH_HOLD;
      if (!held || a.panning) {
        if (dist >= TOUCH_SLOP || a.panning) {
          a.panning = true;
          h.pan?.(e.clientX - a.lastX, e.clientY - a.lastY);
        }
      } else if (dist >= TOUCH_SLOP) begin(e);
    } else if (dist >= (a.type === 'touch' ? TOUCH_SLOP : MOUSE_SLOP)) begin(e);
    a.lastX = e.clientX;
    a.lastY = e.clientY;
  };

  const onUp = (e: PointerEvent): void => {
    if (active && e.pointerId === active.id) finish(e, false);
  };
  const onCancel = (e: PointerEvent): void => {
    if (active && e.pointerId === active.id) finish(e, true);
  };
  const onLost = (e: PointerEvent): void => {
    // Capture is released on pointerup too; only a loss mid-drag cancels. A child's loss bubbles
    // here: touch captures the pressed element first, and taking it for `el` makes that one lose it.
    if (active?.dragging && e.pointerId === active.id && e.target === el) finish(e, true);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !active?.dragging) return;
    e.preventDefault();
    e.stopPropagation();
    finish(null, true);
  };

  el.addEventListener('pointerdown', onDown);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    if (active) finish(null, true);
  };
}
