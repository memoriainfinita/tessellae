// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/dom/adapter: what the framework adapters share, for anyone to
 * write one for another framework (`diseno-adaptadores.md`, M).
 *
 * An adapter says how its framework paints one item (a panel, a slot of a
 * header, an empty state, an icon) into a node the dock gives, and calls
 * `done()` once it is there. Everything else is here: which component goes
 * where, options that change while mounted, what a panel sees of the dock.
 */
import type { Dock, DockEventName, DockEvents, DockState, Id, Text } from '@tessellae/core';
import { mountDock, onMounted, type DockIcon, type MountedDock, type MountOptions } from './mount.ts';
import type { Decorations, DomPanelType, MoveInfo, PanelContext, PanelHandle, TitleOptions } from './types.ts';

/** What a panel's component may know of its panel, and change. */
export interface PanelView<S = unknown> {
  readonly instance: Id;
  readonly dock: Dock;
  /** Aborted when this content goes. */
  readonly signal: AbortSignal;
  /** The saved state and whether the panel is shown, as they are now. The same object until one changes. */
  snapshot(): PanelSnapshot<S>;
  subscribe(listener: () => void): () => void;
  /**
   * Replace the saved state. A plain copy is saved, so a reactive object of the
   * framework may be given; nothing happens when it says the same as before.
   */
  setState(state: S | undefined): void;
  /** Title from the app, or `null` for the type's name. A name given by the user wins. */
  setTitle(title: Text | null, options?: TitleOptions): void;
  setIcon(icon: string | null): void;
  setDecorations(decorations: Decorations): void;
  /** The content cannot go on: the failure panel takes its place, with «Try again». */
  fail(error: unknown): void;
  /** Asked before a document closes; one `false` keeps it open. Returns the function that stops asking. */
  onClose(ask: () => boolean | Promise<boolean>): () => void;
  /** Before and after a move that reloads iframes. */
  onBeforeMove(fn: (info: MoveInfo) => void): () => void;
  onAfterMove(fn: (info: MoveInfo) => void): () => void;
}

/** What changes in a panel: a new object each time. */
export interface PanelSnapshot<S = unknown> {
  readonly state: S | undefined;
  readonly visible: boolean;
}

interface PaintBase {
  /** Unique, for lists. */
  readonly key: number;
  /** The node to paint into. */
  readonly host: HTMLElement;
  /** The framework has painted it. */
  done(): void;
  /** Painting failed, now or later. */
  fail(error: unknown): void;
}

/** One thing for the framework to paint into `host`. `C`: a panel's component; `I`: an icon. */
export type PaintItem<C, I = unknown> =
  | (PaintBase & { readonly kind: 'panel'; readonly component: C; readonly panel: PanelView })
  /** The app's actions in the header of a group (`headerActions`), or its empty state (`empty`). */
  | (PaintBase & { readonly kind: 'header' | 'empty'; readonly group: Id })
  /** The app's actions in the header of a panel of a stack (`entryActions`). */
  | (PaintBase & { readonly kind: 'entry'; readonly instance: Id })
  /** An icon, painted once out of the page; the dock gets copies. */
  | (PaintBase & { readonly kind: 'icon'; readonly icon: I });

/** Paints an item; returns what removes it. */
export type Paint<C, I = unknown> = (item: PaintItem<C, I>) => () => void;

type PassedOn = Exclude<keyof MountOptions, 'content' | 'icons' | 'dockIcons' | 'headerActions' | 'entryActions' | 'empty'>;

/** Options that go to `mountDock` as they are; `undefined` is the same as not given. */
export type PassedOptions = { readonly [K in PassedOn]?: MountOptions[K] | undefined };

