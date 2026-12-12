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

export function nativeEntry(v: DockView): () => void {
  const el = v.container;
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

  el.addEventListener('dragenter', onEnter);
  el.addEventListener('dragover', onOver);
  el.addEventListener('dragleave', onLeave);
  el.addEventListener('drop', onDrop);
  return () => {
    stop();
    el.removeEventListener('dragenter', onEnter);
    el.removeEventListener('dragover', onOver);
    el.removeEventListener('dragleave', onLeave);
    el.removeEventListener('drop', onDrop);
  };
}
