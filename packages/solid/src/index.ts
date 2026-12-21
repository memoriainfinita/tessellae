// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/solid: the adapter of tessellae for Solid 2 (for Solid 1,
 * `@tessellae/solid-1`). The dock gives each panel a node and Solid paints
 * into it with `Portal`, so panels live in the app's tree and see its contexts.
 */
import type { Dock, DockEventName, DockEvents, Id } from '@tessellae/core';
import {
  createFor,
  createItemList,
  createMounter,
  createSelection,
  onDockEvent,
  optionNames,
  placeLayoutButton,
  watchDock,
  type AdapterOptions,
  type Mounter,
  type PaintItem,
  type PanelView,
  type Selector,
} from '@tessellae/dom/adapter';
import type { DomPanelType, MoveInfo } from '@tessellae/dom';
import { dynamic, getDelegatedRoot, Portal, registerDelegatedContainer, render, unregisterDelegatedContainer, type JSX } from '@solidjs/web';
import {
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  Errored,
  For,
  Loading,
  merge,
  omit,
  onCleanup,
  onSettled,
  untrack,
  useContext,
  type Accessor,
  type Component,
} from 'solid-js';

/** The options of the dock. `lang` and `messages` change at once, and functions are always the latest; the rest is read when it mounts. */
export interface DockOptions
  extends AdapterOptions<Component, Component, (group: Id, dock: Dock) => JSX.Element, (instance: Id, dock: Dock) => JSX.Element> {
  /** What a panel shows while it waits for a component (`lazy`) or for data. Nothing by default. */
  readonly loading?: JSX.Element;
}

/** The dock's options, and the attributes of its element. */
export interface TessellaeDockProps extends DockOptions, Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof DockOptions | 'children' | 'ref'> {
  /** From `createDock`. The app keeps it and closes it: unmounting the component leaves it as it is. */
  readonly dock: Dock;
}

type Item = PaintItem<Component, Component>;

const PanelCtx = createContext<PanelView | null>(null);

/** The elements of `TessellaeDock` and `LayoutButton`, made by Solid so that it gives them their attributes. */
const Div = dynamic(() => 'div' as const);
const Span = dynamic(() => 'span' as const);

/** Says that what is next to it has been painted. */
const Painted: Component<{ readonly done: () => void }> = (props) => {
  // After, not within: what waits for it may paint more, and Solid allows nothing new here.
  onSettled(() => queueMicrotask(() => props.done()));
  return null;
};

/** Content with its own error and waiting boundaries: neither reaches the dock or the app. */
const Guarded: Component<{ readonly item: Pick<Item, 'done' | 'fail'>; readonly loading: JSX.Element; readonly children: JSX.Element }> = (props) => {
  const painted = (): JSX.Element => createComponent(Painted, { done: () => props.item.done() });
  return createComponent(Errored, {
    fallback(error: Accessor<unknown>) {
      const e = untrack(error);
      // Not while Solid is in the middle of it.
      queueMicrotask(() => props.item.fail(e));
      return null;
    },
    get children() {
      return createComponent(Loading, {
        get fallback() {
          return [props.loading, painted()];
        },
        get children() {
          return [props.children, painted()];
        },
      });
    },
  });
};

/** Read without following: whatever else changes in the app, what is painted stays. */
function content(item: Item, getDock: () => Dock, options: DockOptions): JSX.Element {
  const dock = untrack(getDock);
  switch (item.kind) {
    case 'panel':
      return createComponent(PanelCtx, {
        value: item.panel,
        get children() {
          return createComponent(item.component, {});
        },
      });
    case 'icon':
      return createComponent(item.icon, {});
    case 'header':
      return options.headerActions?.(item.group, dock);
    case 'entry':
      return options.entryActions?.(item.instance, dock);
    case 'empty':
      return options.empty?.(item.group, dock);
  }
}

/** The whole dock, on a `<div>` with the attributes given. */
export function TessellaeDock(props: TessellaeDockProps): JSX.Element {
  const rest = omit(props, 'dock', 'loading', ...optionNames);
  /** The options as they are when read, without following them: the dock reads them at its own moments. */
  const options: DockOptions = Object.defineProperties(
    {},
    Object.fromEntries(optionNames.map((name) => [name, { enumerable: true, get: () => untrack(() => props[name]) }])),
  );
  const [items, setItems] = createSignal<readonly Item[]>([], { ownedWrite: true });
  let el: HTMLDivElement | undefined;
  let mounter: Mounter | null = null;

  // A memo: another reading of the same dock must not mount it again.
  createEffect(
    createMemo(() => props.dock),
    (dock) => {
      const list = createItemList<Component, Component>();
      const stop = list.subscribe(() => setItems(list.get()));
      const m = createMounter(dock, () => options, list.paint);
      mounter = m;
      m.mount(el as HTMLDivElement);
      return () => {
        mounter = null;
        m.unmount();
        stop();
      };
    },
  );
  createEffect(
    () => [props.lang, props.messages, props.panels],
    () => mounter?.update(),
  );

  return [
    createComponent(Div, merge(rest, { ref: (e: HTMLDivElement) => void (el = e) }) as never),
    createComponent(For as Component<{ readonly each: readonly Item[]; readonly children: (item: Item) => JSX.Element }>, {
      get each() {
        return items();
      },
      children: (item: Item) => {
        // `Portal` listens in its node only if that is outside of the app when it is painted; this one may leave later, to a separate window.
        createEffect(
          () => item.host,
          (host) => {
            const root = getDelegatedRoot(el as HTMLDivElement);
            if (!root) return;
            registerDelegatedContainer(host, root);
            return () => unregisterDelegatedContainer(host, root);
          },
        );
        return createComponent(Portal, {
          mount: item.host,
          get children() {
            return createComponent(Guarded, {
              item,
              get loading() {
                return props.loading;
              },
              get children() {
                return content(item, () => props.dock, options);
              },
            });
          },
        });
      },
    }),
  ];
}

