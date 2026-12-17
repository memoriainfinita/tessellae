// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One host per instance: the `tabpanel` belongs to the dock and holds the
 * app's host node. Content is created the first time it is shown and stays
 * mounted; if `create` throws or rejects, the failure panel shows. A panel
 * that holds a dock has both: the app's node first, with its natural height,
 * then the frame of the dock (`views/nested.ts`; `diseno-presentaciones.md`, 10, 1).
 */
import { textOf, type Id, type Text } from '@tessellae/core';
import type { Decorations, DomPanelType, MoveInfo, PanelHandle } from '../types.ts';
import type { ViewCtx } from '../view.ts';

export interface HostRec {
  readonly instance: Id;
  /** `role="tabpanel"`, owned by the dock. */
  readonly panel: HTMLElement;
  /** Node the app mounts into. */
  readonly host: HTMLElement;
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
    const host = doc.createElement('div');
    host.className = 'tsl-host';
    host.dataset.tsl = 'host';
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
    };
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
    const inst = this.ctx.dock.state.doc.instances[instance];
    return !!(inst && (this.ctx.dock.type(inst.type) as DomPanelType | undefined)?.create);
  }

  /** The instance is gone. */
  remove(instance: Id): void {
    const r = this.recs.get(instance);
    if (!r) return;
    this.recs.delete(instance);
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
    r.creating = true;
    r.failure?.remove();
    r.failure = null;
    r.host.hidden = false;
    const ctx = this.ctx;
    try {
      const result = await type.create?.({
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
        signal: r.abort.signal,
        dock: ctx.dock,
      });
      if (r.abort.signal.aborted) {
        result?.dispose?.();
        return;
      }
      r.handle = result ?? null;
      r.created = true;
      if (!r.shown) this.call(r, () => r.handle?.visible?.(false));
    } catch (error) {
      if (r.abort.signal.aborted) return;
      this.showFailure(r, error);
    } finally {
      r.creating = false;
    }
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
    set('.tsl-failure-detail', m.failure.detail(error instanceof Error ? error.message : String(error)));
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
      r.deco = { ...r.deco, warning: null };
      ctxFocusAfter(this.ctx, r);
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

/** After a retry, keep focus inside the panel instead of losing it with the failure box. */
function ctxFocusAfter(ctx: ViewCtx, r: HostRec): void {
  const doc = r.panel.ownerDocument;
  const win = doc.defaultView;
  if (!win) return;
  win.requestAnimationFrame(() => {
    const a = doc.activeElement;
    if (!a || a === doc.body || !a.isConnected) r.panel.focus();
  });
}

/** Text of an app title. */
export function titleText(t: Text | null): string | null {
  return t === null ? null : textOf(t);
}
