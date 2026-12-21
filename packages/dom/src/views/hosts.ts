// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One host per instance: the `tabpanel` belongs to the dock and holds the
 * app's host node. Content is created the first time it is shown and stays
 * mounted; if `create` throws or rejects, or the content calls `fail` later,
 * the failure panel shows. A panel
 * that holds a dock has both: the app's node first, with its natural height,
 * then the frame of the dock (`views/nested.ts`; `diseno-presentaciones.md`, 10, 1).
 */
import { textOf, type Id, type Text } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import type { Decorations, DomPanelType, MoveInfo, PanelHandle } from '../types.ts';
import type { ViewCtx } from '../view.ts';

export interface HostRec {
  readonly instance: Id;
  /** `role="tabpanel"`, owned by the dock. */
  readonly panel: HTMLElement;
  /** Node the app mounts into; a new one after a failure, so nothing half made stays in it. */
  host: HTMLElement;
  created: boolean;
  creating: boolean;
  handle: PanelHandle | null;
  abort: AbortController;
  title: Text | null;
  titleLang: string | null;
  icon: string | null;
  deco: Decorations;
  failure: HTMLElement | null;
  shown: boolean;
  /** Nothing to paint it with was given yet: it is created as soon as `refresh` finds something. */
  missing: boolean;
  /** «Try again» was pressed and the content is not there yet. */
  retrying: boolean;
  /** Focus was in the app's content, and nothing else took it: true also when the focused element was removed. */
  focused: boolean;
  /** Watches what the app paints, for whether the panel itself takes focus. */
  watcher: MutationObserver | null;
}

/** A type with neither `create` nor content: a message of the dock's own, translated. */
class MissingContent extends Error {
  readonly type: Id;
  constructor(type: Id) {
    super(`tessellae: no component for panels of type "${type}"`);
    this.type = type;
  }
}

let uid = 0;

export class Hosts {
  readonly recs = new Map<Id, HostRec>();

  private readonly ctx: ViewCtx;

  constructor(ctx: ViewCtx) {
    this.ctx = ctx;
  }

  get(instance: Id): HostRec {
    let r = this.recs.get(instance);
    if (r) return r;
    const doc = this.ctx.doc;
    const panel = doc.createElement('div');
    panel.className = 'tsl-tabpanel';
    panel.id = `tsl-panel-${++uid}`;
    panel.setAttribute('role', 'tabpanel');
    panel.dataset.tsl = 'panel';
    panel.dataset.tslInstance = instance;
    const host = newHost(doc);
    panel.append(host);
    r = {
      instance,
      panel,
      host,
      created: false,
      creating: false,
      handle: null,
      abort: new AbortController(),
      title: null,
      titleLang: null,
      icon: null,
      deco: {},
      failure: null,
      shown: false,
      missing: false,
      retrying: false,
      focused: false,
      watcher: null,
    };
    const rec = r;
    const inContent = (t: EventTarget | null): boolean => !!t && rec.host.contains(t as Node);
    panel.addEventListener('focusin', (e) => {
      rec.focused = inContent(e.target);
    });
    panel.addEventListener('focusout', (e) => {
      const t = e.target as Node;
      if (e.relatedTarget) rec.focused = inContent(e.relatedTarget);
      // Nothing takes it: let go by the user, or lost because the element is being removed.
      else queueMicrotask(() => {
        if (t.isConnected) rec.focused = false;
      });
    });
    this.recs.set(instance, r);
    return r;
  }

  /** Mark shown or hidden; creates the content the first time it is shown. */
  setShown(r: HostRec, shown: boolean): void {
    // After a failure, only «retry» creates again.
    if (shown && !r.created && !r.creating && !r.failure) {
      // In a separate window the host reaches that window's document only at the end of the render:
      // `create` waits for it, so the app mounts with `host.ownerDocument` (`diseno-presentaciones.md`, 6, hueco 13).
      if (this.ctx.separate.holds(r.instance)) {
        r.creating = true;
        queueMicrotask(() => {
          r.creating = false;
          if (r.shown && !r.created && !r.failure && this.recs.get(r.instance) === r) void this.create(r);
        });
      } else void this.create(r);
    }
    if (r.shown === shown) return;
    r.shown = shown;
    this.watch(r);
    if (r.created) this.call(r, () => r.handle?.visible?.(shown));
  }

  /** Tell the panels inside `el` that a move will reload or reloaded their iframes. */
  notifyMove(el: Element, phase: 'before' | 'after', info: MoveInfo): void {
    for (const r of this.recs.values()) {
      if (!r.created || !el.contains(r.panel)) continue;
      this.call(r, () => (phase === 'before' ? r.handle?.beforeMove?.(info) : r.handle?.afterMove?.(info)));
    }
  }

