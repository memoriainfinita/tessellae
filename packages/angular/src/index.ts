// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/angular: the Angular adapter of tessellae. The dock gives each
 * panel a node and Angular creates the component there, with the injectors of
 * the component that asked for the dock. Functions only, no decorators, so it
 * is the same code for an app compiled ahead of time or in the browser.
 */
import {
  afterRenderEffect,
  ApplicationRef,
  computed,
  createComponent,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  inject,
  InjectionToken,
  Injector,
  NgZone,
  signal,
  untracked,
  type ComponentRef,
  type Signal,
  type Type,
} from '@angular/core';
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
  type PaintItem,
  type PanelView,
  type Selector,
} from '@tessellae/dom/adapter';
import type { DomPanelType, MoveInfo } from '@tessellae/dom';

type AnyType = Type<unknown>;

/**
 * The options of the dock. `lang` and `messages` change at once, and functions
 * are always the latest; the rest is read when it mounts. The components of
 * the slots ask for their group or panel with `injectDockSlot()`.
 */
export interface DockOptions extends AdapterOptions<AnyType, AnyType, AnyType> {
  /** From `createDock`. The app keeps it and closes it: destroying the component leaves it as it is. Another one takes its place. */
  readonly dock: Dock;
}

/** Where the dock goes: an element of the template (`viewChild`), or the component's own (`inject(ElementRef)`). */
export type DockPlace = ElementRef<HTMLElement> | (() => ElementRef<HTMLElement> | undefined);

/** What a component in a slot is for. */
export interface DockSlot {
  readonly dock: Dock;
  /** The group, in `headerActions` and `empty`. */
  readonly group: Id | null;
  /** The panel, in `entryActions`. */
  readonly instance: Id | null;
}

const PANEL = /* @__PURE__ */ new InjectionToken<PanelView>('tessellae panel');
const SLOT = /* @__PURE__ */ new InjectionToken<DockSlot>('tessellae slot');

/** Create the component of each item where the dock says. */
function painter(environmentInjector: EnvironmentInjector, parent: Injector, dock: Dock | null, options: () => Partial<DockOptions>): Paint<AnyType, AnyType> {
  const app = environmentInjector.get(ApplicationRef);
  const zone = environmentInjector.get(NgZone);

  const what = (item: PaintItem<AnyType, AnyType>): [type: AnyType | undefined, slot: Omit<DockSlot, 'dock'> | null] => {
    switch (item.kind) {
      case 'panel':
        return [item.component, null];
      case 'icon':
        return [item.icon, null];
      case 'header':
        return [options().headerActions, { group: item.group, instance: null }];
      case 'entry':
        return [options().entryActions, { group: null, instance: item.instance }];
      case 'empty':
        return [options().empty, { group: item.group, instance: null }];
    }
  };

  return (item) => {
    const [type, slot] = untracked(() => what(item));
    if (!type) return () => {};
    const providers = [
      ...(item.kind === 'panel' ? [{ provide: PANEL, useValue: item.panel }] : []),
      ...(slot && dock ? [{ provide: SLOT, useValue: { dock, ...slot } }] : []),
    ];
    let ref: ComponentRef<unknown> | undefined;
    let failed = false;
    const fail = (error: unknown): void => {
      if (failed) return;
      failed = true;
      // Not while Angular is in the middle of it.
      queueMicrotask(() => item.fail(error));
    };
    zone.run(() =>
      untracked(() => {
        try {
          ref = createComponent(type, {
            environmentInjector,
            elementInjector: Injector.create({ providers, parent }),
            // Angular 22: failures after it was created. Before, the app says them with `injectPanel().fail()`.
            onError: fail,
          });
          item.host.append(ref.location.nativeElement as Node);
          app.attachView(ref.hostView);
          ref.changeDetectorRef.detectChanges();
          if (!failed) item.done();
        } catch (error) {
          fail(error);
        }
      }),
    );
    return () => {
      const r = ref;
      ref = undefined;
      if (r) zone.run(() => untracked(() => r.destroy()));
    };
  };
}

const placeOf = (place: DockPlace): HTMLElement | null => (typeof place === 'function' ? place() : place)?.nativeElement ?? null;
const current = (dock: Dock | (() => Dock)): Dock => (typeof dock === 'function' ? dock() : dock);

/**
 * Put the dock on an element. Call it where `inject()` works: a field or the
 * constructor of the component. The options go in a function: when a signal it
 * reads changes, the dock follows without mounting again.
 */
export function injectDock(place: DockPlace, options: () => DockOptions): void {
  const injector = inject(Injector);
  const environment = inject(EnvironmentInjector);
  const zone = inject(NgZone);
  const now = (): DockOptions => untracked(options);
  let node: HTMLElement | null = null;
  let dock: Dock | null = null;
  let mounter: Mounter | null = null;
  const unmount = (): void => {
    const m = mounter;
    mounter = null;
    m?.unmount();
  };
  // After painting, so the element is there; never on a server.
  afterRenderEffect({
    write: () => {
      const el = placeOf(place);
      const next = options().dock;
      untracked(() => {
        if (el === node && next === dock) {
          mounter?.update();
          return;
        }
        unmount();
        node = el;
        dock = next;
        if (!el) return;
        // The dock's own events are nothing to Angular; the panels' are, and they go back into its zone.
        zone.runOutsideAngular(() => {
          const m = createMounter(
            next,
            () => {
              const o = now();
              return { ...o, onMount: (handle) => zone.run(() => o.onMount?.(handle)) };
            },
            painter(environment, injector, next, now),
          );
          mounter = m;
          m.mount(el);
        });
      });
    },
  });
  inject(DestroyRef).onDestroy(unmount);
}