/** The options of `mountDock` for an adapter: content as its framework writes it. `C`: components of panels; `I`: icons; `H`, `E`, `M`: the slots. */
export interface AdapterOptions<C, I = unknown, H = unknown, E = H, M = H> extends PassedOptions {
  /**
   * Component of each panel type, by the type's id. A panel keeps the one it
   * was created with: a new map counts for panels created from then on.
   */
  readonly panels?: Readonly<Record<Id, C>> | undefined;
  /** Icons by name, for `setIcon`. Painted once, as decoration. */
  readonly icons?: Readonly<Record<string, I>> | undefined;
  /** The dock's own icons, replacing its characters. Painted once, as decoration. */
  readonly dockIcons?: Readonly<Partial<Record<DockIcon, I>>> | undefined;
  /** The app's actions in the header of each group. */
  readonly headerActions?: H | undefined;
  /** The app's actions in the header of each panel of a stack (accordion). */
  readonly entryActions?: E | undefined;
  /** The app's own empty state, for a group or for a whole dock. */
  readonly empty?: M | undefined;
  /** Called each time the dock is mounted, with its handle. */
  readonly onMount?: ((mounted: MountedDock) => void) | undefined;
}

type AnyOptions<C, I> = AdapterOptions<C, I>;

/** Every option, checked against the type: one added to `mountDock` does not compile until it is here. */
const OPTION_NAMES: Readonly<Record<keyof AdapterOptions<unknown>, true>> = {
  panels: true,
  icons: true,
  dockIcons: true,
  headerActions: true,
  entryActions: true,
  empty: true,
  onMount: true,
  messages: true,
  lang: true,
  stackHeadingLevel: true,
  renderers: true,
  print: true,
  onError: true,
  onAnnounce: true,
  entry: true,
  windowSetup: true,
  exportName: true,
  exportState: true,
  hiddenPrefs: true,
  board: true,
};

/** Names of the options of a dock, for components that take them as props next to those of their element. */
export const optionNames = Object.keys(OPTION_NAMES) as readonly (keyof AdapterOptions<unknown>)[];

/** Take the dock's options apart from the rest of a component's props, which go to its element. */
export function splitProps<P extends object, K extends string = never>(
  props: P,
  also: readonly K[] = [],
): [options: Pick<P, Extract<keyof P, keyof AdapterOptions<unknown>>>, rest: Omit<P, keyof AdapterOptions<unknown> | K>] {
  const options: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (Object.hasOwn(OPTION_NAMES, k)) options[k] = v;
    else if (!(also as readonly string[]).includes(k)) rest[k] = v;
  }
  return [options, rest] as never;
}

let keys = 0;

// ---------------------------------------------------------------- plain data

const isPlain = (v: object): boolean => {
  const p = Object.getPrototypeOf(v) as unknown;
  return p === null || p === Object.prototype || Object.getPrototypeOf(p) === null;
};

/**
 * A plain copy of saved state: objects, arrays, maps and sets are copied, what
 * a framework wraps in a `Proxy` comes out of it, and the rest stays as it is.
 * A `Proxy` cannot be stored (`diseno-adaptadores.md`, hueco 4).
 */
export function plain<T>(value: T): T {
  const seen = new Map<object, unknown>();
  const copy = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    const had = seen.get(v);
    if (had) return had;
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      for (const x of v) out.push(copy(x));
      return out;
    }
    if (v instanceof Map) {
      const out = new Map<unknown, unknown>();
      seen.set(v, out);
      for (const [k, x] of v) out.set(copy(k), copy(x));
      return out;
    }
    if (v instanceof Set) {
      const out = new Set<unknown>();
      seen.set(v, out);
      for (const x of v) out.add(copy(x));
      return out;
    }
    if (!isPlain(v)) return v;
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const k of Object.keys(v)) out[k] = copy((v as Record<string, unknown>)[k]);
    return out;
  };
  return copy(value) as T;
}

/** Same content, looking inside plain objects and arrays; functions and anything else by identity. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameContent(x, b[i]));
  if (Array.isArray(b) || !isPlain(a) || !isPlain(b)) return false;
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length &&
    ka.every((k) => Object.hasOwn(b, k) && sameContent((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}

/** Same items one by one: the default for what a selector returns, so one that makes a new list each time still works. */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b) || !(Array.isArray(a) || (isPlain(a) && isPlain(b)))) return false;
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length &&
    ka.every((k) => Object.hasOwn(b, k) && Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}

// ---------------------------------------------------------------- reading the dock

/** What an app reads of a dock: from its state, and from the dock itself (`status`, `history.canUndo()`, the queries). */
export type Selector<T> = (state: DockState, dock: Dock) => T;

