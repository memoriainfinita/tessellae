// SPDX-License-Identifier: GPL-3.0-or-later
import { checkDocument } from '../checks.ts';
import { defaultLayoutFor, ensureInstances } from '../commands/layout.ts';
import type { Env } from '../env.ts';
import { buildLayout } from '../model/build.ts';
import { settleLayout } from '../model/settle.ts';
import type { DockDocument, Id, Layout } from '../model/types.ts';
import { windowsToFloating as layoutWindowsToFloating } from '../model/windows.ts';
import { isClosedWindow } from '../model/closed.ts';
import { mendDocument, shapeProblems } from './shape.ts';

/** Current dock format version. */
export const FORMAT = 1;

/** Dock format migrations: key `n` migrates a raw document from format `n` to `n + 1`. */
const FORMAT_MIGRATIONS: Readonly<Record<number, (doc: Record<string, unknown>) => Record<string, unknown>>> = {};

/** App side of loading: its layouts version and migration chain. */
export interface AppVersioning {
  /** Version of the app's layouts; 1 when omitted. */
  readonly appVersion?: number;
  /** App migrations: key `n` migrates a document from app version `n` to `n + 1`. */
  readonly migrations?: Readonly<Record<number, (doc: DockDocument) => DockDocument>>;
}

/** `presentation`: an imported layout needs a presentation the app does not have (`diseno-ajustes.md`, S). */
export type LoadFailure = 'invalid' | 'newer' | 'migration' | 'checks' | 'presentation';

/** A document read and migrated, or why it could not be. */
export type LoadResult =
  | { readonly ok: true; readonly doc: DockDocument }
  | { readonly ok: false; readonly reason: LoadFailure; readonly problems?: readonly string[]; readonly error?: unknown };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** The document made of the app's factory layouts. */
export function factoryDocument(app: AppVersioning, env: Env): DockDocument {
  let doc: DockDocument = {
    format: FORMAT,
    appVersion: app.appVersion ?? 1,
    instances: {},
    layouts: {},
    order: [],
    byWidth: {},
    prefs: {},
  };
  for (const def of env.factories.values()) {
    const built = buildLayout(def);
    doc = ensureInstances(doc, built, env);
    doc = { ...doc, layouts: { ...doc.layouts, [def.id]: settleLayout(built.layout) }, order: [...doc.order, def.id] };
  }
  return fillWidths(doc, env);
}

function fillWidths(doc: DockDocument, env: Env): DockDocument {
  const byWidth: Record<string, Id> = { ...doc.byWidth };
  let changed = false;
  for (const w of env.widths) {
    if (byWidth[w.id] && doc.layouts[byWidth[w.id] as Id]) continue;
    const id = defaultLayoutFor(doc, env, w.id);
    if (id) {
      byWidth[w.id] = id;
      changed = true;
    }
  }
  return changed ? { ...doc, byWidth } : doc;
}

/** Closed windows kept for «Reopen» that are not records of one: dropped. */
function closedRecords(l: Layout): Layout {
  if (l.closed === undefined) return l;
  const kept = Array.isArray(l.closed) ? l.closed.filter(isClosedWindow) : [];
  if (kept.length === l.closed.length) return l;
  const { closed: _c, ...rest } = l;
  return kept.length ? { ...rest, closed: kept } : rest;
}

/** After a reload, separate windows come back as floating windows that can be reopened. */
function windowsToFloating(doc: DockDocument): DockDocument {
  let layouts: Record<Id, Layout> | undefined;
  for (const [id, l] of Object.entries(doc.layouts)) {
    const next = layoutWindowsToFloating(closedRecords(l));
    if (next !== l) {
      layouts ??= { ...doc.layouts };
      layouts[id] = next;
    }
  }
  return layouts ? { ...doc, layouts } : doc;
}

/**
 * Factory layouts the document lacks are added; untouched copies of an older
 * factory version are replaced by the new one; touched copies are kept.
 */
