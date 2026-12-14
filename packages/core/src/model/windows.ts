// SPDX-License-Identifier: GPL-3.0-or-later
import type { FloatOrigin, Id, Layout, LayoutNode, Rect, RootNode, WindowSpot } from './types.ts';

/** Rect of a floating window with no place of its own yet. */
export const DEFAULT_FLOAT: Rect = { x: 32, y: 32, width: 480, height: 320 };

type WindowPlace = Extract<RootNode['place'], { type: 'window' }>;
type FloatingPlace = Extract<RootNode['place'], { type: 'floating' }>;

/** The screen part of a separate window's place. */
export function spotOf(p: WindowSpot): WindowSpot | undefined {
  const spot: WindowSpot = {
    ...(p.rect ? { rect: p.rect } : {}),
    ...(p.screen !== undefined ? { screen: p.screen } : {}),
    ...(p.onTop ? { onTop: true } : {}),
  };
  return Object.keys(spot).length > 0 ? spot : undefined;
}

/** Highest floating z plus one. */
export function nextFloatZ(layout: Pick<Layout, 'roots' | 'nodes'>): number {
  let z = 0;
  for (const r of layout.roots) {
    const n = layout.nodes[r];
    if (n?.kind === 'root' && n.place.type === 'floating') z = Math.max(z, n.place.z + 1);
  }
  return z;
}

/**
 * A separate window as a floating window again, at its floating rect, keeping
 * where it was on the screen and where its content came from
 * (`diseno-presentaciones.md`, 6, A).
 */
export function floatingFromWindow(p: WindowPlace, z: number, wasWindow: boolean, fallback: Rect = DEFAULT_FLOAT): FloatingPlace {
  const spot = spotOf(p);
  return {
    type: 'floating',
    rect: p.floating ?? fallback,
    z,
    ...(wasWindow ? { wasWindow: true } : {}),
    ...(p.origin ? { origin: p.origin } : {}),
    ...(spot ? { window: spot } : {}),
  };
}

/** A floating window as a separate window, keeping its floating rect and origin. */
export function windowFromFloating(p: FloatingPlace, rect?: Rect): WindowPlace {
  const spot = p.window ?? {};
  const r = rect ?? spot.rect;
  return {
    type: 'window',
    ...(r ? { rect: r } : {}),
    ...(spot.screen !== undefined ? { screen: spot.screen } : {}),
    ...(spot.onTop ? { onTop: true } : {}),
    floating: p.rect,
    ...(p.origin ? { origin: p.origin } : {}),
  };
}

/** A new separate window: its content came from `origin`, and it opens at `rect` if given. */
export function newWindowPlace(rect: Rect | undefined, origin: FloatOrigin | undefined): WindowPlace {
  return { type: 'window', ...(rect ? { rect } : {}), ...(origin ? { origin } : {}) };
}

/**
 * Separate windows of a layout become floating windows that «Reopen» opens
 * again: no window can open without a user gesture (`spec.md`, 3). `keep`
 * names the roots that stay windows.
 */
export function windowsToFloating(layout: Layout, keep: (id: Id) => boolean = () => false): Layout {
  let nodes: Record<Id, LayoutNode> | undefined;
  let z = nextFloatZ(layout);
  for (const r of layout.roots) {
    const n = layout.nodes[r];
    if (n?.kind !== 'root' || n.place.type !== 'window' || keep(r)) continue;
    nodes ??= { ...layout.nodes };
    nodes[r] = { ...n, place: floatingFromWindow(n.place, z++, true) };
  }
  return nodes ? { ...layout, nodes } : layout;
}
