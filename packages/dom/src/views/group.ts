// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A tab group with the APG tabs pattern: manual activation (arrows move
 * focus, Enter or Space activate), roving tabindex, pinned tabs in their own
 * named list, header on any side or none, overflow as menu, wrap or scroll.
 */
import { allows, hostChain, isPassage, type DockState, type Id, type Layout, type Movable, type PanelNode, type TabGroup, type TabsNode } from '@tessellae/core';
import { gesture } from '../drag/gesture.ts';
import { focusEl } from '../focus.ts';
import { setText } from '../render/reconcile.ts';
import { Matcher } from '../keys.ts';
import { directionOf } from '../messages.ts';
import type { DockView } from '../view.ts';
import { paintEmpty } from './empty.ts';
import type { HostRec } from './hosts.ts';

let uid = 0;

/** Least width of a tab in the mobile bar (`diseno-presentaciones.md`, 7, decision 2). */
const BAR_SLOT = 72;

type ListKind = 'pinned' | 'main';

export class GroupView {
  readonly el: HTMLElement;
  private readonly header: HTMLElement;
  private readonly pinned: HTMLElement;
  private readonly chips: HTMLElement;
  private readonly list: HTMLElement;
  private readonly more: HTMLButtonElement;
  private readonly actions: HTMLElement;
  private readonly menuBtn: HTMLButtonElement;
  private readonly panels: HTMLElement;
  private readonly empty: HTMLElement;
  /** Slots for a floating window's controls when this header is its title bar (`diseno-presentaciones.md`, 5, 2). */
  private readonly winLead: HTMLElement;
  private readonly winEnd: HTMLElement;
  private readonly winLast: HTMLElement;
  /** What the press in the header is dragging: a tab or the group, its window, or a board widget. */
  private dragKind: 'move' | 'window' | 'board' = 'move';
  /** A board widget's header: handle, name and corner (`diseno-presentaciones.md`, 8, 7 and 8). */
  private wHandle: HTMLButtonElement | null = null;
  private wName: HTMLElement | null = null;
  private wExtra: HTMLElement | null = null;
  private wResize: HTMLElement | null = null;
  private wCleanups: (() => void)[] = [];
  private readonly tabs = new Map<Id, HTMLElement>();
  private readonly chipEls = new Map<Id, HTMLButtonElement>();
  private renaming: HTMLInputElement | null = null;
  private node: TabsNode | null = null;
  private visible: PanelNode[] = [];
  private inlinePinned = false;
  private emptyCleanup: (() => void) | void = undefined;
  private actionsCleanup: (() => void) | void = undefined;
  private overflowCheck = 0;
  private ro: ResizeObserver;
  /** The window whose observer watches the tab list: the one it is painted in (`diseno-presentaciones.md`, 6, 5). */
  private roWin: Window;
  private readonly dragCleanup: () => void;

  private readonly v: DockView;
  readonly id: Id;

  constructor(v: DockView, id: Id) {
    this.v = v;
    this.id = id;
    const doc = v.doc;
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, tsl: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      e.dataset.tsl = tsl;
      return e;
    };
    this.el = v.make('div', 'tsl-group', id);
    this.el.dataset.tsl = 'group';
    this.header = mk('div', 'tsl-header', 'header');
    this.pinned = mk('div', 'tsl-tablist tsl-pinned', 'pinned');
    this.pinned.setAttribute('role', 'tablist');
    this.pinned.dataset.tslControl = '';
    this.chips = mk('div', 'tsl-chips', 'chips');
    this.list = mk('div', 'tsl-tablist', 'tablist');
    this.list.setAttribute('role', 'tablist');
    this.list.dataset.tslControl = '';
    // Firefox makes a scrolling container a Tab stop of its own; the tabs
    // already are one, through their roving tabindex.
    this.pinned.tabIndex = -1;
    this.list.tabIndex = -1;
    this.more = mk('button', 'tsl-more', 'more');
    this.more.type = 'button';
    this.more.hidden = true;
    this.more.dataset.tslControl = '';
    this.more.setAttribute('aria-haspopup', 'listbox');
    this.actions = mk('div', 'tsl-actions', 'actions');
    this.menuBtn = mk('button', 'tsl-groupmenu', 'group-menu');
    this.menuBtn.type = 'button';
    this.menuBtn.dataset.tslControl = '';
    this.menuBtn.setAttribute('aria-haspopup', 'menu');
    this.menuBtn.setAttribute('aria-expanded', 'false');
    v.icon(this.menuBtn, 'groupMenu', '⋯');
    this.panels = mk('div', 'tsl-panels', 'panels');
    this.empty = mk('div', 'tsl-empty', 'empty');
    this.empty.setAttribute('role', 'group');
    this.empty.tabIndex = 0;
    this.winLead = mk('div', 'tsl-winslot', 'window-lead');
    this.winEnd = mk('div', 'tsl-winslot', 'window-end');
    this.winLast = mk('div', 'tsl-winslot', 'window-last');
    this.header.append(this.winLead, this.pinned, this.chips, this.list, this.more, this.actions, this.winEnd, this.menuBtn, this.winLast);
    this.el.append(this.header, this.panels);

