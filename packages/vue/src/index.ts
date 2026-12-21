// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/vue: the Vue adapter of tessellae. The dock gives each panel a
 * node and Vue paints into it with `Teleport`, so panels live in the app's
 * tree and see what it provides.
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
import type { DomPanelType, MountedDock, MoveInfo } from '@tessellae/dom';
import {
  createApp,
  defineComponent,
  h,
  inject,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onErrorCaptured,
  onMounted,
  onScopeDispose,
  provide,
  readonly,
  shallowRef,
  Teleport,
  toValue,
  watch,
  type App,
  type Component,
  type InjectionKey,
  type MaybeRefOrGetter,
  type PropType,
  type ShallowRef,
  type SlotsType,
  type VNode,
} from 'vue';

/** The options of the dock, the props of `TessellaeDock`. The slots go as slots: `header-actions`, `entry-actions` and `empty`. */
export type DockOptions = Omit<AdapterOptions<Component, Component>, 'headerActions' | 'entryActions' | 'empty' | 'onMount'>;

type Item = PaintItem<Component, Component>;

const PANEL: InjectionKey<PanelView> = Symbol('tessellae panel');

/**
 * The failures that leave a panel unpainted: of `setup`, of painting, of an
 * async component and of the hooks of making and updating. Those of events and
 * watchers go the app's own way. In a production build the reason is a link
 * that ends in its code.
 */
const PAINTING = new Set(['setup function', 'render function', 'async component loader', 'component update', '0', '1', '13', '15']);
const HOOKS = new Set(['bc', 'c', 'bm', 'm', 'bu', 'u', 'sp']);
const HOOK_NAMES = /^(beforeCreate|created|beforeMount|mounted|beforeUpdate|updated|serverPrefetch) hook$/;

function leavesUnpainted(info: string): boolean {
  const code = /#runtime-(\w+)$/.exec(info)?.[1];
  return code ? PAINTING.has(code) || HOOKS.has(code) : PAINTING.has(info) || HOOK_NAMES.test(info);
}

/** One thing painted: provides its panel, keeps its failures, and says when it is there. */
const Guarded = defineComponent({
  name: 'TessellaePainted',
  props: { item: { type: Object as PropType<Item>, required: true } },
  setup(props, { slots }) {
    const { item } = props;
    const failed = shallowRef(false);
    if (item.kind === 'panel') provide(PANEL, item.panel);
    onErrorCaptured((error, _instance, info) => {
      if (!leavesUnpainted(info)) return undefined;
      failed.value = true;
      item.fail(error);
      return false;
    });
    onMounted(() => {
      if (!failed.value) item.done();
    });
    return () => (failed.value ? null : slots.default?.());
  },
});

/** An app's slot, called while painting so that its errors stay in its own. */
const Slot = defineComponent({
  name: 'TessellaeSlot',
  props: { paint: { type: Function as PropType<() => VNode[] | undefined>, required: true } },
  setup: (props) => () => props.paint(),
});

const any = { type: null as unknown as PropType<never>, default: undefined };
type OptionProps = { [K in keyof DockOptions]-?: { type: PropType<DockOptions[K]>; default: undefined } };

/** Every option is a prop, but the slots and the `mount` event. `onError` too, to know whether anyone listens: `@error` works all the same. */
const optionProps = Object.fromEntries(
  optionNames.filter((name) => !['headerActions', 'entryActions', 'empty', 'onMount'].includes(name)).map((name) => [name, any]),
) as unknown as OptionProps;

/** The whole dock, on a `<div>` with the attributes given. */
export const TessellaeDock = defineComponent({
  name: 'TessellaeDock',
  inheritAttrs: false,
  props: {
    /** From `createDock`. The app keeps it and closes it: unmounting the component leaves it as it is. */
    dock: { type: Object as PropType<Dock>, required: true as const },
    ...optionProps,
  },
  emits: {
    /** Each time the dock is mounted, with its handle. */
    mount: (_mounted: MountedDock) => true,
  },
  slots: Object as SlotsType<{
    /** The app's actions in the header of each group. */
    'header-actions'?: { group: Id; dock: Dock };
    /** The app's actions in the header of each panel of a stack (accordion). */
    'entry-actions'?: { instance: Id; dock: Dock };
    /** The app's own empty state, for a group or for a whole dock. */
    empty?: { group: Id; dock: Dock };
  }>,
  setup(props, { attrs, emit, slots }) {
    const el = shallowRef<HTMLElement | null>(null);
    const items = shallowRef<readonly Item[]>([]);
    let mounter: Mounter | null = null;
    let stop = (): void => {};

    const options = (): AdapterOptions<Component, Component> => ({
      ...(props as unknown as DockOptions),
      headerActions: slots['header-actions'],
      entryActions: slots['entry-actions'],
      empty: slots.empty,
      onMount: (m) => emit('mount', m),
    });
    const mount = (): void => {
      if (mounter || !el.value) return;
      const list = createItemList<Component, Component>();
      stop = list.subscribe(() => (items.value = list.get()));
      mounter = createMounter(props.dock, options, list.paint);
      mounter.mount(el.value);
    };
    const unmount = (): void => {
      const m = mounter;
      mounter = null;
      m?.unmount();
      stop();
    };
    onMounted(mount);
    // `<KeepAlive>` keeps the element out of the page: it counts as unmounting (`diseno-adaptadores.md`, L).
    onActivated(mount);
    onDeactivated(unmount);
    onBeforeUnmount(unmount);
    watch(
      () => props.dock,
      () => {
        unmount();
        mount();
      },
      { flush: 'post' },
    );
    watch(
      () => [props.lang, props.messages, props.panels],
      () => mounter?.update(),
      { flush: 'post' },
    );

    const content = (item: Item): VNode => {
      switch (item.kind) {
        case 'panel':
          return h(item.component);
        case 'icon':
          return h(item.icon);
        case 'header':
          return h(Slot, { paint: () => slots['header-actions']?.({ group: item.group, dock: props.dock }) });
        case 'entry':
          return h(Slot, { paint: () => slots['entry-actions']?.({ instance: item.instance, dock: props.dock }) });
        case 'empty':
          return h(Slot, { paint: () => slots.empty?.({ group: item.group, dock: props.dock }) });
      }
    };
    return () => [
      h('div', { ...attrs, ref: el }),
      ...items.value.map((item) => h(Teleport, { key: item.key, to: item.host }, [h(Guarded, { item }, { default: () => content(item) })])),
    ];
  },
});

