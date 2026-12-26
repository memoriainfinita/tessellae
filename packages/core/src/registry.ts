// SPDX-License-Identifier: GPL-3.0-or-later
import type { BuildNode } from './model/build.ts';
import type { Id } from './model/types.ts';
import type { MoveContext } from './queries/targets.ts';

/** Text given by the app already translated, or a function called again when the language changes. */
export type Text = string | (() => string);

/** Resolve a `Text`. */
export function textOf(t: Text): string {
  return typeof t === 'function' ? t() : t;
}

/** Where a panel type may live. */
export type Where = 'tabs' | 'stack' | 'grid' | 'documents' | 'floating' | 'window' | 'edge' | 'sheet' | 'nested';

/** Size hints per view, in CSS px along the split axis. */
export interface SizeHints {
  readonly default?: number;
  readonly min?: number;
  readonly max?: number;
  /** Higher priority absorbs space changes first. */
  readonly priority?: number;
  /** Collapse when reaching the minimum. */
  readonly snap?: boolean;
  /** False: it never collapses, and its header in a stack has no button (`diseno-presentaciones.md`, 2). */
  readonly collapse?: boolean;
}

/** How space is shared when a view is added beside others. */
export type InsertSizing = 'distribute' | 'take' | 'auto' | 'hidden';

/**
 * Panel type descriptor, core part. The DOM layer extends it with `create`;
 * the core stores the whole object and never reads what it does not know.
 */
/** Widget size on a board, in cells. Defaults: 4 × 2, at least 1 × 1, at most the board's width. */
export interface BoardHints {
  readonly cols?: number;
  readonly rows?: number;
  readonly minCols?: number;
  readonly minRows?: number;
  readonly maxCols?: number;
  readonly maxRows?: number;
  /** Drawn as tall as its content, up to the rows of its cell; the layout keeps the cell. */
  readonly fit?: boolean;
}

/** A kind of panel. Each panel on screen is an instance of one. */
export interface PanelType {
  readonly id: Id;
  /** Default name of its instances. */
  readonly name: Text;
  /** Version of the instance state; 1 when omitted. */
  readonly version?: number;
  /** State migrations: key `n` migrates from version `n` to `n + 1`. */
  readonly migrations?: Readonly<Record<number, (state: unknown) => unknown>>;
  /** Documents are closed for real; other panels are hidden. */
  readonly document?: boolean;
  /** One instance whose id is the type id. */
  readonly single?: boolean;
  /** Its panel holds a nested dock. */
  readonly hostsDock?: boolean;
  /**
   * What the dock of a new instance starts with, where the factory layout says
   * nothing; empty when omitted. Each host gets its own panels and groups, with
   * ids `<host>/<id>`; one of a `single` type comes only if it is not placed
   * yet (`diseno-presentaciones.md`, 10, 3 and hueco 48).
   */
  readonly nested?: { readonly node: BuildNode | null; readonly presentation?: string };
  /** The user may rename its instances. */
  readonly rename?: boolean;
  /** Where it may live; anywhere when omitted. */
  readonly containers?: readonly Where[];
  /** Affinity tags per scope: panels share a scope if they share a tag of it; untagged shares with any. */
  readonly tags?: {
    readonly group?: readonly string[];
    readonly window?: readonly string[];
    readonly zone?: readonly string[];
  };
  /** Permissions; all allowed when omitted. `float` covers separate windows too. */
  readonly permissions?: {
    readonly close?: boolean;
    readonly pin?: boolean;
    readonly edge?: boolean;
    readonly float?: boolean;
  };
  readonly size?: SizeHints;
  /** Size of its widget on a board, in grid cells (`diseno-presentaciones.md`, 8, 3). */
  readonly board?: BoardHints;
  readonly insert?: InsertSizing;
  /** Optional pure check to restrict moves further at a given moment. */
  readonly canMove?: (ctx: MoveContext) => boolean;
}

/** Version of a type's state. */
export function typeVersion(t: PanelType): number {
  return t.version ?? 1;
}

/** Migrate a state from `from` to the type's version. Throws if a step is missing or fails. */
export function migrateState(t: PanelType, state: unknown, from: number): unknown {
  let s = state;
  for (let v = from; v < typeVersion(t); v++) {
    const step = t.migrations?.[v];
    if (!step) throw new Error(`tessellae: type ${t.id} has no migration from version ${v}`);
    s = step(s);
  }
  return s;
}

/** True if two tag lists allow sharing a scope. */
export function tagsShare(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (!a?.length || !b?.length) return true;
  return a.some((t) => b.includes(t));
}

/** Permission check with the default «allowed». */
export function allows(t: PanelType | undefined, p: keyof NonNullable<PanelType['permissions']>): boolean {
  return t?.permissions?.[p] ?? true;
}
