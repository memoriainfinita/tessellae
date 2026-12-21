// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Renderers by presentation id (`diseno-presentaciones.md`, 2). A renderer
 * paints each node of a root of its presentation; `ctx.node(id)` paints a node
 * with the built-in views (split, tab stack, accordion stack), whose children
 * come back through the same renderer, so an app's renderer can wrap or
 * replace any node and compose the built-in ones.
 */
import type { DockState, Id, Layout, TabsNode } from '@tessellae/core';
import type { Messages } from '../messages.ts';

/** What a renderer has to paint with. */
export interface RenderCtx {
  readonly layout: Layout;
  readonly state: DockState;
  readonly messages: Messages;
  /** Paint a node with the built-in views. */
  node(id: Id): HTMLElement;
  /** Make an element a named region (a landmark), or stop it being one with null. */
  region(el: HTMLElement, name: string | null): void;
}

/** Paints the roots of one presentation. The built-in ones use this same interface. */
export interface Renderer {
  /** The presentation id it paints. */
  readonly id: string;
  paint(ctx: RenderCtx, id: Id): HTMLElement;
}

const plain = (id: string): Renderer => ({ id, paint: (ctx, node) => ctx.node(node) });

/** The zone every stack under a node shares, or undefined. */
function zoneOf(l: Layout, id: Id): string | undefined {
  const n = l.nodes[id];
  if (!n) return undefined;
  if (n.kind === 'tabs') return n.zone;
  if (!('children' in n) || n.children.length === 0) return undefined;
  const zones = new Set(n.children.map((c) => zoneOf(l, c)));
  return zones.size === 1 ? [...zones][0] : undefined;
}

/**
 * Zones: each zone is a named region (`prd.md`, Principios: region in zones,
 * not in each panel), on the highest node whose stacks all share it.
 */
const zones: Renderer = {
  id: 'zones',
  paint(ctx, id) {
    const el = ctx.node(id);
    const l = ctx.layout;
    const zone = zoneOf(l, id);
    const parent = l.nodes[id]?.parent;
    const top = zone !== undefined && (parent == null || l.nodes[parent]?.kind === 'root' || zoneOf(l, parent) !== zone);
    // An empty zone is not painted, so it is no region either.
    const shown = l.nodes[id]?.kind !== 'tabs' || (l.nodes[id] as TabsNode).children.length > 0 || (l.nodes[id] as TabsNode).role === 'documents';
    ctx.region(el, top && shown ? ctx.messages.zoneName(zone as string) : null);
    return el;
  },
};

/** The built-in renderers: `free`, `fixed` and `zones`. */
export const builtinRenderers: readonly Renderer[] = [plain('free'), plain('fixed'), zones];