/** Hear everything a selector may read: changes of state, and of `status`. */
export function watchDock(dock: Dock, listener: () => void): () => void {
  const a = dock.subscribe(() => listener());
  const b = dock.events.on('status', () => listener());
  return () => {
    a();
    b();
  };
}

/** A part of the state that keeps its identity while it says the same: `shallowEqual`, or what `equal` decides. */
export function createSelection<T>(): (dock: Dock, selector: Selector<T>, equal?: (a: T, b: T) => boolean) => T {
  let last: { readonly value: T } | undefined;
  return (dock, selector, equal = shallowEqual) => {
    const value = selector(dock.state, dock);
    if (last && equal(last.value, value)) return last.value;
    last = { value };
    return value;
  };
}

/** Listen to a dock's event; returns the function that stops. */
export function onDockEvent<K extends DockEventName>(dock: Dock, name: K, fn: (payload: DockEvents[K]) => void): () => void {
  return dock.events.on(name, fn);
}

/** Keep a Layout button in `slot` while the dock is mounted; returns the function that takes it away. */
export function placeLayoutButton(dock: Dock, slot: HTMLElement): () => void {
  return onMounted(dock, (m) => {
    const b = m.layoutButton();
    slot.append(b);
    return () => b.remove();
  });
}

// ---------------------------------------------------------------- panels

/** A panel as its component sees it, and the handle the dock keeps. */
function panelOf(ctx: PanelContext): { view: PanelView; handle: PanelHandle } {
  const { dock, instance } = ctx;
  const listeners = new Set<() => void>();
  const asks = new Set<() => boolean | Promise<boolean>>();
  const before = new Set<(info: MoveInfo) => void>();
  const after = new Set<(info: MoveInfo) => void>();
  let snap: PanelSnapshot = { state: ctx.state, visible: true };
  const update = (next: Partial<PanelSnapshot>): void => {
    snap = { ...snap, ...next };
    for (const l of [...listeners]) l();
  };
  const stop = dock.subscribe((now) => {
    const inst = now.doc.instances[instance];
    if (inst && inst.state !== snap.state) update({ state: inst.state });
  });
  ctx.signal.addEventListener('abort', stop, { once: true });

  const add = <T>(set: Set<T>, fn: T): (() => void) => {
    set.add(fn);
    return () => set.delete(fn);
  };
  const view: PanelView = {
    instance,
    dock,
    signal: ctx.signal,
    snapshot: () => snap,
    subscribe: (l) => add(listeners, l),
    setState(state) {
      const next = plain(state);
      if (!sameContent(next, dock.state.doc.instances[instance]?.state)) ctx.setState(next);
    },
    setTitle: (title, options) => ctx.setTitle(title, options),
    setIcon: (icon) => ctx.setIcon(icon),
    setDecorations: (d) => ctx.setDecorations(d),
    fail: (error) => ctx.fail(error),
    onClose: (ask) => add(asks, ask),
    onBeforeMove: (fn) => add(before, fn),
    onAfterMove: (fn) => add(after, fn),
  };
  const handle: PanelHandle = {
    visible: (visible) => update({ visible }),
    beforeMove: (info) => {
      for (const fn of [...before]) fn(info);
    },
    afterMove: (info) => {
      for (const fn of [...after]) fn(info);
    },
    close() {
      const waiting: Promise<boolean>[] = [];
      for (const ask of [...asks]) {
        const answer = ask();
        if (answer === false) return false;
        if (typeof answer === 'object') waiting.push(answer);
      }
      if (!waiting.length) return true;
      return Promise.all(waiting).then((all) => !all.includes(false));
    },
  };
  return { view, handle };
}

/**
 * A `create` that paints a component. It is done when the framework has painted
 * it, not before: what looks for the content then finds it.
 */
