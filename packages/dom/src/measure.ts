// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Measure the container with a `ResizeObserver`: logical width and height go
 * to the core with `setViewport`, which picks the layout by width and turns
 * sizes into px (`diseno-dom.md`, 3).
 */
import type { Dock } from '@tessellae/core';

export interface Space {
  readonly inline: number;
  readonly block: number;
}

/** Observe the container; `onSize` runs after the core has the new size. Returns the cleanup. */
export function measure(dock: Dock, container: HTMLElement, onSize: (space: Space) => void): () => void {
  const win = container.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (!win) return () => {};
  const ro = new win.ResizeObserver((entries) => {
    const box = entries[entries.length - 1]?.contentBoxSize?.[0];
    // Hidden or out of the page it measures 0: it stays as it was (`diseno-adaptadores.md`, hueco 5).
    if (!box || !(box.inlineSize > 0)) return;
    dock.setViewport({ width: box.inlineSize, height: box.blockSize });
    onSize({ inline: box.inlineSize, block: box.blockSize });
  });
  ro.observe(container);
  return () => ro.disconnect();
}
