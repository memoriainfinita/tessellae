// SPDX-License-Identifier: GPL-3.0-or-later
import { applyCommand, presentationAllows, screenOnly } from './commands/apply.ts';
import { cmd } from './commands/build.ts';
import { activate, defaultLayoutFor, effectivePrefs } from './commands/layout.ts';
import { arrangeable } from './commands/mosaic.ts';
import { reconcile } from './commands/ops.ts';
import { closeBlocker, closesWith } from './commands/panel.ts';
import { COMMANDS, type Command, type CommandType, type RejectReason } from './commands/types.ts';
import { factoryDocument, loadDocument, type AppVersioning, type LoadFailure } from './document/load.ts';
import { exportPanels, restorePanels, type ExportOptions, type PartialDocument } from './document/partial.ts';
import { exportLayout, fixRules, importLayouts, layoutName, type ExportState, type ImportResult } from './document/transfer.ts';
import { mergeDocuments, mergeExternal } from './document/merge.ts';
import { DEFAULT_WIDTHS, widthClassOf, type Env, type WidthClass } from './env.ts';
import { Emitter, reportThrown } from './events.ts';
import * as hist from './history.ts';
import type { Announcement } from './messages.ts';
import type { FactoryLayout } from './model/build.ts';
import { panelNode, rootsOf } from './model/nodes.ts';
import { mobileFactory } from './model/mobile.ts';
import { windowsToFloating } from './model/windows.ts';
import { placeClosed, widgetSize } from './commands/window.ts';
import { closedHolds } from './model/closed.ts';
import type { BoardSize } from './model/board.ts';
import type { Axis, DockDocument, DockState, Id, Instance, Layout, MosaicNode, Prefs, Side, WindowSpot } from './model/types.ts';
import { LIBRARY_PREFS } from './prefs.ts';
import { boardPresentation, fixedPresentation, freePresentation, mobilePresentation, zonesPresentation, type PresentationRules } from './presentation.ts';
import { foldedAt, mosaicNow, mosaicSpaces, viewMosaic, type MosaicView } from './queries/mosaic.ts';
import { activeLayout, checkTarget, targets, type Movable, type Placeable, type Target } from './queries/targets.ts';
import { hostAbove, nestedRoot } from './queries/levels.ts';
import { neighbor, readingOrder, settleActive, visiblePanels, type OrderedGroup } from './queries/view.ts';
import { migrateState, typeVersion, type PanelType, type Text } from './registry.ts';
import { baseShortcuts, effectiveShortcuts, type ShortcutDefault } from './shortcuts.ts';
import { constraintOf, materializeSizes, resolveSizes, type Space } from './sizing.ts';

/**
 * Where the dock document is kept. The app chooses; the DOM layer offers
 * IndexedDB. The dock writes one document at a time and waits for each promise,
 * so each one has to settle.
 */
export interface StorageAdapter {
  load(): Promise<unknown>;
  save(doc: DockDocument): Promise<void>;
  /** Keep the original apart when loading it failed. */
  backup(original: unknown, reason: string): Promise<void>;
  /** Whether persistent storage was granted; never asks the user. */
  persisted?(): Promise<boolean>;
  /** Ask for persistent storage; some browsers ask the user (`diseno-ajustes.md`, B). */
  persist?(): Promise<boolean>;
  /** The originals kept apart, newest first, with whether the user saw them (`diseno-ajustes.md`, G). */
  backups?(): Promise<readonly StoredBackup[]>;
  markSeen?(id: string): Promise<void>;
  /** Called when another tab saved this dock; returns the function that stops it (`diseno-ajustes.md`, H2). */
  watch?(changed: () => void): () => void;
  /**
   * Read what is stored, hand it to `change` and write what it returns, with no
   * other tab writing in between (`diseno-ajustes.md`, H2). `change` is
   * synchronous. Without it the dock saves with `save` and may lose what
   * another tab wrote at the same moment.
   */
  update?(change: (stored: unknown) => DockDocument): Promise<void>;
}

/** An original kept apart by `backup`. */
export interface StoredBackup {
  readonly id: string;
  /** ISO date. */
  readonly date: string;
  readonly reason: string;
  readonly original: unknown;
  readonly seen: boolean;
}

/** What `createDock` takes. */
export interface DockOptions extends AppVersioning {
  /** Kinds of panel; more can be added later with `registerType`. */
  readonly types?: readonly PanelType[];
  /** Factory layouts, written by the app in its code. */
  readonly layouts: readonly FactoryLayout[];
  /** Name of the mobile layout the dock makes, when the app has none; the DOM layer gives it from its catalog. */
  readonly mobileName?: Text;
  /** Extra presentations; `free` is always there. */
  readonly presentations?: readonly PresentationRules[];
  readonly storage?: StorageAdapter;
  readonly historyLimit?: number;
  /** Synchronous veto before every command. */
  readonly intercept?: (command: Command, state: DockState) => boolean;
  /** App changes to the default shortcuts (`null` removes). */
  readonly shortcuts?: Readonly<Record<string, readonly string[] | null>>;
  readonly widths?: readonly WidthClass[];
  /** App defaults of the user preferences. */
  readonly prefs?: Partial<Omit<Prefs, 'shortcuts'>>;
  readonly ids?: () => Id;
  /** Initial width of the dock's container, if known. */
  readonly width?: number;
}

/** How a command is carried out. */
export interface DispatchOptions {
  /** Commands with the same key in a row make one history step until `history.seal()`. */
  readonly merge?: string;
  /** The command comes from a user gesture. */
  readonly gesture?: boolean;
}