export function createFor<C>(component: C, paint: Paint<C, never>): NonNullable<DomPanelType['create']> {
  return (ctx) =>
    new Promise<PanelHandle>((resolve) => {
      const { view, handle } = panelOf(ctx);
      let undo: (() => void) | undefined;
      let gone = false;
      // The signal covers every way out: closed, failed or unmounted, also before it was painted.
      ctx.signal.addEventListener(
        'abort',
        () => {
          gone = true;
          undo?.();
        },
        { once: true },
      );
      const u = paint({
        kind: 'panel',
        key: ++keys,
        host: ctx.host,
        component,
        panel: view,
        done: () => resolve(handle),
        fail: (error) => ctx.fail(error),
      });
      undo = u;
      if (gone) u();
    });
}

// ---------------------------------------------------------------- live options

/** The options that go to `mountDock` as they are: functions are read each time they are needed, the rest once. */
export function passOn(options: () => PassedOptions): MountOptions {
  const { lang, messages, stackHeadingLevel, renderers, exportName, hiddenPrefs, board } = options();
  const passed: PassedOptions = {
    lang,
    messages,
    stackHeadingLevel,
    renderers,
    exportName,
    hiddenPrefs,
    board,
    get print() {
      return options().print;
    },
    get onError() {
      return options().onError;
    },
    get onAnnounce() {
      return options().onAnnounce;
    },
    get entry() {
      return options().entry;
    },
    get windowSetup() {
      return options().windowSetup;
    },
    get exportState() {
      return options().exportState;
    },
  };
  return passed as MountOptions;
}

/**
 * Keep the language and the texts of a mounted dock as the options say; returns
 * what to call when they may have changed. Texts are compared by what they say,
 * so a new object with the same ones does nothing (hueco 14).
 */
export function followTexts(handle: MountedDock, options: () => Pick<PassedOptions, 'lang' | 'messages'>): () => void {
  let { lang, messages } = options();
  return () => {
    const now = options();
    const newTexts = !sameContent(now.messages, messages);
    if (now.lang !== lang) handle.setLanguage(now.lang ?? (globalThis.document.documentElement.lang || 'en'), newTexts ? (now.messages ?? {}) : undefined);
    else if (newTexts) handle.setMessages(now.messages ?? {});
    ({ lang, messages } = now);
  };
}

// ---------------------------------------------------------------- the whole dock

/** A list of items for frameworks that paint from a tree: each change is a new array. */
export interface ItemList<C, I = unknown> {
  readonly paint: Paint<C, I>;
  get(): readonly PaintItem<C, I>[];
  subscribe(listener: () => void): () => void;
}

