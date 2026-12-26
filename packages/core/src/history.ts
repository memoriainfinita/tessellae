// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanup } from './cleanup.ts';
import { reconcile, withLayout } from './commands/ops.ts';
import type { CommandType } from './commands/types.ts';
import type { Env } from './env.ts';
import { Draft, panelNode } from './model/nodes.ts';
import type { DockState, Id, Layout, LayoutNode, RootNode } from './model/types.ts';
import { floatingFromWindow, nextFloatZ, spotOf } from './model/windows.ts';
import { activeLayout } from './queries/targets.ts';
import { settleActive } from './queries/view.ts';

/** What a history step keeps: the shape of a layout, without names, lock, active tabs or peek. */
export interface Snapshot {
  readonly nodes: Layout['nodes'];
  readonly roots: Layout['roots'];
  readonly maximized?: Id;
  readonly focusMode?: boolean;
  /** Closed windows to reopen: undoing «Reopen» offers it again. */
  readonly closed?: NonNullable<Layout['closed']>;
  /** A factory copy the user had changed: undoing «Reset» brings the mark back, or an app update would replace the layout. */
  readonly touched?: boolean;
}

interface Entry {
  readonly snap: Snapshot;
  readonly command: CommandType;
  /** The instance this step placed, which was nowhere before: undoing it takes it out again. */
  readonly placed?: Id;
}

interface Stacks {
  readonly past: readonly Entry[];
  readonly future: readonly Entry[];
}

/** Layout history: one pair of stacks per layout, plus the open step being merged. */
export interface History {
  readonly stacks: Readonly<Record<Id, Stacks>>;
  readonly open: { readonly merge: string; readonly layout: Id } | null;
  readonly limit: number;
}

/** A history with nothing in it, that keeps up to `limit` steps of each layout. */
export function emptyHistory(limit: number): History {
  return { stacks: {}, open: null, limit };
}

/** What the history keeps of a layout. */
export function snapshotOf(l: Layout): Snapshot {
  return {
    nodes: l.nodes,
    roots: l.roots,
    ...(l.maximized !== undefined ? { maximized: l.maximized } : {}),
    ...(l.focusMode ? { focusMode: true } : {}),
    ...(l.closed?.length ? { closed: l.closed } : {}),
    ...(l.touched ? { touched: true } : {}),
  };
}

function stacksOf(h: History, layout: Id): Stacks {
  return h.stacks[layout] ?? { past: [], future: [] };
}

/**
 * Record a step before applying a history command. With a merge key equal to
 * the open one, the step joins it (one step per gesture). `placed`: the
 * instance the command placed, if it was not in the layout.
 */
export function record(h: History, before: Layout, command: CommandType, merge?: string, placed?: Id): History {
  if (merge !== undefined && h.open?.merge === merge && h.open.layout === before.id) return h;
  const st = stacksOf(h, before.id);
  const past = [...st.past, { snap: snapshotOf(before), command, ...(placed !== undefined ? { placed } : {}) }];
  const trimmed = past.length > h.limit ? past.slice(past.length - h.limit) : past;
  return {
    ...h,
    stacks: { ...h.stacks, [before.id]: { past: trimmed, future: [] } },
    open: merge !== undefined ? { merge, layout: before.id } : null,
  };
}

/**
 * Close the open step: the next command starts a new one. Given the current
 * layout, a step that ended where it began (a resize dragged and put back,
 * or cancelled with Escape) is dropped (`diseno-arrastre.md`, 1).
 */
export function seal(h: History, current?: Layout): History {
  if (!h.open) return h;
  const closed: History = { ...h, open: null };
  if (!current || current.id !== h.open.layout) return closed;
  const st = stacksOf(h, current.id);
  const top = st.past[st.past.length - 1];
  // The mark of a changed copy aside: the first step sets it, also one that ends where it began.
  const shape = (s: Snapshot): string => JSON.stringify({ ...s, touched: undefined });
  if (!top || shape(top.snap) !== shape(snapshotOf(current))) return closed;
  return { ...closed, stacks: { ...h.stacks, [current.id]: { ...st, past: st.past.slice(0, -1) } } };
}

/** Forget the history of every layout (after an import). */
export function clear(h: History): History {
  return emptyHistory(h.limit);
}

/** Whether a layout has a step to undo. */
export function canUndo(h: History, layout: Id): boolean {
  return stacksOf(h, layout).past.length > 0;
}

/** Whether a layout has a step to redo. */
export function canRedo(h: History, layout: Id): boolean {
  return stacksOf(h, layout).future.length > 0;
}

/**
 * Restore a snapshot onto the current state: leaves whose instance is gone are
 * dropped; separate windows become floating (one may stay a window within a
 * gesture); current active tabs are kept where they still apply; documents now
 * open and absent from the snapshot are placed; the rest stay unplaced.
 * Nested docks: a host opened since stays with its dock as it is; a document
 * opened since inside a host goes back to that dock; a panel saved inside a
 * host that has closed stays where it is (`diseno-presentaciones.md`, 10, hueco 49).
 * `placed`: what the step undone had placed, which goes.
 */