function syncFactories(doc: DockDocument, env: Env): DockDocument {
  let d = doc;
  for (const def of env.factories.values()) {
    const version = def.version ?? 1;
    const cur = d.layouts[def.id];
    if (cur && (cur.touched || (cur.origin?.version ?? version) >= version)) continue;
    const built = buildLayout(def);
    d = ensureInstances(d, built, env);
    const fresh: Layout = settleLayout(cur?.locked ? { ...built.layout, locked: true } : built.layout);
    d = {
      ...d,
      layouts: { ...d.layouts, [def.id]: fresh },
      order: d.order.includes(def.id) ? d.order : [...d.order, def.id],
    };
  }
  return d;
}

/**
 * Load a saved document: shape check, dock format chain, app chain, checks,
 * then factory sync and widths. Instance states migrate later, when their type
 * registers. Never migrates backwards.
 */
export function loadDocument(raw: unknown, app: AppVersioning, env: Env): LoadResult {
  const r = migrateDocument(raw, app);
  if (!r.ok) return r;
  try {
    return { ok: true, doc: fillWidths(syncFactories(windowsToFloating(r.doc), env), env) };
  } catch (error) {
    return { ok: false, reason: 'checks', error };
  }
}

/**
 * The shape check, both migration chains and the checks, without what loading
 * adds (factory layouts, widths): what an imported file goes through
 * (`diseno-ajustes.md`, A).
 */
export function migrateDocument(raw: unknown, app: AppVersioning): LoadResult {
  if (!isRecord(raw) || typeof raw.format !== 'number' || !isRecord(raw.layouts) || !isRecord(raw.instances)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.format > FORMAT) return { ok: false, reason: 'newer' };
  let r: Record<string, unknown> = raw;
  try {
    for (let v = raw.format; v < FORMAT; v++) {
      const step = FORMAT_MIGRATIONS[v];
      if (!step) return { ok: false, reason: 'migration', error: new Error(`no dock format migration from ${v}`) };
      r = step(r);
    }
  } catch (error) {
    return { ok: false, reason: 'migration', error };
  }
  let doc: DockDocument = {
    format: FORMAT,
    appVersion: typeof r.appVersion === 'number' ? r.appVersion : 1,
    instances: r.instances as DockDocument['instances'],
    layouts: r.layouts as DockDocument['layouts'],
    order: Array.isArray(r.order) ? (r.order as Id[]) : Object.keys(r.layouts as object),
    byWidth: isRecord(r.byWidth) ? (r.byWidth as DockDocument['byWidth']) : {},
    prefs: isRecord(r.prefs) ? (r.prefs as DockDocument['prefs']) : {},
  };
  const target = app.appVersion ?? 1;
  if (doc.appVersion > target) return { ok: false, reason: 'newer' };
  try {
    for (let v = doc.appVersion; v < target; v++) {
      const step = app.migrations?.[v];
      if (!step) return { ok: false, reason: 'migration', error: new Error(`no app migration from ${v}`) };
      doc = { ...step(doc), appVersion: v + 1 };
    }
  } catch (error) {
    return { ok: false, reason: 'migration', error };
  }
  let problems: string[];
  try {
    doc = mendDocument(doc);
    problems = shapeProblems(doc);
    if (problems.length) return { ok: false, reason: 'checks', problems };
    // Board cells that overlap or leave the columns, and what does not fit in a mosaic, are corrected, not refused
    // (`diseno-presentaciones.md`, 8, hueco 23, and 9, hueco 44).
    const settledDoc: DockDocument = { ...doc, layouts: Object.fromEntries(Object.entries(doc.layouts).map(([k, l]) => [k, isRecord(l) && isRecord(l.nodes) ? settleLayout(l as Layout) : l])) };
    doc = settledDoc;
    problems = checkDocument(doc);
  } catch (error) {
    return { ok: false, reason: 'checks', error };
  }
  if (problems.length) return { ok: false, reason: 'checks', problems };
  return { ok: true, doc };
}