/** What came of a command: done, refused with its reason, or waiting for an answer, such as a document's before it closes. */
export type DispatchResult =
  | { readonly status: 'applied'; readonly state: DockState; readonly announce: Announcement }
  | { readonly status: 'rejected'; readonly reason: RejectReason; readonly detail?: string }
  | { readonly status: 'pending'; readonly result: Promise<DispatchResult> };

/** What caused a state change. */
export type Change = Command | { readonly type: 'system'; readonly reason: 'load' | 'register' | 'unregister' | 'viewport' | 'restore' | 'instance-state' | 'windows' | 'external' };

/** Called after each change of state, with the state there was before. */
export type Listener = (next: DockState, prev: DockState, change: Change) => void;

type Builders = typeof cmd;

/** One method per catalog entry: `dock.commands.panel.move({ instance, to })` dispatches it. */
export type CommandMethods = {
  readonly [N in keyof Builders]: {
    readonly [F in keyof Builders[N]]: Builders[N][F] extends (...args: infer A) => Command
      ? (...args: [...A, DispatchOptions?]) => DispatchResult
      : never;
  };
};

/** How loading what was saved ended. When it fails, the factory layout is in its place. */
export type LoadOutcome = { readonly ok: true } | { readonly ok: false; readonly reason: LoadFailure };

/**
 * `failed`: what was saved could not be read or backed up; the dock works on
 * the factory layout and does not save until a good import.
 */
export type DockStatus = 'loading' | 'ready' | 'failed';

/** Called before a document closes; may answer later. */
export type BeforeClose = (instance: Id) => boolean | Promise<boolean>;

/** A dock: its state, and what can be asked of it. Made with `createDock`. */
export interface Dock {
  readonly state: DockState;
  readonly status: DockStatus;
  readonly ready: Promise<LoadOutcome>;
  readonly events: Emitter;
  readonly history: {
    seal(): void;
    canUndo(): boolean;
    canRedo(): boolean;
  };
  dispatch(command: Command, options?: DispatchOptions): DispatchResult;
  /** The catalog as methods, each one building its command and dispatching it. */
  readonly commands: CommandMethods;
  /**
   * Replace the saved state of an instance. Outside the catalog and the
   * history, allowed when locked, saved grouped. Returns false if the
   * instance does not exist.
   */
  setInstanceState(instance: Id, state: unknown): boolean;
  subscribe(listener: Listener): () => void;
  /** Register a panel type at any time; returns the function that removes it. */
  registerType<T extends PanelType>(type: T): () => void;
  /** The type registered for an id, as given (with what the DOM layer added). */
  type(id: Id): PanelType | undefined;
  /** Width (and height, when known) of the dock's container, in CSS px. */
  setViewport(viewport: { readonly width: number; readonly height?: number }): void;
  /**
   * Space of an edge or nested root, measured by the DOM layer, so its
   * proportions become px. `around`, for a nested one: what its host's panel
   * keeps for its label and its own content, which counts in the host's least size.
   */
  measure(root: Id, space: Space, around?: Space): void;
  setBeforeClose(fn: BeforeClose | null): void;
  targets(what: Placeable): Target[];
  checkTarget(what: Placeable, target: Target): boolean;
  /** False when the presentation of the dock `node` is in (the main one without it) refuses a command type: menus leave it out. */
  permits(type: CommandType, node?: Id): boolean;
  /** Instance whose panel hosts the dock an instance is in; null in the main dock, or when it is not placed (`diseno-presentaciones.md`, 10, hueco 52). */
  hostOf(instance: Id): Id | null;
  /** Root of the dock inside a host's panel, or null. */
  nestedIn(host: Id): Id | null;
  /** Documents that close with an instance, in the order they are asked: those in its dock, from the inside out, and itself last. Empty when closing only hides it. */
  closesWith(instance: Id): Id[];
  /** The document whose type keeps an instance from closing, itself or one in its dock; null when it can close. */
  closeBlocker(instance: Id): Id | null;
  visiblePanels(): Id[];
  readingOrder(): OrderedGroup[];
  neighbor(group: Id, axis: Axis, side: Side): Id | null;
  /** Size limits of a board widget, from its panel's type (`diseno-presentaciones.md`, 8, 3); null if not on a board. */
  boardLimits(widget: Id): BoardSize | null;
  /** Px sizes of every split under a root of the active layout for a space; a query. */
  sizes(root: Id, space: Space): Map<Id, number[]>;
  /** Every mosaic under a root of the active layout as painted in a space: columns, rows, px and the place of each group; a query. */
  mosaics(root: Id, space: Space): Map<Id, MosaicView>;
  /** A mosaic in its space as measured last; null if the id is not one. */
  mosaic(id: Id): MosaicView | null;
  /** Whether the groups under a node fit in a mosaic in its place, where its presentation takes one (`mosaic.arrange`); the lock aside. */
  arrangeable(node: Id): boolean;
  /** The nearest collapsed node from one up, itself included: what hides it. */
  foldedAt(node: Id): Id | null;
  /** The least space a node's visible panels ask for, in both axes (their types' `size.min`); a query. */
  minSpace(node: Id): Space;
  /** Why a command would be rejected now, or null if it would apply; nothing changes. */
  check(command: Command, options?: Pick<DispatchOptions, 'gesture'>): RejectReason | null;
  /**
   * The root an undo (or redo) within a gesture would open as a separate
   * window, or null: the DOM layer opens that window before dispatching.
   */
  historyWindow(dir: 'undo' | 'redo'): Id | null;
  /**
   * Separate windows that closed without coming back (the page was hidden or
   * restored from the back-forward cache, or a window could not open): they
   * become floating windows that «Reopen» opens again. All of them, or `roots`.
   * Outside the history (`diseno-presentaciones.md`, 6, hueco 11 and 12).
   */
  closeWindows(roots?: readonly Id[]): void;
  prefs(): Prefs;
  /** The preferences before the user's changes: the library's, then the app's. */
  defaultPrefs(): Prefs;
  /** Shown name of a layout: its own name, or the factory's. */
  layoutName(id: Id): string | undefined;
  /** The width classes, narrowest first; `mobile` marks those painted as a phone (`diseno-presentaciones.md`, 7, D). */
  widths(): readonly WidthClass[];
  shortcuts(): Record<string, ShortcutDefault>;
  /** Every shortcut id with the app's keys, before the user's changes, ids without keys too (`diseno-ajustes.md`, M). */
  defaultShortcuts(): Record<string, ShortcutDefault>;
  /**
   * Separate windows that could not stay open, for «Reopen N windows»:
   * floating windows that were separate windows, and those put back in their
   * place with `closedWindow: 'place'`.
   */
  reopenable(): Id[];
  /** Where a window «Reopen» applies to was on the screen; `null` if «Reopen» does not apply to it. */
  reopenSpot(root: Id): WindowSpot | null;
  exportDocument(): DockDocument;
  /** The active layout as a file, documents left out; `exportState` may change or drop each state (`diseno-ajustes.md`, A and S). */
  exportLayout(exportState?: ExportState): DockDocument;
  /** Ask for persistent storage now, through the adapter; the `persisted` event says the answer. */
  requestPersistence(): Promise<boolean>;
  /** What the adapter kept apart because it could not be read, newest first; none without `backups` (`diseno-ajustes.md`, G). */
  backups(): Promise<readonly StoredBackup[]>;
  /** The user saw it: the notice stops showing it. Nothing is deleted. */
  markBackupSeen(id: string): Promise<void>;
  /** Some panels saved apart; a host takes its dock with it, whole unless `inside` is `listed`. */
  exportPanels(instances: readonly Id[], options?: ExportOptions): PartialDocument;
  restorePanels(partial: PartialDocument): { instance: Id; group: Id | null }[];
  /** Ends the dock. What was still to be saved is sent to the storage before this returns, or as soon as a save under way ends. */
  dispose(): void;
}

