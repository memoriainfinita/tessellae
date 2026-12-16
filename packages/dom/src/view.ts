// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The mounted dock: one fixed element per node id, compared by id and moved
 * with `moveBefore()` (no virtual DOM), rendered in a microtask after each
 * state change.
 */
import {
  activeLayout,
  COMMANDS,
  coveredBy,
  coveringGroup,
  foldedChild,
  mainRoot,
  MOBILE_LAYOUT,
  panelNode,
  readingIndices,
  rootOf,
  rootsOf,
  textOf,
  type Command,
  type DispatchOptions,
  type DispatchResult,
  type EdgeSide,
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
import { edgeDirection, en, withMessages, type DeepPartial, type Messages, type NamedParams } from './messages.ts';
import type { DockIcon, EntryPanel, MountOptions } from './mount.ts';
import { Hosts, titleText, type HostRec } from './views/hosts.ts';
import type { GroupView } from './views/group.ts';
import { Menus } from './views/menus.ts';
import { measure, type Space } from './measure.ts';
import { setupPrint } from './print.ts';
import { Reconciler } from './render/reconcile.ts';
import { renderNode, shownNode, type Pass } from './render/tree.ts';
import { builtinRenderers, type Renderer } from './render/renderers.ts';
import type { StackView } from './views/stack.ts';
import { Tooltip } from './tooltip.ts';
import { MoveDrag } from './drag/move.ts';
import { WindowDrag } from './drag/window.ts';
import { nativeEntry } from './drag/entry.ts';
import { Floats } from './views/float.ts';
import { Edges } from './views/edge.ts';
import { MobileView } from './views/mobile.ts';
import { Sheets } from './views/sheet.ts';
import { Board } from './views/board.ts';
import { Mosaics } from './views/mosaic.ts';
import { keepFocusOut, type Fold, type NodeNames } from './views/strip.ts';
import { SeparateWindows } from './views/separate.ts';

/**
 * A document the dock paints in: the main window's, or a separate window's
 * (`diseno-presentaciones.md`, 6). Each has its own live region, drop
 * preview, layers and listeners; nodes are made in the main document and
 * adopted when placed.
 */
export interface Surface {
  readonly doc: Document;
  readonly win: Window & typeof globalThis;
  readonly container: HTMLElement;
  readonly rootBox: HTMLElement;
  readonly overlay: HTMLElement;
  readonly parking: HTMLElement;
  readonly announcer: Announcer;
  /** The separate window's root; null for the main window (main and floating roots). */
  readonly root: Id | null;
}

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
  /** Separate windows (`diseno-presentaciones.md`, 6). */
  readonly separate: SeparateWindows;
  /** Tab and group drags with the pointer. */
  readonly moveDrag: MoveDrag;
  /** Says in the window that has focus (`diseno-presentaciones.md`, 6, 5). */
  readonly announcer: { say(text: string): void };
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
  layer(cls: string, at?: Node | null): HTMLElement;
  dragging(on: boolean): void;
  readonly groups: Map<Id, GroupView>;
  readonly recent: Map<Id, Id[]>;
}

let regionUid = 0;

/** An F6 stop: a group, an open panel of a stack, the strip of an edge, or the one of a collapsed part. */
type Stop = { readonly group: Id } | { readonly stack: Id; readonly instance: Id } | { readonly strip: EdgeSide } | { readonly fold: string };

