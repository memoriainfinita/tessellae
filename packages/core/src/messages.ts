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

export type MessageKey = keyof MessageParams;

/** An announcement: a key with its parameters; the DOM layer translates and announces it. */
export type Announcement = { readonly [K in MessageKey]: { readonly key: K; readonly params: MessageParams[K] } }[MessageKey];
