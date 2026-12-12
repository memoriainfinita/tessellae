// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanup } from './cleanup.ts';
import { reconcile, withLayout } from './commands/ops.ts';
import type { CommandType } from './commands/types.ts';
import type { Env } from './env.ts';
import { Draft } from './model/nodes.ts';
import type { DockState, Id, Layout, LayoutNode, RootNode } from './model/types.ts';
import { activeLayout } from './queries/targets.ts';

/** What a history step keeps: the shape of a layout, without names, lock, active tabs or peek. */
export interface Snapshot {
  readonly nodes: Layout['nodes'];
  readonly roots: Layout['roots'];
  readonly maximized?: Id;
  readonly focusMode?: boolean;
}

interface Entry {
  readonly snap: Snapshot;
  readonly command: CommandType;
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

export function emptyHistory(limit: number): History {
  return { stacks: {}, open: null, limit };
}

export function snapshotOf(l: Layout): Snapshot {
  return {
    nodes: l.nodes,
    roots: l.roots,
    ...(l.maximized !== undefined ? { maximized: l.maximized } : {}),
    ...(l.focusMode ? { focusMode: true } : {}),
  };
}

function stacksOf(h: History, layout: Id): Stacks {
  return h.stacks[layout] ?? { past: [], future: [] };
}

/**
 * Record a step before applying a history command. With a merge key equal to
 * the open one, the step joins it (one step per gesture).
 */
export function record(h: History, before: Layout, command: CommandType, merge?: string): History {
  if (merge !== undefined && h.open?.merge === merge && h.open.layout === before.id) return h;
  const st = stacksOf(h, before.id);
  const past = [...st.past, { snap: snapshotOf(before), command }];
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
  if (!top || JSON.stringify(top.snap) !== JSON.stringify(snapshotOf(current))) return closed;
  return { ...closed, stacks: { ...h.stacks, [current.id]: { ...st, past: st.past.slice(0, -1) } } };
}

/** Forget the history of every layout (after an import). */
export function clear(h: History): History {
  return emptyHistory(h.limit);
}

export function canUndo(h: History, layout: Id): boolean {
  return stacksOf(h, layout).past.length > 0;
}

export function canRedo(h: History, layout: Id): boolean {
  return stacksOf(h, layout).future.length > 0;
}

/**
 * Restore a snapshot onto the current state: leaves whose instance is gone are
 * dropped; separate windows become floating (one may stay a window within a
 * gesture); current active tabs are kept where they still apply; documents now
 * open and absent from the snapshot are placed; the rest stay unplaced.
 */
export function rebase(state: DockState, env: Env, snap: Snapshot, gesture: boolean): DockState {
  const cur = activeLayout(state);
  const { maximized: _m, focusMode: _f, ...keep } = cur;
  const base: Layout = { ...keep, ...snap, active: cur.active };
  const d = new Draft(base);
  for (const n of d.all()) {
    if (n.kind === 'panel' && !(n.instance in state.doc.instances)) {
      d.detach(n.id);
      d.remove(n.id);
    }
  }
  let windowKept = !gesture;
  let z = 0;
  for (const r of d.roots) {
    const n = d.get(r);
    if (n?.kind === 'root' && n.place.type === 'floating') z = Math.max(z, n.place.z + 1);
  }
  for (const r of [...d.roots]) {
    const n = d.get(r);
    if (n?.kind !== 'root' || n.place.type !== 'window') continue;
    if (!windowKept) {
      windowKept = true;
      continue;
    }
    const rect = n.place.rect ?? { x: 32, y: 32, width: 480, height: 320 };
    const next: RootNode = { ...n, place: { type: 'floating', rect, z: z++, wasWindow: true } };
    d.set(next as LayoutNode);
  }
  const restored = cleanup(d.finish(), env);
  return reconcile(withLayout(state, restored), env);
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
    future: [...st.future, { snap: snapshotOf(cur), command: entry.command }],
  };
  return {
    history: { ...h, open: null, stacks: { ...h.stacks, [cur.id]: stacks } },
    state: rebase(state, env, entry.snap, gesture),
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
    past: [...st.past, { snap: snapshotOf(cur), command: entry.command }],
    future: st.future.slice(0, -1),
  };
  return {
    history: { ...h, open: null, stacks: { ...h.stacks, [cur.id]: stacks } },
    state: rebase(state, env, entry.snap, gesture),
    command: entry.command,
  };
}
