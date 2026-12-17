// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Separate windows (`diseno-presentaciones.md`, 6): each `window` root is
 * painted in a window of the system, opened with `window.open` within the
 * user's click or key, or in the browser's always-on-top window (Document
 * Picture-in-Picture). Panels are adopted into its document and come back to
 * the main one when it closes. One rule ties the state's window roots to the
 * open windows (hueco 11): a root without its window becomes a floating
 * window to reopen, and a window without its root closes.
 */
import { outerRoot, panelNode, rootsOf, type Id, type Layout, type Movable, type Rect, type RootNode, type TabsNode } from '@tessellae/core';
import { Announcer } from '../announce.ts';
import { nativeEntry } from '../drag/entry.ts';
import { afterPaint, focusEl } from '../focus.ts';
import type { Space } from '../measure.ts';
import type { MenuItem } from '../menu/menu.ts';
import { setupPrint } from '../print.ts';
import { renderNode, type Pass } from '../render/tree.ts';
import { Tooltip } from '../tooltip.ts';
import type { DockView, Surface } from '../view.ts';

type Win = Window & typeof globalThis;
type WindowPlace = Extract<RootNode['place'], { type: 'window' }>;

/** Document Picture-in-Picture, where it exists (`investigacion.md`, Ventana aparte). */
interface PipApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  readonly window: Window | null;
}

/** A screen of the Window Management API. */
interface ScreenInfo {
  readonly label?: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly availLeft: number;
  readonly availTop: number;
  readonly availWidth: number;
  readonly availHeight: number;
}

interface ScreenDetails {
  readonly screens: readonly ScreenInfo[];
  readonly currentScreen: ScreenInfo;
}

/** Inherited text properties copied from the dock's container to the window's (decision 2). */
const TEXT_PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'color', 'color-scheme'] as const;

/** One open separate window. */
class SepWin {
  readonly root: Id;
  readonly win: Win;
  /** In the browser's always-on-top window. */
  readonly onTop: boolean;
  readonly surface: Surface;
  readonly el: HTMLElement;
  readonly bar: HTMLElement;
  readonly title: HTMLElement;
  readonly backBtn: HTMLButtonElement;
  readonly menuBtn: HTMLButtonElement;
  readonly body: HTMLElement;
  readonly cleanups: (() => void)[] = [];
  /** Its only group, when that group's header is the title bar. */
  titled: Id | null = null;
  /** The space of its tree, as told to the core last. */
  space: Space | null = null;
  /** Closed by the dock: its `pagehide` brings nothing back. */
  closing = false;
  /** Timer that reads its place on the screen after a resize. */
  spotTimer = 0;

  constructor(root: Id, win: Win, onTop: boolean, surface: Surface, parts: Pick<SepWin, 'el' | 'bar' | 'title' | 'backBtn' | 'menuBtn' | 'body'>) {
    this.root = root;
    this.win = win;
    this.onTop = onTop;
    this.surface = surface;
    this.el = parts.el;
    this.bar = parts.bar;
    this.title = parts.title;
    this.backBtn = parts.backBtn;
    this.menuBtn = parts.menuBtn;
    this.body = parts.body;
  }
}

/** The «Reopen N windows» bar (decision 12). */
interface ReopenBar {
  readonly el: HTMLElement;
  readonly text: HTMLElement;
  readonly reopen: HTMLButtonElement;
  readonly dismiss: HTMLButtonElement;
}

export class SeparateWindows {
  private readonly v: DockView;
  private readonly open = new Map<Id, SepWin>();
  /** Windows opened within a gesture, waiting for their root's first paint. */
  private readonly pending = new Map<Id, { win: Win; onTop: boolean }>();
  /** Windows whose root left the state in this render: closed once the render is done. */
  private leaving: SepWin[] = [];
  /** The main page is closing or going to the back-forward cache (decision 11). */
  private mainClosing = false;
  private disposed = false;
  /** Reopenable windows the user dismissed from the bar, until the next load. */
  private readonly dismissed = new Set<Id>();
  private bar: ReopenBar | null = null;
  private barCount = 0;
  /** «Move to screen» was refused by the browser. */
  private screensDenied = false;
  private observer: MutationObserver | null = null;
  private syncQueued = false;
  private readonly cleanups: (() => void)[] = [];

  constructor(v: DockView) {
    this.v = v;
    const onHide = (): void => this.onMainHide();
    const onShow = (e: PageTransitionEvent): void => {
      if (!e.persisted) return;
      // Back from the back-forward cache: its windows were closed on the way out (hueco 12).
      this.mainClosing = false;
      this.v.dock.closeWindows();
    };
    v.win.addEventListener('pagehide', onHide);
    v.win.addEventListener('pageshow', onShow);
    this.cleanups.push(() => {
      v.win.removeEventListener('pagehide', onHide);
      v.win.removeEventListener('pageshow', onShow);
    });
  }

  /** The surfaces of the open windows. */
  surfaces(): Surface[] {
    const out: Surface[] = [];
    for (const sw of this.open.values()) if (!sw.closing) out.push(sw.surface);
    return out;
  }

  /** The parking of a window root's window, for its hidden panels (decision 4); null for other roots. */
  parkingFor(root: Id | null | undefined): HTMLElement | null {
    const sw = root ? this.open.get(root) : undefined;
    return sw && !sw.closing ? sw.surface.parking : null;
  }

  /** The panel is in a separate window's root, also from a dock inside one of its panels. */
  holds(instance: Id): boolean {
    const l = this.v.layout();
    const node = panelNode(l, instance);
    return !!node && outerRoot(l, node.id)?.place.type === 'window';
  }

