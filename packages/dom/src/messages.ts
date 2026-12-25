// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Text catalog: functions from parameters to text. English by default; the
 * app replaces the keys it wants and resolves plurals itself with
 * `Intl.PluralRules`. An empty string means «say nothing».
 */
import type { Axis, CommandType, EdgeSide, HeaderPosition, MessageKey, RejectReason, Side } from '@tessellae/core';

/** Announcement parameters with ids already turned into names. */
export interface NamedParams {
  readonly panel?: string;
  readonly group?: string;
  readonly layout?: string;
  readonly target?: string;
  readonly index?: number;
  readonly level?: number;
  readonly value?: string | number | boolean;
  /** Undone or redone command, as its menu label. */
  readonly command?: string;
  readonly reason?: string;
  readonly width?: string;
  /** Zone it went to, by its name. */
  readonly zone?: string;
  /** A floating or separate window, by its name. */
  readonly window?: string;
  /** An edge, by the side it shows on. */
  readonly edge?: Direction;
  /** In a grid: the place of a group, from 1. */
  readonly row?: number;
  readonly column?: number;
  /** In a grid: whether `index` is a column or a row. */
  readonly track?: 'column' | 'row';
  /** Columns shown now, or groups that went into a grid or out of it. */
  readonly count?: number;
  /** The nested dock it went to, or the one focus went into or back to, as a text of `nested` (`diseno-presentaciones.md`, 10, B). */
  readonly dock?: string;
  /** Closed with a host: how many documents inside closed with it, and how many panels went out of sight. */
  readonly documents?: number;
  readonly hidden?: number;
}

/** Physical direction words for a logical side, already resolved for the text direction. */
export type Direction = 'left' | 'right' | 'above' | 'below';

