// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock, Id } from '@tessellae/core';
import type { DeepPartial, Messages } from './messages.ts';
import { DockView } from './view.ts';

/** The dock's own icons an app may replace (`prd.md`, «iconos cambiables»). */
export type DockIcon = 'close' | 'groupMenu' | 'separatorMenu';

export interface MountOptions {
  /** Replacements for the English texts. */
  readonly messages?: DeepPartial<Messages>;
  /** Language of the dock's texts; by default, the document's `lang`. */
  readonly lang?: string;
  /** Icons by name, for `setIcon`. Each call returns a new element. */
  readonly icons?: Readonly<Record<string, () => Element>>;
  /** The dock's own icons, replacing its characters: tab close (×), group menu and separator menu (⋯). Decorative: names come from the dock. */
  readonly dockIcons?: Readonly<Partial<Record<DockIcon, () => Element>>>;
  /** Mount the app's actions in the header of each group; may return a cleanup. */
  readonly headerActions?: (group: Id, slot: HTMLElement) => (() => void) | void;
  /** The app's own empty state for a group; may return a cleanup. */
  readonly empty?: (group: Id, slot: HTMLElement) => (() => void) | void;
  /** Which of the visible panels print; all by default. */
  readonly print?: (visible: readonly Id[]) => readonly Id[];
  /** Errors from panels' `create` and lifecycle methods; logged by default. */
  readonly onError?: (error: unknown) => void;
}

export interface MountedDock {
  /** Change the language of names and texts; `messages` replaces the earlier replacements. */
  setLanguage(lang: string, messages?: DeepPartial<Messages>): void;
  /** Replace the texts (all earlier replacements); type names and titles given as functions are called again. */
  setMessages(messages: DeepPartial<Messages>): void;
  /** Render now if a change is pending (tests). */
  flush(): void;
  /** Unmount: panels get `dispose`, the container is emptied. */
  dispose(): void;
}

/** Paint a dock into a container. Only this needs a browser; importing does nothing. */
export function mountDock(dock: Dock, container: HTMLElement, options: MountOptions = {}): MountedDock {
  const view = new DockView(dock, container, options);
  return {
    setLanguage: (lang, messages) => view.setLanguage(lang, messages),
    setMessages: (messages) => view.setMessages(messages),
    flush: () => view.flush(),
    dispose: () => view.dispose(),
  };
}
