// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/solid-1: the adapter of tessellae for Solid 1 (for Solid 2,
 * `@tessellae/solid`). The dock gives each panel a node and Solid paints into
 * it with `Portal`, so panels live in the app's tree and see its contexts.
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
import {
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  ErrorBoundary,
  For,
  mergeProps,
  on,
  onCleanup,
  onMount,
  splitProps,
  Suspense,
  untrack,
  useContext,
  type Accessor,
  type Component,
  type JSX,
} from 'solid-js';
import { clearDelegatedEvents, delegateEvents, DelegatedEvents, Dynamic, isServer, Portal, render } from 'solid-js/web';

/** The options of the dock. `lang` and `messages` change at once, and functions are always the latest; the rest is read when it mounts. */
export interface DockOptions
  extends AdapterOptions<Component, Component, (group: Id, dock: Dock) => JSX.Element, (instance: Id, dock: Dock) => JSX.Element> {
  /** What a panel shows while it waits for a component (`lazy`) or for a resource. Nothing by default. */
  readonly loading?: JSX.Element;
}

/** The dock's options, and the attributes of its element. */
export interface TessellaeDockProps extends DockOptions, Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof DockOptions | 'children' | 'ref'> {
  /** From `createDock`. The app keeps it and closes it: unmounting the component leaves it as it is. */
  readonly dock: Dock;
}

type Item = PaintItem<Component, Component>;

const PanelCtx = createContext<PanelView>();

/** Says that what is next to it has been painted. */
const Painted: Component<{ readonly done: () => void }> = (props) => {
  onMount(() => props.done());
  return null;
};

/** Content with its own error and waiting boundaries: neither reaches the dock or the app. */
const Guarded: Component<{ readonly item: Pick<Item, 'done' | 'fail'>; readonly loading: JSX.Element; readonly children: JSX.Element }> = (props) => {
  const painted = (): JSX.Element => createComponent(Painted, { done: props.item.done });
  return createComponent(ErrorBoundary, {
    fallback(error: unknown) {
      // Not while Solid is in the middle of it.
      queueMicrotask(() => props.item.fail(error));
      return null;
    },
    get children() {
      return createComponent(Suspense, {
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
      return createComponent(PanelCtx.Provider, {
        value: item.panel,
        get children() {
          return createComponent(item.component, {});
        },
      });
    case 'icon':
      return createComponent(item.icon, {});
    case 'header':
      return untrack(() => options.headerActions)?.(item.group, dock);
    case 'entry':
      return untrack(() => options.entryActions)?.(item.instance, dock);
    case 'empty':
      return untrack(() => options.empty)?.(item.group, dock);
  }
}

/** Solid 1 hears clicks and the like in the page's document only: in a separate window they must be heard there too (`diseno-adaptadores.md`, hueco 10). */
const listenIn = (doc: Document): void => delegateEvents([...DelegatedEvents], doc);

/** The whole dock, on a `<div>` with the attributes given. */
export function TessellaeDock(props: TessellaeDockProps): JSX.Element {
  const [own, given, rest] = splitProps(props, ['dock', 'loading'], optionNames as (keyof AdapterOptions<unknown>)[]);
  const options = mergeProps(given, {
    windowSetup(win: Window) {
      listenIn(win.document);
      const undo = untrack(() => given.windowSetup)?.(win);
      return () => {
        clearDelegatedEvents(win.document);
        undo?.();
      };
    },
  }) as DockOptions;
  const [items, setItems] = createSignal<readonly Item[]>([]);
  let el: HTMLDivElement | undefined;
  let mounter: Mounter | null = null;

  // A memo: another reading of the same dock must not mount it again.
  createEffect(
    on(
      createMemo(() => own.dock),
      (dock) => {
        const list = createItemList<Component, Component>();
        const stop = list.subscribe(() => setItems(list.get()));
        const m = createMounter(dock, () => options, list.paint);
        mounter = m;
        m.mount(el as HTMLDivElement);
        onCleanup(() => {
          mounter = null;
          m.unmount();
          stop();
        });
      },
    ),
  );
  createEffect(on(() => [given.lang, given.messages, given.panels], () => mounter?.update(), { defer: true }));

  return [
    createComponent(Dynamic, mergeProps({ component: 'div' as const, ref: (e: HTMLDivElement) => (el = e) }, rest)),
    createComponent(For, {
      get each() {
        return items();
      },
      children: (item: Item) =>
        createComponent(Portal, {
          mount: item.host,
          // Solid's own box, between the panel's node and the content, does not count for the layout.
          ref: (box: HTMLDivElement) => (box.style.display = 'contents'),
          get children() {
            return createComponent(Guarded, {
              item,
              get loading() {
                return own.loading;
              },
              get children() {
                return content(item, () => own.dock, options);
              },
            });
          },
        }),
    }),
  ] as unknown as JSX.Element;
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
  const view = useContext(PanelCtx) as PanelView<S> | undefined;
  if (!view) throw new Error('tessellae: usePanel() works only inside a panel of a dock');
  const { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail } = view;
  const [snap, setSnap] = createSignal(view.snapshot());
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
    onClose: (ask) => onCleanup(view.onClose(ask)),
    onBeforeMove: (fn) => onCleanup(view.onBeforeMove(fn)),
    onAfterMove: (fn) => onCleanup(view.onAfterMove(fn)),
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
  const [changes, setChanges] = createSignal(0);
  const now = createMemo(() => current(dock));
  if (!isServer) createMemo(() => onCleanup(watchDock(now(), () => setChanges((n) => n + 1))));
  return createMemo(() => {
    changes();
    return select(now(), selector, equal);
  });
}

/** Hear one of the dock's events until the component goes. */
export function useDockEvent<K extends DockEventName>(dock: Dock | Accessor<Dock>, name: K, fn: (payload: DockEvents[K]) => void): void {
  createEffect(on(createMemo(() => current(dock)), (d) => onCleanup(onDockEvent(d, name, fn))));
}

/** The dock whose layouts it opens, and the attributes of its element. */
export interface LayoutButtonProps extends Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'children' | 'ref'> {
  readonly dock: Dock;
}

/** The Layout button, anywhere in the app: a `<span>` with the attributes given, and the button in it while the dock is mounted. */
export function LayoutButton(props: LayoutButtonProps): JSX.Element {
  const [own, rest] = splitProps(props, ['dock']);
  let el: HTMLSpanElement | undefined;
  createEffect(on(createMemo(() => own.dock), (dock) => onCleanup(placeLayoutButton(dock, el as HTMLSpanElement))));
  return createComponent(Dynamic, mergeProps({ component: 'span' as const, ref: (e: HTMLSpanElement) => (el = e) }, rest));
}

/**
 * `create` for one panel type, painted in a Solid root of its own: for
 * plug-ins, and for panels of several frameworks in one dock. It does not see
 * the app's contexts.
 */
export function panel(component: Component, options: { readonly loading?: () => JSX.Element } = {}): NonNullable<DomPanelType['create']> {
  return createFor<Component>(component, (item) => {
    const { panel: view } = item as Extract<Item, { kind: 'panel' }>;
    const follow = (): void => {
      if (item.host.ownerDocument !== document) listenIn(item.host.ownerDocument);
    };
    follow();
    const stop = view.onAfterMove(follow);
    const dispose = render(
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
    return () => {
      stop();
      dispose();
    };
  });
}

export type { Selector };
