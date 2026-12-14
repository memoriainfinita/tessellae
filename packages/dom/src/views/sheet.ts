// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Mobile sheets (`diseno-presentaciones.md`, 7, decisions A, 4 and 5). Each
 * sheet root is a `<dialog popover="manual">` with its own `CloseWatcher`
 * (decision E), above the tab bar: a handle that is a button with the height
 * in its name, a title row with the active panel's name and a close button,
 * and its group. Closing is `sheet.height` to `closed`; the panels stay. The
 * dialog stays where it is and only its popover changes, so hosts never move
 * when it opens or closes (hueco 30).
 */
import { rootsOf, type Id, type Layout, type RootNode, type SheetHeight, type SheetNode } from '@tessellae/core';
import { gesture, MOUSE_SLOP, TOUCH_SLOP } from '../drag/gesture.ts';
import { afterPaint, focusEl } from '../focus.ts';
import type { MenuItem } from '../menu/menu.ts';
import { renderNode, type Pass } from '../render/tree.ts';
import type { DockView } from '../view.ts';
import { closeWatcher, showWithoutFocus, type Watcher } from './edge.ts';

type Open = Exclude<SheetHeight, 'closed'>;
const HEIGHTS: readonly Open[] = ['full', 'half', 'peek'];

interface SheetEls {
  readonly dialog: HTMLElement;
  readonly handle: HTMLButtonElement;
  readonly title: HTMLElement;
  /** The title row: the heading, the app's actions and close. */
  readonly row: HTMLElement;
  readonly name: HTMLElement;
  readonly actions: HTMLElement;
  readonly close: HTMLButtonElement;
  /** The tab menu of its active panel: with one panel there is no tab strip to open it from. */
  readonly menu: HTMLButtonElement;
}

let uid = 0;

export class Sheets {
  private readonly v: DockView;
  private readonly els = new Map<Id, SheetEls>();
  /** Sheets opened at least once: painted since (huecos 29 and 30). */
  private readonly shownOnce = new Set<Id>();
  /** Heights at the last render, to focus and announce what changed (decision 5). */
  private readonly heights = new Map<Id, SheetHeight>();
  /** What opened each open sheet: focus goes back there (decision 5). */
  private readonly openers = new Map<Id, HTMLElement>();
  private watcher: Watcher | null = null;
  private watchFor: Id | null = null;
  /** The sheet whose handle is being dragged: its height follows the pointer. */
  private dragging: Id | null = null;

  constructor(v: DockView) {
    this.v = v;
  }

