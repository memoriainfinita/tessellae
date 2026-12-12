// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The mounted dock: one fixed element per node id, compared by id and moved
 * with `moveBefore()` (no virtual DOM), rendered in a microtask after each
 * state change.
 */
import {
  activeLayout,
  COMMANDS,
  mainRoot,
  panelNode,
  textOf,
  type Command,
  type DispatchOptions,
  type DispatchResult,
  type Dock,
  type Id,
  type Layout,
  type LayoutNode,
  type Platform,
  type RootNode,
  type Target,
} from '@tessellae/core';
import { Announcer } from './announce.ts';
import { afterPaint, focusEl, focusables } from './focus.ts';
import { eventChord, Matcher, platformOf } from './keys.ts';
import { MenuHost } from './menu/menu.ts';
import { en, withMessages, type DeepPartial, type Messages, type NamedParams } from './messages.ts';
import type { DockIcon, EntryPanel, MountOptions } from './mount.ts';
import { Hosts, titleText, type HostRec } from './views/hosts.ts';
import type { GroupView } from './views/group.ts';
import { Menus } from './views/menus.ts';
import { measure, type Space } from './measure.ts';
import { setupPrint } from './print.ts';
import { Reconciler } from './render/reconcile.ts';
import { renderNode, type Pass } from './render/tree.ts';
import { Tooltip } from './tooltip.ts';
import { MoveDrag } from './drag/move.ts';
import { nativeEntry } from './drag/entry.ts';

/** What the views share. */
export interface ViewCtx {
  readonly dock: Dock;
  readonly doc: Document;
  readonly win: Window & typeof globalThis;
  readonly container: HTMLElement;
  readonly messages: Messages;
  readonly lang: string;
  readonly platform: Platform;
  /** What digit and punctuation keys type in the user's layout, when the browser gives it. */
  readonly keyLayout: ReadonlyMap<string, string> | null;
  readonly hosts: Hosts;
  readonly menus: MenuHost;
  readonly menuBuilders: Menus;
  /** Tab and group drags with the pointer. */
  readonly moveDrag: MoveDrag;
  readonly announcer: Announcer;
  readonly options: MountOptions;
  /** Text direction at the container. */
  rtl(): boolean;
  /** Schedule a render. */
  invalidate(): void;
  /** Render now if one is pending. */
  flush(): void;
  /** Dispatch from a user action: rejections are announced. */
  act(c: Command, opts?: DispatchOptions): DispatchResult;
  panelName(instance: Id): { text: string; lang: string | null };
  groupName(group: Id): string;
  /** The element painted for a layout node (group or split), once made. */
  nodeEl(node: Id): HTMLElement | null;
  icon(el: HTMLElement, name: DockIcon, fallback: string): void;
  /** Close a document, or hide a panel; asks the document first. */
  closePanel(instance: Id, fromUser: boolean): void;
  /** Focus a group: the last focused element in it if still there, else its active tab. */
  focusGroup(group: Id): void;
  focusTab(instance: Id): void;
  /** Root places this renderer can paint. */
  readonly places: ReadonlySet<RootNode['place']['type']>;
  readonly keyMap: () => Matcher;
  report(error: unknown): void;
  layout(): Layout;
  /** Show the drop preview over an element, or hide it. */
  preview(target: { el: Element; side?: 'inline-start' | 'inline-end' | 'block-start' | 'block-end' } | null): void;
  layer(cls: string): HTMLElement;
  dragging(on: boolean): void;
  readonly groups: Map<Id, GroupView>;
  readonly recent: Map<Id, Id[]>;
}

export class DockView implements ViewCtx {
  readonly doc: Document;
  readonly win: Window & typeof globalThis;
  messages: Messages;
  lang: string;
  readonly platform: Platform;
  keyLayout: ReadonlyMap<string, string> | null = null;
  readonly hosts: Hosts;
  readonly menus: MenuHost;
  readonly menuBuilders: Menus;
  readonly moveDrag: MoveDrag;
  readonly announcer: Announcer;
  readonly places: ReadonlySet<RootNode['place']['type']> = new Set(['main']);
  readonly groups = new Map<Id, GroupView>();
  readonly recent = new Map<Id, Id[]>();

  private readonly reconciler: Reconciler;
  private readonly rootBox: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly lastFocus = new Map<Id, HTMLElement>();
  private pending = false;
  private disposed = false;
  private space: Space | null = null;
  private matcher: Matcher | null = null;
  private matcherFor: unknown = null;
  private readonly cleanups: (() => void)[] = [];

  readonly dock: Dock;
  readonly container: HTMLElement;
  readonly options: MountOptions;