/** Every text of the dock, as functions from their data to the text. */
export interface Messages {
  /** Announcement of a message key; `''` to stay silent. */
  readonly announce: (key: MessageKey, p: NamedParams) => string;
  readonly rejected: (reason: RejectReason) => string;
  /** Something brought from outside was not taken. */
  readonly entryRefused: () => string;
  /** Name of a command, for «Undone: …». */
  readonly commandName: (type: CommandType) => string;
  /** Default name of a new tab group. */
  readonly newTabGroupName: (n: number) => string;
  /** Name of a tab group colour token. */
  readonly colorName: (token: string) => string;
  readonly loading: () => string;
  /** Name of a tab list: some of its panels, then how many more. */
  readonly groupLabel: (names: readonly string[], more: number) => string;
  /** Name of a group with no visible tabs; `documents`: the documents area. */
  readonly emptyGroupLabel: (documents: boolean) => string;
  readonly pinnedLabel: () => string;
  /** Name of a zone of the zones presentation, for its region and announcements (`start`, `end`, `top`, `bottom`, `documents` or the app's own). */
  readonly zoneName: (zone: string) => string;
  readonly tabGroupToggle: (name: string, count: number) => string;
  readonly modified: () => string;
  readonly more: (count: number) => string;
  readonly searchPanels: () => string;
  readonly groupMenu: () => string;
  readonly tabMenu: (panel: string) => string;
  readonly separatorLabel: (start: string, end: string) => string;
  /** The menu button beside a focused separator. */
  readonly separatorMenu: (start: string, end: string) => string;
  readonly separatorValue: (start: string, percent: string) => string;
  readonly closeTab: (panel: string) => string;
  readonly renameField: (panel: string) => string;
  readonly menu: {
    readonly activate: () => string;
    readonly close: () => string;
    readonly hide: () => string;
    readonly rename: () => string;
    readonly pin: () => string;
    readonly unpin: () => string;
    readonly move: () => string;
    readonly toGroup: () => string;
    readonly beside: () => string;
    /** «Move…» to a zone, given its name from `zoneName`. */
    readonly zone: (name: string) => string;
    readonly side: (d: Direction) => string;
    readonly maximize: () => string;
    readonly restore: () => string;
    readonly focusMode: () => string;
    readonly header: () => string;
    readonly headerAt: (p: HeaderPosition, d: Direction | null) => string;
    readonly lockGroup: () => string;
    readonly unlockGroup: () => string;
    readonly openPanel: () => string;
    readonly unavailable: (panel: string) => string;
    readonly removeUnknown: (panel: string) => string;
    readonly resetSize: () => string;
    readonly equalize: () => string;
    /** Separator menu: one large step for the panel before it. */
    readonly grow: (panel: string) => string;
    readonly shrink: (panel: string) => string;
    /** Header mode that shows only the active tab. */
    readonly singleTab: () => string;
    /** «Move…»: order within the same group, without dragging. */
    readonly inGroup: () => string;
    readonly before: (panel: string) => string;
    /** When two tabs share a name: its place in the tab row as seen now, from 1. */
    readonly beforeAt: (panel: string, position: number) => string;
    readonly atEnd: () => string;
    /** Title of the «Open here» menu (`openIn`). */
    readonly openHere: () => string;
    readonly collapse: () => string;
    readonly expand: () => string;
    readonly undo: () => string;
    readonly redo: () => string;
    readonly ungroup: () => string;
    readonly collapseTabGroup: () => string;
    readonly expandTabGroup: () => string;
    readonly newTabGroup: () => string;
    readonly renameTabGroup: () => string;
    readonly color: () => string;
  };
  readonly empty: {
    readonly title: () => string;
    readonly open: () => string;
  };
  /** Floating windows (`diseno-presentaciones.md`, 5). `name`: the window's name, from `groupLabel`. */
  readonly window: {
    /** First part of the region's name; the visible names of its panels follow. */
    readonly region: () => string;
    readonly handle: (name: string) => string;
    /** Description of the handle's keys. */
    readonly handleKeys: () => string;
    readonly dock: (name: string) => string;
    readonly maximize: (name: string) => string;
    readonly restore: (name: string) => string;
    readonly menu: (name: string) => string;
    readonly close: (name: string) => string;
    readonly resize: (name: string) => string;
    /** Menu items. */
    readonly float: () => string;
    readonly floating: () => string;
    readonly position: () => string;
    readonly size: () => string;
    readonly smaller: () => string;
    readonly larger: () => string;
    readonly defaultSize: () => string;
    readonly dockItem: () => string;
    readonly dockTo: () => string;
    readonly closeWindow: () => string;
    /** A place of «Position»: vertical then horizontal, physical. */
    readonly place: (block: 'top' | 'middle' | 'bottom', inline: 'left' | 'center' | 'right') => string;
    /** A group of a floating window in «Move…» and «Dock to». */
    readonly inWindow: (group: string) => string;
    /** Label of an alignment guide; `other`: the window's name, or `null` for the dock. */
    readonly aligned: (other: string | null) => string;
    /** Announcements. */
    readonly atEdge: () => string;
    readonly moved: (name: string, aligned: readonly (string | null)[]) => string;
    readonly placed: (name: string, place: string) => string;
    readonly sized: (name: string, width: string, height: string) => string;
  };
  /** Separate windows (`diseno-presentaciones.md`, 6). `name`: the window's name, from `groupLabel`. */
  readonly separate: {
    /** First part of the region's name, as `window.region`. */
    readonly region: () => string;
    /** Title of the window's document: its name and the page's. */
    readonly title: (name: string, page: string) => string;
    readonly back: () => string;
    /** «Move…» target, and the floating window's item. */
    readonly target: () => string;
    readonly openInNew: () => string;
    readonly moveToScreen: () => string;
    /** A screen: its label, or its number; `main`: the main window's. */
    readonly screen: (label: string | null, index: number, main: boolean) => string;
    readonly onTop: () => string;
    /** A group of a separate window in «Move…». */
    readonly inWindow: (group: string) => string;
    /** Why an item is off. */
    readonly notAvailable: () => string;
    readonly notAllowed: () => string;
    readonly oneScreen: () => string;
    readonly otherOnTop: () => string;
    readonly whileOnTop: () => string;
    /** The «Reopen» bar. */
    readonly reopen: (count: number, lang: string) => string;
    readonly reopenOffer: (count: number, lang: string) => string;
    readonly dismiss: () => string;
    /** Announcements. */
    readonly blocked: () => string;
    readonly notOnTop: (name: string) => string;
    readonly floatedInMain: (name: string) => string;
    readonly movedToMain: (name: string) => string;
    readonly movedToWindow: (name: string) => string;
  };
  readonly failure: {
    readonly title: (panel: string) => string;
    readonly detail: (error: string) => string;
    /** Nothing was given to paint panels of a type. */
    readonly missing: (type: string) => string;
    readonly retry: () => string;
    readonly close: () => string;
  };
  /** Panels in the edges (`diseno-presentaciones.md`, 7). `dir`: the side as it shows. */
  readonly edge: {
    /** Name of an edge's area, of its strip and of its «Move…» entries. */
    readonly region: (dir: Direction) => string;
    readonly section: () => string;
    readonly dockTo: (dir: Direction) => string;
    readonly hideIn: (dir: Direction) => string;
    /** Check item of a group already in an edge. */
    readonly hideInEdge: () => string;
    readonly keep: (name: string) => string;
    readonly hide: (name: string) => string;
    /** The separator toward the centre. */
    readonly separator: (dir: Direction) => string;
    readonly pixels: (n: number, lang: string) => string;
    readonly larger: () => string;
    readonly smaller: () => string;
    /** A command from a separate window went to the main window's edge (decision 10). */
    readonly inMainEdge: (name: string, dir: Direction) => string;
  };
  /** Mobile sheets (`diseno-presentaciones.md`, 7, decisions 4 and 5). */
  readonly sheet: {
    readonly heightName: (h: 'peek' | 'half' | 'full') => string;
    /** The handle's name: what it does and the height now. */
    readonly handle: (h: 'peek' | 'half' | 'full') => string;
    readonly close: (name: string) => string;
    /** Said when a sheet opens. */
    readonly opened: (name: string, h: 'peek' | 'half' | 'full') => string;
    readonly closed: (name: string) => string;
    readonly target: () => string;
    readonly inSheet: (group: string) => string;
  };
  /** The mobile view (`diseno-presentaciones.md`, 7, decisions 2 and 3). */
  readonly mobile: {
    readonly more: (count: number, lang: string) => string;
    readonly allPanels: () => string;
    readonly recent: () => string;
    readonly hidden: () => string;
    readonly inSheet: () => string;
    /** Name of the layout the dock makes for mobile widths (hueco 41). */
    readonly layoutName: () => string;
  };
  /** The board (`diseno-presentaciones.md`, 8). */
  readonly board: {
    /** The handle's name. */
    readonly handle: (name: string) => string;
    /** Where a widget is and its size, counted from 1. */
    readonly position: (col: number, row: number, cols: number, rows: number, lang: string) => string;
    /** Said after each step: the name and the position. */
    readonly placed: (name: string, position: string) => string;
    /** Others that went down to make room. */
    readonly movedDown: (names: readonly string[], lang: string) => string;
    /** Said when the handle is pressed. */
    readonly moving: (name: string) => string;
    /** Escape put it back. */
    readonly back: (name: string) => string;
    readonly atEdge: (name: string, dir: Direction) => string;
    readonly atLimit: (name: string) => string;
    readonly moveTo: (dir: Direction) => string;
    readonly wider: () => string;
    readonly narrower: () => string;
    readonly taller: () => string;
    readonly shorter: () => string;
    readonly remove: () => string;
    readonly openPanel: () => string;
    readonly target: () => string;
    readonly inBoard: (name: string) => string;
    /** A tab shortcut inside a widget. */
    readonly noTabs: () => string;
    /** The «Board» group of the shortcut help (hueco 21). */
    readonly helpTitle: () => string;
    readonly helpMove: () => string;
    readonly helpResize: () => string;
    readonly helpBack: () => string;
  };
  /** The grid, a mosaic of groups (`diseno-presentaciones.md`, 9). `n`: a column or row, counted from 1. */
  readonly mosaic: {
    /** Its name, from some of its panels and how many more. */
    readonly name: (names: readonly string[], more: number) => string;
    /** A separator, between track `n` and the next; `before` and `after`: their panels. */
    readonly separator: (track: 'column' | 'row', n: number, before: string, after: string, lang: string) => string;
    readonly separatorMenu: (track: 'column' | 'row', n: number, lang: string) => string;
    readonly value: (track: 'column' | 'row', n: number, percent: string, lang: string) => string;
    readonly grow: (track: 'column' | 'row', n: number, lang: string) => string;
    readonly shrink: (track: 'column' | 'row', n: number, lang: string) => string;
    readonly equalize: (track: 'column' | 'row') => string;
    /** Its entries in the group's menu. */
    readonly section: () => string;
    readonly columns: () => string;
    readonly automatic: () => string;
    /** A number of columns; `now`: how many fit, when fewer. */
    readonly count: (n: number, now: number, lang: string) => string;
    readonly moveTo: (dir: Direction) => string;
    readonly arrange: () => string;
    readonly split: () => string;
    /** Why a group cannot go that way. */
    readonly atEdge: (name: string, dir: Direction) => string;
    /** «Move…» into a grid; with several, each by its name. */
    readonly target: (name: string | null) => string;
  };
  /** Nested docks (`diseno-presentaciones.md`, 10). `host`: the name of the panel that holds the dock. */
  readonly nested: {
    /** The label over the dock, for the eye. */
    readonly label: (host: string) => string;
    /** Name of its region. */
    readonly region: (host: string) => string;
    /** Said when focus goes into it; `level`: how deep, from 1. */
    readonly inside: (host: string, level: number) => string;
    /** Said when focus goes back to the main dock. */
    readonly main: () => string;
    /** A target inside: its name, and the hosts around it that tell it apart, nearest first. */
    readonly target: (name: string, hosts: readonly string[]) => string;
    /** A target of the main dock with the same name as one inside. */
    readonly targetInMain: (name: string) => string;
    /** Beside all that a nested dock holds, or inside an empty one. */
    readonly nextToAll: (hosts: readonly string[]) => string;
    readonly whole: (hosts: readonly string[]) => string;
    /** Menu item. */
    readonly outer: () => string;
    /** Why a host cannot close: a document inside that cannot. */
    readonly cannotClose: (panel: string) => string;
  };
  /** The Layout button and menu, its dialogs and notices (`diseno-ajustes.md`, D to K, O and T). */
  readonly layouts: {
    readonly button: () => string;
    /** Added to the button's text while the layout is locked: «Layout · Locked». */
    readonly locked: () => string;
    readonly factory: () => string;
    readonly mine: () => string;
    /** Under the menu when the app has more than one width class. */
    readonly widthNote: () => string;
    readonly saveAs: () => string;
    readonly manage: () => string;
    readonly lock: () => string;
    readonly reset: () => string;
    readonly undo: () => string;
    readonly redo: () => string;
    readonly export: () => string;
    readonly import: () => string;
    readonly preferences: () => string;
    readonly shortcuts: () => string;
    /** Shown near the pointer when something is tried with the layout locked. */
    readonly lockedNote: () => string;
    readonly close: (title: string) => string;
    readonly cancel: () => string;
    readonly save: () => string;
    readonly done: () => string;
    readonly saveAsTitle: () => string;
    readonly name: () => string;
    readonly emptyName: () => string;
    readonly exists: (name: string) => string;
    readonly replace: () => string;
    readonly factoryName: (name: string) => string;
    readonly manageTitle: () => string;
    readonly inUse: () => string;
    readonly rename: () => string;
    readonly renameLabel: (name: string) => string;
    readonly newName: (name: string) => string;
    readonly remove: () => string;
    readonly removeLabel: (name: string) => string;
    readonly removeConfirm: (name: string) => string;
    readonly cannotUndo: () => string;
    readonly none: () => string;
    /** A layout imported with no name of its own and no factory layout here to take one from. */
    readonly imported: () => string;
    /** Notice at the top of the dock: what was saved could not be opened. */
    readonly loadFailed: () => string;
    readonly notSaving: () => string;
    readonly exportBackup: () => string;
    readonly dismiss: () => string;
    /** Why a file could not be imported: `invalid`, `newer`, `presentation`, or another reason the core gives. */
    readonly importFailed: (reason: string) => string;
  };
  /** The preferences window (`diseno-ajustes.md`, L). */
  readonly prefs: {
    readonly title: () => string;
    readonly panels: () => string;
    readonly peek: () => string;
    readonly delay: () => string;
    /** The delay field's name, with its unit; it starts with `delay`'s text. */
    readonly delayLabel: () => string;
    readonly seconds: () => string;
    readonly dim: () => string;
    readonly overflow: () => string;
    readonly overflowMenu: () => string;
    readonly overflowWrap: () => string;
    readonly overflowScroll: () => string;
    readonly pinned: () => string;
    readonly pinnedRow: () => string;
    readonly pinnedInline: () => string;
    readonly resizing: () => string;
    readonly resizeLive: () => string;
    readonly resizeRelease: () => string;
    /** What happens to a separate window the user closes. */
    readonly closedWindow: () => string;
    readonly closedFloat: () => string;
    readonly closedPlace: () => string;
    readonly reset: () => string;
  };
  /** The shortcut editor and the help list (`diseno-ajustes.md`, M, N and W). */
  readonly shortcuts: {
    readonly title: () => string;
    readonly helpTitle: () => string;
    readonly edit: () => string;
    readonly find: () => string;
    /** Commands the search shows, in a status region. */
    readonly count: (n: number) => string;
    readonly command: () => string;
    readonly shortcut: () => string;
    /** The column of the buttons, said by screen readers only. */
    readonly actions: () => string;
    readonly change: () => string;
    readonly changeLabel: (command: string) => string;
    readonly moreLabel: (command: string) => string;
    readonly remove: () => string;
    readonly resetOne: () => string;
    readonly secondKey: () => string;
    readonly alwaysOn: () => string;
    readonly notSet: () => string;
    readonly press: () => string;
    /** After the first chord of two: waiting for the second. */
    readonly pressSecond: (first: string) => string;
    readonly problem: (problem: 'invalid' | 'single-character' | 'reserved' | 'editor') => string;
    readonly usedBy: (command: string) => string;
    readonly useFor: (command: string) => string;
    readonly startsWith: (command: string) => string;
    readonly useAnyway: () => string;
    readonly resetAll: () => string;
    /** Name of a shortcut by its id (a command id, `group.tab.N` or a menu action); `''` for one the app names itself. */
    readonly name: (id: string) => string;
    /** Name of a group of shortcuts. */
    readonly group: (group: string) => string;
    /** Keys that are fixed, for the help list: their description by id. */
    readonly fixed: (id: string) => string;
    readonly arrows: () => string;
  };
  /** «Open panel» menu: remove every panel the app no longer has (`diseno-ajustes.md`, P). */
  readonly removeUnavailable: (count: number) => string;
  readonly unknownPanel: () => string;
  /** Number in the dock's language. */
  readonly percent: (value: number, lang: string) => string;
  /** Names of modifiers and named keys shown next to menu items (Ctrl, Page Down…); unlisted keys show their code. */
  readonly keyNames: Readonly<Record<string, string>>;
}

