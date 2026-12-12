// SPDX-License-Identifier: GPL-3.0-or-later
import type { Draft } from './model/nodes.ts';
import type { ContainerKind, DockState, Id, NodeKind } from './model/types.ts';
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
  /** Commands allowed in this presentation; all when omitted. */
  readonly commands?: (type: string) => boolean;
  /** Further filter for valid targets. */
  readonly filterTargets?: (state: DockState, what: Placeable, targets: readonly Target[]) => readonly Target[];
  /** Extra cleanup pass that only hardens the base rules. */
  readonly cleanup?: (draft: Draft, root: Id) => void;
}

/** Base matrix: which child kinds each kind admits. */
const BASE: Readonly<Record<NodeKind, readonly NodeKind[]>> = {
  root: ['split', 'tabs', 'grid', 'stack', 'sheet'],
  split: ['split', 'tabs', 'grid', 'stack'],
  grid: ['tabs'],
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

/** Free tree of splits with tab stacks; allows floating windows, edges and separate windows. */
export const freePresentation: PresentationRules = {
  id: 'free',
  containers: ['tabs', 'split'],
  floating: true,
  edges: true,
  windows: true,
};