  /** Ask a document whether it may close. */
  /** Synchronous unless the panel's `close` answers with a promise: only then is the close pending. */
  askClose(instance: Id): boolean | Promise<boolean> {
    const r = this.recs.get(instance);
    if (!r?.handle?.close) return true;
    const fail = (error: unknown): boolean => {
      this.ctx.report(error);
      return false;
    };
    try {
      const answer = r.handle.close();
      return typeof answer === 'boolean' ? answer : Promise.resolve(answer).catch(fail);
    } catch (error) {
      return fail(error);
    }
  }

  /** The panels from the inside out: those in a nested dock come before the one that holds it. */
  inward(): [Id, HostRec][] {
    const depth = (r: HostRec): number => {
      let n = 0;
      for (let el = r.panel.parentElement?.closest('.tsl-tabpanel'); el; el = el.parentElement?.closest('.tsl-tabpanel')) n++;
      return n;
    };
    return [...this.recs]
      .map((e) => ({ e, d: depth(e[1]) }))
      .sort((a, b) => b.d - a.d)
      .map((x) => x.e);
  }

  /** The type has content of its own. False for a panel that only holds a dock. */
  hasOwn(instance: Id): boolean {
    return !!this.creator(instance);
  }

  /** What makes the content of an instance: its type's `create`, or what the app gives for that type. */
  private creator(instance: Id): DomPanelType['create'] | null {
    const inst = this.ctx.dock.state.doc.instances[instance];
    const type = inst ? (this.ctx.dock.type(inst.type) as DomPanelType | undefined) : undefined;
    if (!type) return null;
    return type.create ?? this.ctx.options.content?.(type) ?? null;
  }

  /** The app may give more content now: panels that were missing theirs get it (`diseno-adaptadores.md`, hueco 7). */
  refresh(): void {
    for (const r of [...this.recs.values()]) {
      if (!r.missing || !this.creator(r.instance)) continue;
      r.missing = false;
      r.created = false;
      this.clearFailure(r);
      // A panel that holds a dock shows its own part now.
      this.ctx.invalidate();
      if (r.shown) void this.create(r);
    }
  }

  /**
   * Whether the panel itself takes focus follows what is in it, and the app
   * paints when it wants: it is looked at again after each batch of changes
   * (`diseno-adaptadores.md`, hueco 6). Only while shown.
   */
  private watch(r: HostRec): void {
    r.watcher?.disconnect();
    r.watcher = null;
    const win = this.ctx.win;
    if (!r.shown || typeof win.MutationObserver !== 'function') return;
    let timer = 0;
    r.watcher = new win.MutationObserver(() => {
      if (timer) return;
      timer = win.setTimeout(() => {
        timer = 0;
        if (r.shown && this.recs.get(r.instance) === r) this.ctx.tabpanelFocusable(r);
      }, 50);
    });
    r.watcher.observe(r.host, { childList: true, subtree: true, attributes: true, attributeFilter: ['tabindex', 'disabled', 'contenteditable', 'href'] });
  }

  /** The instance is gone. */
  remove(instance: Id): void {
    const r = this.recs.get(instance);
    if (!r) return;
    this.recs.delete(instance);
    r.watcher?.disconnect();
    r.abort.abort();
    if (r.created) this.call(r, () => r.handle?.dispose?.());
    r.panel.remove();
  }

  dispose(): void {
    // Those inside a dock hear it before the panel that holds it (`diseno-presentaciones.md`, 10, hueco 23).
    for (const [id] of this.inward()) this.remove(id);
  }