    for (const l of [this.pinned, this.list]) l.addEventListener('keydown', (e) => this.onListKey(e, l));
    this.menuBtn.addEventListener('click', () => (this.wHandle?.isConnected ? this.v.menuBuilders.openWidget(this.menuBtn, id) : this.v.menuBuilders.openGroup(this.menuBtn, id)));
    this.menuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.wHandle?.isConnected) this.v.menuBuilders.openWidget(this.menuBtn, id, undefined, e.key === 'ArrowUp');
        else this.v.menuBuilders.openGroup(this.menuBtn, id, e.key === 'ArrowUp');
      }
    });
    // A widget's header: its menu with a right click or a long press, and the middle button removes it (hueco 14).
    this.header.addEventListener('contextmenu', (e) => {
      if (!this.wHandle?.isConnected || (e.target as Element).closest('input')) return;
      e.preventDefault();
      if (v.menus.isOpen) return;
      v.menuBuilders.openWidget(this.wHandle, id, e.button === 2 || e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined);
    });
    this.header.addEventListener('auxclick', (e) => {
      if (e.button !== 1 || !this.wHandle?.isConnected) return;
      e.preventDefault();
      const act = this.activeInstance();
      if (act) v.closePanel(act, true);
    });
    // In the mobile bar, «More (N)» opens the «All panels» sheet (`diseno-presentaciones.md`, 7, decision 3).
    this.more.addEventListener('click', () => (this.el.hasAttribute('data-tsl-bar') ? this.v.mobile.openAll(this.more) : this.v.menuBuilders.openPicker(this.more, id)));
    this.dragCleanup = gesture(
      this.header,
      {
        start: (e, pressed) => {
          // A widget moves on its board (`diseno-presentaciones.md`, 8, 10).
          if (this.wHandle?.isConnected) {
            if (pressed.closest('button, [role="button"], input')) return false;
            this.dragKind = 'board';
            return v.board.start(id, 'move', e);
          }
          // The empty part of a window's title bar moves the window (exception B of `diseno-presentaciones.md`, 5).
          const win = v.floats.titledBy(id);
          if (win && !pressed.closest('[role="tab"], button, [role="button"], input')) {
            this.dragKind = 'window';
            return v.windowDrag.startMove(win, e);
          }
          this.dragKind = 'move';
          const what = this.dragSource(pressed);
          return what ? v.moveDrag.start(what, e) : false;
        },
        move: (e) => (this.dragKind === 'board' ? v.board.move(e) : this.dragKind === 'window' ? v.windowDrag.move(e) : v.moveDrag.move(e)),
        end: (e, cancelled) => (this.dragKind === 'board' ? v.board.end(e, cancelled) : this.dragKind === 'window' ? v.windowDrag.end(e, cancelled) : v.moveDrag.end(cancelled, e)),
        // A finger moving before the hold scrolls the tab strip (`spec-dom.md`, 6).
        pan: (dx, dy) => {
          if (this.list.getAttribute('aria-orientation') === 'vertical') this.list.scrollTop -= dy;
          else this.list.scrollLeft -= dx;
        },
      },
      { ignore: '.tsl-close, input, .tsl-more, .tsl-chip, .tsl-actions, .tsl-winslot, .tsl-widget-handle' },
    );
    // Double click on a window's title bar maximizes and restores it, as system windows do (gap 12).
    this.header.addEventListener('dblclick', (e) => {
      if (!v.floats.titledBy(id) || (e.target as Element).closest('[role="tab"], button, input, .tsl-winslot')) return;
      v.floats.toggleMaximize(id);
    });
    this.roWin = v.win;
    this.ro = new v.win.ResizeObserver(() => this.scheduleOverflow());
    this.ro.observe(this.list);
    this.actionsCleanup = v.fillSlot(v.options.headerActions, id, this.actions);
  }

  /**
   * Moved to another window: its observer and frames come from that window,
   * or they would wait on a window that may be minimized (`diseno-presentaciones.md`, 6, 5).
   */
  rewatch(): void {
    const win = this.v.winOf(this.el);
    if (win === this.roWin) return;
    this.ro.disconnect();
    this.roWin = win;
    this.ro = new (win as Window & typeof globalThis).ResizeObserver(() => this.scheduleOverflow());
    this.ro.observe(this.list);
    this.overflowCheck = 0;
    this.scheduleOverflow();
  }

  update(node: TabsNode, l: Layout, s: DockState, covered: boolean, isMax: boolean, placed: Set<Id>, concealed = false): void {
    this.node = node;
    const v = this.v;
    const m = v.messages;
    // The mobile view sets it: the bar below for the main root, on top in a sheet (hueco 38).
    // A board widget's header is fixed on top (`diseno-presentaciones.md`, 8, 1).
    const header = v.board.isWidget(node.id) ? 'block-start' : (v.mobile.forcedHeader(node.id) ?? node.header ?? 'block-start');
    const bar = v.mobile.isBar(node.id);
    this.el.toggleAttribute('data-tsl-bar', bar);
    this.el.dataset.header = header;
    // The dock's texts in its language (WCAG 3.1.2); not on the group, whose panels are the app's.
    this.header.lang = v.lang;
    this.empty.lang = v.lang;
    this.el.toggleAttribute('inert', covered);
    this.el.toggleAttribute('data-tsl-covered', covered);
    this.el.toggleAttribute('data-tsl-max', isMax);
    this.el.toggleAttribute('data-tsl-active', s.view.activeGroup === node.id);
    // The active group is the one inside; those that hold its dock are marked, and not dimmed (`diseno-presentaciones.md`, 10, hueco 1).
    const chain = s.view.activeGroup !== null && s.view.activeGroup !== node.id ? hostChain(l, s.view.activeGroup) : [];
    const within = chain.some((h) => node.children.some((c) => (l.nodes[c] as PanelNode | undefined)?.instance === h));
    this.el.toggleAttribute('data-tsl-within', within);
    this.el.toggleAttribute('data-tsl-dim', v.dock.prefs().dimUnfocused && s.view.activeGroup !== node.id && !within);
    this.el.dataset.overflow = v.dock.prefs().tabOverflow;
    if (node.zone !== undefined) this.el.dataset.tslZone = node.zone;
    else delete this.el.dataset.tslZone;
    const vertical = header === 'inline-start' || header === 'inline-end';
    for (const list of [this.pinned, this.list]) {
      if (vertical) list.setAttribute('aria-orientation', 'vertical');
      else list.removeAttribute('aria-orientation');
    }
    this.header.hidden = false;
    this.el.toggleAttribute('data-tsl-noheader', header === 'none');

    const panels = node.children.map((c) => l.nodes[c]).filter((n): n is PanelNode => n?.kind === 'panel');
    this.visible = panels.filter((p) => !p.hidden && v.isKnown(p.instance));
    const active = l.active[node.id];
    const shownActive = this.visible.some((p) => p.instance === active) ? active : this.visible[0]?.instance;
    // In focus mode, a group on the way to the one that fills the dock shows only the dock inside its panel (10, 11).
    this.el.toggleAttribute('data-tsl-passage', shownActive !== undefined && isPassage(s, shownActive));

    // Tab lists. Pinned tabs: their own named row, or first in the same list (`prd.md`, Pestañas).
    // Single tab: only the active one shows; the rest are reached with More.
    const single = !!node.singleTab;
    // The mobile bar: pinned tabs first in the same row, tab groups without their chips (hueco 21).
    const inline = single || bar || v.dock.prefs().pinnedTabs === 'inline';
    this.el.toggleAttribute('data-tsl-single', single);
    const groupsByMember = new Map<Id, TabGroup>();
    for (const tg of node.tabGroups ?? []) for (const mbr of tg.members) groupsByMember.set(mbr, tg);
    const pinnedTabs = inline ? [] : this.visible.filter((p) => p.pinned);
    const mainTabs = single
      ? this.visible.filter((p) => p.instance === shownActive)
      : this.visible.filter((p) => (inline || !p.pinned) && (bar || !(groupsByMember.get(p.instance)?.collapsed && p.instance !== shownActive)));
    this.inlinePinned = inline;
    this.pinned.hidden = pinnedTabs.length === 0;
    this.list.hidden = mainTabs.length === 0;
    this.pinned.setAttribute('aria-label', m.pinnedLabel());
    this.list.setAttribute('aria-label', v.groupName(node.id));
    this.syncTabs(this.pinned, pinnedTabs, shownActive, 'pinned', groupsByMember);
    this.syncTabs(this.list, mainTabs, shownActive, 'main', groupsByMember);
    this.syncChips(node);
    for (const [inst, tab] of this.tabs) {
      if (!this.visible.some((p) => p.instance === inst)) {
        tab.remove();
        this.tabs.delete(inst);
      }
    }

    // Panels: every visible tab has its tabpanel; hidden ones that were created keep their spot.
    const panelEls: HTMLElement[] = [];
    for (const p of panels) {
      const known = v.isKnown(p.instance);
      const existing = v.hosts.recs.get(p.instance);
      if (!known && !existing) continue;
      if (p.hidden && !existing) continue;
      const rec = v.hosts.get(p.instance);
      placed.add(p.instance);
      const on = known && !p.hidden && p.instance === shownActive;
      rec.panel.classList.toggle('tsl-inactive', !on);
      rec.panel.toggleAttribute('inert', !on);
      const tab = this.tabs.get(p.instance);
      // Set each time: the panel may come from a stack, where it is a named group.
      rec.panel.setAttribute('role', 'tabpanel');
      if (tab) rec.panel.setAttribute('aria-labelledby', tab.id);
      v.hosts.setShown(rec, on && !covered && !concealed);
      if (on) v.tabpanelFocusable(rec);
      panelEls.push(rec.panel);
    }
    if (!this.visible.length) panelEls.push(this.renderEmpty());
    else if (this.emptyCleanup) {
      this.emptyCleanup();
      this.emptyCleanup = undefined;
    }
    v.setChildren(this.panels, panelEls, true);

    this.menuBtn.setAttribute('aria-label', m.groupMenu());
    this.menuBtn.dataset.tslTip = m.groupMenu();
    this.menuBtn.setAttribute('aria-disabled', 'false');
    if (v.board.isWidget(node.id)) this.paintWidget(shownActive);
    else this.unpaintWidget();
    this.scheduleOverflow();
  }

  /** The instance shown in the group, if any. */
  activeInstance(): Id | undefined {
    const active = this.node ? this.v.layout().active[this.node.id] : undefined;
    return this.visible.some((p) => p.instance === active) ? active : this.visible[0]?.instance;
  }

  /** The handle of a board widget, when this group is one. */
  get widgetHandle(): HTMLButtonElement | null {
    return this.wHandle?.isConnected ? this.wHandle : null;
  }

  /**
   * A board widget: no tabs; its header is the handle, the name, the app's
   * actions and the menu; the group is named by the name (`diseno-presentaciones.md`, 8, 7).
   */
  private paintWidget(active: Id | undefined): void {
    const v = this.v;
    const m = v.messages;
    if (!this.wHandle) this.makeWidget();
    const handle = this.wHandle as HTMLButtonElement;
    const nameEl = this.wName as HTMLElement;
    const extra = this.wExtra as HTMLElement;
    const resize = this.wResize as HTMLElement;
    if (handle.parentElement !== this.header) this.header.insertBefore(handle, this.pinned);
    const wrap = nameEl.parentElement as HTMLElement;
    if (wrap.parentElement !== this.header) this.header.insertBefore(wrap, this.pinned);
    if (resize.parentElement !== this.el) this.el.append(resize);
    for (const x of [this.pinned, this.list, this.chips, this.more]) x.hidden = true;
    const name = active ? v.panelName(active) : { text: v.groupName(this.id), lang: null };
    setText(nameEl, name.text);
    if (name.lang) nameEl.lang = name.lang;
    else nameEl.removeAttribute('lang');
    // Decorations in the description, as on a tab (hueco 14).
    const rec = active ? v.hosts.recs.get(active) : undefined;
    const notes: string[] = [];
    if (rec?.deco.modified) notes.push(m.modified());
    if (rec?.deco.warning) notes.push(rec.deco.warning);
    setText(extra, notes.length ? `, ${notes.join(', ')}` : '');
    wrap.toggleAttribute('data-tsl-modified', !!rec?.deco.modified);
    wrap.toggleAttribute('data-tsl-warning', !!rec?.deco.warning);
    wrap.dataset.tslTip = name.text;
    wrap.dataset.tslTipCut = '';
    handle.setAttribute('aria-label', m.board.handle(name.text));
    handle.dataset.tslTip = m.board.handle(name.text);
    handle.setAttribute('aria-pressed', String(v.board.isMoving(this.id)));
    // Where it is, for whoever reaches it (hueco 1).
    handle.setAttribute('aria-description', v.board.position(this.id));
    if (active) handle.dataset.tslInstance = active;
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-labelledby', wrap.id);
    this.el.dataset.tslWidget = '';
    this.menuBtn.setAttribute('aria-label', m.tabMenu(name.text));
    this.menuBtn.dataset.tslTip = m.tabMenu(name.text);
    // Its panel is the widget's content, not a tab panel.
    for (const p of this.visible) {
      const pr = v.hosts.recs.get(p.instance);
      pr?.panel.removeAttribute('role');
      pr?.panel.removeAttribute('aria-labelledby');
    }
  }

  private unpaintWidget(): void {
    if (!this.wHandle?.isConnected) return;
    this.wHandle.remove();
    this.wName?.parentElement?.remove();
    this.wResize?.remove();
    this.el.removeAttribute('role');
    this.el.removeAttribute('aria-labelledby');
    delete this.el.dataset.tslWidget;
  }

  private makeWidget(): void {
    const v = this.v;
    const doc = v.doc;
    const id = this.id;
    const handle = doc.createElement('button');
    handle.type = 'button';
    handle.className = 'tsl-widget-handle';
    handle.dataset.tsl = 'widget-handle';
    handle.dataset.tslControl = '';
    v.icon(handle, 'move', '⠿');
    handle.addEventListener('click', () => v.board.toggle(id));
    handle.addEventListener('keydown', (e) => {
      const act = this.activeInstance();
      if (e.key === 'F2' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && act) {
        if (this.startRename(act)) e.preventDefault();
        return;
      }
      if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
        e.preventDefault();
        v.menuBuilders.openWidget(handle, id);
        return;
      }
      v.board.onHandleKey(e, id);
    });
    handle.addEventListener('focusout', () => v.board.onHandleBlur(id));
    // The handle only drags: on touch it starts without the hold (hueco 5).
    this.wCleanups.push(
      gesture(handle, { start: (e) => v.board.start(id, 'move', e), move: (e) => v.board.move(e), end: (e, c) => v.board.end(e, c) }, { noHold: true }),
    );
    const wrap = doc.createElement('span');
    wrap.className = 'tsl-widget-title';
    wrap.id = `tsl-widget-${++uid}`;
    const name = doc.createElement('span');
    name.className = 'tsl-widget-name';
    name.dir = 'auto';
    const extra = doc.createElement('span');
    extra.className = 'tsl-extra tsl-visually-hidden';
    wrap.append(name, extra);
    // The corner, for the pointer only; its alternative is the menu (WCAG 2.5.7).
    const resize = doc.createElement('div');
    resize.className = 'tsl-widget-resize';
    resize.dataset.tsl = 'widget-resize';
    resize.setAttribute('aria-hidden', 'true');
    v.icon(resize, 'resize', '');
    this.wCleanups.push(gesture(resize, { start: (e) => v.board.start(id, 'resize', e), move: (e) => v.board.move(e), end: (e, c) => v.board.end(e, c) }, { immediate: true }));
    this.wHandle = handle;
    this.wName = name;
    this.wExtra = extra;
    this.wResize = resize;
  }

  private syncTabs(list: HTMLElement, items: PanelNode[], active: Id | undefined, kind: ListKind, groups: Map<Id, TabGroup>): void {
    const v = this.v;
    const els: HTMLElement[] = [];
    const roving = items.some((p) => p.instance === active) ? active : items[0]?.instance;
    for (const p of items) {
      const tab = this.tab(p.instance);
      const rec = v.hosts.get(p.instance);
      const name = v.panelName(p.instance);
      const label = tab.querySelector<HTMLElement>('.tsl-name') as HTMLElement;
      setText(label, name.text);
      if (name.lang) label.lang = name.lang;
      else label.removeAttribute('lang');
      const extra = tab.querySelector<HTMLElement>('.tsl-extra') as HTMLElement;
      const notes: string[] = [];
      // In its own row the list name says it; in the same list each pinned tab says it.
      if (p.pinned && this.inlinePinned) notes.push(v.messages.pinnedLabel());
      if (rec.deco.modified) notes.push(v.messages.modified());
      if (rec.deco.warning) notes.push(rec.deco.warning);
      const tg = groups.get(p.instance);
      if (tg) notes.push(tg.name);
      setText(extra, notes.length ? `, ${notes.join(', ')}` : '');
      tab.toggleAttribute('data-tsl-modified', !!rec.deco.modified);
      tab.toggleAttribute('data-tsl-warning', !!rec.deco.warning);
      if (tg) tab.style.setProperty('--tsl-tabgroup-color', `var(--tsl-group-${tg.color}, ${tg.color})`);
      else tab.style.removeProperty('--tsl-tabgroup-color');
      const icon = tab.querySelector<HTMLElement>('.tsl-icon') as HTMLElement;
      const iconFn = rec.icon ? v.options.icons?.[rec.icon] : undefined;
      // Made again only when it changes: replacing it under a press loses the click in WebKit, as with text.
      const iconKey = iconFn ? (rec.icon ?? '') : '';
      if (icon.dataset.tslIcon !== iconKey) {
        icon.replaceChildren(...(iconFn ? [iconFn()] : []));
        icon.dataset.tslIcon = iconKey;
      }
      icon.hidden = !iconFn;
      tab.setAttribute('aria-selected', String(p.instance === active));
      tab.setAttribute('aria-controls', rec.panel.id);
      tab.tabIndex = p.instance === roving ? 0 : -1;
      tab.dataset.tslTip = name.text;
      tab.dataset.tslTipCut = '';
      tab.dataset.tslList = kind;
      // The bar hides what does not fit, after measuring (`fitBar`); elsewhere every tab shows.
      if (!this.el.hasAttribute('data-tsl-bar')) tab.hidden = false;
      tab.toggleAttribute('data-tsl-pinned', !!p.pinned);
      // Dock+1…9 go to the tab by its place among the reachable ones.
      const place = this.visible.indexOf(p);
      const keys = place >= 0 && place < 9 ? Matcher.ariaKeys(v.dock.shortcuts(), `group.tab.${place + 1}`, v.platform) : null;
      if (keys) tab.setAttribute('aria-keyshortcuts', keys);
      else tab.removeAttribute('aria-keyshortcuts');
      const inst = v.dock.state.doc.instances[p.instance];
      const type = inst ? v.dock.type(inst.type) : undefined;
      const close = tab.querySelector<HTMLElement>('.tsl-close') as HTMLElement;
      close.hidden = !allows(type, 'close');
      close.dataset.tslTip = v.messages.closeTab(name.text);
      els.push(tab);
    }
    v.setChildren(list, els, false);
  }

  private syncChips(node: TabsNode): void {
    const v = this.v;
    const els: HTMLElement[] = [];
    for (const tg of node.tabGroups ?? []) {
      let chip = this.chipEls.get(tg.id);
      if (!chip) {
        chip = v.doc.createElement('button');
        chip.type = 'button';
        chip.className = 'tsl-chip';
        chip.dataset.tsl = 'chip';
        chip.dataset.tslControl = '';
        const id = tg.id;
        chip.addEventListener('click', () => {
          const cur = this.node?.tabGroups?.find((t) => t.id === id);
          if (cur) v.act({ type: 'tabGroup.collapse', group: this.id, tabGroup: id, collapsed: !cur.collapsed });
        });
        chip.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (!v.menus.isOpen) v.menuBuilders.openChip(chip as HTMLButtonElement, this.id, id);
        });
        chip.addEventListener('keydown', (e) => {
          if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
            e.preventDefault();
            v.menuBuilders.openChip(chip as HTMLButtonElement, this.id, id);
          }
        });
        this.chipEls.set(tg.id, chip);
      }
      setText(chip, v.messages.tabGroupToggle(tg.name, tg.members.length));
      chip.setAttribute('aria-expanded', String(!tg.collapsed));
      chip.style.setProperty('--tsl-tabgroup-color', `var(--tsl-group-${tg.color}, ${tg.color})`);
      chip.dataset.tslTabgroup = tg.id;
      els.push(chip);
    }
    for (const [id, chip] of this.chipEls) if (!els.includes(chip)) this.chipEls.delete(id);
    this.chips.hidden = els.length === 0;
    v.setChildren(this.chips, els, false);
  }

  private tab(instance: Id): HTMLElement {
    let t = this.tabs.get(instance);
    if (t) return t;
    const v = this.v;
    const doc = v.doc;
    t = doc.createElement('div');
    t.className = 'tsl-tab';
    t.id = `tsl-tab-${++uid}`;
    t.setAttribute('role', 'tab');
    t.dataset.tsl = 'tab';
    t.dataset.tslInstance = instance;
    t.dataset.tslControl = '';
    const icon = doc.createElement('span');
    icon.className = 'tsl-icon';
    icon.setAttribute('aria-hidden', 'true');
    const name = doc.createElement('span');
    name.className = 'tsl-name';
    name.dir = 'auto';
    // A floating window's region is named by its panels' names, each with its own language (gap 6).
    name.id = `${t.id}-name`;
    const extra = doc.createElement('span');
    extra.className = 'tsl-extra tsl-visually-hidden';
    const mark = doc.createElement('span');
    mark.className = 'tsl-mark';
    mark.setAttribute('aria-hidden', 'true');
    // Pointer target only: the keyboard closes with Delete and from the menu.
    const close = doc.createElement('span');
    close.className = 'tsl-close';
    close.setAttribute('aria-hidden', 'true');
    close.dataset.tsl = 'close';
    v.icon(close, 'close', '×');
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      v.closePanel(instance, true);
    });
    t.append(icon, name, extra, mark, close);
    t.addEventListener('click', () => {
      v.act({ type: 'panel.activate', instance });
      this.noteRecent(instance);
      v.focusTab(instance);
    });
    t.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        v.closePanel(instance, true);
      }
    });
    t.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    t.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (v.menus.isOpen) return;
      const at = e.button === 2 || e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined;
      v.menuBuilders.openTab(t as HTMLElement, instance, at);
    });
    this.tabs.set(instance, t);
    return t;
  }

  /**
   * What a press in the header drags: the tab under it; the group from the
   * empty part of the header, or from its menu button when it has no header
   * (`diseno-arrastre.md`, 2).
   */
  private dragSource(pressed: Element): Movable | null {
    const tab = pressed.closest<HTMLElement>('[role="tab"]');
    if (tab && this.header.contains(tab)) return { instance: tab.dataset.tslInstance as Id };
    if (pressed.closest('.tsl-groupmenu')) return this.el.hasAttribute('data-tsl-noheader') ? { group: this.id } : null;
    if (pressed.closest('button, [role="button"]')) return null;
    return { group: this.id };
  }

  /** Put a floating window's controls in this header, or take them out with empty lists. */
  setWindow(lead: readonly Element[], end: readonly Element[], last: readonly Element[]): void {
    this.v.setChildren(this.winLead, lead, false);
    this.v.setChildren(this.winEnd, end, false);
    this.v.setChildren(this.winLast, last, false);
    this.el.toggleAttribute('data-tsl-titlebar', lead.length > 0);
  }

  /** The header, for measuring. */
  get headerEl(): HTMLElement {
    return this.header;
  }

  noteRecent(instance: Id): void {
    const r = (this.v.recent.get(this.id) ?? []).filter((x) => x !== instance);
    r.unshift(instance);
    this.v.recent.set(this.id, r);
  }

  private onListKey(e: KeyboardEvent, list: HTMLElement): void {
    const t = e.target as HTMLElement;
    if (t.getAttribute('role') !== 'tab') return;
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]:not([hidden])')];
    const i = tabs.indexOf(t);
    const vertical = list.getAttribute('aria-orientation') === 'vertical';
    const rtl = this.v.rtl();
    const next = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
    const prev = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
    let to = -1;
    if (e.key === next) to = (i + 1) % tabs.length;
    else if (e.key === prev) to = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = tabs.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const inst = t.dataset.tslInstance as Id;
      this.v.act({ type: 'panel.activate', instance: inst });
      this.noteRecent(inst);
      this.v.focusTab(inst);
      return;
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      this.v.menuBuilders.openTab(t, t.dataset.tslInstance as Id);
      return;
    } else return;
    e.preventDefault();
    const target = tabs[to];
    if (!target) return;
    for (const x of tabs) x.tabIndex = x === target ? 0 : -1;
    focusEl(target);
    reveal(list, target);
  }

  /** F6 from the pinned list goes to the main list first, and back with Shift+F6 (`spec-dom.md`, 3). */
  hopLists(from: HTMLElement, forward: boolean): boolean {
    if (this.pinned.hidden || !this.list.querySelector('[role="tab"]')) return false;
    const inPinned = this.pinned.contains(from);
    const inMain = this.list.contains(from);
    if (forward && inPinned) return focusEl(this.rovingIn(this.list));
    if (!forward && inMain) return focusEl(this.rovingIn(this.pinned));
    return false;
  }

  private rovingIn(list: HTMLElement): HTMLElement | null {
    return list.querySelector<HTMLElement>('[role="tab"][tabindex="0"]') ?? list.querySelector<HTMLElement>('[role="tab"]');
  }

  /** Where focus lands when entering the group: its active tab, or the empty state, or the group menu. */
  focusEntry(): void {
    if (this.widgetHandle && focusEl(this.widgetHandle)) return;
    const sel = this.header.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (sel && !this.el.hasAttribute('data-tsl-noheader') && focusEl(sel)) return;
    if (!this.visible.length && focusEl(this.empty)) return;
    if (this.el.hasAttribute('data-tsl-noheader')) {
      const act = this.node ? this.v.layout().active[this.node.id] : undefined;
      const rec = act ? this.v.hosts.recs.get(act) : undefined;
      if (rec && focusEl(rec.panel)) return;
    }
    focusEl(this.menuBtn);
  }

  /** Where the menu of a panel opens: its tab, or the menu button when there is no header. */
  anchorOf(instance: Id): HTMLElement {
    const tab = this.tabs.get(instance);
    return tab?.isConnected && !this.el.hasAttribute('data-tsl-noheader') ? tab : this.menuBtn;
  }

  focusTab(instance: Id): void {
    if (this.widgetHandle) {
      focusEl(this.widgetHandle);
      return;
    }
    const t = this.tabs.get(instance);
    if (!t) return;
    const list = t.parentElement;
    if (list) for (const x of list.querySelectorAll<HTMLElement>('[role="tab"]')) x.tabIndex = x === t ? 0 : -1;
    focusEl(t);
    if (list) reveal(list, t);
  }

  /** F2: a text field over the tab, outside the tab list. */
  startRename(instance: Id): boolean {
    const v = this.v;
    const inst = v.dock.state.doc.instances[instance];
    const type = inst ? v.dock.type(inst.type) : undefined;
    const tab = this.tabs.get(instance);
    const widget = this.widgetHandle ? (this.wName?.parentElement ?? null) : null;
    if (!type?.rename || (!tab && !widget)) return false;
    if (v.lockedOut('panel.rename')) {
      v.announcer.say(v.messages.rejected('locked'));
      return true;
    }
    this.renaming?.remove();
    const input = v.doc.createElement('input');
    input.lang = v.lang;
    input.className = 'tsl-rename';
    input.dataset.tsl = 'rename';
    input.dir = 'auto';
    const name = v.panelName(instance).text;
    input.value = name;
    input.setAttribute('aria-label', v.messages.renameField(name));
    const hr = this.header.getBoundingClientRect();
    const tr = ((widget ?? tab) as HTMLElement).getBoundingClientRect();
    Object.assign(input.style, {
      position: 'absolute',
      left: `${tr.left - hr.left}px`,
      top: `${tr.top - hr.top}px`,
      width: `${Math.max(tr.width, 80)}px`,
      height: `${tr.height}px`,
    });
    let done = false;
    const finish = (commit: boolean): void => {
      if (done) return;
      done = true;
      const value = input.value.trim();
      input.remove();
      this.renaming = null;
      if (commit && value !== name) v.act({ type: 'panel.rename', instance, title: value || null });
      v.focusTab(instance);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    this.header.append(input);
    this.renaming = input;
    input.focus();
    input.select();
    return true;
  }

  focusChip(tabGroup: Id): void {
    this.v.flush();
    focusEl(this.chipEls.get(tabGroup));
  }

  /** «Rename group…»: a text field over the chip. */
  renameTabGroup(tabGroup: Id): void {
    const v = this.v;
    const chip = this.chipEls.get(tabGroup);
    const tg = this.node?.tabGroups?.find((t) => t.id === tabGroup);
    if (!chip || !tg) return;
    this.renaming?.remove();
    const input = v.doc.createElement('input');
    input.lang = v.lang;
    input.className = 'tsl-rename';
    input.dataset.tsl = 'rename';
    input.dir = 'auto';
    input.value = tg.name;
    input.setAttribute('aria-label', v.messages.menu.renameTabGroup());
    const hr = this.header.getBoundingClientRect();
    const cr = chip.getBoundingClientRect();
    Object.assign(input.style, { position: 'absolute', left: `${cr.left - hr.left}px`, top: `${cr.top - hr.top}px`, width: `${Math.max(cr.width, 80)}px`, height: `${cr.height}px` });
    let done = false;
    const finish = (commit: boolean): void => {
      if (done) return;
      done = true;
      const value = input.value.trim();
      input.remove();
      this.renaming = null;
      if (commit && value && value !== tg.name) v.act({ type: 'tabGroup.update', group: this.id, tabGroup, name: value });
      this.focusChip(tabGroup);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    this.header.append(input);
    this.renaming = input;
    input.focus();
    input.select();
  }

  private renderEmpty(): HTMLElement {
    const cleanup = paintEmpty(this.v, this.empty, this.id, !!this.emptyCleanup);
    if (cleanup) this.emptyCleanup = cleanup;
    return this.empty;
  }

  private scheduleOverflow(): void {
    if (this.overflowCheck) return;
    this.overflowCheck = this.v.winOf(this.el).requestAnimationFrame(() => {
      this.overflowCheck = 0;
      this.checkOverflow();
    });
  }

  /**
   * The mobile bar: as many tabs as fit at 72 px each, and one slot more for
   * «More (N)»; the active one always shows, in the last slot if it is further
   * on. N counts the tabs left out and the panels in sheets or hidden
   * (`diseno-presentaciones.md`, 7, decisions 2 and 3).
   */
  private fitBar(): void {
    const v = this.v;
    const tabs = [...this.list.querySelectorAll<HTMLElement>('[role="tab"]')];
    const outside = v.mobile.outsideCount();
    const width = this.header.clientWidth;
    const slots = Math.max(1, Math.floor(width / BAR_SLOT));
    const needMore = tabs.length > slots || outside > 0;
    const fit = needMore ? Math.max(1, slots - 1) : tabs.length;
    const act = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const shown = new Set(tabs.slice(0, fit));
    if (act >= fit) {
      shown.delete(tabs[fit - 1] as HTMLElement);
      shown.add(tabs[act] as HTMLElement);
    }
    this.overflowed = [];
    for (const t of tabs) {
      t.hidden = !shown.has(t);
      if (t.hidden) this.overflowed.push(t.dataset.tslInstance as Id);
    }
    // The roving stop stays on a shown tab.
    if (!tabs.some((t) => !t.hidden && t.tabIndex === 0)) {
      const sel = tabs.find((t) => !t.hidden && t.getAttribute('aria-selected') === 'true') ?? tabs.find((t) => !t.hidden);
      if (sel) sel.tabIndex = 0;
    }
    for (const t of tabs) if (t.hidden) t.tabIndex = -1;
    const n = this.overflowed.length + outside;
    this.more.hidden = n === 0;
    // An icon the app may give (hueco 45), then its text, which is its name (WCAG 2.5.3).
    let icon = this.more.querySelector<HTMLElement>(':scope > .tsl-more-icon');
    let text = this.more.querySelector<HTMLElement>(':scope > .tsl-more-text');
    if (!icon || !text) {
      icon = v.doc.createElement('span');
      icon.className = 'tsl-more-icon';
      text = v.doc.createElement('span');
      text.className = 'tsl-more-text';
      this.more.replaceChildren(icon, text);
    }
    v.icon(icon, 'more', '');
    setText(text, v.messages.mobile.more(n, v.lang));
    this.more.setAttribute('aria-haspopup', 'dialog');
    this.more.dataset.tslTip = v.messages.mobile.allPanels();
    this.more.setAttribute('aria-description', v.messages.mobile.allPanels());
  }

  /** Tabs of the mobile bar left out for lack of room. */
  overflowed: Id[] = [];

  /** Put the app's header actions in another row (the mobile top bar, a sheet's title row), for this render (hueco 28). */
  placeActions(slot: HTMLElement): void {
    this.actionsSlot = slot;
    if (this.actions.parentElement !== slot) slot.append(this.actions);
  }

  /** After the pass: actions nobody claimed go back to the header. */
  settleActions(): void {
    if (!this.actionsSlot && this.actions.parentElement !== this.header) this.header.insertBefore(this.actions, this.winEnd);
    this.actionsSlot = null;
  }

  private actionsSlot: HTMLElement | null = null;

  private checkOverflow(): void {
    if (this.el.hasAttribute('data-tsl-bar')) {
      this.fitBar();
      return;
    }
    this.more.setAttribute('aria-haspopup', 'listbox');
    if (this.more.querySelector(':scope > .tsl-more-text')) this.more.replaceChildren();
    const mode = this.el.dataset.overflow;
    const vertical = this.list.getAttribute('aria-orientation') === 'vertical';
    const single = this.el.hasAttribute('data-tsl-single');
    const over = single
      ? this.visible.length > 1
      : mode !== 'wrap' && (vertical ? this.list.scrollHeight > this.list.clientHeight + 1 : this.list.scrollWidth > this.list.clientWidth + 1);
    this.more.hidden = !over;
    const focusedTab = this.list.querySelector<HTMLElement>('[role="tab"][tabindex="0"]');
    if (focusedTab) reveal(this.list, focusedTab);
    if (over) {
      const box = this.list.getBoundingClientRect();
      const n = single ? this.visible.length - 1 : [...this.list.querySelectorAll<HTMLElement>('[role="tab"]')].filter((t) => {
        const r = t.getBoundingClientRect();
        // Members of a collapsed tab group are not out of view: they are not shown at all.
        if (t.hidden || (r.width === 0 && r.height === 0)) return false;
        return vertical ? r.top < box.top - 1 || r.bottom > box.bottom + 1 : r.left < box.left - 1 || r.right > box.right + 1;
      }).length;
      // The visible text is the name (WCAG 2.5.3); what it does goes in the tooltip.
      setText(this.more, this.v.messages.more(n));
      this.more.dataset.tslTip = this.v.messages.searchPanels();
      this.more.setAttribute('aria-description', this.v.messages.searchPanels());
    }
  }

  /** Side words for the header position menu. */
  headerDirection(pos: 'inline-start' | 'inline-end' | 'block-start' | 'block-end'): ReturnType<typeof directionOf> {
    const [axis, side] = pos.split('-') as ['inline' | 'block', 'start' | 'end'];
    return directionOf(axis, side, this.v.rtl());
  }

  visibleInstances(): Id[] {
    return this.visible.map((p) => p.instance);
  }

  dispose(): void {
    this.dragCleanup();
    this.ro.disconnect();
    if (this.overflowCheck) this.v.winOf(this.el).cancelAnimationFrame(this.overflowCheck);
    this.emptyCleanup?.();
    this.actionsCleanup?.();
    for (const c of this.wCleanups) c();
    this.renaming?.remove();
  }
}

export type { HostRec };

/** Scroll only the tab list so the tab is whole; `scrollIntoView` would also scroll the dock's hidden overflow. */
function reveal(list: HTMLElement, tab: HTMLElement): void {
  const l = list.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  if (list.getAttribute('aria-orientation') === 'vertical') {
    if (t.top < l.top) list.scrollTop -= l.top - t.top;
    else if (t.bottom > l.bottom) list.scrollTop += t.bottom - l.bottom;
    return;
  }
  if (t.left < l.left) list.scrollLeft -= l.left - t.left;
  else if (t.right > l.right) list.scrollLeft += t.right - l.right;
}
