// SPDX-License-Identifier: GPL-3.0-or-later
import type { FactoryLayout } from './model/build.ts';
import type { Id, Prefs } from './model/types.ts';
import type { PanelType } from './registry.ts';
import type { PresentationRules } from './presentation.ts';

/** Width class: the dock's container width below `max` (inclusive) belongs to it; the last has no `max`. */
export interface WidthClass {
  readonly id: string;
  readonly max?: number;
  /** The mobile view: without a factory layout for it, the dock makes one (`diseno-presentaciones.md`, 7, D). */
  readonly mobile?: boolean;
}

/**
 * What pure functions need besides the state: registered types, presentations,
 * the app's factory layouts, preference defaults, width classes and the id
 * generator.
 */
export interface Env {
  readonly types: ReadonlyMap<Id, PanelType>;
  readonly presentations: ReadonlyMap<string, PresentationRules>;
  readonly factories: ReadonlyMap<Id, FactoryLayout>;
  readonly prefDefaults: Prefs;
  readonly widths: readonly WidthClass[];
  readonly ids: () => Id;
  /** Px each host's panel keeps around its nested dock (its label and its own content), as the DOM layer measured them. */
  readonly around?: ReadonlyMap<Id, { readonly inline: number; readonly block: number }>;
}

/** Material 3 window size classes, measured on the dock's container. */
export const DEFAULT_WIDTHS: readonly WidthClass[] = [
  { id: 'compact', max: 599, mobile: true },
  { id: 'medium', max: 839 },
  { id: 'expanded' },
];

/** Width class for a width in CSS px. */
export function widthClassOf(widths: readonly WidthClass[], width: number): string {
  for (const w of widths) if (w.max === undefined || width <= w.max) return w.id;
  return widths[widths.length - 1]?.id ?? 'expanded';
}
