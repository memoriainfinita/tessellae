// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Bringing something from outside with the browser's own drag and drop
 * (`diseno-arrastre.md`, 1; `prd.md`, Arrastre). While it passes over the
 * dock, the entry says which panel type it would open as, and the compass
 * shows that type's targets; dropping hands the `DataTransfer` and the target
 * to the entry. With a finger or a pen this does not come from outside the
 * page. Without `entry` in the options, the dock takes nothing.
 */
import type { Id } from '@tessellae/core';
import type { DockView } from '../view.ts';

export function nativeEntry(v: DockView, el: HTMLElement): () => void {
  /** Enter and leave pair up over the dock's elements; at zero the drag has left. */
  let depth = 0;
  let type: Id | null = null;
  let active = false;

  const stop = (): void => {
    depth = 0;
    type = null;
    if (active) v.moveDrag.stop(true);
    active = false;
  };

  const own = (e: DragEvent): boolean => !!v.options.entry && !!e.dataTransfer;

  const onEnter = (e: DragEvent): void => {
    if (!own(e)) return;
    depth++;
    if (depth === 1) {
      type = v.options.entry?.typeOf(e.dataTransfer) ?? null;
      active = type !== null && !v.moveDrag.active && v.moveDrag.start({ panelType: type }, e);
    }
    // An uncancelled dragenter tells the browser this is no drop target: no dragover follows.
    if (active) e.preventDefault();
  };

  const onOver = (e: DragEvent): void => {
    if (!active || !e.dataTransfer) return;
    v.moveDrag.move(e);
    // Only over a target does the browser show that it can drop.
    if (v.moveDrag.target) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    } else e.dataTransfer.dropEffect = 'none';
  };

  const onLeave = (e: DragEvent): void => {
    if (!own(e) || depth === 0) return;
    depth--;
    if (depth === 0) stop();
  };

  const onDrop = (e: DragEvent): void => {
    if (!active || !type || !e.dataTransfer) {
      stop();
      return;
    }
    e.preventDefault();
    const t = v.moveDrag.stop(false);
    const panelType = type;
    active = false;
    stop();
    if (t) void v.openEntry(e.dataTransfer, panelType, t);
  };

  /*
   * Arming: an iframe in a panel would keep a drag that reaches it, and the dock
   * would not see it until it passed over another part. So a drag the entry would
   * take that comes into the page outside the dock (the app's header, say) makes the
   * panels let the pointer through before it gets there. A drag that starts or comes
   * in inside the dock is left alone: it is the dock's own, or text moved in a panel.
   * Enter and leave pair up over the whole document; at zero the drag has left the page.
   */
  const doc = el.ownerDocument;
  let pageDepth = 0;
  const arm = (on: boolean): void => {
    if (el.hasAttribute('data-tsl-armed') !== on) el.toggleAttribute('data-tsl-armed', on);
  };
  const onPageEnter = (e: DragEvent): void => {
    pageDepth++;
    if (pageDepth === 1 || !el.hasAttribute('data-tsl-armed')) {
      // By nodeType, not instanceof: the dock may be in another window (`spec-dom.md`, 9).
      const t = e.target as Node | null;
      const outside = !t || typeof t.nodeType !== 'number' || !el.contains(t);
      if (outside && own(e) && v.options.entry?.typeOf(e.dataTransfer) != null) arm(true);
    }
  };
  const onPageLeave = (): void => {
    pageDepth = Math.max(0, pageDepth - 1);
    if (pageDepth === 0) arm(false);
  };
  const onPageEnd = (): void => {
    pageDepth = 0;
    arm(false);
  };
  // Mouse events do not come during a drag: one that comes means it ended without telling.
  const onPagePointer = (): void => {
    if (el.hasAttribute('data-tsl-armed')) onPageEnd();
  };

  el.addEventListener('dragenter', onEnter);
  el.addEventListener('dragover', onOver);
  el.addEventListener('dragleave', onLeave);
  el.addEventListener('drop', onDrop);
  doc.addEventListener('dragenter', onPageEnter, true);
  doc.addEventListener('dragleave', onPageLeave, true);
  doc.addEventListener('drop', onPageEnd, true);
  doc.addEventListener('dragend', onPageEnd, true);
  doc.addEventListener('pointermove', onPagePointer, true);
  return () => {
    stop();
    onPageEnd();
    doc.removeEventListener('dragenter', onPageEnter, true);
    doc.removeEventListener('dragleave', onPageLeave, true);
    doc.removeEventListener('drop', onPageEnd, true);
    doc.removeEventListener('dragend', onPageEnd, true);
    doc.removeEventListener('pointermove', onPagePointer, true);
    el.removeEventListener('dragenter', onEnter);
    el.removeEventListener('dragover', onOver);
    el.removeEventListener('dragleave', onLeave);
    el.removeEventListener('drop', onDrop);
  };
}
