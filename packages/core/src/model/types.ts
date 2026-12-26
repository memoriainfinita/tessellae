// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Layout model: one typed container tree per layout, stored as a flat node
 * table. Sides and axes are logical (`inline`/`block`, `start`/`end`); pixels
 * and physical directions are translated at the DOM boundary.
 */

/** Node, instance, layout or root id. */
export type Id = string;

/** Logical axis of a split: `inline` follows the writing direction, `block` crosses it. */
export type Axis = 'inline' | 'block';

/** Logical side along an axis. */
export type Side = 'start' | 'end';

/** Logical edge of a root, for edge panels and header positions. */
export type EdgeSide = 'inline-start' | 'inline-end' | 'block-start' | 'block-end';

/** Where a tab header sits, or `none` for a group without header. */
export type HeaderPosition = EdgeSide | 'none';

/** Rectangle in logical CSS px: `x` from the inline start, `y` from the block start. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Container kinds a node can have. `root` holds one tree; `panel` is a leaf. */
export type ContainerKind = 'tabs' | 'split' | 'grid' | 'mosaic' | 'stack' | 'sheet';
/** Every kind of node of a layout. */
export type NodeKind = 'root' | 'panel' | ContainerKind;

/** Mobile sheet heights. */
export type SheetHeight = 'closed' | 'peek' | 'half' | 'full';

/**
 * Where a floating window's content was before it floated, for «Dock»
 * (`diseno-presentaciones.md`, 5, A). Ids may be gone when it docks back.
 */
export type FloatOrigin =
  | { readonly kind: 'group'; readonly group: Id; readonly index: number }
  /** `share`: the part of its split it had, to dock back at that size; older documents have none. */
  | { readonly kind: 'beside'; readonly node: Id; readonly axis: Axis; readonly side: Side; readonly share?: number }
  /** `root`: the nested dock the zone is in; the main dock without it. */
  | { readonly kind: 'zone'; readonly zone: string; readonly root?: Id }
  | { readonly kind: 'root'; readonly root: Id }
  | { readonly kind: 'stack'; readonly stack: Id; readonly index: number }
  /** Its cell on a board (`diseno-presentaciones.md`, 8, hueco 8). */
  | { readonly kind: 'cell'; readonly grid: Id; readonly cell: Cell }
  /**
   * Its place in a mosaic, counting its other groups; `near` is the group it
   * had after it (or before it, when it was the last), for when the mosaic is
   * gone (`diseno-presentaciones.md`, 9, huecos 9 and 46).
   */
  | { readonly kind: 'tile'; readonly mosaic: Id; readonly index: number; readonly near?: { readonly group: Id; readonly side: Side } };

/**
 * Where a separate window was on the screen: position in screen px, size of
 * its content in CSS px, as `window.open` takes them.
 */
export interface WindowSpot {
  readonly rect?: Rect;
  /** Screen label from the Window Management API, where available. */
  readonly screen?: string;
  /** Always on top (Document Picture-in-Picture), where available. */
  readonly onTop?: boolean;
}

/** Placement of a root. */
export type Place =
  | { readonly type: 'main' }
  | {
      readonly type: 'floating';
      readonly rect: Rect;
      /** Stacking order among floating roots; higher is in front. */
      readonly z: number;
      /** True when it was a separate window before a reload, an undo or a layout switch: «Reopen» applies. */
      readonly wasWindow?: boolean;
      /** Where its content came from. */
      readonly origin?: FloatOrigin;
      /** Where it was as a separate window, to open it there again (`diseno-presentaciones.md`, 6, A). */
      readonly window?: WindowSpot;
    }
  | ({
      readonly type: 'window';
      /** Its floating rect in the dock, to come back to (`diseno-presentaciones.md`, 6, A). */
      readonly floating?: Rect;
      /** Where its content came from, kept for «Dock» once it is floating again. */
      readonly origin?: FloatOrigin;
    } & WindowSpot)
  | {
      readonly type: 'edge';
      readonly side: EdgeSide;
      /** Thickness of the docked area, in CSS px; a quarter of the dock when omitted (`diseno-presentaciones.md`, 7, B). */
      readonly size?: number;
    }
  /** Mobile sheet: its one child is a `sheet` node (`diseno-presentaciones.md`, 7, A). */
  | { readonly type: 'sheet' }
  | {
      readonly type: 'nested';
      /** Instance whose panel hosts this nested dock. */
      readonly host: Id;
    };

interface NodeBase {
  readonly id: Id;
  /** Parent node id; `null` for roots. */
  readonly parent: Id | null;
}