/** Order of the roots, as the core's reading order (`queries/view.ts`). */
const ROOT_ORDER = ['edge:block-start', 'edge:inline-start', 'main', 'sheet', 'edge:inline-end', 'edge:block-end', 'floating'];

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
  readonly announcer: { say(text: string): void };
  readonly places: ReadonlySet<RootNode['place']['type']>;
  readonly floats: Floats;
  readonly edges: Edges;
  readonly sheets: Sheets;
  readonly board: Board;
  readonly mosaics: Mosaics;
  readonly mobile: MobileView;
  readonly separate: SeparateWindows;
  /** The main window's surface. */
  readonly main: Surface;
  /** The surface the user acted in last: announcements and frames go there. */
  private lastSurface: Surface | null = null;
  /** Announcements held while a window opens, to say them in it. */
  private sayHeld: string[] | null = null;
  readonly windowDrag: WindowDrag;
  readonly groups = new Map<Id, GroupView>();
  readonly stacks = new Map<Id, StackView>();
  /** Strips of what is collapsed, as painted last, by key. */
  readonly folds = new Map<string, Fold>();
  readonly recent = new Map<Id, Id[]>();

  private readonly renderers: ReadonlyMap<string, Renderer>;
  private regions = new Set<HTMLElement>();
  /** Hidden names of the regions, in the dock's language, by node. */
  private readonly regionNames = new Map<string, HTMLElement>();
  private readonly reconciler: Reconciler;
  private readonly rootBox: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly mainAnnouncer: Announcer;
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
    this.renderers = new Map([...builtinRenderers, ...(options.renderers ?? [])].map((x) => [x.id, x]));
    // Separate windows where the browser opens windows (`diseno-presentaciones.md`, 6, 16).
    this.places = new Set<RootNode['place']['type']>(typeof win.open === 'function' ? ['main', 'floating', 'window', 'edge', 'sheet'] : ['main', 'floating', 'edge', 'sheet']);
    this.hosts = new Hosts(this);
    this.reconciler = new Reconciler(this.doc, this.hosts);
    const tooltip = new Tooltip(container);
    this.cleanups.push(() => tooltip.dispose());
    // Menus open in the document of the element that opens them.
    this.menus = new MenuHost(
      (doc) => this.surfaceOfDoc(doc).container,
      () => this.rtl(),
      () => this.lang,
    );
    this.menuBuilders = new Menus(this);
    this.moveDrag = new MoveDrag(this);
    this.floats = new Floats(this);
    this.edges = new Edges(this);
    this.sheets = new Sheets(this);
    this.board = new Board(this);
    this.mosaics = new Mosaics(this);
    this.mobile = new MobileView(this);
    this.windowDrag = new WindowDrag(this);
    this.mainAnnouncer = new Announcer(container);
    this.announcer = {
      say: (text) => {
        if (this.sayHeld) {
          if (text) this.sayHeld.push(text);
          return;
        }
        this.activeSurface().announcer.say(text);
      },
    };

    container.classList.add('tsl-dock');
    container.dataset.tsl = 'dock';
    this.rootBox = this.doc.createElement('div');
    this.rootBox.className = 'tsl-roots';
    this.overlay = this.doc.createElement('div');
    this.overlay.className = 'tsl-preview';
    this.overlay.hidden = true;
    this.overlay.dataset.tsl = 'preview';
    container.append(this.rootBox, this.reconciler.parking, this.overlay, this.mainAnnouncer.region);
    this.mainAnnouncer.region.lang = this.lang;
    this.main = { doc: this.doc, win: this.win, container, rootBox: this.rootBox, overlay: this.overlay, parking: this.reconciler.parking, announcer: this.mainAnnouncer, root: null };
    this.cleanups.push(nativeEntry(this, container));

    this.cleanups.push(dock.subscribe(() => this.invalidate()));
    this.cleanups.push(dock.events.on('announce', (a) => this.announcer.say(this.messages.announce(a.key, this.named(a.params as Record<string, unknown>)))));
    dock.setBeforeClose((instance) => this.hosts.askClose(instance));
    this.cleanups.push(() => dock.setBeforeClose(null));

    this.cleanups.push(this.listen(this.main));
    this.separate = new SeparateWindows(this);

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

  /**
   * Keys, focus and pointer of a surface: shortcuts, F6 and menus work in each
   * window (`spec-dom.md`, 9). Returns the cleanup.
   */
  listen(s: Surface): () => void {
    const onKey = (e: KeyboardEvent): void => {
      this.lastSurface = s;
      this.onKeyCapture(e);
    };
    const onFocus = (e: FocusEvent): void => {
      this.lastSurface = s;
      this.onFocusIn(e);
    };
    const onPointer = (): void => {
      this.lastSurface = s;
    };
    const onWinFocus = (): void => {
      this.lastSurface = s;
    };
    s.container.addEventListener('keydown', onKey, true);
    s.container.addEventListener('focusin', onFocus);
    s.container.addEventListener('pointerdown', onPointer, true);
    s.win.addEventListener('focus', onWinFocus);
    return () => {
      s.container.removeEventListener('keydown', onKey, true);
      s.container.removeEventListener('focusin', onFocus);
      s.container.removeEventListener('pointerdown', onPointer, true);
      s.win.removeEventListener('focus', onWinFocus);
      if (this.lastSurface === s) this.lastSurface = null;
    };
  }

  /** Run `fn` holding back what it announces: a window it opens says it there (`diseno-presentaciones.md`, 6, 8). */
  holdSay<T>(fn: () => T): [T, string[]] {
    const prev = this.sayHeld;
    const held: string[] = [];
    this.sayHeld = held;
    try {
      return [fn(), held];
    } finally {
      this.sayHeld = prev;
    }
  }

  /** Every surface: the main window's and each open separate window's. */
  surfaces(): Surface[] {
    return [this.main, ...this.separate.surfaces()];
  }

  /** The surface of a document; the main one if it is none of the dock's. */
  surfaceOfDoc(doc: Document): Surface {
    return this.surfaces().find((s) => s.doc === doc) ?? this.main;
  }

  /** The surface an element is in. */
  surfaceOf(node: Node | null | undefined): Surface {
    return node ? this.surfaceOfDoc(node.ownerDocument ?? (node as Document)) : this.main;
  }

  /**
   * Where the user is: the surface with focus, else the last one acted in,
   * else the main one. Its live region speaks, and its frames run even while
   * the main window is minimized (`diseno-presentaciones.md`, 6, 5).
   */
  activeSurface(): Surface {
    const all = this.surfaces();
    // A menu open in a window: the user is there.
    const menuDoc = this.menus.openDoc;
    const inMenu = menuDoc ? all.find((s) => s.doc === menuDoc) : undefined;
    if (inMenu) return inMenu;
    const focused = all.find((s) => s.doc.hasFocus());
    if (focused) return focused;
    if (this.lastSurface && all.includes(this.lastSurface)) return this.lastSurface;
    return this.main;
  }

  /** The window of the active surface, for frames and timers. */
  activeWin(): Window & typeof globalThis {
    return this.activeSurface().win;
  }

  /** The window an element is in, for its frames, timers and observers (`diseno-presentaciones.md`, 6, 5). */
  winOf(el: Node): Window & typeof globalThis {
    return ((el.ownerDocument ?? (el as Document)).defaultView ?? this.win) as Window & typeof globalThis;
  }

  /** Put an element in the main window's parking now: a separate window is going away. */
  parkInMain(el: Element): void {
    this.reconciler.place(this.reconciler.parking, el, null);
  }

  /** The area the roots fill, in client coordinates: floating windows are placed in it. */
  areaBox(): DOMRect {
    return this.rootBox.getBoundingClientRect();
  }

  /** Size of that area, logical px. */
  areaSpace(): Space {
    const r = this.rootBox.getBoundingClientRect();
    if (r.width > 0 || !this.space) return { inline: r.width, block: r.height };
    return this.space;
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
    // A tab command on a board widget: it has no tabs (`diseno-presentaciones.md`, 8, hueco 20).
    if (r.status === 'rejected' && r.reason !== 'no-change') this.announcer.say(r.detail === 'widget' ? this.messages.board.noTabs() : this.messages.rejected(r.reason));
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
    this.mainAnnouncer.region.lang = this.lang;
    this.separate.retext();
    this.hosts.retext();
    this.invalidate();
  }

  groupName(group: Id): string {
    return this.layout().nodes[group]?.kind === 'tabs' ? this.nodeName(group) : '';
  }

  /** Name of any node: a group's name, or the name of the first group inside it. */
  nodeName(node: Id): string {
    // A grid has a name of its own: that of its first group would be the same as that group's (`diseno-presentaciones.md`, 9, hueco 28).
    if (this.layout().nodes[node]?.kind === 'mosaic') {
      const all = this.panelsOf(node);
      if (all.length) return this.messages.mosaic.name(all.slice(0, 2).map((p) => this.panelName(p).text), Math.max(0, all.length - 2));
    }
    const first = this.namedNode(node);
    if (!first) return '';
    const { names, more } = this.nodeNames(first.id);
    if (!names.length) return this.messages.emptyGroupLabel(first.kind === 'tabs' && first.role === 'documents');
    return this.messages.groupLabel(names.map((n) => n.text), more);
  }

  /** The panels that name a node, each with its language: three at most, and how many more. */
  nodeNames(node: Id): NodeNames {
    const first = this.namedNode(node);
    const shown = this.layout().nodes[node]?.kind === 'mosaic' ? this.panelsOf(node) : first ? this.shownPanels(first) : [];
    return { names: shown.slice(0, 3).map((p) => this.panelName(p)), more: Math.max(0, shown.length - 3) };
  }

  /** The first group in a node, or a stack with something shown: a stack is named by its panels, as a tab list is. */
  private namedNode(node: Id): Extract<LayoutNode, { kind: 'tabs' | 'stack' }> | undefined {
    const l = this.layout();
    const queue: Id[] = [node];
    while (queue.length) {
      const x = l.nodes[queue.shift() as Id];
      if (x?.kind === 'tabs' || (x?.kind === 'stack' && this.shownPanels(x).length)) return x;
      if (x && 'children' in x) queue.push(...x.children);
    }
    return undefined;
  }

  /** Every panel shown in a node, in order. */
  panelsOf(node: Id): Id[] {
    const n = this.layout().nodes[node];
    if (n?.kind === 'tabs' || n?.kind === 'stack') return this.shownPanels(n);
    return n && 'children' in n ? n.children.flatMap((c) => this.panelsOf(c)) : [];
  }

  private shownPanels(n: Extract<LayoutNode, { kind: 'tabs' | 'stack' }>): Id[] {
    const l = this.layout();
    return n.children.flatMap((c) => {
      const p = l.nodes[c];
      return p?.kind === 'panel' && !p.hidden && this.isKnown(p.instance) ? [p.instance] : [];
    });
  }

  isKnown(instance: Id): boolean {
    const inst = this.dock.state.doc.instances[instance];
    return !!inst && !inst.migrationFailed && !!this.dock.type(inst.type);
  }

  closePanel(instance: Id, fromUser: boolean): void {
    const group = this.groupOfInstance(instance);
    const stack = this.stackOfInstance(instance);
    // A board widget that goes: the next in reading order, or the one before (`diseno-presentaciones.md`, 8, hueco 16).
    const nextWidgets = group ? this.board.neighbours(group) : [];
    const r = fromUser ? this.act({ type: 'panel.close', instance }) : this.dock.dispatch({ type: 'panel.close', instance });
    const after = (): void => {
      if (this.focusDockEmpty()) return;
      const l = this.layout();
      if (group && nextWidgets.length && !this.groups.get(group)?.visibleInstances().length) {
        this.flush();
        const next = nextWidgets.find((w) => l.nodes[w] && this.groups.get(w)?.visibleInstances().length);
        if (next) return this.focusGroup(next);
      }
      if (group && this.layout().nodes[group]) this.focusGroup(group);
      else if (stack && this.layout().nodes[stack.id]) this.focusNode(stack.id);
      else if (stack) this.focusFirst();
    };
    if (r.status === 'pending') void r.result.then(after);
    else if (r.status === 'applied') after();
  }

  focusGroup(group: Id): void {
    this.flush();
    const remembered = this.lastFocus.get(group);
    const gv = this.groups.get(group);
    this.mosaics.reveal(gv?.el);
    if (remembered?.isConnected && gv?.el.contains(remembered) && !remembered.closest('[inert]') && focusEl(remembered)) return;
    gv?.focusEntry();
  }

  focusTab(instance: Id): void {
    this.flush();
    const group = this.groupOfInstance(instance);
    if (group) {
      this.mosaics.reveal(this.groups.get(group)?.el);
      this.groups.get(group)?.focusTab(instance);
    } else this.stackOfInstance(instance)?.focusHeader(instance);
  }

  preview(target: { el: Element; side?: 'inline-start' | 'inline-end' | 'block-start' | 'block-end' } | null): void {
    for (const s of this.surfaces()) s.overlay.hidden = true;
    if (!target) return;
    // Painted in the target's window (`diseno-presentaciones.md`, 6, 7).
    const surf = this.surfaceOf(target.el);
    const c = surf.container.getBoundingClientRect();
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
    Object.assign(surf.overlay.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    surf.overlay.hidden = false;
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
    if (made) afterPaint(this.activeWin(), () => this.focusTab(made));
    return true;
  }

  /** An element drawn over the dock while dragging (resize line, copy, compass); removed by the caller. */
  layer(cls: string, at?: Node | null): HTMLElement {
    const surf = this.surfaceOf(at);
    const el = surf.doc.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    surf.container.append(el);
    return el;
  }

  /** While a drag lasts: the panels take no pointer events, or an iframe would swallow the drag (`diseno-arrastre.md`, 1). */
  dragging(on: boolean): void {
    for (const s of this.surfaces()) s.container.toggleAttribute('data-tsl-dragging', on);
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
    if (typeof p.layout === 'string') out.layout = p.layout === MOBILE_LAYOUT ? this.messages.mobile.layoutName() : (this.dock.layoutName(p.layout) ?? '');
    if (typeof p.command === 'string') out.command = this.messages.commandName(p.command as Command['type']);
    if (typeof p.zone === 'string') out.zone = this.messages.zoneName(p.zone);
    if (typeof p.root === 'string' && this.layout().nodes[p.root]) out.window = this.floats.windowName(p.root);
    for (const k of ['index', 'level', 'value', 'reason', 'width', 'target', 'row', 'column', 'track', 'count'] as const) if (p[k] !== undefined) out[k] = p[k];
    if (typeof p.value === 'string' && /^(inline|block)-(start|end)$/.test(p.value)) out.edge = edgeDirection(p.value as EdgeSide, this.rtl());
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
    return this.groups.get(node)?.el ?? this.stacks.get(node)?.el ?? this.reconciler.get(node) ?? null;
  }

  /** The id of a hidden text naming a region, kept beside the announcer. */
  regionLabel(node: string, name: string): string {
    let span = this.regionNames.get(node);
    if (!span) {
      span = this.doc.createElement('span');
      span.id = `tsl-region-${++regionUid}`;
      span.hidden = true;
      span.dataset.tsl = 'region-name';
      this.container.append(span);
      this.regionNames.set(node, span);
    }
    span.lang = this.lang;
    if (span.textContent !== name) span.textContent = name;
    return span.id;
  }

  /** Focus what a node shows: a group, the header of a panel in a stack, or the first of these inside. */
  focusNode(node: Id): void {
    this.flush();
    const l = this.layout();
    const queue: Id[] = [node];
    while (queue.length) {
      const id = queue.shift() as Id;
      const n = l.nodes[id];
      if (!n) continue;
      if (n.kind === 'tabs') return this.focusGroup(id);
      if (n.kind === 'panel' && n.parent && this.stacks.get(n.parent)?.focusHeader(n.instance)) return;
      if (n.kind === 'stack') {
        const st = this.stacks.get(id);
        const first = st?.instances()[0];
        if (st && first && st.focusHeader(first)) return;
      }
      if ('children' in n) queue.push(...n.children);
    }
  }

  /**
   * F6 stops in reading order: groups, and each open panel of a stack by its
   * header; a stack with none open stops at its first header.
   */
  private stops(surface: Surface = this.main): Stop[] {
    const l = this.layout();
    const order = new Set(this.dock.readingOrder().map((o) => o.group));
    const out: Stop[] = [];
    const visit = (id: Id): void => {
      const n = l.nodes[id];
      if (!n) return;
      if (n.kind === 'tabs') {
        if (order.has(id)) out.push({ group: id });
        return;
      }
      if (n.kind === 'stack') {
        const st = this.stacks.get(id);
        if (!st || st.el.hasAttribute('inert')) return;
        const open = st.openInstances();
        const first = st.instances()[0];
        for (const instance of open.length ? open : first ? [first] : []) out.push({ stack: id, instance });
        return;
      }
      // A board in reading order (`diseno-presentaciones.md`, 8, 5).
      if (n.kind === 'grid') for (const k of readingIndices(n.cells)) visit(n.children[k] as Id);
      else if (n.kind === 'mosaic') {
        for (const s of this.mosaics.stops(n)) {
          if ('fold' in s) out.push(s);
          else visit(s.group);
        }
      } else if ('children' in n) {
        for (const c of n.children) {
          if (!foldedChild(l, c)) visit(c);
          else if (this.folds.has(`${c}|strip`) && !coveredBy(l, coveringGroup(this.dock.state), c)) out.push({ fold: `${c}|strip` });
        }
      }
    };
    // F6 stays in the window it is pressed in; between windows, the system moves (`diseno-presentaciones.md`, 6, 5).
    if (surface.root !== null) {
      visit(surface.root);
      return out;
    }
    // The roots in the core's reading order: edges around the main root, open sheets after it,
    // then the floating windows from the back (`queries/view.ts`; `diseno-presentaciones.md`, 5, 13 and 7, huecos 5 and 24).
    const rank = (r: RootNode): [number, number] => {
      const p = r.place;
      const key = p.type === 'edge' ? `edge:${p.side}` : p.type;
      return [ROOT_ORDER.indexOf(key), p.type === 'floating' ? p.z : 0];
    };
    const roots = rootsOf(l).filter((r) => ROOT_ORDER.includes(r.place.type === 'edge' ? `edge:${r.place.side}` : r.place.type));
    roots.sort((a, b) => {
      const [ra, za] = rank(a);
      const [rb, zb] = rank(b);
      return ra - rb || za - zb;
    });
    for (const r of roots) {
      // The strip of an edge is one stop of its own, before its docked groups.
      if (r.place.type === 'edge' && this.edges.strips.has(r.place.side)) out.push({ strip: r.place.side });
      visit(r.id);
    }
    return out;
  }

  /** F6 when stacks or strips are shown; false when there are none and the core's order does it. */
  private hopStops(from: HTMLElement, forward: boolean): boolean {
    const windows = this.separate.surfaces().length > 0;
    if (this.stacks.size === 0 && this.edges.strips.size === 0 && this.folds.size === 0 && !windows) return false;
    const stops = this.stops(this.surfaceOf(from));
    if (!windows && !stops.some((s) => !('group' in s))) return false;
    const entry = from.closest<HTMLElement>('[data-tsl="entry"]');
    const group = from.closest<HTMLElement>('.tsl-group')?.dataset.tslNode;
    const strip = group ? undefined : from.closest<HTMLElement>('[data-tsl="edge-strip"]')?.dataset.side;
    const fold = [...this.folds].find(([, f]) => f.el.contains(from))?.[0];
    const at = stops.findIndex((s) =>
      'stack' in s ? entry?.dataset.tslInstance === s.instance : 'strip' in s ? strip === s.strip : 'fold' in s ? fold === s.fold : s.group === group,
    );
    const next = stops[at < 0 ? (forward ? 0 : stops.length - 1) : (at + (forward ? 1 : -1) + stops.length) % stops.length];
    if (!next) return true;
    if ('stack' in next) this.stacks.get(next.stack)?.focusHeader(next.instance);
    else if ('strip' in next) this.edges.focusStrip(next.strip);
    else if ('fold' in next) {
      const el = this.folds.get(next.fold)?.el;
      this.mosaics.reveal(el);
      focusEl(el);
    } else {
      if (this.dock.state.view.activeGroup !== next.group) this.dock.dispatch({ type: 'focus.group', group: next.group });
      this.focusGroup(next.group);
    }
    return true;
  }

  /** The stack a panel is shown in, if any. */
  stackOfInstance(instance: Id): StackView | undefined {
    const l = this.layout();
    const p = panelNode(l, instance);
    return p?.parent ? this.stacks.get(p.parent) : undefined;
  }

  private render(): void {
    this.pending = false;
    if (this.disposed) return;
    if (this.dock.status === 'loading') return;
    const hadFocus = this.surfaces()
      .filter((s) => s.container.contains(s.doc.activeElement))
      .map((s) => ({ s, hint: this.mosaics.hint(s.doc.activeElement) }));
    this.paint();
    const now = this.surfaces();
    for (const { s, hint } of hadFocus) {
      if (!now.includes(s)) continue;
      const a = s.doc.activeElement;
      if (a && a !== s.doc.body && s.container.contains(a)) continue;
      // Its separator or strip went (`diseno-presentaciones.md`, 9, huecos 1 and 51).
      if (hint && this.mosaics.recover(hint)) continue;
      const g = this.dock.state.view.activeGroup;
      const el = g ? this.groups.get(g)?.el : undefined;
      if (g && el?.isConnected && el.ownerDocument === s.doc && this.dock.foldedAt(g) === null) this.focusGroup(g);
      else this.focusFirst(s);
    }
  }

  private paint(): void {
    const s = this.dock.state;
    const l = activeLayout(s);
    const main = mainRoot(l);
    const r = this.reconciler;
    // Sizes against each root's own measured box: with edges, the main root no longer fills the dock (hueco 25).
    const sizes = new Map<Id, number[]>();
    const mainSpace = main ? (this.edges.spaceOf(main.id) ?? this.space) : undefined;
    if (main && mainSpace) for (const [k, x] of this.dock.sizes(main.id, mainSpace)) sizes.set(k, x);
    for (const root of rootsOf(l)) {
      const sp = root.place.type === 'edge' ? this.edges.spaceOf(root.id) : undefined;
      if (sp) for (const [k, x] of this.dock.sizes(root.id, sp)) sizes.set(k, x);
    }
    const pass: Pass = {
      v: this,
      r,
      l,
      s,
      sizes,
      seen: new Set<string>(),
      placed: new Set<Id>(),
      // A presentation with no renderer is painted as free; the core still applies its rules.
      renderer: (main && this.renderers.get(main.presentation)) || (this.renderers.get('free') as Renderer),
      regions: new Set<HTMLElement>(),
      labels: new Set<string>(),
      concealed: new Set<Id>(),
    };
    r.begin();
    this.folds.clear();
    // The main root always inside the frame of the edges, so it never moves (`views/edge.ts`).
    const mobile = this.mobile.begin(l);
    const mainEl = main ? renderNode(pass, main.id) : null;
    // The mobile view: its top bar, and the sheets after the main root (`diseno-presentaciones.md`, 7).
    const lead = mobile && main ? [this.mobile.topBar(pass)] : [];
    const kids = [this.edges.paint(pass, mainEl, lead, this.places.has('sheet') ? this.sheets.paint(pass, l) : [])];
    this.edges.frame?.toggleAttribute('data-tsl-mobile', mobile);
    // Floating windows over the main root, in a stable order: raising one only changes its z-index.
    if (this.places.has('floating')) {
      const cover = coveringGroup(s);
      // A window is covered by a group of another root, never by its own (that one fills the dock instead).
      const covered = (id: Id): boolean => !!cover && rootOf(l, cover) !== id && coveredBy(l, cover, id);
      kids.push(...this.floats.paint(pass, l, this.areaSpace(), (id) => shownNode(this, l, id), covered));
    }
    r.setChildren(this.rootBox, kids);
    // Each separate window's root in its own document (`diseno-presentaciones.md`, 6, 3).
    if (this.places.has('window')) this.separate.paint(pass, l);
    this.floats.finish();
    r.end();
    keepFocusOut(this.folds);
    this.mosaics.finish();
    this.edges.finish();
    this.sheets.finish();
    for (const g of this.groups.values()) g.settleActions();
    this.relocateLabels();
    for (const g of this.groups.values()) g.rewatch();
    for (const el of this.regions) {
      if (pass.regions.has(el)) continue;
      el.removeAttribute('role');
      el.removeAttribute('aria-labelledby');
      delete el.dataset.tslRegion;
    }
    this.regions = pass.regions;
    // A region may be named by several texts (a window: «Floating window» and its panels).
    const named = new Set([...pass.labels, ...[...pass.regions].flatMap((el) => (el.getAttribute('aria-labelledby') ?? '').split(/\s+/))]);
    for (const [key, span] of this.regionNames) {
      if (named.has(span.id)) continue;
      span.remove();
      this.regionNames.delete(key);
    }

    // Created panels no longer placed wait in the parking, still mounted.
    for (const [id, rec] of this.hosts.recs) {
      if (!s.doc.instances[id]) {
        this.hosts.remove(id);
        continue;
      }
      if (!pass.placed.has(id)) {
        // A panel hidden in a separate window waits in that window: it does not reload twice (`diseno-presentaciones.md`, 6, 4).
        const node = panelNode(l, id);
        const home = node ? this.separate.parkingFor(rootOf(l, node.id)) : null;
        const parking = home ?? r.parking;
        if (rec.panel.parentNode !== parking) r.place(parking, rec.panel, null);
        this.hosts.setShown(rec, false);
      }
    }
    r.sweep(pass.seen, (key) => {
      this.floats.sweep(key);
      const g = this.groups.get(key);
      if (g) {
        g.dispose();
        this.groups.delete(key);
      }
      const st = this.stacks.get(key);
      if (st) {
        st.dispose();
        this.stacks.delete(key);
      }
    });
    // Windows whose root left close now, their panels already where the state puts them (hueco 11).
    this.separate.finish();
    this.container.dataset.tslLocked = l.locked ? 'true' : 'false';
    // The width class, and `mobile` when it is painted as a phone, for the app's CSS (decision 2).
    const wc = this.dock.widths().find((w) => w.id === s.view.widthClass);
    this.container.dataset.tslWidth = wc?.mobile ? `${s.view.widthClass} mobile` : s.view.widthClass;
  }

  /**
   * A hidden text names an element only in its own document: after each
   * render, each text goes to the document of the element it names.
   */
  private relocateLabels(): void {
    if (this.separate.surfaces().length === 0 && ![...this.regionNames.values()].some((s) => s.ownerDocument !== this.doc)) return;
    const byId = new Map([...this.regionNames.values()].map((s) => [s.id, s]));
    for (const s of this.surfaces()) {
      for (const el of s.container.querySelectorAll('[aria-labelledby],[aria-describedby]')) {
        const ids = `${el.getAttribute('aria-labelledby') ?? ''} ${el.getAttribute('aria-describedby') ?? ''}`.split(/\s+/);
        for (const id of ids) {
          const span = byId.get(id);
          if (span && span.parentNode !== s.container) s.container.append(span);
        }
      }
    }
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
    this.floats.noteFocus(group);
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
    // The header of a panel in a stack acts as its tab does.
    const head = t.closest<HTMLElement>('.tsl-entry-bar') ? t.closest<HTMLElement>('[data-tsl="entry"]') : null;
    const instance = tab?.dataset.tslInstance ?? head?.dataset.tslInstance ?? null;
    const group = t.closest<HTMLElement>('.tsl-group')?.dataset.tslNode ?? this.dock.state.view.activeGroup;
    // A command the presentation refuses is said, not silently dropped (`diseno-presentaciones.md`, 2).
    if (id === 'panel.move' && instance && !this.dock.permits('panel.move')) {
      this.announcer.say(this.messages.rejected('presentation'));
      return true;
    }
    if (head && instance) {
      const st = this.stackOfInstance(instance);
      if (id === 'panel.rename') return st?.startRename(instance) ?? false;
      if (id === 'panel.close') {
        if (st?.closable(instance)) this.closePanel(instance, true);
        return true;
      }
    }
    if (id === 'focus.nextGroup' || id === 'focus.prevGroup') {
      const gv = group ? this.groups.get(group) : undefined;
      if (gv?.hopLists(t, id === 'focus.nextGroup')) return true;
      if (this.hopStops(t, id === 'focus.nextGroup')) return true;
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
        afterPaint(this.activeWin(), () => this.focusGroup(group));
        return true;
      case 'history.undo':
      case 'history.redo': {
        // A step that brings back a separate window opens it within this key press (`diseno-presentaciones.md`, 6, 13).
        const surf = this.surfaceOf(t);
        if (this.separate.history(id === 'history.undo' ? 'undo' : 'redo').opened) return true;
        if (group) afterPaint(this.activeWin(), () => (this.layout().nodes[group] ? this.focusGroup(group) : this.focusFirst(this.surfaces().includes(surf) ? surf : this.main)));
        return true;
      }
      case 'window.detach': {
        // From a tab, the panel; from elsewhere in a floating window, the whole window.
        const win = rootOf(this.layout(), t.closest<HTMLElement>('[data-tsl-window]')?.dataset.tslWindow ?? group ?? '');
        const wr = win ? this.layout().nodes[win] : undefined;
        if (instance) this.separate.detach({ instance });
        else if (wr?.kind === 'root' && wr.place.type === 'floating') this.separate.detach({ root: wr.id });
        else if (group) this.separate.detach({ group });
        else return false;
        return true;
      }
      case 'window.attach': {
        const root = this.surfaceOf(t).root;
        if (root === null) return false;
        this.separate.back(root);
        return true;
      }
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
      case 'window.float':
        // From a tab or the header of a panel in a stack; focus follows it (`diseno-presentaciones.md`, 5, 15).
        if (!instance) return false;
        this.floats.float({ instance });
        return true;
      case 'window.dock': {
        const root = rootOf(this.layout(), t.closest<HTMLElement>('[data-tsl-window]')?.dataset.tslWindow ?? group ?? '');
        const r = root ? this.layout().nodes[root] : undefined;
        if (r?.kind !== 'root' || r.place.type !== 'floating') return false;
        this.floats.dock(r.id);
        return true;
      }
      case 'edge.dock': {
        // From a tab, the panel; from elsewhere in a group, the group (`diseno-presentaciones.md`, 7, decision 8).
        const anchor = tab ?? head ?? (group ? this.groups.get(group)?.headerEl : undefined);
        if (!anchor) return false;
        this.menuBuilders.openEdge(anchor, instance ? { instance } : { group: group as Id });
        return true;
      }
      case 'edge.autoHide': {
        const g = group ? this.layout().nodes[group] : undefined;
        if (g?.kind !== 'tabs' || !group) return false;
        const r = this.act({ type: 'edge.autoHide', group, autoHide: !g.autoHide });
        if (r.status === 'applied') afterPaint(this.activeWin(), () => (g.autoHide ? this.focusGroup(group) : this.edges.focusButton(group)));
        return true;
      }
      case 'sheet.height': {
        // The sheet's height menu, from inside it (hueco 43).
        const handle = t.closest<HTMLElement>('[data-tsl="sheet"]')?.querySelector<HTMLElement>('[data-tsl="sheet-handle"]');
        if (!handle) return false;
        handle.click();
        return true;
      }
      case 'mosaic.columns':
      case 'mosaic.swap': {
        // Their submenus, from anywhere in a group of a grid (`diseno-presentaciones.md`, 9, hueco 17).
        const anchor = tab ?? (group ? this.groups.get(group)?.headerEl : undefined);
        return !!anchor && !!group && this.menuBuilders.openGrid(anchor, group, id === 'mosaic.columns' ? 'columns' : 'move');
      }
      case 'mosaic.arrange': {
        const top = group ? this.menuBuilders.arrangeFrom(group) : null;
        if (!group || top === null) return false;
        this.menuBuilders.arrange(top, group);
        return true;
      }
      case 'panels.all':
        if (!this.mobile.active) return false;
        this.mobile.openAll(t);
        return true;
      default:
        return false;
    }
  }

  focusActive(group: Id): void {
    this.flush();
    const act = this.layout().active[group];
    if (act) this.focusTab(act);
  }

  /** Focus the active tab of the first group in a node, or the first header of a stack; false when nothing in it takes focus. */
  focusFront(node: Id): boolean {
    const l = this.layout();
    let id = node;
    let n = l.nodes[id];
    while (n && n.kind !== 'tabs' && n.kind !== 'stack' && 'children' in n && n.children[0] !== undefined) {
      id = n.children[0];
      n = l.nodes[id];
    }
    if (!n || this.dock.foldedAt(id) !== null) return false;
    const act = l.active[id];
    if (n.kind === 'tabs' && act) this.focusTab(act);
    else this.focusNode(id);
    return !!this.nodeEl(id)?.contains(this.surfaceOf(this.nodeEl(id)).doc.activeElement);
  }

  /** Focus the dock's empty state, if nothing else is on screen. */
  focusDockEmpty(surface: Surface = this.main): boolean {
    this.flush();
    const el = surface.rootBox.querySelector<HTMLElement>('[data-tsl="dock-empty"]');
    return !!el && focusEl(el);
  }

  /** Focus the first stop of a window: its empty state, or its first group or stack header. */
  focusFirst(surface: Surface = this.main): void {
    if (this.focusDockEmpty(surface)) return;
    // Not a strip: focusing its button would peek a group the user did not ask for.
    const stop = this.stacks.size || surface.root !== null ? this.stops(surface).find((x) => 'stack' in x || 'group' in x) : undefined;
    if (stop && 'stack' in stop) {
      this.stacks.get(stop.stack)?.focusHeader(stop.instance);
      return;
    }
    if (stop && 'group' in stop) {
      this.focusGroup(stop.group);
      return;
    }
    const l = this.layout();
    const first = this.dock.readingOrder().find((o) => {
      const r = l.nodes[rootOf(l, o.group) ?? ''];
      return !(r?.kind === 'root' && r.place.type === 'window');
    });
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
    this.floats.dispose();
    this.edges.dispose();
    this.sheets.dispose();
    this.board.dispose();
    this.mobile.dispose();
    this.separate.dispose();
    this.hosts.dispose();
    this.container.replaceChildren();
    this.container.classList.remove('tsl-dock');
    this.container.removeAttribute('aria-busy');
  }
}
