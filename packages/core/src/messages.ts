// SPDX-License-Identifier: GPL-3.0-or-later
import type { CommandType } from './commands/types.ts';
import type { Id } from './model/types.ts';
import type { Target } from './queries/targets.ts';

/**
 * Parameters of a command announcement. Ids only: the DOM layer turns them
 * into translated names.
 */
export interface CommandParams {
  readonly instance?: Id;
  readonly group?: Id;
  readonly root?: Id;
  readonly layout?: Id;
  readonly target?: Target['kind'];
  readonly index?: number;
  readonly level?: number;
  readonly value?: string | number | boolean;
  /** In a mosaic: the place of a group, from 1 (`diseno-presentaciones.md`, 9, hueco 4). */
  readonly row?: number;
  readonly column?: number;
  /** In a mosaic: whether `index` (from 1) is a column or a row, and its share of the whole, 0 to 1. */
  readonly track?: 'column' | 'row';
  readonly share?: number;
  /** Columns shown now, or groups that went in or out of a mosaic. */
  readonly count?: number;
  /** A host document closed: documents of its dock that closed with it, and panels that lost their place. */
  readonly documents?: number;
  readonly hidden?: number;
}

/** Message keys and the type of their parameters. */
export type MessageParams = { readonly [K in CommandType]: CommandParams } & {
  /** Undo of the step made by `command`. */
  readonly 'history.undone': { readonly command: CommandType };
  readonly 'history.redone': { readonly command: CommandType };
  /** Partial restore: where each panel went. */
  readonly 'restore.placed': { readonly instance: Id; readonly group: Id | null };
  /** Loading failed; the factory layout was loaded instead. */
  readonly 'load.failed': { readonly reason: string };
  /** Width changed and another layout became active. */
  readonly 'layout.byWidth': { readonly layout: Id; readonly width: string };
};

/** Keys of the announcements. */
export type MessageKey = keyof MessageParams;

/** An announcement: a key with its parameters; the DOM layer translates and announces it. */
export type Announcement = { readonly [K in MessageKey]: { readonly key: K; readonly params: MessageParams[K] } }[MessageKey];