/** The top of a tree: the main one, a floating or separate window, an edge, a sheet or a nested dock. */
export interface RootNode extends NodeBase {
  readonly kind: 'root';
  readonly parent: null;
  /** Zero or one child: the top container of this tree. */
  readonly children: readonly Id[];
  readonly place: Place;
  /** Id of the presentation that renders this root. */
  readonly presentation: string;
  /** Nested roots only: the group that fills this dock. The main dock's is in the layout (`diseno-presentaciones.md`, 10, 11). */
  readonly maximized?: Id;
}

/** Leaf: one panel instance. */
export interface PanelNode extends NodeBase {
  readonly kind: 'panel';
  readonly parent: Id;
  readonly instance: Id;
  /** Hidden in place: it keeps its spot and its size. */
  readonly hidden?: boolean;
  /** Pinned tabs always come first in their group. */
  readonly pinned?: boolean;
}

/** Named, coloured group of tabs inside a tab stack. */
export interface TabGroup {
  readonly id: Id;
  readonly name: string;
  /** Colour token chosen by the app; only an aid, never the sole cue. */
  readonly color: string;
  readonly collapsed?: boolean;
  /** Instance ids, in tab order. */
  readonly members: readonly Id[];
}

/** Tab stack: the group with a stable identity. */
export interface TabsNode extends NodeBase {
  readonly kind: 'tabs';
  readonly parent: Id;
  /** Panel node ids, in tab order. */
  readonly children: readonly Id[];
  /** `documents`: the documents zone, which persists empty and receives documents. */
  readonly role?: 'documents';
  /** Zone name in the zones presentation. */
  readonly zone?: string;
  /** A locked group does not receive new instances by default. */
  readonly locked?: boolean;
  readonly header?: HeaderPosition;
  /** The header shows only the active tab; the others are reached with More (`prd.md`, Pestañas). */
  readonly singleTab?: boolean;
  readonly tabGroups?: readonly TabGroup[];
  /** In an edge root: hidden in the edge strip (peeks) instead of docked open. */
  readonly autoHide?: boolean;
}

/** Children side by side along an axis. */
export interface SplitNode extends NodeBase {
  readonly kind: 'split';
  readonly parent: Id;
  readonly axis: Axis;
  readonly children: readonly Id[];
  /** One size per child: px when `basis` is set, proportions when it is `null`. */
  readonly sizes: readonly number[];
  /** Space along `axis` in which `sizes` were measured; `null` until first measured. */
  readonly basis: number | null;
  /** Size each child had before it was collapsed, or `null` if not collapsed. */
  readonly saved?: readonly (number | null)[];
}

