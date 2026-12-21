'use client';
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/react: the React adapter of tessellae. The dock gives each panel
 * a node and React paints into it with a portal, so panels live in the app's
 * tree and see its contexts.
 */
import type { Dock, DockEventName, DockEvents, Id } from '@tessellae/core';
import {
  createFor,
  createItemList,
  createMounter,
  createSelection,
  onDockEvent,
  placeLayoutButton,
  splitProps,
  watchDock,
  type AdapterOptions,
  type Mounter,
  type PaintItem,
  type PanelView,
  type Selector,
} from '@tessellae/dom/adapter';
import type { DomPanelType, MoveInfo } from '@tessellae/dom';
import {
  Component,
  createContext,
  createElement as h,
  Fragment,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';

/** The options of the dock. Functions are always the latest; `lang` and `messages` change at once; the rest is read when it mounts. */
export interface DockOptions
  extends AdapterOptions<ComponentType, ComponentType, (group: Id, dock: Dock) => ReactNode, (instance: Id, dock: Dock) => ReactNode> {
  /** What a panel shows while it waits for a component (`lazy`) or for data. Nothing by default. */
  readonly loading?: ReactNode;
}

/** The dock's options, and the attributes of its element. */
export interface TessellaeDockProps extends DockOptions, Omit<HTMLAttributes<HTMLDivElement>, keyof DockOptions | 'children'> {
  /** From `createDock`. The app keeps it and closes it: unmounting the component leaves it as it is. */
  readonly dock: Dock;
}

type Item = PaintItem<ComponentType, ComponentType>;

/** On the server effects do not run; asking for layout effects there makes React 18 warn. */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

const PanelCtx = createContext<PanelView | null>(null);

interface BoundaryProps {
  readonly onFail: (error: unknown) => void;
  readonly children?: ReactNode;
}

/** Keeps a failure to its panel. */
class Boundary extends Component<BoundaryProps, { readonly failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    this.props.onFail(error);
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/** Says that what is next to it has been painted. */
function Painted({ done }: { readonly done: () => void }): null {
  useBeforePaint(done, [done]);
  return null;
}

/** Content with its own error and waiting boundaries: neither reaches the dock or the app. */
function Guarded({ item, loading, children }: { readonly item: Pick<Item, 'done' | 'fail'>; readonly loading?: ReactNode; readonly children?: ReactNode }): ReactElement {
  const painted = h(Painted, { done: item.done });
  return h(Boundary, { onFail: item.fail }, h(Suspense, { fallback: h(Fragment, null, loading, painted) }, children, painted));
}

/** An app's slot, called as a component so that its errors stay in its boundary. */
function Slot({ render }: { readonly render: () => ReactNode }): ReactNode {
  return render();
}

function content(item: Item, dock: Dock, options: DockOptions): ReactNode {
  switch (item.kind) {
    case 'panel':
      return h(PanelCtx.Provider, { value: item.panel }, h(item.component));
    case 'icon':
      return h(item.icon);
    case 'header':
      return h(Slot, { render: () => options.headerActions?.(item.group, dock) });
    case 'entry':
      return h(Slot, { render: () => options.entryActions?.(item.instance, dock) });
    case 'empty':
      return h(Slot, { render: () => options.empty?.(item.group, dock) });
  }
}

/** The whole dock, on a `<div>` with the attributes given. */
export function TessellaeDock(props: TessellaeDockProps): ReactElement {
  const { dock, loading } = props;
  const [options, attributes] = splitProps(props, ['dock', 'loading']);
  const el = useRef<HTMLDivElement>(null);
  const latest = useRef<DockOptions>(options);
  const mounter = useRef<Mounter | null>(null);
  const [items, setItems] = useState<readonly Item[]>([]);

  useBeforePaint(() => {
    latest.current = options;
    mounter.current?.update();
  });

  useBeforePaint(() => {
    const list = createItemList<ComponentType, ComponentType>();
    const stop = list.subscribe(() => setItems(list.get()));
    const m = createMounter(dock, () => latest.current, list.paint);
    mounter.current = m;
    m.mount(el.current as HTMLDivElement);
    return () => {
      mounter.current = null;
      m.unmount();
      stop();
    };
  }, [dock]);

  return h(
    Fragment,
    null,
    h('div', { ...attributes, ref: el }),
    items.map((item) => createPortal(h(Guarded, { item, loading, children: content(item, dock, options) }), item.host, String(item.key))),
  );
}

/** What `usePanel` may be told: each is always the latest, and stops with the component. */
export interface PanelListeners {
  /** Asked before this document closes: `false` keeps it open. With several, one `false` is enough. */
  readonly onClose?: (() => boolean | Promise<boolean>) | undefined;
  /** Before and after a move that reloads iframes. */
  readonly onBeforeMove?: ((info: MoveInfo) => void) | undefined;
  readonly onAfterMove?: ((info: MoveInfo) => void) | undefined;
}

/** The panel a component is in. */
export interface Panel<S = unknown> extends Pick<PanelView<S>, 'instance' | 'dock' | 'signal' | 'setState' | 'setTitle' | 'setIcon' | 'setDecorations' | 'fail'> {
  /** The saved state, also when it changes from elsewhere. */
  readonly state: S | undefined;
  /** Shown now; hidden panels stay mounted. */
  readonly visible: boolean;
}

/** The panel this component is in, at any depth. Throws outside of one. */
export function usePanel<S = unknown>(listeners: PanelListeners = {}): Panel<S> {
  const view = useContext(PanelCtx) as PanelView<S> | null;
  if (!view) throw new Error('tessellae: usePanel() works only inside a panel of a dock');
  const snap = useSyncExternalStore(view.subscribe, view.snapshot, view.snapshot);
  const latest = useRef(listeners);
  useBeforePaint(() => {
    latest.current = listeners;
  });
  useBeforePaint(() => {
    const stops = [
      view.onClose(() => latest.current.onClose?.() ?? true),
      view.onBeforeMove((info) => latest.current.onBeforeMove?.(info)),
      view.onAfterMove((info) => latest.current.onAfterMove?.(info)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [view]);
  return useMemo(() => {
    const { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail } = view;
    return { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail, state: snap.state, visible: snap.visible };
  }, [view, snap]);
}

/**
 * A part of the dock's state, anywhere in the app. The component paints again
 * only when that part changes: compared one level deep, or with `equal`.
 */
export function useDockState<T>(dock: Dock, selector: Selector<T>, equal?: (a: T, b: T) => boolean): T {
  const [select] = useState(() => createSelection<T>());
  const subscribe = useCallback((listener: () => void) => watchDock(dock, listener), [dock]);
  const get = (): T => select(dock, selector, equal);
  return useSyncExternalStore(subscribe, get, get);
}

/** Hear one of the dock's events while the component is mounted. */
export function useDockEvent<K extends DockEventName>(dock: Dock, name: K, fn: (payload: DockEvents[K]) => void): void {
  const latest = useRef(fn);
  useBeforePaint(() => {
    latest.current = fn;
  });
  useBeforePaint(() => onDockEvent(dock, name, (payload) => latest.current(payload)), [dock, name]);
}

/** The dock whose layouts it opens, and the attributes of its element. */
export interface LayoutButtonProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  readonly dock: Dock;
}

/** The Layout button, anywhere in the app: a `<span>` with the attributes given, and the button in it while the dock is mounted. */
export function LayoutButton({ dock, ...attributes }: LayoutButtonProps): ReactElement {
  const el = useRef<HTMLSpanElement>(null);
  useBeforePaint(() => placeLayoutButton(dock, el.current as HTMLSpanElement), [dock]);
  return h('span', { ...attributes, ref: el });
}

/**
 * `create` for one panel type, painted in a React root of its own: for
 * plug-ins, and for panels of several frameworks in one dock. It does not see
 * the app's contexts.
 */
export function panel(component: ComponentType, options: { readonly loading?: ReactNode } = {}): NonNullable<DomPanelType['create']> {
  return createFor(component, (item) => {
    const root = createRoot(item.host);
    root.render(h(Guarded, { item, loading: options.loading, children: content(item, (item as { panel: PanelView }).panel.dock, {}) }));
    // Not at once: it may be going because of an error React is dealing with.
    return () => queueMicrotask(() => root.unmount());
  });
}

export type { Selector };