  /** The window whose title bar is this group's header. */
  titledBy(group: Id): Id | null {
    for (const sw of this.open.values()) if (sw.titled === group && !sw.closing) return sw.root;
    return null;
  }

  /** The name of a tab or a group, for announcements. */
  nameOf(what: Movable): string {
    const v = this.v;
    if ('instance' in what) return v.panelName(what.instance).text;
    return v.groupName(what.group);
  }

  private pip(): PipApi | null {
    const v = this.v;
    const api = (v.win as Win & { documentPictureInPicture?: PipApi }).documentPictureInPicture;
    // Only from the top-level page (`pruebas.md`, 16).
    let top = false;
    try {
      top = v.win.top === v.win;
    } catch {
      top = false;
    }
    return api && top ? api : null;
  }

  private anyOnTop(except?: Id): boolean {
    for (const sw of this.open.values()) if (sw.onTop && sw.root !== except && !sw.closing) return true;
    return !!this.pip()?.window && ![...this.open.values()].some((sw) => sw.onTop && sw.root === except);
  }

  // ---------------------------------------------------------------- opening

  /**
   * Open a window of the system now, within the user's gesture (decision 1).
   * `rect`: inner size and screen position. Null when the browser blocks it.
   */
  private openWindow(rect: Rect | null, name: string): Win | null {
    const v = this.v;
    const r = rect ?? this.defaultRect();
    const features = `popup,width=${Math.round(r.width)},height=${Math.round(r.height)},left=${Math.round(r.x)},top=${Math.round(r.y)}`;
    const tryOpen = (n: string): Win | null => {
      try {
        return v.win.open('', n, features) as Win | null;
      } catch {
        return null;
      }
    };
    let w = tryOpen(name);
    if (!w) return null;
    try {
      void w.document.body;
    } catch {
      // A window of the same name left on another site: a new one instead (hueco 20).
      w.close();
      w = tryOpen('');
    }
    return w;
  }

  /** A window's default place: centred over the main window, the size of a floating window. */
  private defaultRect(): Rect {
    const w = this.v.win;
    const width = 480;
    const height = 320;
    return { x: w.screenX + Math.max(0, (w.outerWidth - width) / 2), y: w.screenY + Math.max(0, (w.outerHeight - height) / 2), width, height };
  }

  /** The place on the screen of what leaves: over where it is, at least its least size (decision 1). */
  private screenRectOf(what: Movable | { root: Id }): Rect {
    const v = this.v;
    const l = v.layout();
    let node: Id | null;
    if ('root' in what) node = what.root;
    else if ('group' in what) node = what.group;
    else node = v.groupOfInstance(what.instance);
    const el = 'root' in what ? (v.floats.views.get(what.root)?.el ?? null) : node ? v.nodeEl(node) : null;
    if (!el?.isConnected) return this.defaultRect();
    const win = v.winOf(el);
    const r = el.getBoundingClientRect();
    const min = node && l.nodes[node] ? v.dock.minSpace(node) : { inline: 0, block: 0 };
    const side = Math.max(0, (win.outerWidth - win.innerWidth) / 2);
    const top = Math.max(0, win.outerHeight - win.innerHeight - side);
    return {
      x: win.screenX + side + r.left,
      y: win.screenY + top + r.top,
      width: Math.max(r.width, min.inline, 200),
      height: Math.max(r.height, min.block, 120),
    };
  }

  /**
   * «Separate window» and «Open in new window» (decision 7): check, open the
   * window within this gesture, then the command; a rejected command closes
   * it again (decision 1).
   */
  detach(what: Movable | { readonly root: Id }): boolean {
    const v = this.v;
    const why = v.places.has('window') ? v.dock.check({ type: 'window.detach', what }, { gesture: true }) : 'presentation';
    if (why !== null) {
      v.announcer.say(v.messages.rejected(why));
      return false;
    }
    const from = v.activeSurface();
    const rect = this.screenRectOf(what);
    const win = this.openWindow(rect, 'root' in what ? `tsl-${what.root}` : '');
    if (!win) {
      v.announcer.say(v.messages.separate.blocked());
      return false;
    }
    const [r, said] = v.holdSay(() => v.act({ type: 'window.detach', what, rect }, { gesture: true }));
    const root = r.status === 'applied' ? (r.announce.params as { root?: Id }).root : undefined;
    if (!root) {
      win.close();
      for (const t of said) from.announcer.say(t);
      return false;
    }
    try {
      win.name = `tsl-${root}`;
    } catch {
      /* the name is only for reuse (hueco 20) */
    }
    this.pending.set(root, { win, onTop: false });
    this.arrive(root, said, 'instance' in what ? what.instance : null);
    return true;
  }

  /** After a window opened: paint it, focus its active tab and say it there (decision 8). */
  private arrive(root: Id, said: readonly string[], instance: Id | null): void {
    const v = this.v;
    v.flush();
    const sw = this.open.get(root);
    if (!sw) {
      for (const t of said) v.announcer.say(t);
      return;
    }
    try {
      sw.win.focus();
    } catch {
      /* the system may keep it behind */
    }
    if (instance && v.groupOfInstance(instance)) v.focusTab(instance);
    else v.focusFirst(sw.surface);
    for (const t of said) sw.surface.announcer.say(t);
  }