/** Waits before trying a failed save again, in ms. After them, it waits for the next change. */
const RETRY_AFTER = [1000, 5000, 30000];

/** Call later, where there are timers; returns what stops it. In Node it does not keep the process alive. */
function later(ms: number, fn: () => void): (() => void) | undefined {
  const g = globalThis as { setTimeout?: (fn: () => void, ms: number) => unknown; clearTimeout?: (t: unknown) => void };
  const t = g.setTimeout?.(fn, ms);
  (t as { unref?: () => void } | undefined)?.unref?.();
  return t === undefined ? undefined : () => g.clearTimeout?.(t);
}

function defaultIds(): () => Id {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  let n = 0;
  const prefix = Math.random().toString(36).slice(2, 8);
  return () => c?.randomUUID?.() ?? `${prefix}-${(n++).toString(36)}`;
}

/**
 * Prototype of every dock. With a tag and a prototype of its own, what makes
 * plain objects reactive (Vue's `reactive`, Svelte's `$state`, Solid's stores)
 * leaves a dock as it is instead of wrapping it in a `Proxy`, which would be
 * another object (`diseno-adaptadores.md`, hueco 3).
 */
const DOCK_PROTOTYPE: object = Object.freeze(Object.create(Object.prototype, { [Symbol.toStringTag]: { value: 'Dock' } }) as object);

/** True when every space is as before, but for half a px. */
function sameSpaces(before: DockState['view']['spaces'], now: readonly (readonly [Id, Space])[]): boolean {
  return (
    Object.keys(before).length === now.length &&
    now.every(([id, s]) => {
      const b = before[id];
      return !!b && Math.abs(b.inline - s.inline) < 0.5 && Math.abs(b.block - s.block) < 0.5;
    })
  );
}