  constructor(dock: Dock, container: HTMLElement, options: MountOptions) {
    this.dock = dock;
    this.container = container;
    this.options = options;
    this.doc = container.ownerDocument;
    const win = this.doc.defaultView;
    if (!win) throw new Error('tessellae: the container has no window');
    this.win = win as Window & typeof globalThis;
    this.messages = withMessages(en, options.messages);
    this.lang = options.lang ?? (this.doc.documentElement.lang || 'en');
    this.platform = platformOf(win);
    this.readKeyLayout();
    const onWinFocus = (): void => this.readKeyLayout();
    win.addEventListener('focus', onWinFocus);
    this.cleanups.push(() => win.removeEventListener('focus', onWinFocus));
    this.hosts = new Hosts(this);
    this.reconciler = new Reconciler(this.doc, this.hosts);
    const tooltip = new Tooltip(container);
    this.cleanups.push(() => tooltip.dispose());
    this.menus = new MenuHost(
      container,
      () => this.rtl(),
      () => this.lang,
    );
    this.menuBuilders = new Menus(this);
    this.moveDrag = new MoveDrag(this);
    this.announcer = new Announcer(container);

    container.classList.add('tsl-dock');
    container.dataset.tsl = 'dock';
    this.rootBox = this.doc.createElement('div');
    this.rootBox.className = 'tsl-roots';
    this.overlay = this.doc.createElement('div');
    this.overlay.className = 'tsl-preview';
    this.overlay.hidden = true;
    this.overlay.dataset.tsl = 'preview';
    container.append(this.rootBox, this.reconciler.parking, this.overlay, this.announcer.region);
    this.announcer.region.lang = this.lang;
    this.cleanups.push(nativeEntry(this));

    this.cleanups.push(dock.subscribe(() => this.invalidate()));
    this.cleanups.push(dock.events.on('announce', (a) => this.announcer.say(this.messages.announce(a.key, this.named(a.params as Record<string, unknown>)))));
    dock.setBeforeClose((instance) => this.hosts.askClose(instance));
    this.cleanups.push(() => dock.setBeforeClose(null));

    const onKey = (e: KeyboardEvent): void => this.onKeyCapture(e);
    const onFocus = (e: FocusEvent): void => this.onFocusIn(e);
    container.addEventListener('keydown', onKey, true);
    container.addEventListener('focusin', onFocus);
    this.cleanups.push(() => container.removeEventListener('keydown', onKey, true));
    this.cleanups.push(() => container.removeEventListener('focusin', onFocus));

    this.cleanups.push(
      measure(dock, container, (space) => {
        this.space = space;
        this.invalidate();
      }),
    );
    this.cleanups.push(setupPrint(this));

    if (dock.status === 'loading') {
      container.setAttribute('aria-busy', 'true');
      this.rootBox.setAttribute('aria-label', this.messages.loading());
      void dock.ready.then(() => {
        container.removeAttribute('aria-busy');
        this.rootBox.removeAttribute('aria-label');
        this.invalidate();
      });
    } else this.render();
  }

  rtl(): boolean {
    return this.win.getComputedStyle(this.container).direction === 'rtl';
  }

  layout(): Layout {
    return activeLayout(this.dock.state);
  }

  keyMap(): Matcher {
    const map = this.dock.shortcuts();
    if (!this.matcher || this.matcherFor !== this.dock.state.doc.prefs) {
      this.matcher = new Matcher(map, this.platform);
      this.matcherFor = this.dock.state.doc.prefs;
    }
    return this.matcher;
  }

  report(error: unknown): void {
    if (this.options.onError) this.options.onError(error);
    else this.win.console.error(error);
  }

  invalidate(): void {
    if (this.pending || this.disposed) return;
    this.pending = true;
    queueMicrotask(() => {
      if (this.pending) this.render();
    });
  }

  flush(): void {
    if (this.pending) this.render();
  }

  act(c: Command, opts?: DispatchOptions): DispatchResult {
    const r = this.dock.dispatch(c, opts);
    if (r.status === 'rejected' && r.reason !== 'no-change') this.announcer.say(this.messages.rejected(r.reason));
    return r;
  }

  /** Names are in the dock's language unless the app gave another with `setTitle` (`diseno-dom.md`, 6). */
  panelName(instance: Id): { text: string; lang: string | null } {
    const inst = this.dock.state.doc.instances[instance];
    if (inst?.title) return { text: inst.title, lang: this.lang };
    const rec = this.hosts.recs.get(instance);
    const t = titleText(rec?.title ?? null);
    if (t) return { text: t, lang: rec?.titleLang ?? this.lang };
    const type = inst ? this.dock.type(inst.type) : undefined;
    return { text: type ? textOf(type.name) : this.messages.unknownPanel(), lang: this.lang };
  }