  private call(r: HostRec, fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.ctx.report(error);
      void r;
    }
  }

  private async create(r: HostRec): Promise<void> {
    const inst = this.ctx.dock.state.doc.instances[r.instance];
    const type = inst ? (this.ctx.dock.type(inst.type) as DomPanelType | undefined) : undefined;
    if (!inst || !type) return;
    const ctx = this.ctx;
    const create = this.creator(r.instance);
    r.missing = !create && !!ctx.options.content;
    r.creating = true;
    this.clearFailure(r);
    r.host.hidden = false;
    // One per attempt: what is left of the one before has been told to stop.
    if (r.abort.signal.aborted) r.abort = new AbortController();
    const { signal } = r.abort;
    try {
      if (r.missing && !type.hostsDock) throw new MissingContent(type.id);
      const result = await create?.({
        host: r.host,
        instance: r.instance,
        state: inst.state,
        setState: (state) => ctx.dock.setInstanceState(r.instance, state),
        setTitle: (title, options) => {
          r.title = title;
          r.titleLang = options?.lang ?? null;
          ctx.invalidate();
        },
        setIcon: (icon) => {
          r.icon = icon;
          ctx.invalidate();
        },
        setDecorations: (deco) => {
          r.deco = { ...r.deco, ...deco };
          ctx.invalidate();
        },
        signal,
        fail: (error) => {
          // Late news from content that already went.
          if (!signal.aborted) this.fail(r, error);
        },
        dock: ctx.dock,
      });
      if (signal.aborted) {
        if (result) this.call(r, () => result.dispose?.());
        return;
      }
      r.handle = result ?? null;
      r.created = true;
      r.creating = false;
      r.retrying = false;
      if (r.shown) ctx.tabpanelFocusable(r);
      else this.call(r, () => r.handle?.visible?.(false));
    } catch (error) {
      if (!signal.aborted) this.fail(r, error);
    }
  }

  /**
   * The content cannot go on, while being made or later: it is told to stop,
   * and the failure panel takes its place until «Try again».
   */
  private fail(r: HostRec, error: unknown): void {
    if (this.recs.get(r.instance) !== r) return;
    const active = r.panel.ownerDocument.activeElement;
    // A framework may have taken the failed content away already, and the focus with it.
    const hadFocus = active === r.panel || r.host.contains(active) || (r.focused && (!active || active === r.panel.ownerDocument.body));
    r.focused = false;
    const { handle } = r;
    const wasRetry = r.retrying;
    r.handle = null;
    r.created = false;
    r.creating = false;
    r.retrying = false;
    r.abort.abort();
    if (handle) this.call(r, () => handle.dispose?.());
    const fresh = newHost(this.ctx.doc);
    r.host.replaceWith(fresh);
    r.host = fresh;
    this.watch(r);
    this.showFailure(r, error);
    // Focus goes to what is there now, never to `body` (`spec-dom.md`, 4); from elsewhere, it is said (hueco 7).
    if (hadFocus) focusEl(r.failure);
    else if (r.shown && !wasRetry) this.ctx.announcer.say(this.ctx.messages.failure.title(this.ctx.panelName(r.instance).text));
  }

  private clearFailure(r: HostRec): void {
    if (!r.failure) return;
    r.failure.remove();
    r.failure = null;
    r.deco = { ...r.deco, warning: null };
    this.ctx.invalidate();
  }

  /** Language or texts changed: refill the failure panels. */
  retext(): void {
    for (const r of this.recs.values()) if (r.failure) this.fillFailure(r);
  }

  private fillFailure(r: HostRec): void {
    const box = r.failure;
    if (!box) return;
    box.lang = this.ctx.lang;
    const m = this.ctx.messages;
    const name = this.ctx.panelName(r.instance).text;
    const error = this.failureError.get(r);
    r.deco = { ...r.deco, warning: m.failure.title(name) };
    const set = (sel: string, text: string): void => {
      const el = box.querySelector(sel);
      if (el) el.textContent = text;
    };
    set('.tsl-failure-title', m.failure.title(name));
    set('.tsl-failure-detail', error instanceof MissingContent ? m.failure.missing(error.type) : m.failure.detail(error instanceof Error ? error.message : String(error)));
    set('[data-tsl="retry"]', m.failure.retry());
    set('[data-tsl="failure-close"]', m.failure.close());
  }

  private readonly failureError = new WeakMap<HostRec, unknown>();

  private showFailure(r: HostRec, error: unknown): void {
    const doc = this.ctx.doc;
    this.failureError.set(r, error);
    r.host.hidden = true;
    const box = doc.createElement('div');
    box.className = 'tsl-failure';
    box.setAttribute('role', 'group');
    box.tabIndex = 0;
    box.dataset.tsl = 'failure';
    const title = doc.createElement('p');
    title.className = 'tsl-failure-title';
    title.id = `tsl-fail-${++uid}`;
    box.setAttribute('aria-labelledby', title.id);
    const detail = doc.createElement('p');
    detail.className = 'tsl-failure-detail';
    const retry = doc.createElement('button');
    retry.type = 'button';
    retry.dataset.tsl = 'retry';
    retry.addEventListener('click', () => {
      r.retrying = true;
      ctxFocusAfter(r);
      void this.create(r);
    });
    const close = doc.createElement('button');
    close.type = 'button';
    close.dataset.tsl = 'failure-close';
    close.addEventListener('click', () => this.ctx.closePanel(r.instance, true));
    box.append(title, detail, retry, close);
    r.failure = box;
    this.fillFailure(r);
    // In the place of the app's content: a dock inside stays in use (`diseno-presentaciones.md`, 10, hueco 22).
    r.host.after(box);
    this.ctx.invalidate();
    this.ctx.report(error);
  }
}

/** After a retry, keep focus inside the panel instead of losing it with the failure box; on the new one if it failed again. */
function ctxFocusAfter(r: HostRec): void {
  const doc = r.panel.ownerDocument;
  const win = doc.defaultView;
  if (!win) return;
  win.requestAnimationFrame(() => {
    const a = doc.activeElement;
    if (!a || a === doc.body || !a.isConnected) (r.failure ?? r.panel).focus();
  });
}

function newHost(doc: Document): HTMLElement {
  const host = doc.createElement('div');
  host.className = 'tsl-host';
  host.dataset.tsl = 'host';
  return host;
}

/** Text of an app title. */
export function titleText(t: Text | null): string | null {
  return t === null ? null : textOf(t);
}
