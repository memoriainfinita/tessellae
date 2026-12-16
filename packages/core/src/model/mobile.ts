// SPDX-License-Identifier: GPL-3.0-or-later
import type { WidthClass } from '../env.ts';
import type { PanelType } from '../registry.ts';
import type { BuildNode, FactoryLayout, PanelRef } from './build.ts';
import type { Id } from './types.ts';

/** Id of the factory layout the dock makes for the mobile view. */
export const MOBILE_LAYOUT = 'tsl:mobile';

function refId(r: PanelRef): Id {
  return typeof r === 'string' ? r : r.id;
}

function refType(r: PanelRef): Id {
  return typeof r === 'string' ? r : (r.type ?? r.id);
}

/** Panels of a description in reading order. */
function collect(b: BuildNode | null | undefined, out: PanelRef[]): void {
  if (!b) return;
  if ('split' in b) for (const [, c] of b.children) collect(c, out);
  else if ('tabs' in b) out.push(...b.tabs);
  else if ('stack' in b) out.push(...b.stack);
  else if ('grid' in b) for (const [, c] of b.grid) collect(c, out);
  else if ('mosaic' in b) for (const c of b.mosaic) collect(c, out);
  else collect(b.sheet, out);
}

/**
 * The mobile layout for the mobile width classes no factory layout claims
 * (`diseno-presentaciones.md`, 7, D): every panel of the default layout of the
 * next width, in reading order, in the tabs of the main root, with the mobile
 * presentation. Edges, floating windows and sheets come in too; nested docks
 * stay in their panel. Types that never live in tabs stay out (hidden).
 */
export function mobileFactory(
  layouts: readonly FactoryLayout[],
  widths: readonly WidthClass[],
  types: ReadonlyMap<Id, PanelType>,
): FactoryLayout | undefined {
  const missing = widths.filter((w) => w.mobile && !layouts.some((f) => f.widths?.includes(w.id))).map((w) => w.id);
  if (!missing.length) return undefined;
  // The next width: the first class after the last mobile one that is not mobile.
  const lastMobile = widths.reduce((k, w, i) => (w.mobile ? i : k), -1);
  const next = widths.slice(lastMobile + 1).find((w) => !w.mobile);
  const src = (next && layouts.find((f) => f.widths?.includes(next.id))) ?? layouts[0];
  if (!src) return undefined;
  const edges = (side: string): BuildNode[] => (src.edges ?? []).filter((e) => e.side === side).map((e) => e.node);
  const refs: PanelRef[] = [];
  for (const n of edges('block-start')) collect(n, refs);
  for (const n of edges('inline-start')) collect(n, refs);
  collect(src.main, refs);
  for (const n of edges('inline-end')) collect(n, refs);
  for (const n of edges('block-end')) collect(n, refs);
  for (const f of src.floating ?? []) collect(f.node, refs);
  const seen = new Set<Id>();
  const tabs = refs.filter((r) => {
    const id = refId(r);
    if (seen.has(id)) return false;
    seen.add(id);
    const containers = types.get(refType(r))?.containers;
    return !containers || containers.includes('tabs');
  });
  const nested = src.nested?.filter((n) => seen.has(n.host));
  return {
    id: MOBILE_LAYOUT,
    version: src.version ?? 1,
    name: 'Mobile',
    presentation: 'mobile',
    main: tabs.length ? { tabs } : null,
    ...(nested?.length ? { nested } : {}),
    widths: missing,
  };
}
