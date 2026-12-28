// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { groupOf, mainRoot, panelNode } from '../model/nodes.ts';
import type { DockState, Id, Layout } from '../model/types.ts';
import { dockRoot, nestedRoot } from '../queries/levels.ts';
import { activeLayout, targetNode } from '../queries/targets.ts';
import { settleActive } from '../queries/view.ts';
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
  'focus.parentDock': (s, e) => layout.parentDock(s, e),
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

/** True if the presentation of the dock a node is in allows a command type; the main dock without a node. */
export function presentationAllows(state: DockState, env: Env, type: CommandType, node?: Id): boolean {
  const layout = activeLayout(state);
  const root = node !== undefined && layout.nodes[node] ? dockRoot(layout, node) : mainRoot(layout);
  const p = root ? env.presentations.get(root.presentation) : undefined;
  return p?.commands ? p.commands(type) : true;
}

/** The nodes a command touches: each one answers to its own dock (`diseno-presentaciones.md`, 10, 4). */
function touched(layout: Layout, c: Command): Id[] {
  const out: (Id | undefined)[] = [];
  const movable = (w: { readonly instance?: Id; readonly group?: Id; readonly root?: Id }): void => {
    out.push(w.group, w.root, w.instance !== undefined ? panelNode(layout, w.instance)?.id : undefined);
  };
  const f = c as { readonly [k: string]: unknown };
  for (const k of ['group', 'node', 'split', 'mosaic', 'root', 'sheet'] as const) if (typeof f[k] === 'string') out.push(f[k]);
  if ('instance' in c) movable({ ...(c.instance !== undefined ? { instance: c.instance } : {}) });
  if ('what' in c) movable(c.what);
  if ('to' in c) out.push(targetNode(layout, c.to));
  if (c.type === 'panel.open') {
    if (c.at) out.push(targetNode(layout, c.at));
    else if (c.within !== undefined) out.push(nestedRoot(layout, c.within)?.id);
  }
  return out.filter((x): x is Id => x !== undefined && !!layout.nodes[x]);
}

function allowedHere(state: DockState, env: Env, c: Command): boolean {
  const at = touched(activeLayout(state), c);
  return at.length ? at.every((n) => presentationAllows(state, env, c.type, n)) : presentationAllows(state, env, c.type);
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

/** Numbers a command may carry without limit: how much to grow, or a place past the last one. */
const UNBOUNDED: ReadonlySet<string> = new Set(['by', 'index']);

/** True if a command carries a number that is not one, or an endless one where it would be kept. A panel's own state is its app's. */
function badNumber(v: unknown, key = ''): boolean {
  if (typeof v === 'number') return Number.isNaN(v) || (!Number.isFinite(v) && !UNBOUNDED.has(key));
  if (typeof v !== 'object' || v === null) return false;
  return Object.entries(v).some(([k, x]) => k !== 'state' && badNumber(x, Array.isArray(v) ? key : k));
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
  if (badNumber(c)) return reject('invalid', 'not a number');
  const before = activeLayout(state);
  const screen = screenOnly(before, c);
  if (before.locked && meta.layout && !meta.whenLocked && !screen) return reject('locked');
  if (meta.gesture && !options.gesture) return reject('gesture');
  if (!allowedHere(state, env, c)) return reject('presentation');
  if (widgetRefuses(before, c)) return reject('presentation', 'widget');
  const reducer = REDUCERS[c.type] as Reducer<typeof c.type>;
  const raw = reducer(state, env, c as never);
  // The active group never stays inside a host that is out of sight (`diseno-presentaciones.md`, 10, hueco 50).
  const out: Outcome = raw.ok ? { ...raw, state: settleActive(raw.state, env, state) } : raw;
  if (!out.ok ||!meta.layout || UNTOUCHING.has(c.type) || screen) return out;
  const after = out.state.doc.layouts[before.id];
  if (after && after !== before && after.origin && !after.touched && after.nodes !== before.nodes) {
    const touched = { ...after, touched: true };
    return { ...out, state: { ...out.state, doc: { ...out.state.doc, layouts: { ...out.state.doc.layouts, [before.id]: touched } } } };
  }
  return out;
}
