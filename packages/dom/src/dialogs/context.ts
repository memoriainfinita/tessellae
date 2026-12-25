// SPDX-License-Identifier: GPL-3.0-or-later
import type { Command, DispatchOptions, DispatchResult, Dock, Id, Platform } from '@tessellae/core';
import type { MenuHost } from '../menu/menu.ts';
import type { Messages } from '../messages.ts';
import type { MountOptions } from '../mount.ts';
import type { DialogHost } from './dialog.ts';

/** What the Layout menu, its dialogs and notices need from the mounted dock. */
export interface LayoutCtx extends DialogHost {
  readonly dock: Dock;
  readonly messages: Messages;
  readonly platform: Platform;
  readonly keyLayout: ReadonlyMap<string, string> | null;
  readonly options: MountOptions;
  readonly menus: MenuHost;
  /** Root places this renderer can paint: the separate window's preference shows only where there are such windows. */
  readonly places: ReadonlySet<string>;
  /** Dispatch from a user action: rejections are announced. */
  act(c: Command, opts?: DispatchOptions): DispatchResult;
  /** A layout's name as shown: its own, its factory's, or the mobile one from the catalog. */
  layoutLabel(id: Id): string;
  /** Say in the window the user is in. */
  say(text: string): void;
}