  /** Change language and texts while mounted; text functions are called again. */
  setLanguage(lang: string, messages?: DeepPartial<Messages>): void {
    this.lang = lang;
    if (messages) this.messages = withMessages(en, messages);
    this.retext();
  }

  setMessages(messages: DeepPartial<Messages>): void {
    this.messages = withMessages(en, messages);
    this.retext();
  }

  private retext(): void {
    this.menus.close(false);
    this.announcer.region.lang = this.lang;
    this.hosts.retext();
    this.invalidate();
  }

  groupName(group: Id): string {
    const l = this.layout();
    const g = l.nodes[group];
    if (g?.kind !== 'tabs') return '';
    const names = g.children
      .map((c) => l.nodes[c])
      .filter((n): n is Extract<LayoutNode, { kind: 'panel' }> => n?.kind === 'panel' && !n.hidden && this.isKnown(n.instance))
      .map((n) => this.panelName(n.instance).text);
    if (!names.length) return this.messages.emptyGroupLabel(g.role === 'documents');
    return this.messages.groupLabel(names.slice(0, 3), Math.max(0, names.length - 3));
  }

  /** Name of any node: a group's name, or the name of the first group inside it. */
  nodeName(node: Id): string {
    const l = this.layout();
    const queue: Id[] = [node];
    while (queue.length) {
      const id = queue.shift() as Id;
      const x = l.nodes[id];
      if (x?.kind === 'tabs') return this.groupName(id);
      if (x && 'children' in x) queue.push(...x.children);
    }
    return '';
  }

  isKnown(instance: Id): boolean {
    const inst = this.dock.state.doc.instances[instance];
    return !!inst && !inst.migrationFailed && !!this.dock.type(inst.type);
  }

  closePanel(instance: Id, fromUser: boolean): void {
    const group = this.groupOfInstance(instance);
    const r = fromUser ? this.act({ type: 'panel.close', instance }) : this.dock.dispatch({ type: 'panel.close', instance });
    const after = (): void => {
      if (group && this.layout().nodes[group]) this.focusGroup(group);
    };
    if (r.status === 'pending') void r.result.then(after);
    else if (r.status === 'applied') after();
  }

  focusGroup(group: Id): void {
    this.flush();
    const remembered = this.lastFocus.get(group);
    const gv = this.groups.get(group);
    if (remembered?.isConnected && gv?.el.contains(remembered) && !remembered.closest('[inert]') && focusEl(remembered)) return;
    gv?.focusEntry();
  }

  focusTab(instance: Id): void {
    this.flush();
    const group = this.groupOfInstance(instance);
    if (group) this.groups.get(group)?.focusTab(instance);
  }

