// SPDX-License-Identifier: GPL-3.0-or-later
import type { CommandOf, CommandType } from './types.ts';

type Args<T extends CommandType> = Omit<CommandOf<T>, 'type'>;
type Maker<T extends CommandType> = {} extends Args<T> ? (args?: Args<T>) => CommandOf<T> : (args: Args<T>) => CommandOf<T>;

function make<T extends CommandType>(type: T): Maker<T> {
  return ((args?: Args<T>) => ({ ...args, type }) as CommandOf<T>) as Maker<T>;
}

/** Builders of every command, grouped by namespace: `cmd.panel.move({ instance, to })`. */
export const cmd = {
  panel: {
    open: make('panel.open'),
    show: make('panel.show'),
    hide: make('panel.hide'),
    close: make('panel.close'),
    activate: make('panel.activate'),
    rename: make('panel.rename'),
    pin: make('panel.pin'),
    move: make('panel.move'),
    removeUnknown: make('panel.removeUnknown'),
  },
  group: {
    move: make('group.move'),
    maximize: make('group.maximize'),
    focusMode: make('group.focusMode'),
    lock: make('group.lock'),
    header: make('group.header'),
    singleTab: make('group.singleTab'),
    tab: make('group.tab'),
    nextTab: make('group.nextTab'),
    prevTab: make('group.prevTab'),
  },
  tabGroup: {
    create: make('tabGroup.create'),
    update: make('tabGroup.update'),
    collapse: make('tabGroup.collapse'),
    ungroup: make('tabGroup.ungroup'),
  },
  size: {
    grow: make('size.grow'),
    shrink: make('size.shrink'),
    set: make('size.set'),
    reset: make('size.reset'),
    equalize: make('size.equalize'),
    collapse: make('size.collapse'),
    expand: make('size.expand'),
  },
  window: {
    float: make('window.float'),
    setRect: make('window.setRect'),
    raise: make('window.raise'),
    dock: make('window.dock'),
    detach: make('window.detach'),
    attach: make('window.attach'),
    reopen: make('window.reopen'),
    screen: make('window.screen'),
    onTop: make('window.onTop'),
  },
  edge: {
    dock: make('edge.dock'),
    autoHide: make('edge.autoHide'),
    size: make('edge.size'),
    peek: make('edge.peek'),
  },
  sheet: { height: make('sheet.height') },
  grid: { move: make('grid.move'), resize: make('grid.resize') },
  mosaic: {
    columns: make('mosaic.columns'),
    swap: make('mosaic.swap'),
    arrange: make('mosaic.arrange'),
    split: make('mosaic.split'),
  },
  focus: {
    group: make('focus.group'),
    nextGroup: make('focus.nextGroup'),
    prevGroup: make('focus.prevGroup'),
    parentDock: make('focus.parentDock'),
  },
  layout: {
    switch: make('layout.switch'),
    saveAs: make('layout.saveAs'),
    reset: make('layout.reset'),
    lock: make('layout.lock'),
    rename: make('layout.rename'),
    remove: make('layout.remove'),
    import: make('layout.import'),
  },
  prefs: { set: make('prefs.set') },
  history: { undo: make('history.undo'), redo: make('history.redo') },
} as const;