/** The panel a component is in. */
export interface Panel<S = unknown> extends Pick<PanelView<S>, 'instance' | 'dock' | 'signal' | 'setState' | 'setTitle' | 'setIcon' | 'setDecorations' | 'fail'> {
  /** The saved state, also when it changes from elsewhere. */
  readonly state: Accessor<S | undefined>;
  /** Shown now; hidden panels stay mounted. */
  readonly visible: Accessor<boolean>;
  /** Asked before this document closes: `false` keeps it open. With several, one `false` is enough. Stops with the component. */
  onClose(ask: () => boolean | Promise<boolean>): void;
  /** Before and after a move that reloads iframes. Stop with the component. */
  onBeforeMove(fn: (info: MoveInfo) => void): void;
  onAfterMove(fn: (info: MoveInfo) => void): void;
}

/** The panel this component is in, at any depth. Throws outside of one. */
export function usePanel<S = unknown>(): Panel<S> {
  const view = useContext(PanelCtx) as PanelView<S> | null;
  if (!view) throw new Error('tessellae: usePanel() works only inside a panel of a dock');
  const { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail } = view;
  const [snap, setSnap] = createSignal(view.snapshot(), { ownedWrite: true });
  onCleanup(view.subscribe(() => setSnap(view.snapshot())));
  return {
    instance,
    dock,
    signal,
    setState,
    setTitle,
    setIcon,
    setDecorations,
    fail,
    state: createMemo(() => snap().state),
    visible: createMemo(() => snap().visible),
    onClose: (ask) => void onCleanup(view.onClose(ask)),
    onBeforeMove: (fn) => void onCleanup(view.onBeforeMove(fn)),
    onAfterMove: (fn) => void onCleanup(view.onAfterMove(fn)),
  };
}

const current = (dock: Dock | Accessor<Dock>): Dock => (typeof dock === 'function' ? dock() : dock);

/**
 * A part of the dock's state, anywhere in the app. It changes only when that
 * part does: compared one level deep, or with `equal`. `dock` may be an
 * accessor; what the selector reads of the app is followed too.
 */
export function useDockState<T>(dock: Dock | Accessor<Dock>, selector: Selector<T>, equal?: (a: T, b: T) => boolean): Accessor<T> {
  const select = createSelection<T>();
  const [changes, setChanges] = createSignal(0, { ownedWrite: true });
  const now = createMemo(() => current(dock));
  createRenderEffect(now, (d) => {
    const more = (): void => void setChanges((n) => n + 1);
    const stop = watchDock(d, more);
    // What changed between the first reading and now.
    more();
    return stop;
  });
  return createMemo(() => {
    changes();
    return select(now(), selector, equal);
  });
}

/** Hear one of the dock's events until the component goes. */
export function useDockEvent<K extends DockEventName>(dock: Dock | Accessor<Dock>, name: K, fn: (payload: DockEvents[K]) => void): void {
  createEffect(
    createMemo(() => current(dock)),
    (d) => onDockEvent(d, name, fn),
  );
}

/** The dock whose layouts it opens, and the attributes of its element. */
export interface LayoutButtonProps extends Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'children' | 'ref'> {
  readonly dock: Dock;
}

/** The Layout button, anywhere in the app: a `<span>` with the attributes given, and the button in it while the dock is mounted. */
export function LayoutButton(props: LayoutButtonProps): JSX.Element {
  let el: HTMLSpanElement | undefined;
  createEffect(
    createMemo(() => props.dock),
    (dock) => placeLayoutButton(dock, el as HTMLSpanElement),
  );
  return createComponent(Span, merge(omit(props, 'dock'), { ref: (e: HTMLSpanElement) => void (el = e) }) as never);
}

/**
 * `create` for one panel type, painted in a Solid root of its own: for
 * plug-ins, and for panels of several frameworks in one dock. It does not see
 * the app's contexts.
 */
export function panel(component: Component, options: { readonly loading?: () => JSX.Element } = {}): NonNullable<DomPanelType['create']> {
  return createFor<Component>(component, (item) => {
    const { panel: view } = item as Extract<Item, { kind: 'panel' }>;
    return render(
      () =>
        createComponent(Guarded, {
          item,
          get loading() {
            return options.loading?.();
          },
          get children() {
            return content(item as Item, () => view.dock, {});
          },
        }),
      item.host,
    );
  });
}

export type { Selector };