/** A list of what to paint, for frameworks that paint from a list. */
export function createItemList<C, I = unknown>(): ItemList<C, I> {
  let items: readonly PaintItem<C, I>[] = [];
  const listeners = new Set<() => void>();
  const set = (next: readonly PaintItem<C, I>[]): void => {
    items = next;
    for (const l of [...listeners]) l();
  };
  return {
    paint(item) {
      set([...items, item]);
      return () => {
        if (items.includes(item)) set(items.filter((x) => x !== item));
      };
    },
    get: () => items,
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

/** Mounts a dock for a framework, and keeps up with its options. */
export interface Mounter {
  /** Mount into the app's own element: the dock's styles hang from an attribute, so the framework may rewrite its class. */
  mount(node: HTMLElement): void;
  /** The options may have changed: language and texts at once, components for the panels still without one. */
  update(): void;
  unmount(): void;
}

/**
 * @param options Read each time it is needed, so functions are always the latest.
 * @param paint Paints one item with the framework.
 */
export function createMounter<C, I = unknown>(dock: Dock, options: () => AnyOptions<C, I>, paint: Paint<C, I>): Mounter {
  let handle: MountedDock | null = null;
  let cancel: (() => void) | null = null;
  let texts = (): void => {};
  let panels: AnyOptions<C, I>['panels'];

  const report = (error: unknown, node: Node): void => {
    const { onError } = options();
    if (onError) onError(error);
    else node.ownerDocument?.defaultView?.console.error(error);
  };

  /** A slot the app fills; a failure empties it and the dock goes on (hueco 8). */
  const slot =
    (make: (base: PaintBase, id: Id) => PaintItem<C, I>) =>
    (id: Id, place: HTMLElement, showDefault?: () => void): (() => void) => {
      // A node of its own, with no box: the dock may empty the place at once, and the framework take its nodes away later.
      const host = place.ownerDocument.createElement('div');
      host.style.display = 'contents';
      place.append(host);
      let undo: (() => void) | undefined;
      let gone = false;
      const stop = (): void => {
        if (gone) return;
        gone = true;
        host.remove();
        undo?.();
      };
      undo = paint(
        make(
          {
            key: ++keys,
            host,
            done: () => {},
            fail: (error) => {
              if (gone) return;
              stop();
              showDefault?.();
              report(error, host);
            },
          },
          id,
        ),
      );
      if (gone) undo();
      return stop;
    };
  const header = slot((base, group) => ({ ...base, kind: 'header', group }));
  const entry = slot((base, instance) => ({ ...base, kind: 'entry', instance }));
  const empty = slot((base, group) => ({ ...base, kind: 'empty', group }));

  /**
   * Icons are painted once, out of the page, and the dock gets copies: it makes
   * and drops them as it paints, and they are only decoration (hueco 9).
   */
  const paintIcons = (doc: Document, ready: (icons: Map<I, () => Element>) => void): (() => void) => {
    const { icons, dockIcons } = options();
    const all = new Set<I>([...Object.values(icons ?? {}), ...Object.values(dockIcons ?? {})] as I[]);
    const made = new Map<I, () => Element>();
    const undo: (() => void)[] = [];
    let left = all.size;
    let over = false;
    const finish = (): void => {
      if (over) return;
      over = true;
      for (const u of undo.splice(0)) u();
    };
    if (!left) ready(made);
    for (const icon of all) {
      const host = doc.createElement('span');
      let counted = false;
      const count = (): void => {
        if (counted || over) return;
        counted = true;
        const copy = host.cloneNode(true) as HTMLElement;
        const only = copy.childNodes.length === 1 ? copy.firstElementChild : null;
        made.set(icon, () => (only ?? copy).cloneNode(true) as Element);
        if (--left) return;
        finish();
        ready(made);
      };
      const u = paint({
        kind: 'icon',
        key: ++keys,
        host,
        icon,
        done: count,
        fail: (error) => {
          report(error, host);
          count();
        },
      });
      if (over) u();
      else undo.push(u);
    }
    return finish;
  };

  const named = (given: Readonly<Record<string, I | undefined>> | undefined, made: Map<I, () => Element>): Record<string, () => Element> | undefined =>
    given && Object.fromEntries(Object.entries(given).flatMap(([name, icon]) => {
      const fn = made.get(icon as I);
      return fn ? [[name, fn]] : [];
    }));

  const start = (node: HTMLElement, made: Map<I, () => Element>): void => {
    const first = options();
    panels = first.panels;
    const icons = named(first.icons, made);
    const dockIcons = named(first.dockIcons, made);
    const content: { readonly [K in keyof MountOptions]: MountOptions[K] | undefined } = {
      content(type) {
        const p = options().panels;
        const component = p && Object.hasOwn(p, type.id) ? p[type.id] : undefined;
        return component === undefined ? null : createFor(component, paint as Paint<C, never>);
      },
      icons,
      dockIcons,
      get headerActions() {
        return options().headerActions === undefined ? undefined : header;
      },
      get entryActions() {
        return options().entryActions === undefined ? undefined : entry;
      },
      get empty() {
        return options().empty === undefined ? undefined : empty;
      },
    };
    handle = mountDock(dock, node, Object.defineProperties(passOn(options), Object.getOwnPropertyDescriptors(content)));
    texts = followTexts(handle, options);
    first.onMount?.(handle);
  };

  return {
    mount(node) {
      let over = false;
      let stop: (() => void) | undefined;
      cancel = () => {
        over = true;
        stop?.();
      };
      stop = paintIcons(node.ownerDocument, (made) => {
        if (!over) start(node, made);
      });
      if (over) stop();
    },
    update() {
      if (!handle) return;
      const now = options();
      texts();
      if (now.panels !== panels) {
        panels = now.panels;
        handle.refreshContent();
      }
    },
    unmount() {
      cancel?.();
      cancel = null;
      const h = handle;
      handle = null;
      h?.dispose();
    },
  };
}

export type { Decorations, DockIcon, MountedDock, MoveInfo, TitleOptions };