  preview(target: { el: Element; side?: 'inline-start' | 'inline-end' | 'block-start' | 'block-end' } | null): void {
    if (!target) {
      this.overlay.hidden = true;
      return;
    }
    const c = this.container.getBoundingClientRect();
    const r = target.el.getBoundingClientRect();
    let { left, top, width, height } = { left: r.left - c.left, top: r.top - c.top, width: r.width, height: r.height };
    const rtl = this.rtl();
    if (target.side) {
      const [axis, side] = target.side.split('-') as ['inline' | 'block', 'start' | 'end'];
      if (axis === 'inline') {
        width /= 2;
        if ((side === 'end') !== rtl) left += width;
      } else {
        height /= 2;
        if (side === 'end') top += height;
      }
    }
    Object.assign(this.overlay.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    this.overlay.hidden = false;
  }

  /**
   * Open what came from outside at a target: the entry gives its state and
   * title, the dock opens it there and focuses its tab. Refusals are announced.
   */
  async openEntry(item: unknown, panelType: Id, at: Target): Promise<boolean> {
    const entry = this.options.entry;
    let got: EntryPanel | null = null;
    try {
      got = entry ? await entry.open(item, at) : null;
    } catch (e) {
      this.report(e);
    }
    if (!got) {
      this.announcer.say(this.messages.entryRefused());
      return false;
    }
    const before = new Set(Object.keys(this.dock.state.doc.instances));
    let r = this.act({ type: 'panel.open', panelType, at, ...(got.state !== undefined ? { state: got.state } : {}), ...(got.title !== undefined ? { title: got.title } : {}) });
    if (r.status === 'pending') r = await r.result;
    if (r.status !== 'applied') return false;
    const made = Object.keys(this.dock.state.doc.instances).find((i) => !before.has(i));
    if (made) afterPaint(this.win, () => this.focusTab(made));
    return true;
  }

  /** An element drawn over the dock while dragging (resize line, copy, compass); removed by the caller. */
  layer(cls: string): HTMLElement {
    const el = this.doc.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    this.container.append(el);
    return el;
  }

  /** While a drag lasts: the panels take no pointer events, or an iframe would swallow the drag (`diseno-arrastre.md`, 1). */
  dragging(on: boolean): void {
    this.container.toggleAttribute('data-tsl-dragging', on);
  }

  groupOfInstance(instance: Id): Id | null {
    const l = this.layout();
    const p = panelNode(l, instance);
    return p?.parent && l.nodes[p.parent]?.kind === 'tabs' ? p.parent : null;
  }

  /** Turn announcement ids into names. */
  named(p: Record<string, unknown>): NamedParams {
    const out: Record<string, unknown> = {};
    if (typeof p.instance === 'string') out.panel = this.panelName(p.instance).text;
    if (typeof p.group === 'string') out.group = this.groupName(p.group);
    if (typeof p.layout === 'string') out.layout = this.dock.layoutName(p.layout) ?? '';
    if (typeof p.command === 'string') out.command = this.messages.commandName(p.command as Command['type']);
    for (const k of ['index', 'level', 'value', 'reason', 'width', 'target'] as const) if (p[k] !== undefined) out[k] = p[k];
    return out as NamedParams;
  }

  /** Move an element into place (`render/reconcile.ts`). */
  place(parent: Element, el: Element, before: Element | null): void {
    this.reconciler.place(parent, el, before);
  }

  setChildren(parent: Element, list: readonly Element[], park = true): void {
    this.reconciler.setChildren(parent, list, park);
  }

  make(tag: string, cls: string, node: string): HTMLElement {
    return this.reconciler.make(tag, cls, node);
  }

  /** Fill an element with one of the dock's icons: the app's, or the default character. Hidden from assistive technology. */
  icon(el: HTMLElement, name: DockIcon, fallback: string): void {
    const make = this.options.dockIcons?.[name];
    const mark = el.dataset.tslIcon;
    // Made once per element: the app's factory returns a new element each call.
    if (mark === name) return;
    el.dataset.tslIcon = name;
    if (make) {
      const node = make();
      node.setAttribute('aria-hidden', 'true');
      el.replaceChildren(node);
    } else {
      const span = this.doc.createElement('span');
      span.setAttribute('aria-hidden', 'true');
      span.textContent = fallback;
      el.replaceChildren(span);
    }
  }

  /** What each key types in the user's layout, where the browser tells (Keyboard Map API); read again on focus, as the layout may change. */
  private readKeyLayout(): void {
    const kb = (this.win.navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> } }).keyboard;
    kb?.getLayoutMap?.().then(
      (m) => {
        this.keyLayout = m;
        this.invalidate();
      },
      () => {},
    );
  }

  nodeEl(node: Id): HTMLElement | null {
    return this.groups.get(node)?.el ?? this.reconciler.get(node) ?? null;
  }

  private render(): void {
    this.pending = false;
    if (this.disposed) return;
    if (this.dock.status === 'loading') return;
    const hadFocus = this.container.contains(this.doc.activeElement);
    this.paint();
    const a = this.doc.activeElement;
    if (hadFocus && (!a || a === this.doc.body || !this.container.contains(a))) {
      const g = this.dock.state.view.activeGroup;
      if (g && this.groups.get(g)?.el.isConnected) this.focusGroup(g);
      else this.focusFirst();
    }
  }

  private paint(): void {
    const s = this.dock.state;
    const l = activeLayout(s);
    const main = mainRoot(l);
    const r = this.reconciler;
    const pass: Pass = {
      v: this,
      r,
      l,
      s,
      sizes: main && this.space ? this.dock.sizes(main.id, this.space) : new Map<Id, number[]>(),
      seen: new Set<string>(),
      placed: new Set<Id>(),
    };
    r.begin();
    r.setChildren(this.rootBox, main ? [renderNode(pass, main.id)] : []);
    r.end();

    // Created panels no longer placed wait in the parking, still mounted.
    for (const [id, rec] of this.hosts.recs) {
      if (!s.doc.instances[id]) {
        this.hosts.remove(id);
        continue;
      }
      if (!pass.placed.has(id)) {
        if (rec.panel.parentNode !== r.parking) r.place(r.parking, rec.panel, null);
        this.hosts.setShown(rec, false);
      }
    }
    r.sweep(pass.seen, (key) => {
      const g = this.groups.get(key);
      if (g) {
        g.dispose();
        this.groups.delete(key);
      }
    });
    this.container.dataset.tslLocked = l.locked ? 'true' : 'false';
  }

  /** Command meta for menus: disabled while the layout is locked. */
  lockedOut(type: Command['type']): boolean {
    return !!this.layout().locked && !COMMANDS[type].whenLocked;
  }

  private onFocusIn(e: FocusEvent): void {
    const t = e.target as HTMLElement;
    const gEl = t.closest<HTMLElement>('.tsl-group');
    const group = gEl?.dataset.tslNode;
    if (!group) return;
    this.lastFocus.set(group, t);
    if (this.dock.state.view.activeGroup !== group) this.dock.dispatch({ type: 'focus.group', group });
  }

  private onKeyCapture(e: KeyboardEvent): void {
    if (e.defaultPrevented || this.menus.isOpen) return;
    const chord = eventChord(e);
    if (!chord) return;
    const t = e.target as HTMLElement;
    const onControl = !!t.closest('[data-tsl-control]');
    const m = this.keyMap().feed(chord);
    if (m === 'pending') {
      e.preventDefault();
      return;
    }
    if (!m) return;
    if (m.scope === 'controls' && !onControl) return;
    if (this.runShortcut(m.id, t)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  /** Run a shortcut by id from the focused element; false if it does not apply here. */
  private runShortcut(id: string, t: HTMLElement): boolean {
    const tab = t.closest<HTMLElement>('[role="tab"]');
    const instance = tab?.dataset.tslInstance ?? null;
    const group = t.closest<HTMLElement>('.tsl-group')?.dataset.tslNode ?? this.dock.state.view.activeGroup;
    if (id === 'focus.nextGroup' || id === 'focus.prevGroup') {
      const gv = group ? this.groups.get(group) : undefined;
      if (gv?.hopLists(t, id === 'focus.nextGroup')) return true;
      if (group && this.dock.state.view.activeGroup !== group) this.dock.dispatch({ type: 'focus.group', group });
      const r = this.dock.dispatch({ type: id });
      if (r.status === 'applied' && r.state.view.activeGroup) this.focusGroup(r.state.view.activeGroup);
      return true;
    }
    const tabMatch = /^group\.tab\.(\d)$/.exec(id);
    if (tabMatch && group) {
      const r = this.act({ type: 'group.tab', group, index: Number(tabMatch[1]) - 1 });
      if (r.status === 'applied') this.focusActive(group);
      return true;
    }
    switch (id) {
      case 'group.nextTab':
      case 'group.prevTab':
        if (!group) return false;
        if (this.act({ type: id, group }).status === 'applied') this.focusActive(group);
        return true;
      case 'group.maximize':
        if (!group) return false;
        this.act({ type: 'group.maximize', group: this.layout().maximized === group ? null : group });
        afterPaint(this.win, () => this.focusGroup(group));
        return true;
      case 'history.undo':
      case 'history.redo':
        this.act({ type: id });
        if (group) afterPaint(this.win, () => (this.layout().nodes[group] ? this.focusGroup(group) : this.focusFirst()));
        return true;
      case 'panel.pin':
        if (!instance) return false;
        this.act({ type: 'panel.pin', instance, pinned: !panelNode(this.layout(), instance)?.pinned });
        this.focusTab(instance);
        return true;
      case 'panel.close':
        if (!instance) return false;
        this.closePanel(instance, true);
        return true;
      case 'panel.rename':
        if (!instance || !tab) return false;
        return this.groups.get(group ?? '')?.startRename(instance) ?? false;
      case 'panel.move':
        if (!instance || !tab) return false;
        this.menuBuilders.openMove(tab, { instance });
        return true;
      default:
        // Floating, edges and windows come with their presentations (`diseno.md`, 6).
        return false;
    }
  }

  focusActive(group: Id): void {
    this.flush();
    const act = this.layout().active[group];
    if (act) this.focusTab(act);
  }

  focusFirst(): void {
    const first = this.dock.readingOrder()[0];
    if (first) this.focusGroup(first.group);
  }

  /** The panel has nothing focusable: its tabpanel takes focus (APG). */
  tabpanelFocusable(rec: HostRec): void {
    rec.panel.tabIndex = focusables(rec.host).length ? -1 : 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.menus.close(false);
    for (const c of this.cleanups.splice(0)) c();
    for (const g of this.groups.values()) g.dispose();
    this.groups.clear();
    this.hosts.dispose();
    this.container.replaceChildren();
    this.container.classList.remove('tsl-dock');
    this.container.removeAttribute('aria-busy');
  }
}