export function rebase(state: DockState, env: Env, snap: Snapshot, gesture: boolean, placed?: Id): DockState {
  const cur = activeLayout(state);
  const { maximized: _m, focusMode: _f, closed: _c, touched: _t, ...keep } = cur;
  const base: Layout = { ...keep, ...snap, active: cur.active };
  const d = new Draft(base);
  for (const n of d.all()) {
    if (n.kind === 'panel' && !(n.instance in state.doc.instances)) {
      d.detach(n.id);
      d.remove(n.id);
    }
  }
  const opening = newWindow(cur, snap, gesture);
  let z = nextFloatZ(base);
  for (const r of [...d.roots]) {
    const n = d.get(r);
    if (n?.kind !== 'root' || n.place.type !== 'window') continue;
    const now = cur.nodes[r];
    if (now?.kind === 'root' && now.place.type === 'window') {
      // Open now, and staying open: where it is on the screen is not history (`diseno-presentaciones.md`, 6, B).
      const { rect: _r, screen: _s, onTop: _o, ...base } = n.place;
      d.set({ ...n, place: { ...base, ...spotOf(now.place) } });
      continue;
    }
    if (r === opening) continue;
    const next: RootNode = { ...n, place: floatingFromWindow(n.place, z++, true) };
    d.set(next as LayoutNode);
  }
  const restored = cleanup(d.finish(), env);
  const lost = new Set<Id>();
  for (const n of Object.values(snap.nodes)) {
    if (n.kind === 'panel' && n.instance in state.doc.instances && !panelNode(restored, n.instance)) lost.add(n.instance);
  }
  const s = reconcile(withLayout(state, restored), env, cur, { lost, ...(placed !== undefined ? { placed } : {}) });
  // What was placed again took the front of its group: the active tabs of now win.
  const done = activeLayout(s);
  const tabs = new Draft(done);
  for (const [g, inst] of Object.entries(cur.active)) {
    const p = panelNode(done, inst);
    if (p && p.parent === g && !p.hidden) tabs.setActive(g, inst);
  }
  const front = tabs.finish();
  return settleActive(front === done ? s : withLayout(s, front), env, state);
}

/**
 * The separate window a snapshot would open, or undefined: the first window of
 * the snapshot that is not open now, and only within a gesture (one gesture
 * opens one window). Windows open now stay open.
 */
function newWindow(cur: Layout, snap: Snapshot, gesture: boolean): Id | undefined {
  if (!gesture) return undefined;
  for (const r of snap.roots) {
    const n = snap.nodes[r];
    if (n?.kind !== 'root' || n.place.type !== 'window') continue;
    const now = cur.nodes[r];
    if (now?.kind === 'root' && now.place.type === 'window') continue;
    return r;
  }
  return undefined;
}

/**
 * The root an undo (or redo) within a gesture would turn into a separate
 * window, or null: the DOM layer opens that window before dispatching
 * (`diseno-presentaciones.md`, 6, D).
 */
export function pendingWindow(h: History, state: DockState, dir: 'undo' | 'redo'): Id | null {
  const cur = activeLayout(state);
  const st = stacksOf(h, cur.id);
  const entry = dir === 'undo' ? st.past[st.past.length - 1] : st.future[st.future.length - 1];
  if (!entry) return null;
  return newWindow(cur, entry.snap, true) ?? null;
}

/** Undo one step of the active layout. */
export function undo(
  h: History,
  state: DockState,
  env: Env,
  gesture: boolean,
): { history: History; state: DockState; command: CommandType } | null {
  const cur = activeLayout(state);
  const st = stacksOf(h, cur.id);
  const entry = st.past[st.past.length - 1];
  if (!entry) return null;
  const stacks: Stacks = {
    past: st.past.slice(0, -1),
    future: [...st.future, { ...entry, snap: snapshotOf(cur) }],
  };
  return {
    history: { ...h, open: null, stacks: { ...h.stacks, [cur.id]: stacks } },
    state: rebase(state, env, entry.snap, gesture, entry.placed),
    command: entry.command,
  };
}

/** Redo one step of the active layout. */
export function redo(
  h: History,
  state: DockState,
  env: Env,
  gesture: boolean,
): { history: History; state: DockState; command: CommandType } | null {
  const cur = activeLayout(state);
  const st = stacksOf(h, cur.id);
  const entry = st.future[st.future.length - 1];
  if (!entry) return null;
  const stacks: Stacks = {
    past: [...st.past, { ...entry, snap: snapshotOf(cur) }],
    future: st.future.slice(0, -1),
  };
  return {
    history: { ...h, open: null, stacks: { ...h.stacks, [cur.id]: stacks } },
    state: rebase(state, env, entry.snap, gesture),
    command: entry.command,
  };
}