  /** «Reopen»: a floating window that was a separate window opens again where it was on the screen (decisions 12, 15). */
  reopen(root: Id): void {
    const v = this.v;
    const r = v.layout().nodes[root];
    if (r?.kind !== 'root' || r.place.type !== 'floating') return;
    const spot = r.place.window;
    const rect = spot?.rect ?? this.screenRectOf({ root });
    const why = v.dock.check({ type: 'window.reopen', root, rect }, { gesture: true });
    if (why !== null) {
      v.announcer.say(v.messages.rejected(why));
      return;
    }
    const pip = spot?.onTop ? this.pip() : null;
    if (pip && !this.anyOnTop()) {
      // The same click asks for the always-on-top window.
      pip.requestWindow({ width: rect.width, height: rect.height }).then(
        (win) => {
          const [res, said] = v.holdSay(() => v.act({ type: 'window.reopen', root, rect }, { gesture: true }));
          if (res.status !== 'applied') {
            win.close();
            return;
          }
          this.pending.set(root, { win: win as Win, onTop: true });
          this.arrive(root, said, null);
        },
        () => v.announcer.say(v.messages.separate.blocked()),
      );
      return;
    }
    const win = this.openWindow(rect, `tsl-${root}`);
    if (!win) {
      v.announcer.say(v.messages.separate.blocked());
      return;
    }
    const [res, said] = v.holdSay(() => v.act({ type: 'window.reopen', root, rect }, { gesture: true }));
    if (res.status !== 'applied') {
      win.close();
      return;
    }
    this.pending.set(root, { win, onTop: false });
    const notOnTop = !!spot?.onTop;
    // Always on top was asked but cannot be: a normal window, saved so, and said (decision 15).
    if (notOnTop) v.dock.dispatch({ type: 'window.onTop', root, onTop: false });
    this.arrive(root, notOnTop ? [...said, v.messages.separate.notOnTop(v.floats.windowName(root))] : said, null);
  }

  /**
   * Undo and redo: a step that leaves a separate window opens it first,
   * within this gesture (decision 13). Blocked, the step applies without the
   * gesture and every window comes back as a floating window to reopen.
   */
  history(dir: 'undo' | 'redo'): { opened: boolean } {
    const v = this.v;
    // Undo or redo with a board handle pressed: the handle goes first (`diseno-presentaciones.md`, 8, hueco 19).
    v.board.release();
    const type = dir === 'undo' ? 'history.undo' : 'history.redo';
    const root = v.places.has('window') ? v.dock.historyWindow(dir) : null;
    if (!root) {
      v.act({ type });
      return { opened: false };
    }
    const win = this.openWindow(null, `tsl-${root}`);
    if (!win) {
      v.announcer.say(v.messages.separate.blocked());
      v.act({ type });
      return { opened: false };
    }
    const [r, said] = v.holdSay(() => v.act({ type }, { gesture: true }));
    const node = v.layout().nodes[root];
    if (r.status !== 'applied' || node?.kind !== 'root' || node.place.type !== 'window') {
      win.close();
      for (const t of said) v.announcer.say(t);
      return { opened: false };
    }
    // Where it was on the screen.
    const rect = node.place.rect;
    if (rect) {
      try {
        win.moveTo(rect.x, rect.y);
        win.resizeTo(rect.width + (win.outerWidth - win.innerWidth), rect.height + (win.outerHeight - win.innerHeight));
      } catch {
        /* the browser may not let it */
      }
    }
    this.pending.set(root, { win, onTop: false });
    this.arrive(root, said, null);
    return { opened: true };
  }

  // ---------------------------------------------------------------- the document

  /** Build the window's document and its surface (decision 2). */
  private adopt(root: Id, win: Win, onTop: boolean): SepWin {
    const v = this.v;
    const doc = win.document;
    const html = doc.documentElement;
    // A window kept from before (hueco 20) is rebuilt, not duplicated.
    html.replaceChildren(doc.createElement('head'), doc.createElement('body'));
    const meta = doc.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1';
    doc.head.append(meta);
    doc.body.style.margin = '0';

    const container = doc.createElement('div');
    container.className = v.container.className;
    container.classList.add('tsl-dock');
    container.dataset.tsl = 'dock';
    container.dataset.tslSeparate = '';
    const rootBox = doc.createElement('div');
    rootBox.className = 'tsl-roots';
    const overlay = doc.createElement('div');
    overlay.className = 'tsl-preview';
    overlay.hidden = true;
    overlay.dataset.tsl = 'preview';
    const parking = doc.createElement('div');
    parking.className = 'tsl-parking';
    parking.setAttribute('inert', '');
    parking.dataset.tsl = 'parking';
    const announcer = new Announcer(container);
    announcer.region.lang = v.lang;

    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, tsl: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      e.dataset.tsl = tsl;
      return e;
    };
    const el = mk('section', 'tsl-sep', 'window');
    el.dataset.tslWindow = root;
    const bar = mk('div', 'tsl-titlebar', 'titlebar');
    const title = mk('span', 'tsl-float-title', 'window-title');
    const backBtn = mk('button', 'tsl-winbtn tsl-sep-back', 'window-back');
    backBtn.type = 'button';
    backBtn.dataset.tslControl = '';
    backBtn.dataset.tslWindow = root;
    const menuBtn = mk('button', 'tsl-winbtn tsl-float-menu', 'window-menu');
    menuBtn.type = 'button';
    menuBtn.dataset.tslControl = '';
    menuBtn.dataset.tslWindow = root;
    menuBtn.setAttribute('aria-haspopup', 'menu');
    menuBtn.setAttribute('aria-expanded', 'false');
    v.icon(menuBtn, 'groupMenu', '⋯');
    const body = mk('div', 'tsl-sep-body', 'window-body');
    el.append(bar, body);
    rootBox.append(el);
    container.append(rootBox, parking, overlay, announcer.region);
    doc.body.append(container);

    const surface: Surface = { doc, win, container, rootBox, overlay, parking, announcer, root };
    const sw = new SepWin(root, win, onTop, surface, { el, bar, title, backBtn, menuBtn, body });
    this.copyDocument(sw);