/** Create a dock. Works without a DOM; the DOM layer mounts it. */
export function createDock(options: DockOptions): Dock {
  const types = new Map<Id, PanelType>();
  for (const t of options.types ?? []) {
    if (types.has(t.id)) throw new Error(`tessellae: type ${t.id} registered twice`);
    types.set(t.id, t);
  }
  const presentations = new Map<string, PresentationRules>([freePresentation, fixedPresentation, zonesPresentation, mobilePresentation, boardPresentation].map((p) => [p.id, p]));
  for (const p of options.presentations ?? []) presentations.set(p.id, p);
  const factories = new Map<Id, FactoryLayout>();
  for (const f of options.layouts) {
    if (factories.has(f.id)) throw new Error(`tessellae: factory layout ${f.id} given twice`);
    factories.set(f.id, f);
  }
  if (!factories.size) throw new Error('tessellae: at least one factory layout is needed');
  const widths = options.widths ?? DEFAULT_WIDTHS;
  // The mobile view without a factory layout of the app gets one made by the dock (`diseno-presentaciones.md`, 7, D).
  const mobile = mobileFactory(options.layouts, widths, types, options.mobileName);
  if (mobile) factories.set(mobile.id, mobile);
  const around = new Map<Id, Space>();
  const env: Env = {
    types,
    presentations,
    factories,
    // The user's shortcuts are saved as differences from the app's (`diseno-ajustes.md`, M).
    prefDefaults: {
      ...LIBRARY_PREFS,
      ...options.prefs,
      shortcuts: Object.fromEntries(Object.entries(baseShortcuts(options.shortcuts)).map(([id, s]) => [id, s.keys])),
    },
    widths,
    ids: options.ids ?? defaultIds(),
    around,
  };
  const app: AppVersioning = {
    ...(options.appVersion !== undefined ? { appVersion: options.appVersion } : {}),
    ...(options.migrations ? { migrations: options.migrations } : {}),
  };
  const events = new Emitter();
  const listeners = new Set<Listener>();
  let history = hist.emptyHistory(options.historyLimit ?? 100);
  let beforeClose: BeforeClose | null = null;
  // What the DOM layer measured, per layout: the main root has the same id in all of them, and with edges its area differs.
  const rootSpaces = new Map<string, Space>();
  const spaceKey = (layout: Id, root: Id): string => `${layout}\u0000${root}`;
  let status: DockStatus = options.storage ? 'loading' : 'ready';
  const setStatus = (next: DockStatus): void => {
    if (status === next) return;
    status = next;
    events.emit('status', { status });
  };
  let disposed = false;
  let lastViewport: { width: number; height?: number } | undefined =
    options.width !== undefined ? { width: options.width } : undefined;

  const viewFor = (doc: DockDocument, width: number | undefined): DockState['view'] => {
    const widthClass = width !== undefined ? widthClassOf(env.widths, width) : (env.widths[env.widths.length - 1]?.id ?? 'expanded');
    const layout = doc.byWidth[widthClass] ?? defaultLayoutFor(doc, env, widthClass) ?? doc.order[0] ?? '';
    return { layout, widthClass, activeGroup: null, peek: null, spaces: {} };
  };

  const migrateType = (s: DockState, t: PanelType): DockState => {
    let instances: Record<Id, Instance> | undefined;
    for (const [id, inst] of Object.entries(s.doc.instances)) {
      if (inst.type !== t.id) continue;
      if (inst.stateVersion >= typeVersion(t) && !inst.migrationFailed) continue;
      instances ??= { ...s.doc.instances };
      try {
        const state = inst.state === undefined ? undefined : migrateState(t, inst.state, inst.stateVersion);
        const { migrationFailed: _f, state: _s, ...rest } = inst;
        instances[id] = { ...rest, stateVersion: typeVersion(t), ...(state !== undefined ? { state } : {}) };
      } catch (error) {
        instances[id] = { ...inst, migrationFailed: true };
        events.emit('migrationFailed', { instance: id, type: t.id, error });
      }
    }
    return instances ? { ...s, doc: { ...s.doc, instances } } : s;
  };

  const fromDoc = (doc: DockDocument): DockState => {
    let s: DockState = { doc, view: viewFor(doc, lastViewport?.width) };
    for (const t of types.values()) s = migrateType(s, t);
    return reconcile(s, env);
  };

  let state: DockState = fromDoc(factoryDocument(app, env));

  // Saving: grouped in a microtask, never with a gesture open, never before loading ends.
  let saveQueued = false;
  let dirty = false;
  // One at a time: a save, or taking what another tab wrote.
  let busy = false;
  let outside = false;
  let failures = 0;
  let stopRetry: (() => void) | undefined;
  const canSave = (): boolean => dirty && status === 'ready' && !!options.storage && (disposed || !history.open);

  const scheduleSave = (): void => {
    dirty = true;
    failures = 0;
    if (saveQueued || disposed || !canSave()) return;
    saveQueued = true;
    void Promise.resolve().then(() => {
      saveQueued = false;
      return work();
    });
  };

  /** Save, and take in what another tab wrote, until nothing is left. What changes meanwhile goes in the next round. */
  const work = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      for (;;) {
        if (outside && !disposed) {
          outside = false;
          await readOutside();
        } else if (!canSave() || !(await saveNow())) break;
      }
    } finally {
      busy = false;
    }
  };

  /** False if it failed: what changed is still to be saved, and is tried again a few times. */
  const saveNow = async (): Promise<boolean> => {
    const storage = options.storage as StorageAdapter;
    stopRetry?.();
    dirty = false;
    const sent = state.doc;
    try {
      if (!storage.update) {
        await storage.save(sent);
        synced = sent;
      } else {
        // Merged with what another tab may have written since this one last read (`diseno-ajustes.md`, H2).
        let written = sent;
        const before = synced;
        const shown = state.view.layout;
        const width = state.view.widthClass;
        await storage.update((stored) => {
          const r = stored === null || stored === undefined ? null : loadDocument(stored, app, env);
          written = r?.ok ? mergeDocuments(before, sent, r.doc, shown, width) : sent;
          return written;
        });
        synced = written;
        // What the other tab wrote comes in, over whatever this one did meanwhile.
        if (written !== sent && !disposed) takeIn(written, sent);
      }
      failures = 0;
      return true;
    } catch (error) {
      dirty = true;
      const wait = RETRY_AFTER[failures++];
      if (failures === 1) events.emit('saveFailed', { error });
      if (wait !== undefined && !disposed) stopRetry = later(wait, () => void work());
      return false;
    }
  };

  /** The document last read from or written to storage: the base of each merge. */
  let synced: DockDocument | undefined;

  /** Take a stored document into the state, against `base` (`diseno-ajustes.md`, H2). */
  const takeIn = (theirs: DockDocument, base: DockDocument | undefined): void => {
    // Removed by the other tab, not new here and still unsaved.
    const shown = state.view.layout;
    orphan = theirs.layouts[shown] ? undefined : base?.layouts[shown] ? shown : orphan;
    const merged = mergeExternal(state, theirs, base);
    if (merged === state) return;
    let s = merged;
    for (const t of types.values()) s = migrateType(s, t);
    setState(s, { type: 'system', reason: 'external' }, false);
  };

  // Another tab saved: take what it changed without moving what this one shows (`diseno-ajustes.md`, H2).
  let stopWatching: (() => void) | undefined;
  /** The shown layout another tab removed: kept while shown, gone once this tab switches away. */
  let orphan: Id | undefined;
  const takeExternal = (): void => {
    outside = true;
    void work();
  };
  const readOutside = async (): Promise<void> => {
    if (!options.storage || status !== 'ready') return;
    let raw: unknown;
    try {
      raw = await options.storage.load();
    } catch {
      return;
    }
    const r = raw === null || raw === undefined ? null : loadDocument(raw, app, env);
    if (!r?.ok || disposed) return;
    const base = synced;
    synced = r.doc;
    try {
      takeIn(r.doc, base);
    } catch (error) {
      reportThrown(error);
    }
  };

  // Persistent storage is asked once, when the user first has something of their own to lose (`diseno-ajustes.md`, B).
  let persistAsked = false;
  const askPersist = async (): Promise<boolean> => {
    persistAsked = true;
    const st = options.storage;
    if (!st?.persist) return false;
    let granted = false;
    try {
      granted = (await st.persisted?.()) ? true : await st.persist();
    } catch {
      granted = false;
    }
    events.emit('persisted', { granted });
    return granted;
  };

  const setState = (arriving: DockState, change: Change, save = true): void => {
    const prev = state;
    let incoming = arriving;
    if (orphan !== undefined && incoming.view.layout !== orphan) {
      const { [orphan]: _gone, ...layouts } = incoming.doc.layouts;
      const gone = orphan;
      orphan = undefined;
      const byWidth = Object.fromEntries(Object.entries(incoming.doc.byWidth).filter(([, id]) => id !== gone));
      incoming = { ...incoming, doc: { ...incoming.doc, layouts, byWidth, order: incoming.doc.order.filter((id) => id !== gone) } };
    }
    // Separate windows that just came back floating go back to their place instead (`closedWindow: 'place'`).
    // Not from another tab: what it saved is its own to place.
    if (!('reason' in change && change.reason === 'external') && effectivePrefs(incoming.doc, env.prefDefaults).closedWindow === 'place') {
      const fresh = change.type === 'system' && 'reason' in change && change.reason === 'load';
      const was = fresh || incoming.view.layout !== prev.view.layout ? undefined : activeLayout(prev);
      const roots = rootsOf(activeLayout(incoming))
        .filter((r) => r.place.type === 'floating' && r.place.wasWindow)
        .filter((r) => {
          const old = was?.nodes[r.id];
          return !(old?.kind === 'root' && old.place.type === 'floating' && old.place.wasWindow);
        })
        .map((r) => r.id);
      if (roots.length) incoming = placeClosed(incoming, env, roots);
    }
    // A layout coming on screen: panels its types' rules no longer allow where they are go
    // where new panels go, announced (`diseno-ajustes.md`, R).
    let moved: { instance: Id; group: Id | null }[] = [];
    const showing = incoming.view.layout !== prev.view.layout || ('reason' in change && change.reason === 'load');
    if (showing) ({ state: incoming, moved } = fixRules(incoming, env));
    // One place where proportions become px, whatever activated the layout.
    const next = materializeAll(settleActive(incoming, env, prev), lastViewport);
    if (next === prev) return;
    state = next;
    for (const l of [...listeners]) {
      try {
        l(next, prev, change);
      } catch (error) {
        reportThrown(error);
      }
    }
    for (const m of moved) events.emit('announce', { key: 'restore.placed', params: m });
    if (save && (next.doc !== prev.doc || moved.length)) scheduleSave();
  };

  const ready: Promise<LoadOutcome> = options.storage
    ? (async (): Promise<LoadOutcome> => {
        const storage = options.storage as StorageAdapter;
        let raw: unknown;
        try {
          raw = await storage.load();
        } catch (error) {
          // Nothing could be read or backed up: work on the factory layout, saving held.
          setStatus('failed');
          events.emit('loadFailed', { reason: 'invalid', error });
          events.emit('announce', { key: 'load.failed', params: { reason: 'invalid' } });
          if (lastViewport) applyViewport(lastViewport);
          return { ok: false, reason: 'invalid' };
        }
        let outcome: LoadOutcome = { ok: true };
        let held = false;
        if (raw !== null && raw !== undefined) {
          let r = loadDocument(raw, app, env);
          if (r.ok) {
            // Damage the checks do not know: the state is still the factory one.
            try {
              setState(fromDoc(r.doc), { type: 'system', reason: 'load' }, false);
              synced = r.doc;
            } catch (error) {
              r = { ok: false, reason: 'checks', error };
            }
          }
          if (!r.ok) {
            try {
              await storage.backup(raw, r.reason);
            } catch (error) {
              // Without a backup, the original must not be overwritten.
              held = true;
              events.emit('saveFailed', { error });
            }
            events.emit('loadFailed', {
              reason: r.reason,
              ...(r.problems ? { problems: r.problems } : {}),
              ...(r.error !== undefined ? { error: r.error } : {}),
            });
            events.emit('announce', { key: 'load.failed', params: { reason: r.reason } });
            outcome = { ok: false, reason: r.reason };
          }
        }
        setStatus(held ? 'failed' : 'ready');
        // Nothing stored, or the factory document over what could not be read: both tabs start from it.
        synced ??= state.doc;
        if (lastViewport) applyViewport(lastViewport);
        if (storage.watch && !disposed) stopWatching = storage.watch(takeExternal);
        if (storage.persisted) {
          storage.persisted().then(
            (granted) => events.emit('persisted', { granted }),
            () => events.emit('persisted', { granted: false }),
          );
        }
        return outcome;
      })()
    : Promise.resolve({ ok: true });

  const announce = (a: Announcement): void => events.emit('announce', a);

  const rejected = (c: Command, reason: RejectReason, detail?: string): DispatchResult => {
    events.emit('rejected', { command: c.type, reason, ...(detail !== undefined ? { detail } : {}) });
    if (reason === 'gesture') events.emit('gestureRequired', { command: c.type });
    return detail === undefined ? { status: 'rejected', reason } : { status: 'rejected', reason, detail };
  };

  const shapeChanged = (a: Layout | undefined, b: Layout | undefined): boolean =>
    !!a && !!b && (a.nodes !== b.nodes || a.roots !== b.roots || a.maximized !== b.maximized || a.focusMode !== b.focusMode);

  /** End the open gesture; what it changed can be saved now. */
  const seal = (): void => {
    const wasOpen = !!history.open;
    history = hist.seal(history, activeLayout(state));
    if (wasOpen && dirty) scheduleSave();
  };

  const run = (c: Command, opts: DispatchOptions): DispatchResult => {
    const meta = COMMANDS[c.type];
    if (opts.merge === undefined || opts.merge !== history.open?.merge) seal();

    if (c.type === 'history.undo' || c.type === 'history.redo') {
      if (activeLayout(state).locked) return rejected(c, 'locked');
      const r = (c.type === 'history.undo' ? hist.undo : hist.redo)(history, state, env, !!opts.gesture);
      if (!r) return rejected(c, 'no-change');
      history = r.history;
      const a: Announcement =
        c.type === 'history.undo'
          ? { key: 'history.undone', params: { command: r.command } }
          : { key: 'history.redone', params: { command: r.command } };
      setState(r.state, c);
      announce(a);
      return { status: 'applied', state, announce: a };
    }

    if (c.type === 'layout.import') {
      let r: ImportResult;
      let s = state;
      try {
        r = importLayouts(state, env, app, c.document, c.name ?? 'Imported layout');
        if (r.ok) {
          s = r.state;
          for (const t of types.values()) s = migrateType(s, t);
        }
      } catch (error) {
        r = { ok: false, reason: 'checks', error };
      }
      if (!r.ok) {
        events.emit('importFailed', {
          reason: r.reason,
          ...(r.problems ? { problems: r.problems } : {}),
          ...(r.error !== undefined ? { error: r.error } : {}),
        });
        return rejected(c, 'invalid', r.reason);
      }
      // A good import gives something to save over what could not be read: saving resumes.
      if (status === 'failed') setStatus('ready');
      const first = r.layouts[0] as Id;
      const a: Announcement = { key: 'layout.import', params: { layout: first, value: s.doc.layouts[first]?.name ?? '' } };
      setState(s, c);
      announce(a);
      for (const m of r.moved) announce({ key: 'restore.placed', params: m });
      if (!persistAsked) void askPersist();
      return { status: 'applied', state, announce: a };
    }

    const prev = state;
    const out = applyCommand(prev, env, c, opts.gesture ? { gesture: true } : {});
    if (!out.ok) return rejected(c, out.reason, out.detail);
    // New splits get px sizes at once when the space is known, within the same step.
    const next = meta.layout ? materializeAll(out.state, lastViewport) : out.state;
    if (meta.history && !screenOnly(activeLayout(prev), c)) {
      const before = activeLayout(prev);
      const after = next.doc.layouts[before.id];
      const own = 'instance' in c ? c.instance : undefined;
      const placed = own !== undefined && !panelNode(before, own) && after && panelNode(after, own) ? own : undefined;
      if (shapeChanged(before, after)) history = hist.record(history, before, c.type, opts.merge, placed);
    }
    setState(next, c);
    announce(out.announce);
    if (c.type === 'layout.saveAs' && !persistAsked) void askPersist();
    return { status: 'applied', state, announce: out.announce };
  };

  /** Closes waiting for the app's answer: another close of the same instance gets the same answer (`spec-dom.md`, 9). */
  const closing = new Map<Id, Promise<DispatchResult>>();

  /**
   * Asks for the documents in its dock, from the inside out, and for it last;
   * one «no» stops everything, and nothing closes until every one said yes
   * (`diseno-presentaciones.md`, 10, 13 and hueco 54).
   */
  const closeDocument = (c: Extract<Command, { type: 'panel.close' }>, opts: DispatchOptions): DispatchResult => {
    const waiting = closing.get(c.instance);
    if (waiting) return { status: 'pending', result: waiting };
    const blocked = closeBlocker(state, env, c.instance);
    // Nobody is asked about something that cannot close.
    if (blocked !== undefined && blocked !== c.instance) return rejected(c, 'not-allowed', `${blocked} cannot close`);
    const asked = new Set<Id>();
    // What is there now, also what opened inside while the app was answering.
    const next = (): Id | undefined => closesWith(state, env, c.instance).find((i) => !asked.has(i));
    let result: Promise<DispatchResult> | undefined;
    const ask = (i: Id): boolean | Promise<boolean> => {
      asked.add(i);
      const own = closing.get(i);
      // Being asked about on its own: its answer is the answer.
      if (own && own !== result) return own.then((r) => r.status === 'applied');
      return beforeClose ? beforeClose(i) : true;
    };
    let pending: Promise<boolean> | undefined;
    for (let i = next(); i !== undefined; i = next()) {
      const answer = ask(i);
      if (answer === false) return rejected(c, 'intercepted');
      if (answer !== true) {
        pending = answer;
        break;
      }
    }
    if (!pending) return run(c, opts);
    const first = pending;
    // Closing any of them meanwhile joins this question.
    const mine = new Set(closesWith(state, env, c.instance).filter((i) => !closing.has(i)));
    events.emit('closePending', { instance: c.instance });
    const all = async (): Promise<boolean> => {
      if (!(await first)) return false;
      for (let i = next(); i !== undefined; i = next()) if (!(await ask(i))) return false;
      return true;
    };
    const answered: Promise<DispatchResult> = all()
      .catch(() => false)
      .then((ok): DispatchResult => {
        for (const i of mine) if (closing.get(i) === answered) closing.delete(i);
        events.emit('closeResolved', { instance: c.instance, closed: ok });
        if (!ok) return rejected(c, 'intercepted');
        if (!state.doc.instances[c.instance]) return rejected(c, 'missing');
        return run(c, opts);
      });
    result = answered;
    for (const i of mine) closing.set(i, answered);
    return { status: 'pending', result: answered };
  };

  function applyViewport(v: { width: number; height?: number }): void {
    let s = state;
    const widthClass = widthClassOf(env.widths, v.width);
    if (widthClass !== s.view.widthClass) {
      const layout = s.doc.byWidth[widthClass] ?? defaultLayoutFor(s.doc, env, widthClass);
      s = { ...s, view: { ...s.view, widthClass } };
      if (layout && layout !== s.view.layout) {
        s = activate(s, env, layout);
        announce({ key: 'layout.byWidth', params: { layout, width: widthClass } });
      }
    }
    setState(materializeAll(s, v), { type: 'system', reason: 'viewport' });
  }

  /**
   * Turn proportion sizes into px wherever the space is known: the main root
   * (viewport), floating and window roots (their rect), and edge and nested
   * roots the DOM layer measured. The space of each mosaic goes to the view.
   */
  function materializeAll(s: DockState, v: { width: number; height?: number } | undefined): DockState {
    const l = s.doc.layouts[s.view.layout];
    if (!l) return s;
    let next = l;
    const mosaics = Object.values(l.nodes).some((n) => n.kind === 'mosaic');
    const found: [Id, Space][] = [];
    const roots = rootsOf(l);
    const edged = roots.some((r) => r.place.type === 'edge');
    for (const r of roots) {
      let space: Space | undefined;
      const measured = rootSpaces.get(spaceKey(l.id, r.id));
      // With docked edges, the DOM layer measures the main root's own area (`diseno-presentaciones.md`, 7, hueco 25):
      // until it has, the whole dock would be too big. Without them the main root fills the dock.
      if (r.place.type === 'main') space = measured ?? (!edged && v?.height !== undefined ? { inline: v.width, block: v.height } : undefined);
      else if (r.place.type === 'floating' || (r.place.type === 'window' && r.place.rect)) {
        const rect = r.place.rect as { width: number; height: number };
        space = { inline: rect.width, block: rect.height };
      } else space = measured;
      if (space) next = materializeSizes(next, s.doc, env, r.id, space);
      // What the DOM layer measured counts over the stored rect (`diseno-presentaciones.md`, 9, hueco 36).
      const box = measured ?? space;
      if (mosaics && box) found.push(...mosaicSpaces(next, s.doc, env, r.id, box));
    }
    const spaces = sameSpaces(s.view.spaces, found) ? s.view.spaces : Object.fromEntries(found);
    if (next === l && spaces === s.view.spaces) return s;
    return {
      doc: next === l ? s.doc : { ...s.doc, layouts: { ...s.doc.layouts, [l.id]: next } },
      view: spaces === s.view.spaces ? s.view : { ...s.view, spaces },
    };
  }

  const commands = Object.fromEntries(
    Object.entries(cmd).map(([ns, makers]) => [
      ns,
      Object.fromEntries(
        Object.entries(makers as Record<string, (args?: unknown) => Command>).map(([name, make]) => [
          name,
          (args?: unknown, opts?: DispatchOptions) => dock.dispatch(make(args), opts),
        ]),
      ),
    ]),
  ) as unknown as CommandMethods;

  const dock: Dock = {
    commands,
    setInstanceState(instance, next) {
      const inst = state.doc.instances[instance];
      if (!inst) return false;
      if (inst.state === next) return true;
      const { state: _old, ...rest } = inst;
      const updated: Instance = next === undefined ? rest : { ...rest, state: next };
      setState(
        { ...state, doc: { ...state.doc, instances: { ...state.doc.instances, [instance]: updated } } },
        { type: 'system', reason: 'instance-state' },
      );
      return true;
    },
    get state() {
      return state;
    },
    get status() {
      return status;
    },
    ready,
    events,
    history: {
      seal,
      canUndo: () => hist.canUndo(history, state.view.layout),
      canRedo: () => hist.canRedo(history, state.view.layout),
    },
    dispatch(c, opts = {}) {
      if (disposed) return { status: 'rejected', reason: 'invalid', detail: 'disposed' };
      if (status === 'loading') return rejected(c, 'loading');
      if (options.intercept && !options.intercept(c, state)) return rejected(c, 'intercepted');
      if (c.type === 'panel.close') {
        const inst = state.doc.instances[c.instance];
        if (inst && types.get(inst.type)?.document) return closeDocument(c, opts);
      }
      return run(c, opts);
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    registerType(t) {
      if (types.has(t.id)) throw new Error(`tessellae: type ${t.id} registered twice`);
      types.set(t.id, t);
      setState(reconcile(migrateType(state, t), env), { type: 'system', reason: 'register' });
      return () => {
        if (types.get(t.id) !== t) return;
        types.delete(t.id);
        setState({ ...state }, { type: 'system', reason: 'unregister' }, false);
      };
    },
    type: (id) => types.get(id),
    setViewport(v) {
      // Hidden (`display: none`) or out of the page, a container measures 0: not a narrow screen (`diseno-adaptadores.md`, hueco 5).
      if (!(v.width > 0)) return;
      lastViewport = v.height !== undefined ? { width: v.width, height: v.height } : { width: v.width };
      if (status === 'loading') return;
      applyViewport(lastViewport);
    },
    measure(root, space, kept) {
      rootSpaces.set(spaceKey(state.view.layout, root), space);
      const r = activeLayout(state).nodes[root];
      if (kept && r?.kind === 'root' && r.place.type === 'nested') around.set(r.place.host, kept);
      if (status !== 'loading') setState(state, { type: 'system', reason: 'viewport' }, true);
    },
    setBeforeClose(fn) {
      beforeClose = fn;
    },
    targets: (what) => targets(state, env, what),
    checkTarget: (what, t) => checkTarget(state, env, what, t),
    permits: (type, node) => presentationAllows(state, env, type, node),
    hostOf: (instance) => {
      const l = activeLayout(state);
      const p = panelNode(l, instance);
      return (p && hostAbove(l, p.id)) ?? null;
    },
    nestedIn: (host) => nestedRoot(activeLayout(state), host)?.id ?? null,
    closesWith: (instance) => closesWith(state, env, instance),
    closeBlocker: (instance) => closeBlocker(state, env, instance) ?? null,
    visiblePanels: () => visiblePanels(state, env),
    readingOrder: () => readingOrder(state, env),
    neighbor: (group, axis, side) => neighbor(state, env, group, axis, side),
    boardLimits: (widget) => {
      const l = activeLayout(state);
      const n = l.nodes[widget];
      const g = n?.parent ? l.nodes[n.parent] : undefined;
      return g?.kind === 'grid' ? widgetSize(state, env, l, widget, g.columns) : null;
    },
    sizes: (root, space) => resolveSizes(activeLayout(state), state.doc, env, root, space),
    mosaics: (root, space) => {
      const l = activeLayout(state);
      return new Map(mosaicSpaces(l, state.doc, env, root, space).map(([id, s]) => [id, viewMosaic(l, state.doc, env, l.nodes[id] as MosaicNode, s)]));
    },
    mosaic: (id) => mosaicNow(state, env, id) ?? null,
    arrangeable: (node) => presentationAllows(state, env, 'mosaic.arrange', node) && !('ok' in arrangeable(state, env, node)),
    foldedAt: (node) => foldedAt(state, env, node) ?? null,
    minSpace: (node) => {
      const l = activeLayout(state);
      return { inline: constraintOf(l, state.doc, env, node, 'inline').min, block: constraintOf(l, state.doc, env, node, 'block').min };
    },
    check: (c, opts = {}) => {
      if (disposed) return 'invalid';
      if (status === 'loading') return 'loading';
      if (c.type === 'layout.import') return null;
      if (c.type === 'history.undo' || c.type === 'history.redo') {
        if (activeLayout(state).locked) return 'locked';
        return (c.type === 'history.undo' ? hist.canUndo : hist.canRedo)(history, state.view.layout) ? null : 'no-change';
      }
      const out = applyCommand(state, env, c, opts.gesture ? { gesture: true } : {});
      return out.ok ? null : out.reason;
    },
    historyWindow: (dir) => hist.pendingWindow(history, state, dir),
    closeWindows(roots) {
      const l = activeLayout(state);
      const only = roots ? new Set(roots) : null;
      const next = windowsToFloating(l, (id) => !!only && !only.has(id));
      if (next === l) return;
      setState({ ...state, doc: { ...state.doc, layouts: { ...state.doc.layouts, [l.id]: next } } }, { type: 'system', reason: 'windows' });
    },
    prefs: () => effectivePrefs(state.doc, env.prefDefaults),
    defaultPrefs: () => env.prefDefaults,
    widths: () => env.widths,
    layoutName: (id) => layoutName(state, env, id),
    shortcuts: () => effectiveShortcuts(options.shortcuts, state.doc.prefs.shortcuts),
    defaultShortcuts: () => baseShortcuts(options.shortcuts),
    reopenable: () => {
      const l = activeLayout(state);
      return [
        ...rootsOf(l)
          .filter((r) => r.place.type === 'floating' && r.place.wasWindow)
          .map((r) => r.id),
        ...(l.closed ?? []).filter((x) => closedHolds(l, x)).map((x) => x.root),
      ];
    },
    reopenSpot: (root) => {
      const l = activeLayout(state);
      const n = l.nodes[root];
      if (n?.kind === 'root') return n.place.type === 'floating' && n.place.wasWindow ? (n.place.window ?? {}) : null;
      const rec = l.closed?.find((x) => x.root === root);
      const r = rec && closedHolds(l, rec) ? rec.nodes[rec.root] : undefined;
      return r?.kind === 'root' && r.place.type === 'floating' ? (r.place.window ?? {}) : null;
    },
    exportDocument: () => state.doc,
    exportLayout: (exportState) => exportLayout(state, env, exportState),
    requestPersistence: () => askPersist(),
    backups: async () => (options.storage?.backups ? options.storage.backups() : []),
    markBackupSeen: async (id) => {
      await options.storage?.markSeen?.(id);
    },
    exportPanels: (ids, opts) => exportPanels(state, ids, opts),
    restorePanels(partial) {
      const r = restorePanels(state, env, partial);
      setState(r.state, { type: 'system', reason: 'restore' });
      for (const p of r.placed) announce({ key: 'restore.placed', params: p });
      return r.placed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopWatching?.();
      stopRetry?.();
      listeners.clear();
      events.clear();
      // What is still to be saved, a gesture under way included, goes out now; after a save under way, if there is one.
      void work();
    },
  };
  return Object.setPrototypeOf(dock, DOCK_PROTOTYPE) as Dock;
}

export type { CommandType };
