// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock, ExportState, Id, PartialDocument, Target } from '@tessellae/core';
import type { ShownPref } from './dialogs/preferences.ts';
import type { DeepPartial, Messages } from './messages.ts';
import type { Renderer } from './render/renderers.ts';
import { DockView } from './view.ts';

/** The dock's own icons an app may replace (`prd.md`, «iconos cambiables»). */
export type DockIcon = 'close' | 'groupMenu' | 'separatorMenu' | 'chevron' | 'move' | 'dock' | 'maximize' | 'restore' | 'resize' | 'keep' | 'hide' | 'sheetHandle' | 'more' | 'cross' | 'lock';

export interface MountOptions {
  /** Replacements for the English texts. */
  readonly messages?: DeepPartial<Messages>;
  /** Language of the dock's texts; by default, the document's `lang`. */
  readonly lang?: string;
  /** Icons by name, for `setIcon`. Each call returns a new element. */
  readonly icons?: Readonly<Record<string, () => Element>>;
  /**
   * The dock's own icons, replacing its characters: tab close (×), group and separator menus (⋯), and a floating
   * window's handle (✥), Dock (⤓), Maximize (□), Restore (❐) and resize grip (◢); and the mark where two separators of a grid cross (`cross`); the Layout button's padlock while locked (`lock`). Decorative: names come from the dock.
   */
  readonly dockIcons?: Readonly<Partial<Record<DockIcon, () => Element>>>;
  /** Mount the app's actions in the header of each group; may return a cleanup. */
  readonly headerActions?: (group: Id, slot: HTMLElement) => (() => void) | void;
  /** Mount the app's actions in the header of each panel of a stack (accordion); may return a cleanup. */
  readonly entryActions?: (instance: Id, slot: HTMLElement) => (() => void) | void;
  /** Heading level of the headers of a stack (accordion), to fit the app's page; 3 by default. */
  readonly stackHeadingLevel?: number;
  /**
   * Renderers by presentation id, over the built-in ones (`free`, `fixed`,
   * `zones`). A presentation with no renderer is painted as `free`.
   */
  readonly renderers?: readonly Renderer[];
  /**
   * The app's own empty state for a group, or for the whole dock (given the
   * root's id) when nothing is left on screen, also for a dock inside a panel
   * (its nested root's id); may return a cleanup.
   */
  readonly empty?: (group: Id, slot: HTMLElement) => (() => void) | void;
  /** Which of the visible panels print; all by default. */
  readonly print?: (visible: readonly Id[]) => readonly Id[];
  /** Errors from panels' `create` and lifecycle methods; logged by default. */
  readonly onError?: (error: unknown) => void;
  /** Bringing something from outside: a native drop, or `openIn` (`prd.md`, Arrastre). Without it the dock takes nothing. */
  readonly entry?: Entry;
  /**
   * Each separate window, once its document is ready and before panels go in
   * (`diseno-presentaciones.md`, 6, 2): define custom elements there, add CSS
   * that depends on ancestors outside the dock. May return a cleanup.
   */
  readonly windowSetup?: (win: Window) => (() => void) | void;
  /** Start of the name of an exported layout file, before the date: `layouts` by default (`diseno-ajustes.md`, J). */
  readonly exportName?: string;
  /** Change or drop each panel's state before it goes into an exported file; `undefined` drops it (`diseno-ajustes.md`, S). */
  readonly exportState?: ExportState;
  /** Preferences the app does not use, left out of the preferences window (`diseno-ajustes.md`, L). */
  readonly hiddenPrefs?: readonly ShownPref[];
}

/**
 * What an item from outside becomes. The item is the `DataTransfer` of a
 * native drop, or the value the app passed to `openIn`.
 */
export interface Entry {
  /**
   * The panel type it would open as, or null to refuse it. Called while a
   * native drag passes over the dock, when only `types` and `items` kinds of
   * the `DataTransfer` can be read; the dock shows that type's targets.
   */
  typeOf(item: unknown): Id | null;
  /**
   * On drop or choice: the new panel's saved state and title, or null to
   * refuse. A `DataTransfer` is readable only before the first `await`.
   */
  open(item: unknown, target: Target): EntryPanel | null | Promise<EntryPanel | null>;
}

export interface EntryPanel {
  readonly state?: unknown;
  readonly title?: string;
}

export interface MountedDock {
  /** Change the language of names and texts; `messages` replaces the earlier replacements. */
  setLanguage(lang: string, messages?: DeepPartial<Messages>): void;
  /** Replace the texts (all earlier replacements); type names and titles given as functions are called again. */
  setMessages(messages: DeepPartial<Messages>): void;
  /**
   * «Open here» without dragging: the same menu as «Move…», with the targets
   * of the type `entry.typeOf(item)` gives, by `anchor`; the choice goes to
   * `entry.open` with the item. False, and announced, when refused.
   */
  openIn(anchor: HTMLElement, item: unknown): boolean;
  /**
   * Copy the page's style sheets to the separate windows again: rules added
   * with `insertRule` are not seen otherwise (`diseno-presentaciones.md`, 6, 2).
   */
  syncWindowStyles(): void;
  /**
   * A new Layout button for the app to place (`diseno-ajustes.md`, D): it
   * opens the Layout menu and says when the layout is locked. Style it with
   * the `--tsl-*` variables; it carries their defaults.
   */
  layoutButton(): HTMLButtonElement;
  /** Open the Layout menu by an element of the app's own, such as an item of its menu bar. */
  openLayoutMenu(anchor: HTMLElement): void;
  /** Ask the browser to keep what is saved; the dock asks by itself the first time the user saves or imports a layout (`diseno-ajustes.md`, B). */
  requestPersistence(): Promise<boolean>;
  /** Put saved panels back, each where it was if it can be, and say where each went (`diseno-ajustes.md`, K). */
  restorePanels(partial: PartialDocument): readonly { readonly instance: Id; readonly group: Id | null }[];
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
    openIn: (anchor, item) => view.menuBuilders.openHere(anchor, item),
    syncWindowStyles: () => view.separate.syncStyles(),
    layoutButton: () => view.layouts.button(),
    openLayoutMenu: (anchor) => view.layouts.openMenu(anchor),
    requestPersistence: () => dock.requestPersistence(),
    restorePanels: (partial) => dock.restorePanels(partial),
    flush: () => view.flush(),
    dispose: () => view.dispose(),
  };
}