    backBtn.addEventListener('click', () => this.back(root));
    menuBtn.addEventListener('click', () => this.openMenu(sw, menuBtn));
    menuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.openMenu(sw, menuBtn, e.key === 'ArrowUp');
      }
    });

    const tooltip = new Tooltip(container);
    const onHide = (): void => this.onWindowHide(sw);
    const onResize = (): void => {
      v.invalidate();
      if (sw.spotTimer) win.clearTimeout(sw.spotTimer);
      // The window's own timer: the main one may be throttled while hidden (decision 5).
      sw.spotTimer = win.setTimeout(() => {
        sw.spotTimer = 0;
        this.readSpot(sw);
      }, 300);
    };
    const onBlur = (): void => this.readSpot(sw);
    win.addEventListener('pagehide', onHide);
    win.addEventListener('resize', onResize);
    win.addEventListener('blur', onBlur);
    sw.cleanups.push(
      v.listen(surface),
      nativeEntry(v, container),
      setupPrint(v, surface),
      () => tooltip.dispose(),
      () => {
        win.removeEventListener('pagehide', onHide);
        win.removeEventListener('resize', onResize);
        win.removeEventListener('blur', onBlur);
        if (sw.spotTimer) win.clearTimeout(sw.spotTimer);
      },
    );
    // The app's own setup, before panels go in (hueco 14).
    try {
      const undo = v.options.windowSetup?.(win);
      if (undo) sw.cleanups.push(undo);
    } catch (error) {
      v.report(error);
    }
    this.open.set(root, sw);
    this.watchStyles();
    return sw;
  }

  /** Language, direction, `<html>` attributes, style sheets and theme of the main page (decision 2). */
  private copyDocument(sw: SepWin): void {
    const v = this.v;
    const doc = sw.surface.doc;
    const html = doc.documentElement;
    const from = v.doc.documentElement;
    for (const a of [...html.attributes]) if (a.name === 'class' || a.name === 'style' || a.name.startsWith('data-')) html.removeAttribute(a.name);
    for (const a of [...from.attributes]) if (a.name === 'class' || a.name === 'style' || a.name.startsWith('data-')) html.setAttribute(a.name, a.value);
    html.lang = v.lang;
    html.dir = v.rtl() ? 'rtl' : 'ltr';
    sw.surface.container.className = v.container.className;
    sw.surface.container.classList.add('tsl-dock');
    // Custom properties named in the sheets, for the theme: not every engine lists them in computed styles.
    const names = copyStyles(v.doc, doc, sw.win);
    copyTheme(v.container, sw.surface.container, names);
  }

  /** Copy the page's styles to every window again (`MountedDock.syncWindowStyles`). */
  syncStyles(): void {
    for (const sw of this.open.values()) if (!sw.closing) this.copyDocument(sw);
  }

  /** While windows are open, a change of theme or a new sheet reaches them too. */
  private watchStyles(): void {
    const v = this.v;
    if (this.observer || typeof v.win.MutationObserver !== 'function') return;
    this.observer = new v.win.MutationObserver(() => {
      if (this.syncQueued) return;
      this.syncQueued = true;
      queueMicrotask(() => {
        this.syncQueued = false;
        this.syncStyles();
      });
    });
    const attrs = { attributes: true, attributeFilter: ['class', 'style', 'lang', 'dir'] };
    this.observer.observe(v.doc.documentElement, { attributes: true });
    this.observer.observe(v.doc.head, { childList: true, subtree: true, characterData: true, attributes: true });
    if (v.doc.body) this.observer.observe(v.doc.body, attrs);
    this.observer.observe(v.container, attrs);
  }

  // ---------------------------------------------------------------- painting

  /**
   * Paint each window root in its window, and apply the rule of hueco 11:
   * a root without its window becomes a floating window to reopen; a window
   * without its root closes once the render is done (`finish`).
   */
  paint(p: Pass, l: Layout): void {
    const v = this.v;
    const want = rootsOf(l).filter((r) => r.place.type === 'window');
    const ids = new Set(want.map((r) => r.id));
    const lost: Id[] = [];
    for (const r of want) {
      let sw = this.open.get(r.id);
      if (sw?.closing) sw = undefined;
      if (!sw) {
        const w = this.pending.get(r.id);
        if (w) {
          this.pending.delete(r.id);
          if (!w.win.closed) sw = this.adopt(r.id, w.win, w.onTop);
        }
      }
      if (!sw) {
        lost.push(r.id);
        continue;
      }
      this.paintOne(p, sw, r);
    }
    for (const [id, sw] of this.open) if (!ids.has(id) && !sw.closing) this.leaving.push(sw);
    for (const [id, w] of [...this.pending]) {
      if (ids.has(id)) continue;
      w.win.close();
      this.pending.delete(id);
    }
    // Not while the page closes: what is saved keeps them as windows (decision 11).
    if (lost.length && !this.mainClosing && !this.disposed) queueMicrotask(() => !this.disposed && v.dock.closeWindows(lost));
    this.paintBar();
  }

  private paintOne(p: Pass, sw: SepWin, r: RootNode): void {
    const v = this.v;
    const l = p.l;
    const m = v.messages.separate;
    const top = l.nodes[r.children[0] ?? ''];
    const single = r.children.length === 1 && top?.kind === 'tabs' ? top.id : null;
    sw.titled = single && ((top as TabsNode).header ?? 'block-start') === 'block-start' ? single : null;

    // Its splits are sized for its window; below its least size it scrolls (hueco 17).
    const min = v.dock.minSpace(r.id);
    sw.body.style.minInlineSize = `${Math.round(min.inline)}px`;
    sw.body.style.minBlockSize = `${Math.round(min.block)}px`;
    const barH = sw.titled ? 0 : sw.bar.offsetHeight || 32;
    const measured = sw.body.getBoundingClientRect();
    const space = {
      inline: Math.max(min.inline, measured.width > 0 ? measured.width : sw.win.innerWidth),
      block: Math.max(min.block, measured.height > 0 ? measured.height : sw.win.innerHeight - barH),
    };
    const sizes = p.sizes as Map<Id, number[]>;
    for (const [k, val] of v.dock.sizes(r.id, space)) sizes.set(k, val);
    // For the columns of a grid inside (`diseno-presentaciones.md`, 9, hueco 36); after this render, which it may repeat.
    const was = sw.space;
    if (!was || was.inline !== space.inline || was.block !== space.block) {
      sw.space = space;
      queueMicrotask(() => !this.disposed && v.dock.measure(r.id, space));
    }
    const tree = renderNode(p, r.id);
    v.setChildren(sw.body, [tree]);

    const name = v.floats.windowName(r.id);
    sw.title.textContent = name;
    sw.title.dataset.tslTip = name;
    sw.title.dataset.tslTipCut = '';
    sw.bar.lang = v.lang;
    sw.backBtn.textContent = m.back();
    sw.backBtn.lang = v.lang;
    // Named by its visible text (WCAG 2.5.3): one per window.
    sw.menuBtn.setAttribute('aria-label', v.messages.window.menu(name));
    sw.menuBtn.dataset.tslTip = v.messages.window.menu(name);
    sw.menuBtn.lang = v.lang;
    // No handle, resize grips or Maximize: the system has them (decision 3).
    sw.bar.hidden = !!sw.titled;
    if (sw.titled) {
      v.floats.claim(sw.titled, [], [sw.backBtn], []);
      v.setChildren(sw.bar, [], false);
    } else v.setChildren(sw.bar, [sw.title, sw.backBtn, sw.menuBtn], false);

    // A region named «Separate window» and its panels' visible names (decision 3).
    p.regions.add(sw.el);
    sw.el.setAttribute('role', 'region');
    sw.el.dataset.tslRegion = '';
    const names = v.floats
      .groupsIn(r.id)
      .flatMap((g) => v.floats.instancesOf(g))
      .flatMap((i) => {
        const n = sw.el.querySelector<HTMLElement>(`[role="tab"][data-tsl-instance="${CSS.escape(i)}"] .tsl-name`);
        return n ? [n.id] : [];
      })
      .slice(0, 3);
    sw.el.setAttribute('aria-labelledby', [v.regionLabel(`${r.id}|sep`, m.region()), ...names].join(' '));

    const html = sw.surface.doc.documentElement;
    if (html.lang !== v.lang) html.lang = v.lang;
    const dir = v.rtl() ? 'rtl' : 'ltr';
    if (html.dir !== dir) html.dir = dir;
    sw.surface.announcer.region.lang = v.lang;
    const docTitle = m.title(name, v.doc.title);
    if (sw.surface.doc.title !== docTitle) sw.surface.doc.title = docTitle;
    sw.surface.container.dataset.tslLocked = l.locked ? 'true' : 'false';
  }

  /** After the render: windows whose root left close, their panels kept in the main window. */
  finish(): void {
    const v = this.v;
    const leaving = this.leaving;
    this.leaving = [];
    for (const sw of leaving) {
      const hadFocus = sw.surface.doc.hasFocus() || v.activeSurface() === sw.surface;
      this.readSpot(sw);
      this.drop(sw, true);
      if (!hadFocus) continue;
      // Focus follows the moved panel; otherwise to the main window (hueco 11, 16).
      try {
        v.win.focus();
      } catch {
        /* not always allowed */
      }
      const g = v.dock.state.view.activeGroup;
      const el = g ? v.groups.get(g)?.el : undefined;
      if (g && el?.isConnected) v.focusGroup(g);
      else v.focusFirst();
    }
  }

  /**
   * Stop showing a window: its panels go back to the main window's parking
   * at once, before its document goes (decision 9), then it closes.
   */
  private drop(sw: SepWin, close: boolean): void {
    const v = this.v;
    sw.closing = true;
    // Those in a dock inside go with the panel that holds it, in one move (`diseno-presentaciones.md`, 10, hueco 10).
    for (const rec of v.hosts.recs.values())
      if (rec.panel.ownerDocument === sw.surface.doc && !rec.panel.parentElement?.closest('.tsl-tabpanel')) v.parkInMain(rec.panel);
    for (const c of sw.cleanups.splice(0)) c();
    if (this.open.get(sw.root) === sw) this.open.delete(sw.root);
    if (close && !sw.win.closed) sw.win.close();
    if (this.open.size === 0) {
      this.observer?.disconnect();
      this.observer = null;
    }
  }

  /** The window's place on the screen, saved outside the history (point B; hueco 15). */
  private readSpot(sw: SepWin): void {
    const v = this.v;
    if (sw.closing || sw.win.closed) return;
    const node = v.layout().nodes[sw.root];
    if (node?.kind !== 'root' || node.place.type !== 'window') return;
    const w = sw.win;
    const rect = { x: w.screenX, y: w.screenY, width: w.innerWidth, height: w.innerHeight };
    if (!(rect.width > 0) || !(rect.height > 0)) return;
    const old = (node.place as WindowPlace).rect;
    if (old && old.x === rect.x && old.y === rect.y && old.width === rect.width && old.height === rect.height) return;
    v.dock.dispatch({ type: 'window.setRect', root: sw.root, rect });
  }

  // ---------------------------------------------------------------- coming back

  /** «Back to main window»: floating where it was, the window closes, focus on its panel's tab (decision 9). */
  back(root: Id): void {
    const v = this.v;
    const sw = this.open.get(root);
    if (sw) this.readSpot(sw);
    const first = v.floats.groupsIn(root)[0];
    const tab = first ? (v.layout().active[first] ?? v.floats.instancesOf(first)[0]) : undefined;
    const r = v.act({ type: 'window.attach', root });
    if (r.status !== 'applied') return;
    v.flush();
    this.toMain(tab ?? null);
  }

  /** Bring the main window to the front and focus a tab there; else its active group. */
  private toMain(instance: Id | null): void {
    const v = this.v;
    try {
      v.win.focus();
    } catch {
      /* hueco 16 */
    }
    if (instance && v.groupOfInstance(instance)) v.focusTab(instance);
    else {
      const g = v.dock.state.view.activeGroup;
      if (g && v.groups.get(g)?.el.ownerDocument === v.doc) v.focusGroup(g);
      else v.focusFirst();
    }
  }

  /** The window closed by the system, or reloaded: as «Back to main window» (decision 9). */
  private onWindowHide(sw: SepWin): void {
    const v = this.v;
    if (sw.closing || this.mainClosing || this.disposed) return;
    this.readSpot(sw);
    const first = v.floats.groupsIn(sw.root)[0];
    const tab = first ? v.floats.instancesOf(first)[0] : undefined;
    this.drop(sw, false);
    // Allowed while locked: nothing is lost (point C).
    v.dock.dispatch({ type: 'window.attach', root: sw.root });
    v.flush();
    // A reloaded window stays open, empty: it goes.
    v.win.setTimeout(() => {
      if (!sw.win.closed) sw.win.close();
    }, 0);
    this.toMain(tab ?? null);
  }

  /** The main page closes: its windows close with it, kept as windows in what is saved (decision 11). */
  private onMainHide(): void {
    this.mainClosing = true;
    for (const sw of [...this.open.values()]) {
      this.readSpot(sw);
      this.drop(sw, true);
    }
    for (const w of this.pending.values()) w.win.close();
    this.pending.clear();
  }

  /**
   * «Close window» (decision 10): each panel closes or hides as from its tab,
   * documents asking first; then it comes back as a hidden floating window
   * and the window closes. A document kept open keeps the window.
   */
  closeWindow(root: Id): void {
    const v = this.v;
    if (v.layout().locked) {
      v.announcer.say(v.messages.rejected('locked'));
      return;
    }
    const last = v.floats.lastMainGroup;
    const asks: Promise<unknown>[] = [];
    for (const g of v.floats.groupsIn(root))
      for (const instance of v.floats.instancesOf(g)) {
        const r = v.act({ type: 'panel.close', instance });
        if (r.status === 'pending') asks.push(r.result);
      }
    const then = (): void => {
      const l = v.layout();
      const node = l.nodes[root];
      if (node?.kind !== 'root' || node.place.type !== 'window') return;
      const shown = v.floats.groupsIn(root).some((g) => v.floats.instancesOf(g).length > 0);
      if (shown) return;
      const sw = this.open.get(root);
      if (sw) this.readSpot(sw);
      v.dock.dispatch({ type: 'window.attach', root });
      v.flush();
      try {
        v.win.focus();
      } catch {
        /* hueco 16 */
      }
      const back = v.floats.backTo(last);
      if (back) v.focusGroup(back);
      else v.focusFirst();
    };
    if (asks.length) void Promise.allSettled(asks).then(then);
    else then();
  }

  /**
   * Into another window by «Move…» or «Float»: focus goes there; if that
   * window does not come to the front, the one it left says where it went
   * (hueco 16).
   */
  followTo(what: Movable, from: Surface, text?: string): void {
    const v = this.v;
    v.flush();
    const group = 'group' in what ? what.group : v.groupOfInstance(what.instance);
    const el = group ? v.nodeEl(group) : null;
    const to = v.surfaceOf(el);
    if (to !== from) {
      try {
        to.win.focus();
      } catch {
        /* hueco 16 */
      }
    }
    if ('instance' in what) v.focusTab(what.instance);
    else if (group) v.focusGroup(group);
    if (to === from) return;
    const m = v.messages.separate;
    const name = this.nameOf(what);
    const msg = text ?? (to.root === null ? m.movedToMain(name) : m.movedToWindow(name));
    from.win.setTimeout(() => {
      if (!to.doc.hasFocus()) from.announcer.say(msg);
    }, 200);
  }

  // ---------------------------------------------------------------- the window's menu

  /** The window's items: Back, Move to screen, Always on top, Close window (lienzo). */
  windowItems(root: Id): MenuItem[] {
    const v = this.v;
    const sw = this.open.get(root);
    const m = v.messages.separate;
    const items: MenuItem[] = [{ label: m.back(), ...v.menuBuilders.keysOf('window.attach'), run: () => this.back(root) }];
    if (sw) items.push(this.screenItem(sw), this.onTopItem(sw));
    items.push({
      label: v.messages.window.closeWindow(),
      separatorBefore: true,
      disabled: !!v.layout().locked,
      whyDisabled: () => v.announcer.say(v.messages.rejected('locked')),
      run: () => this.closeWindow(root),
    });
    return items;
  }

  private openMenu(sw: SepWin, anchor: HTMLElement, last = false): void {
    const v = this.v;
    v.menus.open(anchor, this.windowItems(sw.root), { label: v.messages.window.menu(v.floats.windowName(sw.root)), last });
  }

  /** «Move to screen ▸» (decision 14): asks the browser in the menu's window, the first time. */
  private screenItem(sw: SepWin): MenuItem {
    const v = this.v;
    const m = v.messages.separate;
    const off = (why: string): MenuItem => ({ label: m.moveToScreen(), disabled: true, whyDisabled: () => v.announcer.say(why) });
    const w = sw.win as Win & { getScreenDetails?: () => Promise<ScreenDetails> };
    if (sw.onTop) return off(m.whileOnTop());
    if (typeof w.getScreenDetails !== 'function') return off(m.notAvailable());
    if (this.screensDenied) return off(m.notAllowed());
    if ((w.screen as Screen & { isExtended?: boolean }).isExtended === false) return off(m.oneScreen());
    if (v.lockedOut('window.screen')) return { label: m.moveToScreen(), disabled: true, whyDisabled: () => v.announcer.say(v.messages.rejected('locked')) };
    return {
      label: m.moveToScreen(),
      submenu: async () => {
        let d: ScreenDetails;
        try {
          d = await (w.getScreenDetails as () => Promise<ScreenDetails>)();
        } catch (error) {
          this.screensDenied = true;
          v.announcer.say(m.notAllowed());
          throw error;
        }
        if (d.screens.length < 2) {
          v.announcer.say(m.oneScreen());
          throw new Error('one screen');
        }
        const main = v.win;
        const cx = main.screenX + main.outerWidth / 2;
        const cy = main.screenY + main.outerHeight / 2;
        const isMain = (s: ScreenInfo): boolean => cx >= s.left && cx < s.left + s.width && cy >= s.top && cy < s.top + s.height;
        return d.screens.map((s, i) => ({
          label: m.screen(s.label || null, i + 1, isMain(s)),
          checked: s === d.currentScreen,
          run: () => this.toScreen(sw, s, d.currentScreen),
        }));
      },
    };
  }

  /** To the same place, relative, on another screen; its label saved (decision 14). */
  private toScreen(sw: SepWin, to: ScreenInfo, from: ScreenInfo): void {
    const v = this.v;
    const w = sw.win;
    const rx = from.availWidth > 0 ? (w.screenX - from.availLeft) / from.availWidth : 0;
    const ry = from.availHeight > 0 ? (w.screenY - from.availTop) / from.availHeight : 0;
    try {
      w.moveTo(Math.round(to.availLeft + rx * to.availWidth), Math.round(to.availTop + ry * to.availHeight));
    } catch {
      /* the browser may not let it */
    }
    v.act({ type: 'window.screen', root: sw.root, screen: to.label || null });
    w.setTimeout(() => this.readSpot(sw), 100);
  }

  /** «Always on top» (decision 15): the content moves between a normal window and the always-on-top one. */
  private onTopItem(sw: SepWin): MenuItem {
    const v = this.v;
    const m = v.messages.separate;
    const label = m.onTop();
    const pip = this.pip();
    if (!pip) return { label, toggle: true, checked: sw.onTop, disabled: true, whyDisabled: () => v.announcer.say(m.notAvailable()) };
    if (!sw.onTop && this.anyOnTop(sw.root)) return { label, toggle: true, checked: false, disabled: true, whyDisabled: () => v.announcer.say(m.otherOnTop()) };
    if (v.lockedOut('window.onTop')) return { label, toggle: true, checked: sw.onTop, disabled: true, whyDisabled: () => v.announcer.say(v.messages.rejected('locked')) };
    return { label, toggle: true, checked: sw.onTop, run: () => this.setOnTop(sw, !sw.onTop) };
  }

  private setOnTop(sw: SepWin, on: boolean): void {
    const v = this.v;
    const root = sw.root;
    const width = sw.win.innerWidth;
    const height = sw.win.innerHeight;
    const swap = (win: Win): void => {
      if (sw.closing) {
        win.close();
        return;
      }
      // The new window takes the root; the old one closes without bringing anything back.
      sw.closing = true;
      this.open.delete(root);
      this.pending.set(root, { win, onTop: on });
      const [, said] = v.holdSay(() => v.act({ type: 'window.onTop', root, onTop: on }));
      v.flush();
      this.drop(sw, true);
      this.arrive(root, said, null);
    };
    if (on) {
      const pip = this.pip();
      if (!pip) return;
      // Asked by the main window: it outlives the normal window closing (`pruebas.md`, 16).
      pip.requestWindow({ width, height }).then(
        (win) => swap(win as Win),
        () => v.announcer.say(v.messages.separate.blocked()),
      );
      return;
    }
    const rect = { x: sw.win.screenX, y: sw.win.screenY, width, height };
    const win = this.openWindow(rect, `tsl-${root}-n`);
    if (!win) {
      v.announcer.say(v.messages.separate.blocked());
      return;
    }
    try {
      win.name = `tsl-${root}`;
    } catch {
      /* only for reuse */
    }
    swap(win);
  }

  // ---------------------------------------------------------------- the «Reopen» bar

  private paintBar(): void {
    const v = this.v;
    const m = v.messages.separate;
    const ids = v.places.has('window') ? v.dock.reopenable().filter((id) => !this.dismissed.has(id)) : [];
    if (!ids.length) {
      if (this.bar) this.bar.el.hidden = true;
      this.barCount = 0;
      return;
    }
    const bar = (this.bar ??= this.makeBar());
    bar.el.hidden = false;
    bar.el.lang = v.lang;
    const n = ids.length;
    const offer = m.reopenOffer(n, v.lang);
    if (bar.text.textContent !== offer) bar.text.textContent = offer;
    const label = m.reopen(n, v.lang);
    if (bar.reopen.textContent !== label) bar.reopen.textContent = label;
    if (bar.dismiss.textContent !== m.dismiss()) bar.dismiss.textContent = m.dismiss();
    bar.reopen.setAttribute('aria-disabled', String(v.lockedOut('window.reopen')));
    // Said once when it appears, without taking focus (decision 12).
    if (this.barCount === 0) v.main.announcer.say(offer);
    this.barCount = n;
  }

  private makeBar(): ReopenBar {
    const v = this.v;
    const doc = v.doc;
    const el = doc.createElement('div');
    el.className = 'tsl-reopen';
    el.dataset.tsl = 'reopen';
    el.setAttribute('role', 'group');
    const text = doc.createElement('span');
    text.className = 'tsl-reopen-text';
    text.id = `tsl-reopen-${Math.random().toString(36).slice(2)}`;
    el.setAttribute('aria-labelledby', text.id);
    const reopen = doc.createElement('button');
    reopen.type = 'button';
    reopen.dataset.tsl = 'reopen-next';
    const dismiss = doc.createElement('button');
    dismiss.type = 'button';
    dismiss.dataset.tsl = 'reopen-dismiss';
    el.append(text, reopen, dismiss);
    reopen.addEventListener('click', () => {
      if (v.lockedOut('window.reopen')) {
        v.announcer.say(v.messages.rejected('locked'));
        return;
      }
      const next = v.dock.reopenable().find((id) => !this.dismissed.has(id));
      if (next) this.reopen(next);
    });
    dismiss.addEventListener('click', () => {
      for (const id of v.dock.reopenable()) this.dismissed.add(id);
      v.invalidate();
      v.flush();
      v.focusFirst();
    });
    v.container.insertBefore(el, v.main.rootBox);
    return { el, text, reopen, dismiss };
  }

  /** The dock's language changed: each window's texts come with the next render (hueco 6). */
  retext(): void {
    for (const sw of this.open.values()) sw.surface.announcer.region.lang = this.v.lang;
  }

  dispose(): void {
    this.disposed = true;
    for (const sw of [...this.open.values()]) this.drop(sw, true);
    for (const w of this.pending.values()) w.win.close();
    this.pending.clear();
    this.observer?.disconnect();
    this.observer = null;
    this.bar?.el.remove();
    for (const c of this.cleanups.splice(0)) c();
  }
}

