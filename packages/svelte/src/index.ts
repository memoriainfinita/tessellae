// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/svelte: the Svelte adapter of tessellae. The dock gives each
 * panel a node and Svelte mounts the component there, with the contexts of
 * the component that asked for the dock.
 */
import type { Dock, DockEventName, DockEvents, Id } from '@tessellae/core';
import {
  createFor,
  createMounter,
  createSelection,
  onDockEvent,
  placeLayoutButton,
  watchDock,
  type AdapterOptions,
  type Mounter,
  type Paint,
  type PanelView,
  type Selector,
} from '@tessellae/dom/adapter';
import type { DomPanelType, MoveInfo } from '@tessellae/dom';
import { getAllContexts, getContext, mount, onDestroy, unmount, untrack, type Component } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { createSubscriber } from 'svelte/reactivity';
import { toStore } from 'svelte/store';

/** Props of the component in the header of a group, or in an empty state. */
export interface GroupProps {
  readonly group: Id;
  readonly dock: Dock;
}
/** Props of the component in the header of a panel of a stack (accordion). */
export interface EntryProps {
  readonly instance: Id;
  readonly dock: Dock;
}

/** A component with any exports: Svelte has no other way to say it. */
type Takes<Props extends Record<string, any>> = Component<Props, any, any>;
type Plain = Takes<Record<string, never>> | Takes<any>;

/** The options of the dock. `lang` and `messages` change at once, and functions are always the latest; the rest is read when it mounts. */
export type DockOptions = AdapterOptions<Plain, Plain, Takes<any>, Takes<any>, Takes<any>>;

/** What `createDockAttachment` takes. */
export interface DockAttachmentOptions extends Omit<DockOptions, 'headerActions' | 'entryActions' | 'empty'> {
  /** From `createDock`. The app keeps it and closes it: taking the element away leaves it as it is. Another one takes its place. */
  readonly dock: Dock;
  /** The app's actions in the header of each group: a component with `GroupProps`. */
  readonly headerActions?: Component<{ group: Id; dock: Dock }, any, any> | undefined;
  /** The app's actions in the header of each panel of a stack: a component with `EntryProps`. */
  readonly entryActions?: Component<{ instance: Id; dock: Dock }, any, any> | undefined;
  /** The app's own empty state, for a group or for a whole dock: a component with `GroupProps`. */
  readonly empty?: Component<{ group: Id; dock: Dock }, any, any> | undefined;
}

const PANEL = Symbol('tessellae panel');

type Contexts = Map<unknown, unknown>;

/** Mount the component of each item where the dock says. */
function painter(contexts: Contexts, dock: Dock | null, options: () => Partial<DockAttachmentOptions>): Paint<Plain, Plain> {
  return (item) => {
    const context = new Map(contexts);
    let component: Takes<any> | undefined;
    let props: Record<string, unknown> = {};
    switch (item.kind) {
      case 'panel':
        component = item.component;
        context.set(PANEL, item.panel);
        break;
      case 'icon':
        component = item.icon;
        break;
      case 'header':
        component = options().headerActions;
        props = { group: item.group, dock };
        break;
      case 'entry':
        component = options().entryActions;
        props = { instance: item.instance, dock };
        break;
      case 'empty':
        component = options().empty;
        props = { group: item.group, dock };
        break;
    }
    if (!component) return () => {};
    const what = component;
    let mounted: Record<string, unknown> | undefined;
    try {
      // Not part of whatever effect is running now: it lives until the dock takes it away.
      mounted = untrack(() => mount(what, { target: item.host, props, context }));
      item.done();
    } catch (error) {
      item.fail(error);
    }
    return () => {
      const m = mounted;
      mounted = undefined;
      if (m) void unmount(m);
    };
  };
}

/** Run `fn` with the value of a getter, now and each time it changes, until told to stop: an effect, without Svelte's compiler. */
function follow<T>(get: () => T, fn: (value: T) => void): () => void {
  return toStore(() => ({ value: get() })).subscribe(({ value }) => untrack(() => fn(value)));
}

const current = (dock: Dock | (() => Dock)): Dock => (typeof dock === 'function' ? dock() : dock);

/**
 * The whole dock, for `<div {@attach here}>`. Create it in `<script>`, so that
 * the panels get the contexts of that component. The options go in a function:
 * when what it reads changes, the dock follows without mounting again. Another
 * `dock` takes the place of the first.
 */
