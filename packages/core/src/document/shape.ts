// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The shape of a stored document: that every field holds what its type says,
 * so what reads it afterwards cannot fail on it. What the parts mean together
 * (parents, orphans, panels placed twice) is in `checks.ts`.
 */
import { LIBRARY_PREFS } from '../prefs.ts';
import { DEFAULT_FLOAT } from '../model/windows.ts';
import type { DockDocument, LayoutNode, Prefs, Rect } from '../model/types.ts';

type Rec = Record<string, unknown>;

const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);
const isRect = (v: unknown): v is Rect => isRecord(v) && ['x', 'y', 'width', 'height'].every((k) => isNumber(v[k]));
const isCell = (v: unknown): boolean => isRecord(v) && ['col', 'row', 'cols', 'rows'].every((k) => isNumber(v[k]));
const oneOf = (...xs: unknown[]) => (v: unknown): boolean => xs.includes(v);

type Test = (v: unknown) => boolean;
const EDGES = ['inline-start', 'inline-end', 'block-start', 'block-end'];

/** Fields a node of each kind must have, and those it may have: without one of these it still works. */
const NODES: Readonly<Record<LayoutNode['kind'], { readonly must: Record<string, Test>; readonly may?: Record<string, Test> }>> = {
  root: { must: { children: isStrings, place: isRecord, presentation: isString }, may: { maximized: isString } },
  panel: { must: { instance: isString }, may: { hidden: isBoolean, pinned: isBoolean } },
  tabs: {
    must: { children: isStrings },
    may: {
      role: oneOf('documents'),
      zone: isString,
      locked: isBoolean,
      header: oneOf(...EDGES, 'none'),
      singleTab: isBoolean,
      autoHide: isBoolean,
      tabGroups: (v) => Array.isArray(v) && v.every((g) => isRecord(g) && isString(g.id) && isString(g.name) && isString(g.color) && isStrings(g.members)),
    },
  },
  split: {
    must: { children: isStrings, axis: oneOf('inline', 'block'), sizes: Array.isArray, basis: (v) => v === null || isNumber(v) },
    may: { saved: (v) => Array.isArray(v) && v.every((x) => x === null || isNumber(x)) },
  },
  grid: {
    must: { children: isStrings, columns: (v) => isNumber(v) && v >= 1, cells: (v) => Array.isArray(v) && v.every(isCell) },
    may: { rowHeight: isNumber, compact: (v) => isBoolean(v) || v === 'flow' },
  },
  // Its columns, weights and collapsed parts are corrected, not refused (`diseno-presentaciones.md`, 9, hueco 44).
  mosaic: { must: { children: isStrings } },
  stack: { must: { children: isStrings, expanded: (v) => Array.isArray(v) && v.every(isBoolean) } },
  sheet: { must: { children: isStrings, height: oneOf('closed', 'peek', 'half', 'full') } },
};

const ORIGINS: Readonly<Record<string, Record<string, Test>>> = {
  group: { group: isString, index: isNumber },
  beside: { node: isString, axis: oneOf('inline', 'block'), side: oneOf('start', 'end') },
  zone: { zone: isString },
  root: { root: isString },
  stack: { stack: isString, index: isNumber },
  cell: { grid: isString, cell: isCell },
  tile: { mosaic: isString, index: isNumber },
};

const fits = (v: Rec, tests: Record<string, Test>): boolean => Object.entries(tests).every(([k, test]) => test(v[k]));

function isOrigin(v: unknown): boolean {
  if (!isRecord(v) || !isString(v.kind) || !Object.hasOwn(ORIGINS, v.kind)) return false;
  if (v.near !== undefined && !(isRecord(v.near) && isString(v.near.group) && oneOf('start', 'end')(v.near.side))) return false;
  if (v.share !== undefined && !isNumber(v.share)) return false;
  return fits(v, ORIGINS[v.kind] as Record<string, Test>);
}

function placeProblem(p: Rec): string | undefined {
  if (p.type === 'main' || p.type === 'sheet' || p.type === 'window') return undefined;
  if (p.type === 'floating') return isRect(p.rect) && isNumber(p.z) ? undefined : 'rect or order';
  if (p.type === 'edge') return EDGES.includes(p.side as string) && (p.size === undefined || isNumber(p.size)) ? undefined : 'side or size';
  if (p.type === 'nested') return isString(p.host) ? undefined : 'host';
  return 'type';
}