/** Grid cell, in grid columns and rows. */
export interface Cell {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

/** Board: widgets in explicit cells. */
export interface GridNode extends NodeBase {
  readonly kind: 'grid';
  readonly parent: Id;
  readonly children: readonly Id[];
  readonly columns: number;
  /** One cell per child. */
  readonly cells: readonly Cell[];
  /** Least row height in CSS px; rows grow with their content. 80 when absent (`diseno-presentaciones.md`, 8, 4). */
  readonly rowHeight?: number;
  /**
   * Widgets rise while there is room after every change, like gridstack without
   * `float`. `true`: into any room above, past others, and a hidden widget keeps
   * its room. `flow`: only up to the widget above, and hidden ones leave no gap.
   */
  readonly compact?: boolean | 'flow';
}

/** What is collapsed in a mosaic, with what it holds for: another number of columns, or other groups, show everything open. */
export interface MosaicFold {
  readonly columns: number;
  /** Every child when it was collapsed, and the ones shown among them, in order. */
  readonly children: readonly Id[];
  readonly groups: readonly Id[];
  /** Collapsed columns and rows, by index. */
  readonly cols: readonly number[];
  readonly rows: readonly number[];
}

/**
 * Mosaic, «grid» in the interface: groups by rows in columns and rows common
 * to all, resized together (`diseno-presentaciones.md`, 9). A group's column
 * and row follow from its place among the ones shown.
 */
export interface MosaicNode extends NodeBase {
  readonly kind: 'mosaic';
  readonly parent: Id;
  readonly children: readonly Id[];
  /** `auto`: as many as the space asks for. */
  readonly columns: number | 'auto';
  /** Least column width for the automatic count, in CSS px; 240 when absent. */
  readonly minColumn?: number;
  /** Weight of each column and row. One without a weight has the mean; those not in use now are kept. */
  readonly cols: readonly number[];
  readonly rows: readonly number[];
  readonly folded?: MosaicFold;
}

/** Stacked collapsible panels (APG accordion). */
export interface StackNode extends NodeBase {
  readonly kind: 'stack';
  readonly parent: Id;
  /** Panel node ids. */
  readonly children: readonly Id[];
  /** One flag per child. */
  readonly expanded: readonly boolean[];
}

/** Mobile sheet holding one tab stack. */
export interface SheetNode extends NodeBase {
  readonly kind: 'sheet';
  readonly parent: Id;
  readonly children: readonly Id[];
  readonly height: SheetHeight;
}

/** A node that arranges others. */
export type ContainerNode = TabsNode | SplitNode | GridNode | MosaicNode | StackNode | SheetNode;
/** Any node of a layout. */
export type LayoutNode = RootNode | PanelNode | ContainerNode;
/** A node that can have children. */
export type ParentNode = RootNode | ContainerNode;

/** Where a factory layout came from. */
export interface LayoutOrigin {
  readonly factory: Id;
  readonly version: number;
}

/**
 * A separate window put back in its place because it could not stay open
 * (a reload, a layout switch, an undo), kept for «Reopen» to open it again as
 * it was (reported from titulus, 2026-12-25).
 */
export interface ClosedWindow {
  /** Id of its root, a key of `nodes`: the root as it was, floating, with where it was on the screen. */
  readonly root: Id;
  /** The root and every node under it, as they were. */
  readonly nodes: Readonly<Record<Id, LayoutNode>>;
  /** The root its panels went back to: the record holds while they are all still there. */
  readonly into: Id;
}

/** One layout: a set of roots over the node table. */
export interface Layout {
  readonly id: Id;
  /** Own layouts have a name; factory copies take theirs from the app. */
  readonly name?: string;
  readonly origin?: LayoutOrigin;
  /** Set once a layout-changing command touched a factory copy. */
  readonly touched?: boolean;
  readonly locked?: boolean;
  readonly nodes: Readonly<Record<Id, LayoutNode>>;
  readonly roots: readonly Id[];
  /** Maximized tab group of the main dock, its windows and edges included; a nested dock keeps its own in its root. */
  readonly maximized?: Id;
  readonly focusMode?: boolean;
  /** Active panel instance of each tab group. Outside history snapshots. */
  readonly active: Readonly<Record<Id, Id>>;
  /** Separate windows put back in their place, that «Reopen» opens again. Missing from older documents. */
  readonly closed?: readonly ClosedWindow[];
}

/** Instance record: one per panel, whether placed in a layout or not. */
export interface Instance {
  readonly type: Id;
  /** Name set by the user when renaming; app titles live outside the state. */
  readonly title?: string;
  /** Panel state, saved without interpretation. */
  readonly state?: unknown;
  readonly stateVersion: number;
  /** Set when migrating its state failed: treated as unknown until fixed. */
  readonly migrationFailed?: boolean;
}

/** User preferences (stored as differences from the defaults). */
export interface Prefs {
  /** Reassigned shortcuts: command id to chords, or `null` to remove. */
  readonly shortcuts: Readonly<Record<string, readonly string[] | null>>;
  readonly peekOnHover: boolean;
  /** Delay before peeking on hover, in ms. */
  readonly peekDelay: number;
  readonly dimUnfocused: boolean;
  readonly tabOverflow: 'menu' | 'wrap' | 'scroll';
  /** Pinned tabs in their own named row, or first in the same tab list (`prd.md`, Pestañas). */
  readonly pinnedTabs: 'row' | 'inline';
  readonly resize: 'live' | 'release';
  /** A separate window the user closes: floating in the page, or back to its place (reported from titulus, 2026-12-25). */
  readonly closedWindow: 'float' | 'place';
}

/** Saved dock document: the same shape in memory and on disk. */
export interface DockDocument {
  /** Dock format version. */
  readonly format: number;
  /** App layouts version, for the app migration chain. */
  readonly appVersion: number;
  readonly instances: Readonly<Record<Id, Instance>>;
  readonly layouts: Readonly<Record<Id, Layout>>;
  /** Layout order for menus. */
  readonly order: readonly Id[];
  /** Active layout per width class. */
  readonly byWidth: Readonly<Record<string, Id>>;
  /** Preference differences from the defaults. */
  readonly prefs: Partial<Prefs>;
}

/** View state: not saved. */
export interface ViewState {
  readonly layout: Id;
  readonly widthClass: string;
  /** Last focused tab group: new documents open here. */
  readonly activeGroup: Id | null;
  /** Peeked edge group. */
  readonly peek: Id | null;
  /** Space of each mosaic of the active layout, in CSS px, where it is known (`diseno-presentaciones.md`, 9, 9). */
  readonly spaces: Readonly<Record<Id, { readonly inline: number; readonly block: number }>>;
}

/** Whole dock state: the saved document plus the view. Immutable. */
export interface DockState {
  readonly doc: DockDocument;
  readonly view: ViewState;
}
