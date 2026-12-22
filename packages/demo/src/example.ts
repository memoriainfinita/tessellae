// SPDX-License-Identifier: GPL-3.0-or-later
/** What every example of the gallery gives (`docs/diseno-demo.md`, 3 and 4). */
import { createDock, type Dock, type DockOptions } from '@tessellae/core';
import { en, indexedDbStorage, mountDock, type DomPanelType, type MountedDock, type MountOptions } from '@tessellae/dom';

export const GUIDE = 'https://github.com/memoriainfinita/tessellae/blob/main/docs/guide/';

export interface Example {
  /** Also its address: `#<id>`. */
  readonly id: string;
  readonly name: string;
  /** One line for its card. */
  readonly blurb: string;
  /** One or two things to try, beside the dock. */
  readonly tries: readonly string[];
  /** The page of the guide that explains it, and the words of the link. */
  readonly guide: { readonly page: string; readonly label: string };
  /** A sketch of its layout, for the card: the inside of an SVG with a 120 × 75 view box. */
  readonly thumb: string;
  /** Paint the example into `stage`; `tools` is the strip above it, for the Layout button and the example's own controls. */
  start(stage: HTMLElement, tools: HTMLElement): Started;
}

/** A running example: `dispose` takes it all away. */
export interface Started {
  readonly dock?: Dock;
  readonly view?: MountedDock;
  dispose(): void;
}

type Setup = Omit<DockOptions, 'storage' | 'types'> & { readonly types: readonly DomPanelType[] };

/**
 * Create a dock with its own saved place, mount it and put its Layout button
 * in the tools: what most examples do.
 */
export function standard(id: string, stage: HTMLElement, tools: HTMLElement, setup: Setup, mount: MountOptions = {}): Started & { dock: Dock; view: MountedDock } {
  const dock = createDock({
    mobileName: en.mobile.layoutName,
    ...setup,
    types: setup.types,
    storage: indexedDbStorage({ name: `tessellae-demo-${id}` }),
  });
  const view = mountDock(dock, stage, { exportName: `tessellae-${id}`, ...mount });
  tools.prepend(view.layoutButton());
  return {
    dock,
    view,
    dispose() {
      view.dispose();
      dock.dispose();
    },
  };
}