const EDGE_WORD: Record<Direction, string> = { left: 'Left', right: 'Right', above: 'Top', below: 'Bottom' };
const SHEET_HEIGHT: Record<'peek' | 'half' | 'full', string> = { peek: 'Peek', half: 'Half', full: 'Full' };

const sideWord: Record<Direction, string> ={ left: 'left', right: 'right', above: 'above', below: 'below' };
const MOVE_WORD: Record<Direction, string> = { left: 'left', right: 'right', above: 'up', below: 'down' };

/** «row 1, column 2», for what went to a place of a grid. */
const place = (p: NamedParams): string => (p.row !== undefined && p.column !== undefined ? `row ${num(p.row)}, column ${num(p.column)}` : '');
const TRACK: Record<'column' | 'row', string> = { column: 'Column', row: 'Row' };
const tracked = (p: NamedParams, what: string, plain: string): string => (p.track && p.index !== undefined ? `${TRACK[p.track]} ${num(p.index)} ${what}` : plain);

/** «, inside Editor» after what went to a nested dock (`diseno-presentaciones.md`, 10, hueco 33). */
const inDock = (p: NamedParams, text: string): string => (p.dock ? `${text}, ${p.dock}` : text);
const counted = (n: number, one: string, other: string): string => `${num(n)} ${plural(n) === 'one' ? one : other}`;