/** What is wrong in the shape of a document; empty when every field holds what it should. */
export function shapeProblems(doc: DockDocument): string[] {
  const problems: string[] = [];
  for (const [id, i] of Object.entries(doc.instances as Rec)) {
    if (!isRecord(i) || !isString(i.type) || !isNumber(i.stateVersion)) problems.push(`instance ${id} is not a record of one`);
  }
  for (const [id, l] of Object.entries(doc.layouts as Rec)) {
    if (!isRecord(l) || !isRecord(l.nodes) || !isStrings(l.roots) || !isRecord(l.active) || !Object.values(l.active).every(isString)) {
      problems.push(`layout ${id} is not a layout`);
      continue;
    }
    if (l.origin !== undefined && !(isRecord(l.origin) && isString(l.origin.factory) && isNumber(l.origin.version))) problems.push(`layout ${id} has an invalid origin`);
    for (const [key, n] of Object.entries(l.nodes)) {
      const kind = isRecord(n) && isString(n.kind) && Object.hasOwn(NODES, n.kind) ? NODES[n.kind as LayoutNode['kind']] : undefined;
      if (!isRecord(n) || !kind || n.id !== key || !(n.parent === null || isString(n.parent))) {
        problems.push(`${id}: node ${key} is not a node`);
        continue;
      }
      for (const [k, test] of Object.entries(kind.must)) if (!test(n[k])) problems.push(`${id}: ${String(n.kind)} ${key} has an invalid ${k}`);
      const wrong = n.kind === 'root' && isRecord(n.place) ? placeProblem(n.place) : undefined;
      if (wrong) problems.push(`${id}: root ${key} has an invalid place (${wrong})`);
    }
  }
  return problems;
}

/** A record without the optional fields that do not hold what they should. */
function mendFields(r: Rec, may: Record<string, Test>): Rec {
  const bad = Object.keys(may).filter((k) => r[k] !== undefined && !(may[k] as Test)(r[k]));
  return bad.length ? Object.fromEntries(Object.entries(r).filter(([k]) => !bad.includes(k))) : r;
}

/** A place without what cannot be used in it: a rect that is not one, an origin that says nothing. */
function mendPlace(p: Rec): Rec {
  let out = p;
  const drop = (k: string): void => {
    const { [k]: _gone, ...rest } = out;
    out = rest;
  };
  if (p.origin !== undefined && !isOrigin(p.origin)) drop('origin');
  if (p.type === 'floating') {
    if (!isRect(p.rect)) out = { ...out, rect: DEFAULT_FLOAT };
    if (!isNumber(p.z)) out = { ...out, z: 0 };
    if (p.window !== undefined) {
      if (!isRecord(p.window)) drop('window');
      else if (p.window.rect !== undefined && !isRect(p.window.rect)) {
        const { rect: _r, ...rest } = p.window;
        out = { ...out, window: rest };
      }
    }
  }
  if (p.type === 'window') for (const k of ['rect', 'floating']) if (p[k] !== undefined && !isRect(p[k])) drop(k);
  if (p.type === 'edge' && p.size !== undefined && !isNumber(p.size)) drop('size');
  return out;
}

const PREFS: Readonly<Record<keyof Prefs, Test>> = {
  shortcuts: isRecord,
  peekOnHover: isBoolean,
  peekDelay: isNumber,
  dimUnfocused: isBoolean,
  tabOverflow: oneOf('menu', 'wrap', 'scroll'),
  pinnedTabs: oneOf('row', 'inline'),
  resize: oneOf('live', 'release'),
  closedWindow: oneOf('float', 'place'),
} satisfies Record<keyof typeof LIBRARY_PREFS, Test>;

/** The preferences that hold what they should: one that does not goes back to its default. */
function mendPrefs(prefs: Rec): Rec {
  const out: Rec = {};
  for (const [k, v] of Object.entries(prefs)) {
    if (Object.hasOwn(PREFS, k) && !PREFS[k as keyof Prefs](v)) continue;
    out[k] = k === 'shortcuts' ? Object.fromEntries(Object.entries(v as Rec).filter(([, keys]) => keys === null || isStrings(keys))) : v;
  }
  const same = Object.keys(out).length === Object.keys(prefs).length && Object.entries(out).every(([k, v]) => v === prefs[k] || (k === 'shortcuts' && Object.keys(v as Rec).length === Object.keys(prefs[k] as Rec).length));
  return same ? prefs : out;
}

/**
 * A document without the damage that has an answer of its own: a preference
 * or an optional field that is not one is dropped, and a window whose rect is
 * not one opens where new ones do. The rest is for `shapeProblems`.
 */
export function mendDocument(doc: DockDocument): DockDocument {
  const instances: Rec = { ...doc.instances };
  for (const [id, i] of Object.entries(instances)) if (isRecord(i)) instances[id] = mendFields(i, { title: isString });
  const layouts: Rec = { ...doc.layouts };
  for (const [id, l] of Object.entries(layouts)) {
    if (!isRecord(l) || !isRecord(l.nodes)) continue;
    const nodes: Rec = { ...l.nodes };
    for (const [key, n] of Object.entries(nodes)) {
      if (!isRecord(n) || !isString(n.kind) || !Object.hasOwn(NODES, n.kind)) continue;
      const node = mendFields(n, NODES[n.kind as LayoutNode['kind']].may ?? {});
      const place = n.kind === 'root' && isRecord(n.place) ? mendPlace(n.place) : n.place;
      nodes[key] = place === n.place ? node : { ...node, place };
    }
    layouts[id] = { ...mendFields(l, { name: isString, maximized: isString }), nodes };
  }
  return { ...doc, instances: instances as DockDocument['instances'], layouts: layouts as DockDocument['layouts'], prefs: mendPrefs(doc.prefs as Rec) as DockDocument['prefs'] };
}