/** The panel a component is in. */
export interface Panel<S = unknown>
  extends Pick<PanelView<S>, 'instance' | 'dock' | 'signal' | 'setState' | 'setTitle' | 'setIcon' | 'setDecorations' | 'fail'> {
  /** The saved state, also when it changes from elsewhere. Change it with `setState`. */
  readonly state: Readonly<ShallowRef<S | undefined>>;
  /** Shown now; hidden panels stay mounted. */
  readonly visible: Readonly<ShallowRef<boolean>>;
  /** Asked before this document closes: `false` keeps it open. With several, one `false` is enough. Stops with the component. */
  onClose(ask: () => boolean | Promise<boolean>): void;
  /** Before and after a move that reloads iframes. Stop with the component. */
  onBeforeMove(fn: (info: MoveInfo) => void): void;
  onAfterMove(fn: (info: MoveInfo) => void): void;
}

/** The panel this component is in, at any depth. Call it in `setup`. Throws outside of one. */
export function usePanel<S = unknown>(): Panel<S> {
  const view = inject(PANEL, null) as PanelView<S> | null;
  if (!view) throw new Error('tessellae: usePanel() works only inside a panel of a dock');
  const { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail } = view;
  const first = view.snapshot();
  const state = shallowRef(first.state) as ShallowRef<S | undefined>;
  const visible = shallowRef(first.visible);
  onScopeDispose(
    view.subscribe(() => {
      const now = view.snapshot();
      state.value = now.state;
      visible.value = now.visible;
    }),
  );
  return {
    instance,
    dock,
    signal,
    setState,
    setTitle,
    setIcon,
    setDecorations,
    fail,
    state: state as Readonly<ShallowRef<S | undefined>>,
    visible: readonly(visible) as Readonly<ShallowRef<boolean>>,
    onClose: (ask) => onScopeDispose(view.onClose(ask)),
    onBeforeMove: (fn) => onScopeDispose(view.onBeforeMove(fn)),
    onAfterMove: (fn) => onScopeDispose(view.onAfterMove(fn)),
  };
}

/**
 * A part of the dock's state, anywhere in the app. It changes only when that
 * part does: compared one level deep, or with `equal`. `dock` may be a ref or
 * a getter; what the selector reads of the app is followed too.
 */
export function useDockState<T>(dock: MaybeRefOrGetter<Dock>, selector: Selector<T>, equal?: (a: T, b: T) => boolean): Readonly<ShallowRef<T>> {
  const select = createSelection<T>();
  const read = (): T => select(toValue(dock), selector, equal);
  const value = shallowRef(read()) as ShallowRef<T>;
  watch(
    () => toValue(dock),
    (d, _before, onCleanup) => {
      value.value = read();
      onCleanup(watchDock(d, () => (value.value = read())));
    },
    { immediate: true, flush: 'sync' },
  );
  watch(read, (now) => (value.value = now), { flush: 'sync' });
  return value;
}

/** Hear one of the dock's events until the component goes. */
export function useDockEvent<K extends DockEventName>(dock: MaybeRefOrGetter<Dock>, name: K, fn: (payload: DockEvents[K]) => void): void {
  watch(
    () => toValue(dock),
    (d, _before, onCleanup) => onCleanup(onDockEvent(d, name, fn)),
    { immediate: true, flush: 'sync' },
  );
}

/** The Layout button, anywhere in the app: a `<span>` with the attributes given, and the button in it while the dock is mounted. */
export const LayoutButton = defineComponent({
  name: 'TessellaeLayoutButton',
  props: { dock: { type: Object as PropType<Dock>, required: true as const } },
  setup(props) {
    const el = shallowRef<HTMLElement | null>(null);
    watch(
      () => [props.dock, el.value] as const,
      ([dock, node], _before, onCleanup) => {
        if (node) onCleanup(placeLayoutButton(dock, node));
      },
      { flush: 'post' },
    );
    return () => h('span', { ref: el });
  },
});

/**
 * `create` for one panel type, painted in a Vue app of its own: for plug-ins,
 * and for panels of several frameworks in one dock. It does not see what the
 * app provides; `setup` may prepare that app (`app.use`, `app.provide`).
 */
export function panel(component: Component, setup?: (app: App) => void): NonNullable<DomPanelType['create']> {
  return createFor<Component>(component, (item) => {
    const app = createApp({ name: 'TessellaePanel', render: () => h(Guarded, { item: item as Item }, { default: () => h(component) }) });
    setup?.(app);
    app.mount(item.host);
    return () => app.unmount();
  });
}

export type { Selector };