export function createDockAttachment(options: () => DockAttachmentOptions): Attachment<HTMLElement> {
  const contexts: Contexts = getAllContexts();
  const now = (): DockAttachmentOptions => untrack(options);
  return (node) =>
    untrack(() => {
      let dock: Dock | null = null;
      let mounter: Mounter | null = null;
      const stop = follow(options, (o) => {
        if (o.dock === dock) {
          mounter?.update();
          return;
        }
        mounter?.unmount();
        dock = o.dock;
        mounter = createMounter(dock, now as () => DockOptions, painter(contexts, dock, now));
        mounter.mount(node);
      });
      return () => {
        stop();
        mounter?.unmount();
      };
    });
}

/** The panel a component is in. Read `state` and `visible` from it, not into variables: they are live. */
export interface Panel<S = unknown>
  extends Pick<PanelView<S>, 'instance' | 'dock' | 'signal' | 'setState' | 'setTitle' | 'setIcon' | 'setDecorations' | 'fail'> {
  /** The saved state, also when it changes from elsewhere. Change it with `setState`. */
  readonly state: S | undefined;
  /** Shown now; hidden panels stay mounted. */
  readonly visible: boolean;
  /** Asked before this document closes: `false` keeps it open. With several, one `false` is enough. Stops with the component. */
  onClose(ask: () => boolean | Promise<boolean>): void;
  /** Before and after a move that reloads iframes. Stop with the component. */
  onBeforeMove(fn: (info: MoveInfo) => void): void;
  onAfterMove(fn: (info: MoveInfo) => void): void;
}

/** The panel this component is in, at any depth. Call it in `<script>`. Throws outside of one. */
export function getPanel<S = unknown>(): Panel<S> {
  const view = getContext<PanelView<S> | undefined>(PANEL);
  if (!view) throw new Error('tessellae: getPanel() works only inside a panel of a dock');
  const { instance, dock, signal, setState, setTitle, setIcon, setDecorations, fail } = view;
  const live = createSubscriber((update) => view.subscribe(update));
  return {
    instance,
    dock,
    signal,
    setState,
    setTitle,
    setIcon,
    setDecorations,
    fail,
    get state() {
      live();
      return view.snapshot().state;
    },
    get visible() {
      live();
      return view.snapshot().visible;
    },
    onClose: (ask) => onDestroy(view.onClose(ask)),
    onBeforeMove: (fn) => onDestroy(view.onBeforeMove(fn)),
    onAfterMove: (fn) => onDestroy(view.onAfterMove(fn)),
  };
}

/**
 * A part of the dock's state, anywhere in the app, in `current`. It changes
 * only when that part does: compared one level deep, or with `equal`. `dock`
 * may be a function; what the selector reads of the app is followed too.
 */
export function useDockState<T>(dock: Dock | (() => Dock), selector: Selector<T>, equal?: (a: T, b: T) => boolean): { readonly current: T } {
  const select = createSelection<T>();
  const live = new WeakMap<Dock, () => void>();
  const subscriber = (d: Dock): (() => void) =>
    createSubscriber((update) => {
      // Its own memory of what it told: `current` may be read before the dock tells.
      const told = createSelection<T>();
      let last = told(d, selector, equal);
      return watchDock(d, () => {
        const value = told(d, selector, equal);
        if (value === last) return;
        last = value;
        update();
      });
    });
  return {
    get current() {
      const d = current(dock);
      let follows = live.get(d);
      if (!follows) live.set(d, (follows = subscriber(d)));
      follows();
      return select(d, selector, equal);
    },
  };
}

/** Hear one of the dock's events until the component goes. Call it in `<script>`. `dock` may be a function. */
export function useDockEvent<K extends DockEventName>(dock: Dock | (() => Dock), name: K, fn: (payload: DockEvents[K]) => void): void {
  let off = (): void => {};
  let heard: Dock | null = null;
  const stop = follow(
    () => current(dock),
    (d) => {
      if (d === heard) return;
      off();
      heard = d;
      off = onDockEvent(d, name, fn);
    },
  );
  onDestroy(() => {
    stop();
    off();
  });
}

/** The Layout button, anywhere in the app: `<span {@attach layoutButton(dock)}></span>`. It is there while the dock is mounted. */
export function layoutButton(dock: Dock): Attachment<HTMLElement> {
  return (node) => untrack(() => placeLayoutButton(dock, node));
}

/**
 * `create` for one panel type, with nothing of the app's: for plug-ins, and
 * for panels of several frameworks in one dock. `context` gives it contexts.
 */
export function panel(component: Plain, options: { readonly context?: Map<unknown, unknown> } = {}): NonNullable<DomPanelType['create']> {
  return createFor(component, painter(options.context ?? new Map(), null, () => ({})) as Paint<Plain, never>);
}

export type { Selector };