/** The panel a component is in. */
export interface Panel<S = unknown>
  extends Pick<PanelView<S>, 'instance' | 'dock' | 'signal' | 'setState' | 'setTitle' | 'setIcon' | 'setDecorations' | 'fail'> {
  /** The saved state, also when it changes from elsewhere. */
  readonly state: Signal<S | undefined>;
  /** Shown now; hidden panels stay mounted. */
  readonly visible: Signal<boolean>;
  /** Asked before this document closes: `false` keeps it open. With several, one `false` is enough. Stops with the component. */
  onClose(ask: () => boolean | Promise<boolean>): void;
  /** Before and after a move that reloads iframes. Stop with the component. */
  onBeforeMove(fn: (info: MoveInfo) => void): void;
  onAfterMove(fn: (info: MoveInfo) => void): void;
}

/** The panel this component is in, at any depth. Call it where `inject()` works. Throws outside of one. */
export function injectPanel<S = unknown>(): Panel<S> {
  const view = inject(PANEL, { optional: true }) as PanelView<S> | null;
  if (!view) throw new Error('tessellae: injectPanel() works only inside a panel of a dock');
  const destroy = inject(DestroyRef);
  const { instance, dock, signal: aborted, setState, setTitle, setIcon, setDecorations, fail } = view;
  const snap = signal(view.snapshot());
  destroy.onDestroy(view.subscribe(() => snap.set(view.snapshot())));
  return {
    instance,
    dock,
    signal: aborted,
    setState,
    setTitle,
    setIcon,
    setDecorations,
    fail,
    state: computed(() => snap().state),
    visible: computed(() => snap().visible),
    onClose: (ask) => void destroy.onDestroy(view.onClose(ask)),
    onBeforeMove: (fn) => void destroy.onDestroy(view.onBeforeMove(fn)),
    onAfterMove: (fn) => void destroy.onDestroy(view.onAfterMove(fn)),
  };
}

/** The group or panel of a component given in `headerActions`, `entryActions` or `empty`. Throws elsewhere. */
export function injectDockSlot(): DockSlot {
  const slot = inject(SLOT, { optional: true });
  if (!slot) throw new Error('tessellae: injectDockSlot() works only in the components of headerActions, entryActions and empty');
  return slot;
}

/** Run `fn` for the dock there is now and for each one that takes its place; what it returns runs when it goes. */
function forDock(dock: Dock | (() => Dock), fn: (dock: Dock) => () => void): void {
  let heard: Dock | null = null;
  let off = (): void => {};
  const follow = (d: Dock): void => {
    if (d === heard) return;
    off();
    heard = d;
    off = untracked(() => fn(d));
  };
  if (typeof dock === 'function') {
    afterRenderEffect({
      write: () => follow(dock()),
    });
  } else follow(dock);
  inject(DestroyRef).onDestroy(() => off());
}

/**
 * A part of the dock's state, as a signal, anywhere in the app. It changes
 * only when that part does: compared one level deep, or with `equal`. `dock`
 * may be a function or a signal; what the selector reads of the app is
 * followed too. Call it where `inject()` works.
 */
export function injectDockState<T>(dock: Dock | (() => Dock), selector: Selector<T>, equal?: (a: T, b: T) => boolean): Signal<T> {
  const select = createSelection<T>();
  const changes = signal(0);
  const more = (): void => changes.update((n) => n + 1);
  forDock(dock, (d) => {
    // What changed between the first reading and now.
    more();
    return watchDock(d, more);
  });
  return computed(() => {
    changes();
    return select(current(dock), selector, equal);
  });
}

/** Hear one of the dock's events until the component goes. `dock` may be a function or a signal. Call it where `inject()` works. */
export function injectDockEvent<K extends DockEventName>(dock: Dock | (() => Dock), name: K, fn: (payload: DockEvents[K]) => void): void {
  forDock(dock, (d) => onDockEvent(d, name, fn));
}

/** Keep the Layout button in an element, anywhere in the app, while the dock is mounted. Call it where `inject()` works. */
export function injectLayoutButton(place: DockPlace, dock: Dock | (() => Dock)): void {
  let node: HTMLElement | null = null;
  let placed: Dock | null = null;
  let off = (): void => {};
  afterRenderEffect({
    write: () => {
      const el = placeOf(place);
      const d = current(dock);
      if (el === node && d === placed) return;
      untracked(() => {
        off();
        node = el;
        placed = d;
        off = el ? placeLayoutButton(d, el) : () => {};
      });
    },
  });
  inject(DestroyRef).onDestroy(() => off());
}

/**
 * `create` for one panel type, outside of any dock of Angular's: for plug-ins,
 * and for panels of several frameworks in one dock. `injector` is an app's
 * (`appRef.injector`), also as a promise: `createApplication().then((app) => app.injector)`.
 */
export function panel(component: AnyType, injector: EnvironmentInjector | Promise<EnvironmentInjector>): NonNullable<DomPanelType['create']> {
  return async (ctx) => {
    const environment = await injector;
    if (ctx.signal.aborted) return undefined;
    return createFor(component, painter(environment, environment, null, () => ({})) as Paint<AnyType, never>)(ctx);
  };
}

export type { Selector };