const ANNOUNCE: Partial<Record<MessageKey, (p: NamedParams) => string>> = {
  'panel.open': (p) => (place(p) ? `${p.panel} opened, ${place(p)}` : `${p.panel} opened`),
  'panel.show': (p) => `${p.panel} shown`,
  'panel.hide': (p) => `${p.panel} hidden`,
  'panel.close': (p) =>
    [
      `${p.panel} closed`,
      ...(p.documents ? [`${counted(p.documents, 'document', 'documents')} closed`] : []),
      ...(p.hidden ? [`${counted(p.hidden, 'panel', 'panels')} hidden`] : []),
    ].join(', '),
  'panel.rename': (p) => `Renamed to ${p.panel}`,
  'panel.pin': (p) => (p.value ? `${p.panel} pinned` : `${p.panel} unpinned`),
  'panel.move': (p) => inDock(p, place(p) ? `${p.panel}, ${place(p)}` : p.zone ? `${p.panel} moved to ${p.zone}` : p.group ? `${p.panel} moved to ${p.group}` : `${p.panel} moved`),
  'panel.removeUnknown': (p) => `${p.panel} removed`,
  'group.move': (p) => inDock(p, place(p) ? `${p.group}, ${place(p)}` : p.zone ? `Group moved to ${p.zone}` : `Group moved`),
  'group.maximize': (p) => (p.group ? `${p.group} maximized` : 'Restored'),
  'group.focusMode': (p) => (p.value ? 'Focus mode on' : 'Focus mode off'),
  'group.lock': (p) => (p.value ? 'Group locked' : 'Group unlocked'),
  'group.header': () => 'Header moved',
  'window.float': (p) => (p.group ? `${p.group} in a floating window` : 'In a floating window'),
  'window.dock': (p) => (p.group ? `Docked in ${p.group}` : p.panel ? `${p.panel} docked` : 'Docked'),
  'window.detach': (p) => `${p.window ?? p.panel ?? ''} in a separate window`,
  'window.attach': (p) => `${p.window ?? ''} back in the main window`,
  'window.reopen': (p) => `${p.window ?? ''} in a separate window`,
  'window.screen': (p) => (p.value ? `Moved to ${p.value}` : 'Moved to the main screen'),
  'window.onTop': (p) => (p.value ? 'Always on top' : 'No longer always on top'),
  'group.singleTab': (p) => (p.value ? 'Showing only the active tab' : 'Showing all tabs'),
  'tabGroup.create': () => 'Tab group created',
  'tabGroup.collapse': (p) => (p.value ? 'Tab group collapsed' : 'Tab group expanded'),
  'tabGroup.ungroup': () => 'Tabs ungrouped',
  'size.reset': () => 'Default size',
  'edge.dock': (p) => (p.edge ? `${p.group} in the ${EDGE_WORD[p.edge].toLowerCase()} edge` : ''),
  'edge.autoHide': (p) => (p.value ? `${p.group} hidden in the edge` : `${p.group} docked`),
  'edge.size': (p) => `Edge ${p.value} pixels`,
  // Said by the sheet view, which knows whether it opened, changed or closed (`views/sheet.ts`; decision 5).
  'sheet.height': () => '',
  // Said by the board view, with the position and what went down (`views/board.ts`; `diseno-presentaciones.md`, 8, 8).
  'grid.move': () => '',
  'grid.resize': () => '',
  'size.equalize': () => 'Sizes equalized',
  'size.collapse': (p) => tracked(p, 'collapsed', 'Collapsed'),
  'size.expand': (p) => tracked(p, 'expanded', 'Expanded'),
  'mosaic.columns': (p) => {
    const now = p.count ?? 1;
    if (p.value === 'auto') return `Automatic columns, ${num(now)} now`;
    if (typeof p.value === 'number' && p.value > now) return `${columnsText(p.value)}, ${num(now)} ${now === 1 ? 'fits' : 'fit'} now`;
    return `Grid with ${columnsText(now)}`;
  },
  'mosaic.swap': (p) => `${p.group}, ${place(p)}`,
  'mosaic.arrange': (p) => `${num(p.count ?? 0)} ${plural(p.count ?? 0) === 'one' ? 'group' : 'groups'} in a grid`,
  'mosaic.split': () => 'Grid changed to splits',
  // `dock` only comes when focus changed docks (`diseno-presentaciones.md`, 10, B).
  'focus.nextGroup': (p) => p.dock ?? '',
  'focus.prevGroup': (p) => p.dock ?? '',
  'focus.parentDock': (p) => p.dock ?? '',
  'layout.switch': (p) => `Layout ${p.layout}`,
  'layout.reset': () => 'Layout reset',
  'layout.lock': (p) => (p.value ? 'Layout locked' : 'Layout unlocked'),
  'layout.import': (p) => (p.value ? `Layout imported as ${p.value}` : 'Layout imported'),
  'layout.saveAs': (p) => `Layout saved as ${p.value}`,
  'layout.rename': (p) => `Layout renamed to ${p.value}`,
  'layout.remove': (p) => `Layout ${p.value} deleted`,
  // Preference changes are seen where they are made (`diseno-ajustes.md`, U).
  'prefs.set': () => '',
  'history.undone': (p) => `Undone: ${p.command}`,
  'history.redone': (p) => `Redone: ${p.command}`,
  'restore.placed': (p) => (p.group ? `${p.panel} restored in ${p.group}` : `${p.panel} restored`),
  'load.failed': () => 'The saved layout could not be loaded; the default layout is in use',
  'layout.byWidth': (p) => `Layout ${p.layout}`,
};

