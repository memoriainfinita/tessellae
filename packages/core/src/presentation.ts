// SPDX-License-Identifier: GPL-3.0-or-later
import { rootOf, type Draft } from './model/nodes.ts';
import type { ContainerKind, DockState, Id, NodeKind, TabsNode } from './model/types.ts';
import type { Placeable, Target } from './queries/targets.ts';

/**
 * Presentation rules, core part. A presentation narrows the base rules; the
 * DOM layer pairs it with a renderer of the same id. Built-in presentations
 * use this same interface.
 */
export interface PresentationRules {
  readonly id: string;
  /** Container kinds this presentation renders. */
  readonly containers: readonly ContainerKind[];
  /** Narrow which child kinds a parent admits (never widen the base matrix). */
  readonly admits?: (parent: NodeKind, child: NodeKind) => boolean;
  readonly floating?: boolean;
  readonly edges?: boolean;
  readonly windows?: boolean;
  /** Mobile sheets: roots that hold one tab group (`diseno-presentaciones.md`, 7, A). */
  readonly sheets?: boolean;
  /** Commands allowed in this presentation; all when omitted. */
  readonly commands?: (type: string) => boolean;
  /** Further filter for valid targets. */
  readonly filterTargets?: (state: DockState, what: Placeable, targets: readonly Target[]) => readonly Target[];
  /** Extra cleanup pass that only hardens the base rules. */
  readonly cleanup?: (draft: Draft, root: Id) => void;
}

/** Base matrix: which child kinds each kind admits. */
const BASE: Readonly<Record<NodeKind, readonly NodeKind[]>> = {
  root: ['split', 'tabs', 'grid', 'mosaic', 'stack', 'sheet'],
  split: ['split', 'tabs', 'grid', 'mosaic', 'stack'],
  grid: ['tabs'],
  mosaic: ['tabs', 'stack'],
  stack: ['panel'],
  tabs: ['panel'],
  sheet: ['tabs'],
  panel: [],
};

/** Base admission check. */
export function baseAdmits(parent: NodeKind, child: NodeKind): boolean {
  return BASE[parent].includes(child);
}

/** Admission check under a presentation. */
export function admits(p: PresentationRules | undefined, parent: NodeKind, child: NodeKind): boolean {
  if (!baseAdmits(parent, child)) return false;
  if (!p) return true;
  if (child !== 'panel' && child !== 'root' && !p.containers.includes(child)) return false;
  return p.admits ? p.admits(parent, child) : true;
}

/**
 * Commands that move things within the tree: none in the fixed presentation
 * (`diseno-presentaciones.md`, 2). Floating, edges and windows are gated by
 * their flags, which an app may turn on.
 */
const MOVING: ReadonlySet<string> = new Set(['panel.move', 'group.move', 'grid.move', 'mosaic.columns', 'mosaic.swap', 'mosaic.arrange', 'mosaic.split']);

/**
 * Fixed: the app sets the places; the user collapses and resizes. Nothing
 * moves; new panels go into existing stacks. Floating windows and edges only
 * when the app turns them on, in a copy with the same id.
 */
export const fixedPresentation: PresentationRules = {
  id: 'fixed',
  containers: ['tabs', 'split', 'stack', 'mosaic'],
  commands: (type) => !MOVING.has(type),
  // Never new structure in the tree: no `beside`, and no new place in a mosaic unless it is empty.
  // Floating, edges and windows pass when their flags allow them.
  filterTargets: (state, _what, ts) => {
    const nodes = state.doc.layouts[state.view.layout]?.nodes;
    const empty = (id: Id): boolean => {
      const n = nodes?.[id];
      return n?.kind === 'mosaic' && n.children.length === 0;
    };
    return ts.filter((t) => t.kind !== 'beside' && (t.kind !== 'tile' || empty(t.mosaic)));
  },
};

/**
 * Zones: tab stacks in named zones around the documents zone. Targets are the
 * zones: into a stack, or as a new stack beside one, which takes its zone.
 * An empty zone is offered as a zone, not as its hidden stack.
 */
export const zonesPresentation: PresentationRules = {
  id: 'zones',
  containers: ['tabs', 'split'],
  filterTargets: (state, _what, ts) => {
    const layout = state.doc.layouts[state.view.layout];
    const zoned = (id: Id): TabsNode | undefined => {
      const n = layout?.nodes[id];
      return n?.kind === 'tabs' && n.zone !== undefined ? n : undefined;
    };
    // Painted: it has panels, or it is the documents stack, which shows its empty state.
    const shown = (g: TabsNode | undefined): boolean => !!g && (g.children.length > 0 || g.role === 'documents');
    // Inside a floating window there are no zones: it splits freely (`diseno-presentaciones.md`, 5, gap 17).
    const inWindow = (id: Id): boolean => {
      const r = layout ? layout.nodes[rootOf(layout, id) ?? ''] : undefined;
      return r?.kind === 'root' && r.place.type === 'floating';
    };
    return ts.filter((t) => {
      if (t.kind === 'beside') return inWindow(t.node) || shown(zoned(t.node));
      if (t.kind === 'group') {
        const g = zoned(t.group);
        return !g || shown(g);
      }
      return true;
    });
  },
};

/** Commands the mobile view refuses: the panel already fills the screen, and the header is the bottom bar. */
const MOBILE_REFUSED: ReadonlySet<string> = new Set([
  'group.maximize',
  'group.focusMode',
  'group.header',
  'group.singleTab',
  'size.grow',
  'size.shrink',
  'size.set',
  'size.reset',
  'size.equalize',
  'size.collapse',
  'size.expand',
]);

/**
 * Mobile view: the main root is one tab group with the tabs at the bottom;
 * sheets hold one tab group each (`diseno-presentaciones.md`, 7, 1). Floating
 * windows, edges and separate windows only when the app turns them on.
 */
export const mobilePresentation: PresentationRules = {
  id: 'mobile',
  containers: ['tabs', 'sheet'],
  sheets: true,
  commands: (type) => !MOBILE_REFUSED.has(type),
  filterTargets: (_state, _what, ts) => ts.filter((t) => t.kind !== 'beside'),
};

/**
 * Board: widgets on a grid, one panel each, no tabs (`diseno-presentaciones.md`,
 * 8, 1). Targets on the board are its cells; a widget takes no tabs. Floating
 * windows, edges and separate windows, as in the free tree.
 */
export const boardPresentation: PresentationRules = {
  id: 'board',
  containers: ['grid', 'tabs'],
  floating: true,
  edges: true,
  windows: true,
  filterTargets: (state, _what, ts) => {
    const layout = state.doc.layouts[state.view.layout];
    const inGrid = (id: Id): boolean => {
      const n = layout?.nodes[id];
      const p = n?.parent ? layout?.nodes[n.parent] : undefined;
      return p?.kind === 'grid';
    };
    return ts.filter((t) => !(t.kind === 'group' && inGrid(t.group)));
  },
};

/** Free tree of splits and mosaics with tab stacks; allows floating windows, edges and separate windows. */
export const freePresentation: PresentationRules = {
  id: 'free',
  containers: ['tabs', 'split', 'mosaic'],
  floating: true,
  edges: true,
  windows: true,
};
