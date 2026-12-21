// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { buildLayout, type Built } from '../model/build.ts';
import type { DockDocument, DockState, Id, Instance, Layout, Prefs } from '../model/types.ts';
import { levelOf } from '../model/nodes.ts';
import { holderOf, hostAbove, hostChain } from '../queries/levels.ts';
import { activeLayout } from '../queries/targets.ts';
import { readingOrder } from '../queries/view.ts';
import { windowsToFloating } from '../model/windows.ts';
import { textOf, typeVersion } from '../registry.ts';
import { revealHosts } from './nested.ts';
import { reconcile } from './ops.ts';
import { reject, type Applied, type CommandOf, type Outcome } from './types.ts';
import { settleLayout } from '../model/settle.ts';

function done(state: DockState, key: Applied['announce']['key'], params: Record<string, unknown>): Applied {
  return { ok: true, state, announce: { key, params } as Applied['announce'] };
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Who already has a name, compared without case and outer spaces
 * (`diseno-ajustes.md`, C): a factory layout, never replaced, or an own one
 * other than `except`.
 */
export function nameOwner(state: DockState, env: Env, name: string, except?: Id): { kind: 'factory' | 'own'; layout: Id } | undefined {
  for (const [id, f] of env.factories) if (same(textOf(f.name ?? ''), name)) return { kind: 'factory', layout: id };
  for (const l of Object.values(state.doc.layouts)) {
    if (l.origin || l.id === except || l.name === undefined) continue;
    if (same(l.name, name)) return { kind: 'own', layout: l.id };
  }
  return undefined;
}

/** Details a refused name carries, for the DOM layer to say why. */
export const NAME_TAKEN = 'name-taken';
/** Detail of a refused layout name: it belongs to a factory layout. */
export const FACTORY_NAME = 'factory-name';

/** Add instance records a built layout needs and the table lacks. */
export function ensureInstances(doc: DockDocument, built: Built, env: Env): DockDocument {
  let instances: Record<Id, Instance> | undefined;
  for (const [id, type] of Object.entries(built.instances)) {
    if (doc.instances[id]) continue;
    instances ??= { ...doc.instances };
    const t = env.types.get(type);
    instances[id] = { type, stateVersion: t ? typeVersion(t) : 1 };
  }
  return instances ? { ...doc, instances } : doc;
}

export function focusGroup(state: DockState, env: Env, c: CommandOf<'focus.group'>): Outcome {
  const layout = activeLayout(state);
  if (layout.nodes[c.group]?.kind !== 'tabs') return reject('missing');
  if (state.view.activeGroup === c.group) return reject('no-change');
  const s = hostChain(layout, c.group).length ? revealHosts(state, env, c.group) : state;
  return done({ ...s, view: { ...s.view, activeGroup: c.group } }, 'focus.group', { group: c.group });
}

/** «Go to outer dock»: to the group of the host, or only to the host when it is in an accordion (`diseno-presentaciones.md`, 10, 7). */
export function parentDock(state: DockState, _env: Env): Outcome {
  const layout = activeLayout(state);
  const at = state.view.activeGroup;
  const host = at !== null ? hostAbove(layout, at) : undefined;
  const holder = host !== undefined ? holderOf(layout, host) : undefined;
  if (host === undefined || !holder) return reject('no-change', 'in the main dock');
  const s = holder.kind === 'tabs' ? { ...state, view: { ...state.view, activeGroup: holder.id } } : state;
  return done(s, 'focus.parentDock', { instance: host, level: levelOf(layout, holder.id), ...(holder.kind === 'tabs' ? { group: holder.id } : {}) });
}

function cycleGroup(state: DockState, env: Env, step: 1 | -1, key: 'focus.nextGroup' | 'focus.prevGroup'): Outcome {
  const order = readingOrder(state, env);
  if (!order.length) return reject('missing');
  const cur = order.findIndex((o) => o.group === state.view.activeGroup);
  const i = cur < 0 ? (step > 0 ? 0 : order.length - 1) : (cur + step + order.length) % order.length;
  const next = order[i] as (typeof order)[number];
  return done({ ...state, view: { ...state.view, activeGroup: next.group } }, key, { group: next.group, level: next.level });
}

export function nextGroup(state: DockState, env: Env): Outcome {
  return cycleGroup(state, env, 1, 'focus.nextGroup');
}

export function prevGroup(state: DockState, env: Env): Outcome {
  return cycleGroup(state, env, -1, 'focus.prevGroup');
}

/** Make a layout active for the current width, then place documents it lacks. */
/**
 * Make a layout the active one. Its separate windows come as floating windows
 * that «Reopen» opens again: a switch is not always a gesture, and one gesture
 * opens one window (`diseno-presentaciones.md`, 6, hueco 1). `keepWindows`
 * keeps them, for a copy of the layout whose windows are open now. `from`: the
 * layout shown until now, for what was open inside a host.
 */
export function activate(state: DockState, env: Env, layout: Id, keepWindows = false, from: Layout | undefined = state.doc.layouts[state.view.layout]): DockState {
  const l = state.doc.layouts[layout];
  const arriving = l && !keepWindows ? windowsToFloating(l) : l;
  const layouts = arriving && arriving !== l ? { ...state.doc.layouts, [layout]: arriving } : state.doc.layouts;
  const s: DockState = {
    doc: { ...state.doc, layouts, byWidth: { ...state.doc.byWidth, [state.view.widthClass]: layout } },
    view: { ...state.view, layout, activeGroup: null, peek: null, spaces: {} },
  };
  return reconcile(s, env, from);
}

export function switchLayout(state: DockState, env: Env, c: CommandOf<'layout.switch'>): Outcome {
  if (!state.doc.layouts[c.layout]) return reject('missing');
  if (state.view.layout === c.layout) return reject('no-change');
  return done(activate(state, env, c.layout), 'layout.switch', { layout: c.layout });
}

export function saveAs(state: DockState, env: Env, c: CommandOf<'layout.saveAs'>): Outcome {
  const name = c.name.trim();
  if (!name) return reject('invalid', 'empty name');
  const cur = activeLayout(state);
  // Replacing: only an own layout, which keeps its id and so its widths (`diseno-ajustes.md`, C).
  if (c.replace !== undefined) {
    const old = state.doc.layouts[c.replace];
    if (!old) return reject('missing');
    if (old.origin) return reject('not-allowed', 'factory layouts are not replaced');
  }
  const owner = nameOwner(state, env, name, c.replace);
  if (owner) return reject('invalid', owner.kind === 'factory' ? FACTORY_NAME : NAME_TAKEN);
  const id = c.replace ?? env.ids();
  const { origin: _o, touched: _t, locked: _l, ...rest } = cur;
  const copy: Layout = { ...rest, id, name };
  const s: DockState = {
    ...state,
    doc: {
      ...state.doc,
      layouts: { ...state.doc.layouts, [id]: copy },
      order: state.doc.order.includes(id) ? state.doc.order : [...state.doc.order, id],
    },
  };
  // The copy takes over the windows open now.
  return done(activate(s, env, id, true), 'layout.saveAs', { layout: id, value: name });
}

export function reset(state: DockState, env: Env): Outcome {
  const cur = activeLayout(state);
  if (!cur.origin) return reject('invalid', 'own layouts have no factory layout');
  const def = env.factories.get(cur.origin.factory);
  if (!def) return reject('missing', `factory layout ${cur.origin.factory}`);
  const built = buildLayout(def);
  const fresh: Layout = settleLayout(windowsToFloating({ ...built.layout, id: cur.id }));
  const doc = ensureInstances(state.doc, built, env);
  const s: DockState = { ...state, doc: { ...doc, layouts: { ...doc.layouts, [cur.id]: fresh } } };
  return done(reconcile(s, env, cur, { lost: new Set() }), 'layout.reset', { layout: cur.id });
}

export function lockLayout(state: DockState, _env: Env, c: CommandOf<'layout.lock'>): Outcome {
  const cur = activeLayout(state);
  if (!!cur.locked === c.locked) return reject('no-change');
  const { locked: _l, ...rest } = cur;
  const next: Layout = c.locked ? { ...rest, locked: true } : rest;
  return done(
    { ...state, doc: { ...state.doc, layouts: { ...state.doc.layouts, [cur.id]: next } } },
    'layout.lock',
    { layout: cur.id, value: c.locked },
  );
}

export function renameLayout(state: DockState, env: Env, c: CommandOf<'layout.rename'>): Outcome {
  const l = state.doc.layouts[c.layout];
  if (!l) return reject('missing');
  if (l.origin) return reject('not-allowed', 'only own layouts are renamed');
  const name = c.name.trim();
  if (!name) return reject('invalid', 'empty name');
  if (l.name === name) return reject('no-change');
  const owner = nameOwner(state, env, name, l.id);
  if (owner) return reject('invalid', owner.kind === 'factory' ? FACTORY_NAME : NAME_TAKEN);
  return done(
    { ...state, doc: { ...state.doc, layouts: { ...state.doc.layouts, [l.id]: { ...l, name } } } },
    'layout.rename',
    { layout: l.id, value: name },
  );
}

/** Default layout of a width class: the factory layout the app marks for it, else the first in order. */
export function defaultLayoutFor(doc: DockDocument, env: Env, width: string, except?: Id): Id | undefined {
  for (const [id, def] of env.factories) {
    if (id !== except && def.widths?.includes(width) && doc.layouts[id]) return id;
  }
  return doc.order.find((id) => id !== except && doc.layouts[id]);
}

export function removeLayout(state: DockState, env: Env, c: CommandOf<'layout.remove'>): Outcome {
  const l = state.doc.layouts[c.layout];
  if (!l) return reject('missing');
  if (l.origin) return reject('not-allowed', 'only own layouts are removed');
  const { [l.id]: _gone, ...layouts } = state.doc.layouts;
  const order = state.doc.order.filter((x) => x !== l.id);
  let doc: DockDocument = { ...state.doc, layouts, order };
  const byWidth: Record<string, Id> = {};
  for (const [w, id] of Object.entries(state.doc.byWidth)) {
    const repl = id === l.id ? defaultLayoutFor(doc, env, w) : id;
    if (repl) byWidth[w] = repl;
  }
  doc = { ...doc, byWidth };
  if (!Object.keys(layouts).length) return reject('invalid', 'the last layout cannot be removed');
  let s: DockState = { ...state, doc };
  if (state.view.layout === l.id) {
    const next = byWidth[state.view.widthClass] ?? order[0];
    if (!next) return reject('invalid');
    s = activate(s, env, next, false, l);
  }
  // Its name goes with it: once removed, the id names nothing (`diseno-ajustes.md`, U).
  return done(s, 'layout.remove', { layout: l.id, value: l.name ?? '' });
}

/** Differences of preferences from the defaults. */
export function prefsDiff(prefs: Prefs, defaults: Prefs): Partial<Prefs> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(prefs) as (keyof Prefs)[]) {
    if (k === 'shortcuts') {
      const sc: Record<string, readonly string[] | null> = {};
      // No keys, removed or never given, is one state: the editor's «Remove» and «Reset to default» leave nothing behind.
      const empty = (x: readonly string[] | null | undefined): boolean => !x || x.length === 0;
      for (const [id, chords] of Object.entries(prefs.shortcuts)) {
        const def = defaults.shortcuts[id];
        const same =
          (empty(chords) && empty(def)) ||
          (!!chords && !!def && chords.length === def.length && chords.every((x, i) => x === def[i]));
        if (!same) sc[id] = chords;
      }
      if (Object.keys(sc).length) out.shortcuts = sc;
    } else if (prefs[k] !== defaults[k]) out[k] = prefs[k];
  }
  return out as Partial<Prefs>;
}

/** Effective preferences: defaults with the saved differences. */
export function effectivePrefs(doc: DockDocument, defaults: Prefs): Prefs {
  return { ...defaults, ...doc.prefs, shortcuts: { ...defaults.shortcuts, ...doc.prefs.shortcuts } };
}

export function setPrefs(state: DockState, env: Env, c: CommandOf<'prefs.set'>): Outcome {
  const cur = effectivePrefs(state.doc, env.prefDefaults);
  const next: Prefs = { ...cur, ...c.prefs, shortcuts: { ...cur.shortcuts, ...c.prefs.shortcuts } };
  const prefs = prefsDiff(next, env.prefDefaults);
  if (JSON.stringify(prefs) === JSON.stringify(state.doc.prefs)) return reject('no-change');
  return done({ ...state, doc: { ...state.doc, prefs } }, 'prefs.set', { value: Object.keys(c.prefs).join(',') });
}
