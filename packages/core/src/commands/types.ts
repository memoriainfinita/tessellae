// SPDX-License-Identifier: GPL-3.0-or-later
import type { Announcement } from '../messages.ts';
import type { Axis, DockState, EdgeSide, HeaderPosition, Id, Prefs, Rect, SheetHeight, Side } from '../model/types.ts';
import type { Movable, Target } from '../queries/targets.ts';

/** Every command: serializable data with a namespaced type. */
export type Command =
  // Panels
  /** `within`: a host instance; without `at`, the panel opens in that host's dock (`diseno-presentaciones.md`, 10, hueco 52). */
  | { readonly type: 'panel.open'; readonly panelType: Id; readonly instance?: Id; readonly at?: Target; readonly within?: Id; readonly state?: unknown; readonly title?: string }
  | { readonly type: 'panel.show'; readonly instance: Id }
  | { readonly type: 'panel.hide'; readonly instance: Id }
  | { readonly type: 'panel.close'; readonly instance: Id }
  | { readonly type: 'panel.activate'; readonly instance: Id }
  | { readonly type: 'panel.rename'; readonly instance: Id; readonly title: string | null }
  | { readonly type: 'panel.pin'; readonly instance: Id; readonly pinned: boolean }
  | { readonly type: 'panel.move'; readonly instance: Id; readonly to: Target }
  | { readonly type: 'panel.removeUnknown'; readonly instance: Id }
  // Groups
  | { readonly type: 'group.move'; readonly group: Id; readonly to: Target }
  /** Fills the dock the group is in. Null restores the main dock, or the nested one whose root is `root` (`diseno-presentaciones.md`, 10, 11). */
  | { readonly type: 'group.maximize'; readonly group: Id | null; readonly root?: Id }
  | { readonly type: 'group.focusMode'; readonly on: boolean }
  | { readonly type: 'group.lock'; readonly group: Id; readonly locked: boolean }
  | { readonly type: 'group.header'; readonly group: Id; readonly position: HeaderPosition }
  | { readonly type: 'group.singleTab'; readonly group: Id; readonly on: boolean }
  | { readonly type: 'group.tab'; readonly group: Id; readonly index: number }
  | { readonly type: 'group.nextTab'; readonly group: Id }
  | { readonly type: 'group.prevTab'; readonly group: Id }
  | { readonly type: 'tabGroup.create'; readonly group: Id; readonly members: readonly Id[]; readonly name: string; readonly color: string }
  | { readonly type: 'tabGroup.update'; readonly group: Id; readonly tabGroup: Id; readonly name?: string; readonly color?: string }
  | { readonly type: 'tabGroup.collapse'; readonly group: Id; readonly tabGroup: Id; readonly collapsed: boolean }
  | { readonly type: 'tabGroup.ungroup'; readonly group: Id; readonly tabGroup: Id }
  // Size
  // `axis` only counts in a mosaic, where a group stands for its column (`inline`, the default) or its row (`block`).
  | { readonly type: 'size.grow'; readonly node: Id; readonly by: number; readonly axis?: Axis }
  | { readonly type: 'size.shrink'; readonly node: Id; readonly by: number; readonly axis?: Axis }
  /** `split`: a split, or a mosaic with the `axis` the sizes are for. */
  | { readonly type: 'size.set'; readonly split: Id; readonly sizes: readonly number[]; readonly axis?: Axis }
  | { readonly type: 'size.reset'; readonly node: Id; readonly axis?: Axis }
  /** `split`: a split, or a mosaic: both axes when it gives none. */
  | { readonly type: 'size.equalize'; readonly split: Id; readonly axis?: Axis }
  | { readonly type: 'size.collapse'; readonly node: Id; readonly axis?: Axis }
  | { readonly type: 'size.expand'; readonly node: Id; readonly axis?: Axis }
  // Windows
  | { readonly type: 'window.float'; readonly what: Movable; readonly rect?: Rect }
  | { readonly type: 'window.setRect'; readonly root: Id; readonly rect: Rect }
  | { readonly type: 'window.raise'; readonly root: Id }
  /** Put a floating window's content back where it came from, or where new panels go. */
  | { readonly type: 'window.dock'; readonly root: Id }
  /** `rect`: where the DOM layer opened the window on the screen, if it knows. */
  | { readonly type: 'window.detach'; readonly what: Movable | { readonly root: Id }; readonly rect?: Rect }
  /**
   * `back: 'place'`: back where it came from, as «Dock» puts it, in the same
   * step; floating while the layout is locked or when it cannot dock.
   */
  | { readonly type: 'window.attach'; readonly root: Id; readonly back?: 'float' | 'place' }
  | { readonly type: 'window.reopen'; readonly root: Id; readonly rect?: Rect }
  | { readonly type: 'window.screen'; readonly root: Id; readonly screen: string | null }
  | { readonly type: 'window.onTop'; readonly root: Id; readonly onTop: boolean }
  // Edges and sheet
  | { readonly type: 'edge.dock'; readonly group: Id; readonly side: EdgeSide; readonly autoHide?: boolean }
  | { readonly type: 'edge.size'; readonly root: Id; readonly size: number }
  | { readonly type: 'edge.autoHide'; readonly group: Id; readonly autoHide: boolean }
  | { readonly type: 'edge.peek'; readonly group: Id | null }
  | { readonly type: 'sheet.height'; readonly sheet: Id; readonly height: SheetHeight }
  // Board
  | { readonly type: 'grid.move'; readonly node: Id; readonly col: number; readonly row: number }
  | { readonly type: 'grid.resize'; readonly node: Id; readonly cols: number; readonly rows: number }
  // Mosaic, «grid» in the interface (`diseno-presentaciones.md`, 9)
  | { readonly type: 'mosaic.columns'; readonly mosaic: Id; readonly columns: number | 'auto' }
  /** Swap a group with its neighbour on a side. */
  | { readonly type: 'mosaic.swap'; readonly group: Id; readonly axis: Axis; readonly side: Side }
  /** Every group under a node into a mosaic in its place. */
  | { readonly type: 'mosaic.arrange'; readonly node: Id }
  /** A mosaic into splits by rows. */
  | { readonly type: 'mosaic.split'; readonly mosaic: Id }
  // Navigation
  | { readonly type: 'focus.group'; readonly group: Id }
  | { readonly type: 'focus.nextGroup' }
  | { readonly type: 'focus.prevGroup' }
  /** From a nested dock to the panel that hosts it (`diseno-presentaciones.md`, 10, 7). */
  | { readonly type: 'focus.parentDock' }
  // Layouts
  | { readonly type: 'layout.switch'; readonly layout: Id }
  /** `replace`: an own layout to put this one in place of, keeping its id (`diseno-ajustes.md`, C). */
  | { readonly type: 'layout.saveAs'; readonly name: string; readonly replace?: Id }
  | { readonly type: 'layout.reset' }
  | { readonly type: 'layout.lock'; readonly locked: boolean }
  | { readonly type: 'layout.rename'; readonly layout: Id; readonly name: string }
  | { readonly type: 'layout.remove'; readonly layout: Id }
  /**
   * Add the layouts of a file as own ones and make the first active
   * (`diseno-ajustes.md`, A). `name`: for a layout with no name of its own
   * whose factory layout the app does not have.
   */
  | { readonly type: 'layout.import'; readonly document: unknown; readonly name?: string }
  // Preferences
  | { readonly type: 'prefs.set'; readonly prefs: Partial<Prefs> }
  // History
  | { readonly type: 'history.undo' }
  | { readonly type: 'history.redo' };

