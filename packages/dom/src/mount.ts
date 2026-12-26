// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock, ExportState, Id, PartialDocument, Target } from '@tessellae/core';
import type { ShownPref } from './dialogs/preferences.ts';
import type { DeepPartial, Messages } from './messages.ts';
import type { Renderer } from './render/renderers.ts';
import type { DomPanelType } from './types.ts';
import { DockView } from './view.ts';

/** The dock's own icons an app may replace (`prd.md`, «iconos cambiables»). */
export type DockIcon = 'close' | 'groupMenu' | 'separatorMenu' | 'chevron' | 'move' | 'dock' | 'maximize' | 'restore' | 'resize' | 'keep' | 'hide' | 'sheetHandle' | 'more' | 'cross' | 'lock';

/** What `mountDock` takes. */
export interface MountOptions {
  /**
   * Content for the types that bring no `create`: their `create`, or null for
   * none. Asked often, so it answers at once and makes nothing. With it, a type
   * with neither shows the failure panel, unless it only holds a dock
   * (`hostsDock`). The framework adapters use it.
   */
  readonly content?: (type: DomPanelType) => DomPanelType['create'] | null;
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
   * (its nested root's id); may return a cleanup. `showDefault` puts the
   * dock's own in its place, for when the app's fails later on.
   */
  readonly empty?: (group: Id, slot: HTMLElement, showDefault: () => void) => (() => void) | void;
  /** How a board too narrow for its cells is drawn. */
  readonly board?: BoardOptions;
  /** Which of the visible panels print; all by default. */
  readonly print?: (visible: readonly Id[]) => readonly Id[];
  /**
   * Each text the dock says, in the language of its texts, as it goes out: what
   * the commands say and what the DOM layer says by itself (a drag, the board,
   * a nested dock, a refusal), and what the app says with `announce`. Several
   * in the same microtask come joined in one, as the screen reader gets them.
   * For captions, a visible log or tests; it does not change what is said.
   */
  readonly onAnnounce?: (text: string) => void;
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

/** Widths of a board, in CSS px, at which it stops drawing its cells; the layout keeps them. */
export interface BoardOptions {
  /** Below this, widgets go one under another; by default, when a column gets narrower than 40 px. */
  readonly stackBelow?: number;
  /** Below this, and down to where they stack, widgets go in two columns, in reading order; never by default. */
  readonly twoColumnsBelow?: number;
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

/** The panel an item from outside becomes. */
export interface EntryPanel {
  readonly state?: unknown;
  readonly title?: string;
}

/** The handle of a dock while it is on the page. */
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
   * the `--tsl-*` variables.
   */
  layoutButton(): HTMLButtonElement;
  /** Open the Layout menu by an element of the app's own, such as an item of its menu bar. */
  openLayoutMenu(anchor: HTMLElement): void;
  /**
   * Open the menu of a panel by an element of the app's own, such as its button
   * in `headerActions`: the menu its tab, its widget or its header has. Nothing
   * for a panel that is not on screen.
   */
  openPanelMenu(anchor: HTMLElement, instance: Id): void;
  /** Whether board widgets with `board: { fit: true }` are drawn as tall as their content; true until told otherwise. */
  setBoardFit(on: boolean): void;
  /** Ask the browser to keep what is saved; the dock asks by itself the first time the user saves or imports a layout (`diseno-ajustes.md`, B). */
  requestPersistence(): Promise<boolean>;
  /** Put saved panels back, each where it was if it can be, and say where each went (`diseno-ajustes.md`, K). */
  restorePanels(partial: PartialDocument): readonly { readonly instance: Id; readonly group: Id | null }[];
  /** `options.content` may answer for more types now: panels that were missing theirs get it. Those with content keep it. */
  refreshContent(): void;
  /** Render now if a change is pending (tests). */
  flush(): void;
  /**
   * Say something of the app's in the dock's queue, in the window the user
   * acted in last: said with what the dock says in the same microtask, as one,
   * so neither covers the other. The app translates it; empty texts are ignored.
   */
  announce(text: string): void;
  /** Unmount: panels get `dispose`, and what the dock put in the container goes. */
  dispose(): void;
}

type OnMounted = (mounted: MountedDock) => (() => void) | void;

/** Where each dock is mounted, and who waits for it. By dock, so several in a page never mix. */
const mounts = new WeakMap<Dock, MountedDock>();
const waiting = new WeakMap<Dock, Map<OnMounted, (() => void) | undefined>>();

/** The handle of a dock while it is mounted, or null. */
export function mounted(dock: Dock): MountedDock | null {
  return mounts.get(dock) ?? null;
}

/**
 * Run `fn` with the handle each time the dock is mounted, at once if it is now:
 * for parts of the app that live outside the dock, such as the Layout button.
 * What `fn` returns runs when the dock is unmounted. Returns the function that
 * stops, which runs it too.
 */
export function onMounted(dock: Dock, fn: OnMounted): () => void {
  let fns = waiting.get(dock);
  if (!fns) waiting.set(dock, (fns = new Map()));
  // One entry each, also when the same function is given twice.
  const own: OnMounted = (m) => fn(m);
  const now = mounts.get(dock);
  fns.set(own, undefined);
  if (now) fns.set(own, own(now) ?? undefined);
  return () => {
    const undo = fns.get(own);
    fns.delete(own);
    undo?.();
  };
}

/** Paint a dock into a container. Only this needs a browser; importing does nothing. */
export function mountDock(dock: Dock, container: HTMLElement, options: MountOptions = {}): MountedDock {
  if (mounts.has(dock)) throw new Error('tessellae: this dock is already mounted; unmount it first, or create another');
  const view = new DockView(dock, container, options);
  const handle: MountedDock = {
    setLanguage: (lang, messages) => view.setLanguage(lang, messages),
    setMessages: (messages) => view.setMessages(messages),
    openIn: (anchor, item) => view.menuBuilders.openHere(anchor, item),
    syncWindowStyles: () => view.separate.syncStyles(),
    layoutButton: () => view.layouts.button(),
    openLayoutMenu: (anchor) => view.layouts.openMenu(anchor),
    openPanelMenu: (anchor, instance) => view.menuBuilders.openHost(instance, undefined, anchor),
    setBoardFit: (on) => view.board.setFit(on),
    requestPersistence: () => dock.requestPersistence(),
    restorePanels: (partial) => dock.restorePanels(partial),
    refreshContent: () => view.hosts.refresh(),
    flush: () => view.flush(),
    announce: (text) => view.announcer.say(text),
    dispose: () => {
      if (mounts.get(dock) !== handle) return;
      mounts.delete(dock);
      const fns = waiting.get(dock);
      for (const [fn, undo] of fns ?? []) {
        fns?.set(fn, undefined);
        undo?.();
      }
      view.dispose();
    },
  };
  mounts.set(dock, handle);
  const fns = waiting.get(dock);
  for (const fn of [...(fns?.keys() ?? [])]) fns?.set(fn, fn(handle) ?? undefined);
  return handle;
}