/** Every command, so a new one fails to compile until it has a name. */
const COMMAND_NAMES: Readonly<Record<CommandType, string>> = {
  'panel.open': 'open panel',
  'panel.show': 'show panel',
  'panel.hide': 'hide panel',
  'panel.close': 'close panel',
  'panel.activate': 'switch tab',
  'panel.rename': 'rename',
  'panel.pin': 'pin',
  'panel.move': 'move panel',
  'panel.removeUnknown': 'remove unknown panel',
  'group.move': 'move group',
  'group.maximize': 'maximize',
  'group.focusMode': 'focus mode',
  'group.lock': 'lock group',
  'group.header': 'tabs position',
  'group.singleTab': 'only the active tab',
  'group.tab': 'switch tab',
  'group.nextTab': 'next tab',
  'group.prevTab': 'previous tab',
  'tabGroup.create': 'new tab group',
  'tabGroup.update': 'change tab group',
  'tabGroup.collapse': 'collapse tab group',
  'tabGroup.ungroup': 'ungroup',
  'size.grow': 'resize',
  'size.shrink': 'resize',
  'size.set': 'resize',
  'size.reset': 'default size',
  'size.equalize': 'equal sizes',
  'size.collapse': 'collapse',
  'size.expand': 'expand',
  'window.float': 'float',
  'window.setRect': 'move window',
  'window.raise': 'bring window to front',
  'window.dock': 'dock window',
  'window.detach': 'open in new window',
  'window.attach': 'bring window back',
  'window.reopen': 'reopen windows',
  'window.screen': 'move to screen',
  'window.onTop': 'always on top',
  'edge.dock': 'dock to edge',
  'edge.autoHide': 'auto hide',
  'edge.size': 'edge size',
  'edge.peek': 'peek',
  'sheet.height': 'sheet height',
  'grid.move': 'move widget',
  'grid.resize': 'resize widget',
  'mosaic.columns': 'grid columns',
  'mosaic.swap': 'move in the grid',
  'mosaic.arrange': 'arrange as grid',
  'mosaic.split': 'change grid to splits',
  'focus.group': 'focus group',
  'focus.nextGroup': 'next group',
  'focus.prevGroup': 'previous group',
  'focus.parentDock': 'go to outer dock',
  'layout.switch': 'switch layout',
  'layout.saveAs': 'save layout',
  'layout.reset': 'reset layout',
  'layout.lock': 'lock layout',
  'layout.rename': 'rename layout',
  'layout.remove': 'delete layout',
  'layout.import': 'import layout',
  'prefs.set': 'preferences',
  'history.undo': 'undo',
  'history.redo': 'redo',
};

/** Colour tokens offered for tab groups; `--tsl-group-<token>` gives each its colour. */
export const TAB_GROUP_COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'grey'] as const;

const REJECTED: Partial<Record<RejectReason, string>> = {
  locked: 'The layout is locked',
  'locked-group': 'The group is locked',
  loading: 'The layout is still loading',
  'invalid-target': 'It cannot go there',
  'not-allowed': 'Not allowed for this panel',
  gesture: 'This needs a click or a key press',
  intercepted: 'The app did not allow it',
  presentation: 'Not available in this layout',
};

const ZONE_NAMES: Readonly<Record<string, string>> = {
  start: 'Start zone',
  end: 'End zone',
  top: 'Top zone',
  bottom: 'Bottom zone',
  documents: 'Documents',
};

/** Numbers and plural forms of the English catalog, with `Intl` as the PRD asks (`prd.md`, Anuncios e idiomas). */
const enNumber = new Intl.NumberFormat('en');
const enPlural = new Intl.PluralRules('en');
const num = (n: number): string => enNumber.format(n);
const plural = (n: number): Intl.LDMLPluralRule => enPlural.select(n);
/** «Inside Track 1, inside Editor». */
const insideAll = (hosts: readonly string[]): string => hosts.map((h, i) => `${i === 0 ? 'Inside' : 'inside'} ${h}`).join(', ');
const columnsText =(n: number): string => `${num(n)} ${plural(n) === 'one' ? 'column' : 'columns'}`;

/** Names of the shortcuts, as the editor and the help list show them. */
const SHORTCUT_NAMES: Readonly<Record<string, string>> = {
  'focus.nextGroup': 'Focus next group',
  'focus.prevGroup': 'Focus previous group',
  'focus.parentDock': 'Go to outer dock',
  'panel.move': 'Move panel…',
  'panel.pin': 'Pin tab',
  'panel.close': 'Close tab',
  'panel.rename': 'Rename tab',
  'window.float': 'Float',
  'window.dock': 'Dock window',
  'window.detach': 'Open in new window',
  'window.attach': 'Bring window back',
  'edge.dock': 'Dock to edge…',
  'edge.autoHide': 'Auto hide',
  'sheet.height': 'Sheet height',
  'mosaic.columns': 'Grid columns…',
  'mosaic.swap': 'Move in the grid…',
  'mosaic.arrange': 'Arrange as grid',
  'panels.all': 'All panels…',
  'group.maximize': 'Maximize group',
  'group.nextTab': 'Next tab',
  'group.prevTab': 'Previous tab',
  'history.undo': 'Undo layout change',
  'history.redo': 'Redo layout change',
  'layout.menu': 'Open Layout menu',
  'layout.saveAs': 'Save layout as…',
  'layout.lock': 'Lock layout',
  'prefs.open': 'Layout preferences…',
  'shortcuts.help': 'Shortcut help',
};

const SHORTCUT_GROUPS: Readonly<Record<string, string>> = {
  groups: 'Groups',
  tabs: 'Tabs and separators',
  windows: 'Windows and edges',
  layout: 'Layout',
  app: 'App',
};

/** Keys the help list shows that cannot be changed. */
const FIXED_KEYS: Readonly<Record<string, string>> = {
  menu: 'Open menu',
  tabs: 'Next or previous tab',
  resize: 'Resize with focus on a separator',
  collapse: 'Collapse or expand',
  extremes: 'Smallest or largest',
  close: 'Close a menu or window',
};

