// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock, Id, PanelType, Text } from '@tessellae/core';

/** Decorations an instance shows on its tab; they also go into its accessible name or description. */
export interface Decorations {
  /** Unsaved changes. */
  readonly modified?: boolean;
  /** A warning to show and announce, or `null` for none. */
  readonly warning?: string | null;
}

/** Title options: the language of the title when it differs from the dock's. */
export interface TitleOptions {
  readonly lang?: string;
}

/** What the dock gives to `create`. */
export interface PanelContext {
  /**
   * Node where the app mounts its panel with its own framework. It fills the
   * panel; in a type with `hostsDock` it has its natural height, for a toolbar,
   * and the dock takes the rest (`diseno-presentaciones.md`, 10, 1).
   */
  readonly host: HTMLElement;
  readonly instance: Id;
  /** Saved state, already migrated to the type's version. */
  readonly state: unknown;
  /** Replace the saved state; outside the history, saved grouped. */
  setState(state: unknown): void;
  /** Title from the app, or `null` to use the type's name. A name given by the user wins. */
  setTitle(title: Text | null, options?: TitleOptions): void;
  /** Icon name from the `icons` given to `mountDock`, or `null`. */
  setIcon(icon: string | null): void;
  setDecorations(decorations: Decorations): void;
  /** Aborted when this content goes: the instance is removed, it failed, or the dock is unmounted. «Try again» gives a new one. */
  readonly signal: AbortSignal;
  /**
   * The content cannot go on: the failure panel takes its place, also long
   * after `create`. Its `dispose` is called, and «Try again» creates it anew
   * in a new host.
   */
  fail(error: unknown): void;
  readonly dock: Dock;
}

/** Why a move is announced to the panel: it will reload iframes. */
export interface MoveInfo {
  /** Moving to another window (otherwise: no `moveBefore()` in this browser). */
  readonly toWindow: boolean;
}

/** What `create` returns; every method is optional. */
export interface PanelHandle {
  /** Shown or hidden; hidden panels stay mounted. */
  visible?(visible: boolean): void;
  /** Before and after a move that reloads iframes, to save and restore state. */
  beforeMove?(info: MoveInfo): void;
  afterMove?(info: MoveInfo): void;
  /** Asked before closing a document: `false` keeps it open. */
  close?(): boolean | Promise<boolean>;
  /**
   * The height all its content needs, in CSS px, for a board widget drawn as
   * tall as its content (`board: { fit: true }`): for content that scrolls or
   * fills the panel, which cannot be measured from outside.
   */
  contentHeight?(): number;
  /** The instance is gone or the dock unmounted. */
  dispose?(): void;
}

/** Panel type with what the DOM layer needs: `create` mounts the panel's content. */
export interface DomPanelType extends PanelType {
  /** Called the first time the panel is shown; may return a promise. If it throws or rejects, the failure panel shows. */
  readonly create?: (ctx: PanelContext) => PanelHandle | void | Promise<PanelHandle | void>;
}