/** Ids of the commands: `panel.move`, `group.maximize`… */
export type CommandType = Command['type'];
/** The command with a given id. */
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>;

/** Properties of a command type. */
export interface CommandMeta {
  /** Changes the layout. */
  readonly layout: boolean;
  /** Opens a window: needs a user gesture. */
  readonly gesture: boolean;
  /** Enters the layout history. */
  readonly history: boolean;
  /** Allowed while the layout is locked. */
  readonly whenLocked: boolean;
  /** Always active: the app may reassign its shortcut but not remove it. */
  readonly always?: boolean;
}

const m = (layout: boolean, history: boolean, whenLocked: boolean, gesture = false, always = false): CommandMeta =>
  always ? { layout, gesture, history, whenLocked, always } : { layout, gesture, history, whenLocked };

/** Properties of every command type. */
export const COMMANDS: Readonly<Record<CommandType, CommandMeta>> = {
  'panel.open': m(true, false, true),
  'panel.show': m(true, true, false),
  'panel.hide': m(true, true, false),
  'panel.close': m(true, false, true),
  'panel.activate': m(false, false, true),
  'panel.rename': m(false, false, true),
  'panel.pin': m(true, true, false),
  'panel.move': m(true, true, false),
  'panel.removeUnknown': m(true, false, true),
  'group.move': m(true, true, false),
  'group.maximize': m(true, true, false),
  'group.focusMode': m(true, true, false),
  'group.lock': m(true, true, false),
  'group.header': m(true, true, false),
  'group.singleTab': m(true, true, false),
  'group.tab': m(false, false, true),
  'group.nextTab': m(false, false, true),
  'group.prevTab': m(false, false, true),
  'tabGroup.create': m(true, true, false),
  'tabGroup.update': m(true, true, false),
  'tabGroup.collapse': m(true, true, false),
  'tabGroup.ungroup': m(true, true, false),
  'size.grow': m(true, true, false),
  'size.shrink': m(true, true, false),
  'size.set': m(true, true, false),
  'size.reset': m(true, true, false),
  'size.equalize': m(true, true, false),
  'size.collapse': m(true, true, false),
  'size.expand': m(true, true, false),
  'window.float': m(true, true, false),
  'window.setRect': m(true, true, false),
  'window.raise': m(false, false, true),
  'window.dock': m(true, true, false),
  'window.detach': m(true, true, false, true),
  // Allowed while locked: closing a window from the system cannot be refused (`diseno-presentaciones.md`, 6, C).
  'window.attach': m(true, true, true),
  'window.reopen': m(true, true, false, true),
  'window.screen': m(true, true, false),
  'window.onTop': m(true, true, false),
  'edge.dock': m(true, true, false),
  'edge.autoHide': m(true, true, false),
  'edge.size': m(true, true, false),
  'edge.peek': m(false, false, true),
  'sheet.height': m(false, false, true),
  // Locked, a board keeps its widgets as they are, like the separators (`diseno-presentaciones.md`, 8, decisiones al construir).
  'grid.move': m(true, true, false),
  'grid.resize': m(true, true, false),
  'mosaic.columns': m(true, true, false),
  'mosaic.swap': m(true, true, false),
  'mosaic.arrange': m(true, true, false),
  'mosaic.split': m(true, true, false),
  'focus.group': m(false, false, true),
  'focus.nextGroup': m(false, false, true, false, true),
  'focus.prevGroup': m(false, false, true, false, true),
  'focus.parentDock': m(false, false, true),
  'layout.switch': m(false, false, true),
  'layout.saveAs': m(false, false, true),
  'layout.reset': m(true, true, false),
  'layout.lock': m(false, false, true),
  'layout.rename': m(false, false, true),
  'layout.remove': m(false, false, true),
  'layout.import': m(false, false, true),
  'prefs.set': m(false, false, true),
  'history.undo': m(true, false, false),
  'history.redo': m(true, false, false),
};

/** Why a command was not applied. */
export type RejectReason =
  | 'loading'
  | 'locked'
  | 'locked-group'
  | 'gesture'
  | 'intercepted'
  | 'presentation'
  | 'invalid-target'
  | 'not-allowed'
  | 'unknown-type'
  | 'missing'
  | 'no-change'
  | 'invalid';

export interface Applied {
  readonly ok: true;
  readonly state: DockState;
  readonly announce: Announcement;
}

export interface Rejected {
  readonly ok: false;
  readonly reason: RejectReason;
  readonly detail?: string;
}

/** What applying a command gives: the new state, or why not. */
export type Outcome = Applied | Rejected;

export function reject(reason: RejectReason, detail?: string): Rejected {
  return detail === undefined ? { ok: false, reason } : { ok: false, reason, detail };
}