/** English catalog, the default. */
export const en: Messages = {
  announce: (key, p) => ANNOUNCE[key]?.(p) ?? '',
  rejected: (reason) => REJECTED[reason] ?? '',
  entryRefused: () => 'Cannot open that here',
  commandName: (type) => COMMAND_NAMES[type],
  newTabGroupName: (n) => `Group ${n}`,
  colorName: (token) => token.charAt(0).toUpperCase() + token.slice(1),
  loading: () => 'Loading layout',
  groupLabel: (names, more) => (more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ')),
  emptyGroupLabel: (documents) => (documents ? 'Empty documents area' : 'Empty group'),
  pinnedLabel: () => 'Pinned',
  zoneName: (zone) => ZONE_NAMES[zone] ?? zone,
  tabGroupToggle: (name, count) => `${name}, ${num(count)} ${plural(count) === 'one' ? 'tab' : 'tabs'}`,
  modified: () => 'modified',
  more: (count) => `${num(count)} more`,
  searchPanels: () => 'Search tabs',
  groupMenu: () => 'Group menu',
  tabMenu: (panel) => `${panel} menu`,
  separatorLabel: (start, end) => `Resize ${start} and ${end}`,
  separatorMenu: (start, end) => `Size options for ${start} and ${end}`,
  separatorValue: (start, percent) => `${start} ${percent}`,
  closeTab: (panel) => `Close ${panel}`,
  renameField: (panel) => `New name for ${panel}`,
  menu: {
    activate: () => 'Show',
    close: () => 'Close',
    hide: () => 'Hide',
    rename: () => 'Rename…',
    pin: () => 'Pin',
    unpin: () => 'Unpin',
    move: () => 'Move…',
    toGroup: () => 'To group',
    beside: () => 'Beside',
    zone: (name) => `To ${name}`,
    side: (d) => sideWord[d],
    maximize: () => 'Maximize group',
    restore: () => 'Restore group',
    focusMode: () => 'Focus mode',
    header: () => 'Tabs position',
    headerAt: (p, d) => (p === 'none' ? 'No tabs' : d === 'above' ? 'Top' : d === 'below' ? 'Bottom' : d === 'left' ? 'Left' : 'Right'),
    lockGroup: () => 'Lock group',
    unlockGroup: () => 'Unlock group',
    openPanel: () => 'Open panel',
    unavailable: (panel) => `${panel} (not available)`,
    removeUnknown: (panel) => `Remove ${panel}`,
    resetSize: () => 'Default size',
    equalize: () => 'Equal sizes',
    grow: (panel) => `Make ${panel} larger`,
    shrink: (panel) => `Make ${panel} smaller`,
    singleTab: () => 'Show only the active tab',
    inGroup: () => 'In this group',
    before: (panel) => `Before ${panel}`,
    beforeAt: (panel, position) => `Before ${panel}, tab ${num(position)}`,
    atEnd: () => 'At the end',
    openHere: () => 'Open here',
    collapse: () => 'Collapse',
    expand: () => 'Expand',
    undo: () => 'Undo layout change',
    redo: () => 'Redo layout change',
    ungroup: () => 'Ungroup',
    collapseTabGroup: () => 'Collapse group',
    expandTabGroup: () => 'Expand group',
    newTabGroup: () => 'Add to new tab group',
    renameTabGroup: () => 'Rename group…',
    color: () => 'Colour',
  },
  empty: {
    title: () => 'No panels here',
    open: () => 'Open panel…',
  },
  window: {
    region: () => 'Floating window',
    handle: (name) => `Move ${name} window`,
    handleKeys: () => 'Arrow keys move it, Shift with arrow keys resizes it, Enter chooses a position',
    dock: (name) => `Dock ${name}`,
    maximize: (name) => `Maximize ${name}`,
    restore: (name) => `Restore ${name}`,
    menu: (name) => `${name} window menu`,
    close: (name) => `Close ${name} window`,
    resize: (name) => `Resize ${name} window`,
    float: () => 'Float',
    floating: () => 'Floating window',
    position: () => 'Position',
    size: () => 'Size',
    smaller: () => 'Smaller',
    larger: () => 'Larger',
    defaultSize: () => 'Default size',
    dockItem: () => 'Dock',
    dockTo: () => 'Dock to',
    closeWindow: () => 'Close window',
    place: (block, inline) => {
      if (block === 'middle' && inline === 'center') return 'Centre';
      const b = block === 'top' ? 'Top' : block === 'bottom' ? 'Bottom' : '';
      const i = inline === 'left' ? 'left' : inline === 'right' ? 'right' : '';
      return b && i ? `${b} ${i}` : b || i.charAt(0).toUpperCase() + i.slice(1);
    },
    inWindow: (group) => `${group}, in a floating window`,
    aligned: (other) => (other === null ? 'Aligned with the dock' : `Aligned with ${other}`),
    atEdge: () => 'At the edge of the dock',
    moved: (name, aligned) => {
      const names = aligned.map((a) => (a === null ? 'the dock' : a));
      return names.length ? `${name} window moved, aligned with ${names.join(' and ')}` : `${name} window moved`;
    },
    placed: (name, place) => `${name} window: ${place}`,
    sized: (name, width, height) => `${name} window ${width} by ${height} pixels`,
  },
  separate: {
    region: () => 'Separate window',
    title: (name, page) => (page ? `${name} — ${page}` : name),
    back: () => 'Back to main window',
    target: () => 'Separate window',
    openInNew: () => 'Open in new window',
    moveToScreen: () => 'Move to screen',
    screen: (label, index, main) => `${label || `Screen ${index}`}${main ? ' (main)' : ''}`,
    onTop: () => 'Always on top',
    inWindow: (group) => `${group}, in a separate window`,
    notAvailable: () => 'Not available in this browser',
    notAllowed: () => 'Not allowed by the browser',
    oneScreen: () => 'Only one screen',
    otherOnTop: () => 'Another window is always on top',
    whileOnTop: () => 'Not possible while always on top',
    reopen: (count, lang) => (new Intl.PluralRules(lang).select(count) === 'one' ? 'Reopen 1 window' : `Reopen ${count} windows`),
    reopenOffer: (count, lang) =>
      new Intl.PluralRules(lang).select(count) === 'one' ? '1 separate window was closed; it can be reopened' : `${count} separate windows were closed; they can be reopened`,
    dismiss: () => 'Dismiss',
    blocked: () => 'The browser blocked the new window',
    notOnTop: (name) => `${name} opened as a normal window, not always on top`,
    floatedInMain: (name) => `${name} floating in the main window`,
    movedToMain: (name) => `${name} moved to the main window`,
    movedToWindow: (name) => `${name} moved to a separate window`,
  },
  failure: {
    title: (panel) => `${panel} could not be opened`,
    detail: (error) => error,
    missing: (type) => `No component for panels of type “${type}”`,
    retry: () => 'Try again',
    close: () => 'Close',
  },
  edge: {
    region: (dir) => `${EDGE_WORD[dir]} edge`,
    section: () => 'Edge',
    dockTo: (dir) => `Dock to the ${EDGE_WORD[dir].toLowerCase()} edge`,
    hideIn: (dir) => `Hide in the ${EDGE_WORD[dir].toLowerCase()} edge`,
    hideInEdge: () => 'Hide in the edge',
    keep: (name) => `Keep ${name} docked`,
    hide: (name) => `Hide ${name}`,
    separator: (dir) => `Size of the ${EDGE_WORD[dir].toLowerCase()} edge`,
    pixels: (n, lang) => `${new Intl.NumberFormat(lang).format(n)} pixels`,
    larger: () => 'Larger',
    smaller: () => 'Smaller',
    inMainEdge: (name, dir) => `${name} in the ${EDGE_WORD[dir].toLowerCase()} edge of the main window`,
  },
  sheet: {
    heightName: (h) => SHEET_HEIGHT[h],
    handle: (h) => `Sheet height: ${SHEET_HEIGHT[h].toLowerCase()}`,
    close: (name) => `Close ${name}`,
    opened: (name, h) => `${name} sheet, ${SHEET_HEIGHT[h].toLowerCase()} height`,
    closed: (name) => `${name} sheet closed`,
    target: () => 'New sheet',
    inSheet: (group) => `${group}, in a sheet`,
  },
  mobile: {
    more: (count, lang) => `More (${new Intl.NumberFormat(lang).format(count)})`,
    allPanels: () => 'All panels',
    recent: () => 'Recent',
    hidden: () => 'Hidden',
    inSheet: () => 'In a sheet',
    layoutName: () => 'Mobile',
  },
  board: {
    handle: (name) => `Move ${name}`,
    position: (col, row, cols, rows, lang) => {
      const n = new Intl.NumberFormat(lang);
      return `column ${n.format(col)}, row ${n.format(row)}, ${n.format(cols)} by ${n.format(rows)}`;
    },
    placed: (name, position) => `${name}, ${position}`,
    movedDown: (names, lang) => `${new Intl.ListFormat(lang, { type: 'conjunction' }).format(names)} moved down`,
    moving: (name) => `Moving ${name}: arrow keys move it, Shift and arrow keys change its size, Escape puts it back`,
    back: (name) => `${name} back where it was`,
    atEdge: (name, dir) => `${name} is at the ${EDGE_WORD[dir].toLowerCase()} edge`,
    atLimit: (name) => `${name} cannot change size that way`,
    moveTo: (dir) => `Move ${sideWord[dir] === 'above' ? 'up' : sideWord[dir] === 'below' ? 'down' : sideWord[dir]}`,
    wider: () => 'Wider',
    narrower: () => 'Narrower',
    taller: () => 'Taller',
    shorter: () => 'Shorter',
    remove: () => 'Remove from board',
    openPanel: () => 'Open panel on the board…',
    target: () => 'To the board',
    inBoard: (name) => `${name}, on the board`,
    noTabs: () => 'A widget has no tabs',
    helpTitle: () => 'Board',
    helpMove: () => 'Move a widget: press its handle, then arrow keys',
    helpResize: () => 'Change its size: Shift and arrow keys',
    helpBack: () => 'Put it back: Escape',
  },
  mosaic: {
    name: (names, more) => `Grid with ${more > 0 ? `${names.join(', ')} and ${num(more)} more` : new Intl.ListFormat('en', { type: 'conjunction' }).format(names)}`,
    separator: (track, n, before, after, lang) => {
      const f = new Intl.NumberFormat(lang);
      return `Resize ${track} ${f.format(n)}, ${before}, and ${track} ${f.format(n + 1)}, ${after}`;
    },
    separatorMenu: (track, n, lang) => {
      const f = new Intl.NumberFormat(lang);
      return `Size options for ${track} ${f.format(n)} and ${track} ${f.format(n + 1)}`;
    },
    value: (track, n, percent, lang) => `${TRACK[track]} ${new Intl.NumberFormat(lang).format(n)} ${percent}`,
    grow: (track, n, lang) => `Make ${track} ${new Intl.NumberFormat(lang).format(n)} larger`,
    shrink: (track, n, lang) => `Make ${track} ${new Intl.NumberFormat(lang).format(n)} smaller`,
    equalize: (track) => (track === 'column' ? 'Equal columns' : 'Equal rows'),
    section: () => 'Grid',
    columns: () => 'Columns',
    automatic: () => 'Automatic',
    count: (n, now, lang) => (now < n ? `${columnsText(n)}, ${new Intl.NumberFormat(lang).format(now)} ${now === 1 ? 'fits' : 'fit'} now` : columnsText(n)),
    moveTo: (dir) => `Move ${MOVE_WORD[dir]}`,
    arrange: () => 'Arrange as grid',
    split: () => 'Change grid to splits',
    atEdge: (name, dir) => `${name} has no group ${dir === 'left' || dir === 'right' ? `to its ${dir}` : dir}`,
    target: (name) => (name === null ? 'In the grid' : `In: ${name}`),
  },
  nested: {
    label: (host) => `Inside ${host}`,
    region: (host) => `${host} layout`,
    inside: (host, level) => (level > 1 ? `inside ${host}, level ${num(level)}` : `inside ${host}`),
    main: () => 'in the main dock',
    target: (name, hosts) => [name, ...hosts.map((h) => `inside ${h}`)].join(', '),
    targetInMain: (name) => `${name}, in the main dock`,
    nextToAll: (hosts) => `${insideAll(hosts)}, next to everything`,
    whole: (hosts) => insideAll(hosts),
    outer: () => 'Go to outer dock',
    cannotClose: (panel) => `${panel}, inside it, cannot be closed`,
  },
  layouts: {
    button: () => 'Layout',
    locked: () => 'Locked',
    factory: () => 'Factory',
    mine: () => 'My layouts',
    widthNote: () => 'Applies at this window width',
    saveAs: () => 'Save as…',
    manage: () => 'My layouts…',
    lock: () => 'Lock layout',
    reset: () => 'Reset layout',
    undo: () => 'Undo layout change',
    redo: () => 'Redo layout change',
    export: () => 'Export to file…',
    import: () => 'Import from file…',
    preferences: () => 'Preferences…',
    shortcuts: () => 'Keyboard shortcuts…',
    lockedNote: () => 'Layout is locked. Unlock it from the Layout menu.',
    close: (title) => `Close ${title}`,
    cancel: () => 'Cancel',
    save: () => 'Save',
    done: () => 'Done',
    saveAsTitle: () => 'Save layout as',
    name: () => 'Name',
    emptyName: () => 'Enter a name',
    exists: (name) => `A layout named ${name} already exists.`,
    replace: () => 'Replace it',
    factoryName: (name) => `A factory layout is named ${name}. Choose another name.`,
    manageTitle: () => 'My layouts',
    inUse: () => 'in use',
    rename: () => 'Rename',
    renameLabel: (name) => `Rename ${name}`,
    newName: (name) => `New name for ${name}`,
    remove: () => 'Delete',
    removeLabel: (name) => `Delete ${name}`,
    removeConfirm: (name) => `Delete ${name}?`,
    cannotUndo: () => "This can't be undone.",
    none: () => 'No layouts of your own yet. Use Save as… to make one.',
    imported: () => 'Imported layout',
    loadFailed: () => "Your saved layout couldn't be opened, so the factory layout is showing. The saved one has been kept.",
    notSaving: () => "Changes aren't being saved.",
    exportBackup: () => 'Export saved layout…',
    dismiss: () => 'Dismiss',
    importFailed: (reason) =>
      reason === 'newer' ? 'This layout was made with a newer version' : reason === 'presentation' ? "This layout uses a presentation this app doesn't have" : "This file isn't a layout",
  },
  prefs: {
    title: () => 'Layout preferences',
    panels: () => 'Panels',
    peek: () => 'Show edge panels on hover',
    delay: () => 'Delay',
    delayLabel: () => 'Delay in seconds',
    seconds: () => 's',
    dim: () => 'Dim unfocused groups',
    overflow: () => "When tabs don't fit",
    overflowMenu: () => '“More” menu',
    overflowWrap: () => 'Several rows',
    overflowScroll: () => 'Scroll',
    pinned: () => 'Pinned tabs',
    pinnedRow: () => 'In their own row',
    pinnedInline: () => 'In the same row',
    resizing: () => 'Resizing',
    resizeLive: () => 'Live, while dragging',
    resizeRelease: () => 'On release',
    closedWindow: () => 'When a separate window closes',
    closedFloat: () => 'Float in the page',
    closedPlace: () => 'Go back to its place',
    reset: () => 'Reset preferences',
  },
  shortcuts: {
    title: () => 'Keyboard shortcuts',
    helpTitle: () => 'Shortcut help',
    edit: () => 'Edit shortcuts…',
    find: () => 'Find command',
    count: (n) => `${num(n)} ${plural(n) === 'one' ? 'command' : 'commands'}`,
    command: () => 'Command',
    shortcut: () => 'Shortcut',
    actions: () => 'Actions',
    change: () => 'Change',
    changeLabel: (command) => `Change shortcut for ${command}`,
    moreLabel: (command) => `More options for ${command}`,
    remove: () => 'Remove',
    resetOne: () => 'Reset to default',
    secondKey: () => 'Add second key',
    alwaysOn: () => 'Always on',
    notSet: () => 'Not set',
    press: () => 'Press keys…',
    pressSecond: (first) => `${first}, then…`,
    problem: (p) =>
      p === 'reserved'
        ? 'Reserved by the browser. Try another.'
        : p === 'single-character'
          ? 'A single key types text. Add Ctrl, Alt or Shift.'
          : p === 'editor'
            ? 'Used for editing text. Try another.'
            : 'This key cannot be a shortcut. Try another.',
    usedBy: (command) => `Already used by ${command}.`,
    useFor: (command) => `Use for ${command}`,
    startsWith: (command) => `Starts with the shortcut of ${command}.`,
    useAnyway: () => 'Use anyway',
    resetAll: () => 'Reset all',
    name: (id) => {
      const tab = /^group\.tab\.(\d)$/.exec(id);
      return tab ? `Go to tab ${tab[1]}` : (SHORTCUT_NAMES[id] ?? '');
    },
    group: (g) => SHORTCUT_GROUPS[g] ?? g,
    fixed: (id) => FIXED_KEYS[id] ?? '',
    arrows: () => 'Arrow keys',
  },
  removeUnavailable: (count) => `Remove ${num(count)} unavailable ${plural(count) === 'one' ? 'panel' : 'panels'}`,
  unknownPanel: () => 'Unknown panel',
  percent: (value, lang) => new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(value),
  keyNames: {
    Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Meta: 'Meta',
    PageUp: 'Page Up', PageDown: 'Page Down', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Delete: 'Del', Escape: 'Esc', Enter: 'Enter', Space: 'Space', ContextMenu: 'Menu', Home: 'Home', End: 'End',
  },
};

/** Merge the app's replacements over a catalog. */
export function withMessages(base: Messages, over: DeepPartial<Messages> | undefined): Messages {
  if (!over) return base;
  return {
    ...base,
    ...over,
    menu: { ...base.menu, ...over.menu },
    empty: { ...base.empty, ...over.empty },
    window: { ...base.window, ...over.window },
    separate: { ...base.separate, ...over.separate },
    failure: { ...base.failure, ...over.failure },
    edge: { ...base.edge, ...over.edge },
    sheet: { ...base.sheet, ...over.sheet },
    mobile: { ...base.mobile, ...over.mobile },
    board: { ...base.board, ...over.board },
    mosaic: { ...base.mosaic, ...over.mosaic },
    nested: { ...base.nested, ...over.nested },
    layouts: { ...base.layouts, ...over.layouts },
    prefs: { ...base.prefs, ...over.prefs },
    shortcuts: { ...base.shortcuts, ...over.shortcuts },
    keyNames: { ...base.keyNames, ...over.keyNames },
  } as Messages;
}

/** Any part of `T`, at any depth. */
export type DeepPartial<T> = { readonly [K in keyof T]?: T[K] extends (...a: never[]) => unknown ? T[K] : DeepPartial<T[K]> };

/** Physical direction of a logical side for a text direction. */
export function directionOf(axis: Axis, side: Side, rtl: boolean): Direction {
  if (axis === 'block') return side === 'start' ? 'above' : 'below';
  return (side === 'start') !== rtl ? 'left' : 'right';
}

/** Physical direction of an edge side. */
export function edgeDirection(e: EdgeSide, rtl: boolean): Direction {
  const [axis, side] = e.split('-') as [Axis, Side];
  return directionOf(axis, side, rtl);
}