  /** Sheet roots of the layout, as dialogs to place in the frame after the main root. */
  paint(p: Pass, l: Layout): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (const root of rootsOf(l)) {
      if (root.place.type !== 'sheet') continue;
      const sheet = l.nodes[root.children[0] ?? ''];
      if (sheet?.kind !== 'sheet') continue;
      out.push(this.sheet(p, root, sheet));
    }
    return out;
  }

  /** The sheet node of a root, and the group inside. */
  private groupOf(l: Layout, sheet: SheetNode): Id | undefined {
    const g = sheet.children[0];
    return g !== undefined && l.nodes[g]?.kind === 'tabs' ? g : undefined;
  }

  private sheet(p: Pass, root: RootNode, sheet: SheetNode): HTMLElement {
    const { v, r, l } = p;
    const key = `${root.id}|sheet`;
    p.seen.add(key);
    p.seen.add(root.id);
    p.seen.add(sheet.id);
    let e = this.els.get(sheet.id);
    const d = r.el(key, () => {
      e = this.make(p, sheet.id);
      return e.dialog;
    });
    if (!e || e.dialog !== d) {
      e = this.make(p, sheet.id, d);
    }
    this.els.set(sheet.id, e);
    const group = this.groupOf(l, sheet);
    const open = sheet.height !== 'closed';
    if (open) this.shownOnce.add(sheet.id);
    d.lang = v.lang;
    d.dataset.height = sheet.height;
    d.dataset.tslNode = sheet.id;
    // Named by its panel (decision 5).
    const act = group ? l.active[group] : undefined;
    const name = act ? v.panelName(act) : { text: group ? v.groupName(group) : '', lang: v.lang };
    if (e.name.textContent !== name.text) e.name.textContent = name.text;
    if (name.lang) e.name.lang = name.lang;
    e.title.id ||= `tsl-sheet-title-${++uid}`;
    d.setAttribute('aria-labelledby', e.title.id);
    const h: Open = open ? (sheet.height as Open) : 'half';
    e.handle.setAttribute('aria-label', v.messages.sheet.handle(h));
    e.handle.dataset.tslTip = v.messages.sheet.handle(h);
    e.handle.lang = v.lang;
    e.close.setAttribute('aria-label', v.messages.sheet.close(name.text));
    e.close.dataset.tslTip = v.messages.sheet.close(name.text);
    e.close.lang = v.lang;
    const actLabel = act ? v.messages.tabMenu(name.text) : '';
    e.menu.hidden = !act;
    e.menu.setAttribute('aria-label', actLabel);
    e.menu.dataset.tslTip = actLabel;
    e.menu.lang = v.lang;
    v.icon(e.menu, 'groupMenu', '⋯');
    v.icon(e.handle, 'sheetHandle', '');
    v.icon(e.close, 'close', '×');
    const kids: HTMLElement[] = [e.handle, e.row];
    // Its content is made the first time it opens (hueco 29); then it stays painted (hueco 30).
    if (group && (this.shownOnce.has(sheet.id) || open)) {
      if (!open || sheet.height === 'peek') p.concealed.add(group);
      kids.push(renderNode(p, group));
      v.groups.get(group)?.placeActions(e.actions);
    }
    r.setChildren(d, kids);
    return d;
  }

  private make(p: Pass, sheet: Id, existing?: HTMLElement): SheetEls {
    const { v } = p;
    const doc = v.doc;
    const dialog = existing ?? p.r.make('dialog', 'tsl-sheet', sheet);
    if (!existing) {
      dialog.setAttribute('popover', 'manual');
      dialog.dataset.tsl = 'sheet';
    }
    const handle = doc.createElement('button');
    handle.type = 'button';
    handle.className = 'tsl-sheet-handle';
    handle.dataset.tsl = 'sheet-handle';
    handle.dataset.tslControl = '';
    handle.setAttribute('aria-haspopup', 'menu');
    handle.setAttribute('aria-expanded', 'false');
    const title = doc.createElement('div');
    title.className = 'tsl-sheet-title';
    title.dataset.tsl = 'sheet-title';
    const heading = doc.createElement('h2');
    heading.className = 'tsl-sheet-name';
    const name = doc.createElement('span');
    name.dir = 'auto';
    heading.append(name);
    const actions = doc.createElement('div');
    actions.className = 'tsl-sheet-actions';
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'tsl-sheet-close';
    close.dataset.tsl = 'sheet-close';
    const menu = doc.createElement('button');
    menu.type = 'button';
    menu.className = 'tsl-sheet-close tsl-sheet-menu';
    menu.dataset.tsl = 'sheet-menu';
    menu.dataset.tslControl = '';
    menu.setAttribute('aria-haspopup', 'menu');
    menu.setAttribute('aria-expanded', 'false');
    menu.addEventListener('click', () => {
      const n = v.layout().nodes[sheet];
      const g = n?.kind === 'sheet' ? n.children[0] : undefined;
      const act = g ? v.layout().active[g] : undefined;
      if (act) v.menuBuilders.openTab(menu, act);
    });
    title.append(heading, actions, menu, close);
    // The heading names the dialog.
    heading.id = `tsl-sheet-title-${++uid}`;
    const els: SheetEls = { dialog, handle, title: heading, row: title, name, actions, close, menu };
    close.addEventListener('click', () => this.setHeight(sheet, 'closed'));
    handle.addEventListener('click', () => this.openMenu(sheet, handle));
    handle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        this.openMenu(sheet, handle);
      }
    });
    this.dragHandle(handle, sheet);
    return els;
  }

  /** «Full», «Half», «Peek» as `menuitemradio`: the height without dragging (WCAG 2.5.7). */
  private openMenu(sheet: Id, handle: HTMLElement): void {
    const v = this.v;
    const n = v.layout().nodes[sheet];
    if (n?.kind !== 'sheet') return;
    const items: MenuItem[] = HEIGHTS.map((h) => ({ label: v.messages.sheet.heightName(h), checked: n.height === h, run: () => this.setHeight(sheet, h) }));
    v.menus.open(handle, items, { label: handle.getAttribute('aria-label') ?? '' });
  }

  /** Set a height; closing gives focus back as decision 5 says. */
  setHeight(sheet: Id, height: SheetHeight): boolean {
    const v = this.v;
    const r = v.act({ type: 'sheet.height', sheet, height });
    v.flush();
    return r.status === 'applied';
  }

  /** Space between the top bar and the tab bar, in client px (decision 4). */
  private space(): { top: number; bottom: number; left: number; width: number } {
    const v = this.v;
    const frame = v.edges.frame;
    const f = frame?.getBoundingClientRect() ?? v.container.getBoundingClientRect();
    const top = frame?.querySelector<HTMLElement>(':scope > [data-tsl="mobile-top"]')?.getBoundingClientRect().bottom ?? f.top;
    const bar = v.mobile.barEl();
    const bottom = bar && !bar.hidden ? bar.getBoundingClientRect().top : f.bottom;
    const main = frame?.querySelector<HTMLElement>(':scope > .tsl-root')?.getBoundingClientRect() ?? f;
    return { top, bottom, left: main.left, width: main.width };
  }

  /** Height in px of an open sheet: the handle and title for peek, half or all of the space (decision 4). */
  private px(e: SheetEls, h: Open): number {
    const s = this.space();
    const avail = Math.max(0, s.bottom - s.top);
    if (h === 'full') return avail;
    if (h === 'half') return Math.round(avail / 2);
    return Math.min(avail, Math.ceil(e.handle.getBoundingClientRect().height + e.row.getBoundingClientRect().height + 2));
  }

  private place(e: SheetEls, height: number): void {
    const s = this.space();
    Object.assign(e.dialog.style, { position: 'fixed', margin: '0', inset: 'auto', maxWidth: 'none', maxHeight: 'none', left: `${s.left}px`, width: `${s.width}px`, top: `${s.bottom - height}px`, height: `${height}px` });
  }

  /** After the pass: show and place the open sheet, close the others, move focus and say what changed. */
  finish(): void {
    const v = this.v;
    const l = v.layout();
    let cover = 0;
    let full = false;
    for (const [id, e] of this.els) {
      const n = l.nodes[id];
      if (!e.dialog.isConnected || n?.kind !== 'sheet') {
        this.els.delete(id);
        this.heights.delete(id);
        if (this.watchFor === id) this.unwatch();
        continue;
      }
      const was = this.heights.get(id) ?? 'closed';
      const now = n.height;
      this.heights.set(id, now);
      const isOpen = e.dialog.matches(':popover-open');
      if (now !== 'closed') {
        if (!isOpen) {
          const a = e.dialog.ownerDocument.activeElement as HTMLElement | null;
          if (a && a !== e.dialog.ownerDocument.body && !e.dialog.contains(a)) this.openers.set(id, a);
          // It appears where it opens, without sliding in from the last place it had.
          e.dialog.toggleAttribute('data-tsl-still', true);
          showWithoutFocus(e.dialog);
          afterPaint(v.winOf(e.dialog), () => e.dialog.removeAttribute('data-tsl-still'));
        }
        if (this.dragging !== id) this.place(e, this.px(e, now));
        if (now === 'full') full = true;
        else cover = Math.max(cover, this.px(e, now));
        if (this.watchFor !== id) this.watch(id);
      } else if (isOpen) {
        e.dialog.hidePopover();
        if (this.watchFor === id) this.unwatch();
      }
      if (was === now) continue;
      const name = e.name.textContent ?? '';
      if (was === 'closed' && now !== 'closed') {
        // On opening, focus goes to the handle, whose name says the height (decision 5).
        focusEl(e.handle);
        afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.opened(name, now)));
      } else if (now === 'closed') {
        this.giveBack(id, e);
        afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.closed(name)));
      } else afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.handle(now)));
    }
    v.mobile.cover(cover, full);
    const open = this.openSheet();
    this.listenKeys(open ? (this.els.get(open)?.dialog.ownerDocument ?? null) : null);
  }

  /** Focus back to what opened it; if it is gone, to the main root's active tab; never to `body` (decision 5). */
  private giveBack(id: Id, e: SheetEls): void {
    const v = this.v;
    const doc = e.dialog.ownerDocument;
    const a = doc.activeElement;
    const had = !a || a === doc.body || e.dialog.contains(a);
    const opener = this.openers.get(id);
    this.openers.delete(id);
    if (!had) return;
    if (opener?.isConnected && !e.dialog.contains(opener) && !opener.closest('[inert]') && focusEl(opener)) return;
    v.mobile.focusMain();
  }

  private watch(id: Id): void {
    this.unwatch();
    const v = this.v;
    const e = this.els.get(id);
    const w = closeWatcher(v.winOf(e?.dialog ?? v.container));
    if (!w) return;
    this.watcher = w;
    this.watchFor = id;
    w.oncancel = (ev) => {
      // The app may refuse the close: then it stays, if the browser lets it (hueco 15).
      if (ev.cancelable && v.dock.check({ type: 'sheet.height', sheet: id, height: 'closed' })) ev.preventDefault();
    };
    w.onclose = () => {
      if (this.watcher !== w) return;
      this.watcher = null;
      this.watchFor = null;
      const n = v.layout().nodes[id];
      if (n?.kind !== 'sheet' || n.height === 'closed') return;
      // Refused and not cancelable: it stays open, with a new watcher (hueco 15).
      if (!this.setHeight(id, 'closed')) this.watch(id);
    };
  }

  private unwatch(): void {
    const w = this.watcher;
    this.watcher = null;
    this.watchFor = null;
    w?.destroy();
  }

  /**
   * Dragging the handle: the height follows the pointer and settles on the
   * nearest height; below peek, it closes. It starts after 4 px with a mouse
   * or pen and 8 with a finger, without the hold (hueco 37). A press without
   * moving is a click: it opens the menu.
   */
  private dragHandle(handle: HTMLButtonElement, sheet: Id): void {
    const v = this.v;
    let d: { y0: number; h0: number; last: number; moved: boolean; slop: number } | null = null;
    gesture(
      handle,
      {
        start: (e) => {
          const n = v.layout().nodes[sheet];
          const els = this.els.get(sheet);
          if (n?.kind !== 'sheet' || n.height === 'closed' || !els) return false;
          d = { y0: e.clientY, h0: els.dialog.getBoundingClientRect().height, last: e.clientY, moved: false, slop: e.pointerType === 'touch' ? TOUCH_SLOP : MOUSE_SLOP };
          return true;
        },
        move: (e) => {
          const els = this.els.get(sheet);
          if (!d || !els) return;
          d.last = e.clientY;
          if (!d.moved && Math.abs(d.last - d.y0) < d.slop) return;
          d.moved = true;
          this.dragging = sheet;
          const s = this.space();
          const h = Math.max(0, Math.min(s.bottom - s.top, d.h0 + (d.y0 - d.last)));
          els.dialog.toggleAttribute('data-tsl-still', true);
          this.place(els, h);
        },
        end: (_e, cancelled) => {
          const x = d;
          d = null;
          this.dragging = null;
          this.els.get(sheet)?.dialog.removeAttribute('data-tsl-still');
          const els = this.els.get(sheet);
          if (!x || !els) return;
          if (!x.moved) {
            if (!cancelled) this.openMenu(sheet, handle);
            return;
          }
          const n = v.layout().nodes[sheet];
          if (cancelled || n?.kind !== 'sheet') {
            v.invalidate();
            return;
          }
          const h = x.h0 + (x.y0 - x.last);
          const options = HEIGHTS.map((k) => [k, this.px(els, k)] as const);
          const peek = this.px(els, 'peek');
          let best: SheetHeight = 'closed';
          if (h >= peek / 2) {
            let gap = Infinity;
            for (const [k, px] of options) {
              if (Math.abs(px - h) < gap) {
                gap = Math.abs(px - h);
                best = k;
              }
            }
          }
          if (best === n.height) v.invalidate();
          else this.setHeight(sheet, best);
          if (best !== 'closed') focusEl(handle);
        },
      },
      { immediate: true },
    );
  }

  /** The open sheet's handle, if any. */
  openSheet(): Id | null {
    const l = this.v.layout();
    for (const [id] of this.els) {
      const n = l.nodes[id];
      if (n?.kind === 'sheet' && n.height !== 'closed') return id;
    }
    return null;
  }

  /**
   * Escape by keyboard closes the open sheet, wherever focus is in its
   * document, unless something under it took the key (a menu). A watcher made
   * without a user's gesture may not get Escape (hueco 15); with none, this is
   * all there is (hueco 46). The watcher stays for the back gesture.
   */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.defaultPrevented || this.v.menus.isOpen || this.v.mobile.allOpen) return;
    const open = this.openSheet();
    if (!open) return;
    e.preventDefault();
    this.setHeight(open, 'closed');
  };

  private keysDoc: Document | null = null;

  private listenKeys(doc: Document | null): void {
    if (this.keysDoc === doc) return;
    this.keysDoc?.removeEventListener('keydown', this.onKey);
    this.keysDoc = doc;
    doc?.addEventListener('keydown', this.onKey);
  }

  dispose(): void {
    this.unwatch();
    this.listenKeys(null);
  }
}
