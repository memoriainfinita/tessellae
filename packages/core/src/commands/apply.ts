// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { groupOf, mainRoot } from '../model/nodes.ts';
import type { DockState, Layout } from '../model/types.ts';
import { activeLayout } from '../queries/targets.ts';
import * as group from './group.ts';
import * as layout from './layout.ts';
import * as mosaic from './mosaic.ts';
import * as panel from './panel.ts';
import * as size from './size.ts';
import * as win from './window.ts';
import { COMMANDS, reject, type Command, type CommandOf, type CommandType, type Outcome } from './types.ts';

type Reducer<T extends CommandType> = (state: DockState, env: Env, c: CommandOf<T>) => Outcome;

/** Commands the dock itself handles (history and import), outside the pure reducers. */
export type DockHandled = 'history.undo' | 'history.redo' | 'layout.import';

const REDUCERS: { readonly [T in Exclude<CommandType, DockHandled>]: Reducer<T> } = {
  'panel.open': panel.open,
  'panel.show': (s, e, c) => panel.show(s, e, c),
  'panel.hide': panel.hide,
  'panel.close': panel.close,
  'panel.activate': panel.activate,
  'panel.rename': panel.rename,
  'panel.pin': panel.pin,
  'panel.move': panel.move,
  'panel.removeUnknown': panel.removeUnknown,
  'group.move': group.moveGroup,
  'group.maximize': group.maximize,
  'group.focusMode': group.focusMode,
  'group.lock': group.lock,
  'group.header': group.header,
  'group.singleTab': group.singleTab,
  'group.tab': group.tab,
  'group.nextTab': group.nextTab,
  'group.prevTab': group.prevTab,
  'tabGroup.create': group.createTabGroup,
  'tabGroup.update': group.updateTabGroup,
  'tabGroup.collapse': group.collapseTabGroup,
  'tabGroup.ungroup': group.ungroup,
  'size.grow': size.growNode,
  'size.shrink': size.shrinkNode,
  'size.set': size.set,
  'size.reset': size.reset,
  'size.equalize': size.equalize,
  'size.collapse': size.collapse,
  'size.expand': size.expand,
  'window.float': win.float,
  'window.setRect': win.setRect,
  'window.raise': win.raise,
  'window.dock': win.dockBack,
  'window.detach': win.detach,
  'window.attach': win.attachBack,
  'window.reopen': win.reopen,
  'window.screen': win.screen,
  'window.onTop': win.onTop,
  'edge.dock': win.dockEdge,
  'edge.autoHide': win.autoHide,
  'edge.size': win.edgeSize,
  'edge.peek': win.peek,
  'sheet.height': win.sheetHeight,
  'grid.move': win.gridMove,
  'grid.resize': win.gridResize,
  'mosaic.columns': mosaic.columns,
  'mosaic.swap': mosaic.swap,
  'mosaic.arrange': mosaic.arrange,
  'mosaic.split': mosaic.split,
  'focus.group': layout.focusGroup,
  'focus.nextGroup': (s, e) => layout.nextGroup(s, e),
  'focus.prevGroup': (s, e) => layout.prevGroup(s, e),
  'layout.switch': layout.switchLayout,
  'layout.saveAs': layout.saveAs,
  'layout.reset': (s, e) => layout.reset(s, e),
  'layout.lock': layout.lockLayout,
  'layout.rename': layout.renameLayout,
  'layout.remove': layout.removeLayout,
  'prefs.set': layout.setPrefs,
};

/** Layout commands that do not count as the user reshaping a factory copy. */
const UNTOUCHING: ReadonlySet<CommandType> = new Set(['layout.reset', 'panel.open', 'panel.close', 'panel.removeUnknown']);

/** Options of one application. */
export interface ApplyOptions {
  /** The command comes from a user gesture (needed to open windows). */
  readonly gesture?: boolean;
}

/**
 * Commands a board widget refuses: its header is fixed and it has no tabs
 * (`diseno-presentaciones.md`, 8, 1 and hueco 20). Only for a group in a grid,
 * so a floating window off a board keeps them.
 */
const WIDGET_REFUSED: ReadonlySet<CommandType> = new Set([
  'group.header',
  'group.singleTab',
  'group.lock',
  'group.tab',
  'group.nextTab',
  'group.prevTab',
  'panel.pin',
  'tabGroup.create',
  'tabGroup.update',
  'tabGroup.collapse',
  'tabGroup.ungroup',
]);

function widgetRefuses(layout: Layout, c: Command): boolean {
  if (!WIDGET_REFUSED.has(c.type)) return false;
  const g = 'group' in c && typeof c.group === 'string' ? layout.nodes[c.group] : 'instance' in c && typeof c.instance === 'string' ? groupOf(layout, c.instance) : undefined;
  const parent = g?.kind === 'tabs' && g.parent ? layout.nodes[g.parent] : undefined;
  return parent?.kind === 'grid';
}

/** True if the presentation of the main root allows a command type. */
export function presentationAllows(state: DockState, env: Env, type: CommandType): boolean {
  const main = mainRoot(activeLayout(state));
  const p = main ? env.presentations.get(main.presentation) : undefined;
  return p?.commands ? p.commands(type) : true;
}

/**
 * True for `window.setRect` on a separate window: the system moves it, so it
 * is kept but stays outside the history and the lock, and does not count as
 * reshaping a factory copy (`diseno-presentaciones.md`, 6, B).
 */
export function screenOnly(layout: Layout, c: Command): boolean {
  if (c.type !== 'window.setRect') return false;
  const r = layout.nodes[c.root];
  return r?.kind === 'root' && r.place.type === 'window';
}

/**
 * Apply one command purely: checks the lock, the gesture and the presentation,
 * runs its reducer (which ends with the cleanup) and marks a touched factory
 * copy. History and import are handled by the dock.
 */
export function applyCommand(state: DockState, env: Env, c: Command, options: ApplyOptions = {}): Outcome {
  const meta = COMMANDS[c.type];
  if (c.type === 'history.undo' || c.type === 'history.redo' || c.type === 'layout.import') {
    return reject('invalid', `${c.type} is handled by the dock`);
  }
  const before = activeLayout(state);
  const screen = screenOnly(before, c);
  if (before.locked && meta.layout && !meta.whenLocked && !screen) return reject('locked');
  if (meta.gesture && !options.gesture) return reject('gesture');
  if (!presentationAllows(state, env, c.type)) return reject('presentation');
  if (widgetRefuses(before, c)) return reject('presentation', 'widget');
  const reducer = REDUCERS[c.type] as Reducer<typeof c.type>;
  const out = reducer(state, env, c as never);
  if (!out.ok || !meta.layout || UNTOUCHING.has(c.type) || screen) return out;
  const after = out.state.doc.layouts[before.id];
  if (after && after !== before && after.origin && !after.touched && after.nodes !== before.nodes) {
    const touched = { ...after, touched: true };
    return { ...out, state: { ...out.state, doc: { ...out.state.doc, layouts: { ...out.state.doc.layouts, [before.id]: touched } } } };
  }
  return out;
}