/** Absolute `url()`s, so fonts and images resolve against their sheet, not `about:blank` (decision 2). */
function absoluteUrls(css: string, base: string): string {
  return css.replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/g, (whole, q: string, u: string) => {
    if (!u || /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(u)) return whole;
    try {
      return `url(${q || '"'}${new URL(u, base).href}${q || '"'})`;
    } catch {
      return whole;
    }
  });
}

/**
 * The page's style sheets in the window (decision 2): same-origin ones rebuilt
 * as constructed sheets from their rules, `@import`s unfolded, each with the
 * address of its sheet as base; other-origin ones as `<link>` with their nonce.
 */
function copyStyles(from: Document, to: Document, win: Win): Set<string> {
  const props = new Set<string>();
  const made: CSSStyleSheet[] = [];
  const links: HTMLLinkElement[] = [];
  const build = (text: string, base: string, media: string): void => {
    if (!text) return;
    let s: CSSStyleSheet;
    try {
      s = new win.CSSStyleSheet({ baseURL: base, media } as CSSStyleSheetInit);
    } catch {
      s = new win.CSSStyleSheet({ media } as CSSStyleSheetInit);
    }
    try {
      s.replaceSync(text);
      made.push(s);
    } catch {
      /* a sheet the window cannot take */
    }
  };
  const link = (href: string, media: string, owner: Node | null): void => {
    const l = to.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    if (media) l.media = media;
    const o = owner as HTMLLinkElement | null;
    if (o?.nonce) l.nonce = o.nonce;
    if (o?.crossOrigin) l.crossOrigin = o.crossOrigin;
    l.dataset.tslCopied = '';
    links.push(l);
  };
  const unfold = (sheet: CSSStyleSheet, base: string, media: string): void => {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      if (sheet.href) link(sheet.href, media, sheet.ownerNode);
      return;
    }
    let text = '';
    for (const rule of rules) {
      if ('styleSheet' in rule && 'href' in rule) {
        const ir = rule as CSSImportRule;
        build(text, base, media);
        text = '';
        const inner = ir.media.mediaText;
        if (ir.styleSheet) unfold(ir.styleSheet, ir.styleSheet.href ?? new URL(ir.href, base).href, inner || media);
        continue;
      }
      text += `${absoluteUrls(rule.cssText, base)}\n`;
      for (const p of rule.cssText.match(/--[\w-]+(?=\s*:)/g) ?? []) props.add(p);
    }
    build(text, base, media);
  };
  for (const sheet of from.styleSheets) {
    if (sheet.disabled) continue;
    unfold(sheet, sheet.href ?? from.baseURI, sheet.media.mediaText);
  }
  for (const sheet of from.adoptedStyleSheets ?? []) unfold(sheet, from.baseURI, sheet.media.mediaText);
  for (const old of to.head.querySelectorAll('link[data-tsl-copied]')) old.remove();
  to.head.append(...links);
  to.adoptedStyleSheets = made;
  return props;
}

/** Theme values the app sets above the dock (decision 2): custom properties and inherited text, computed at the container. */
function copyTheme(from: HTMLElement, to: HTMLElement, known: ReadonlySet<string>): void {
  const win = from.ownerDocument.defaultView;
  if (!win) return;
  const cs = win.getComputedStyle(from);
  const names = new Set<string>(known);
  for (let el: HTMLElement | null = from; el; el = el.parentElement)
    for (let i = 0; i < el.style.length; i++) if (el.style.item(i).startsWith('--')) names.add(el.style.item(i));
  for (let i = 0; i < cs.length; i++) {
    const n = cs.item(i);
    if (n.startsWith('--')) names.add(n);
  }
  for (const n of names) to.style.setProperty(n, cs.getPropertyValue(n));
  for (const p of TEXT_PROPS) to.style.setProperty(p, cs.getPropertyValue(p));
}
