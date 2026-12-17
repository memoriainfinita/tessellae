// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The mobile view (`diseno-presentaciones.md`, 7, decisions 2 and 3), painted
 * for a main root with the `mobile` presentation: a top bar with the active
 * panel's title (`h2`) and its tab menu, one panel on screen, the tab bar
 * below (the main group's header at `block-end`), and «More (N)», which opens
 * the dock's own «All panels» sheet.
 */
import { hostAbove, mainRoot, panelNode, rootOf, type Id, type Layout } from '@tessellae/core';
import { afterPaint, focusEl } from '../focus.ts';
import type { Pass } from '../render/tree.ts';
import type { DockView } from '../view.ts';
import { closeWatcher, showWithoutFocus, type Watcher } from './edge.ts';

/** What clicks outside «All panels» do not count: what came out of it. */
const CAME_OUT = '.tsl-menu, .tsl-tooltip';

let uid = 0;

interface Entry {
  readonly instance: Id;
  readonly hidden: boolean;
  readonly inSheet: boolean;
  readonly recent: boolean;
}

export class MobileView {
  private readonly v: DockView;
  private on = false;
  private mainGroup: Id | null = null;
  private top: HTMLElement | null = null;
  private all: { dialog: HTMLElement; anchor: HTMLElement; watcher: Watcher | null; off: () => void } | null = null;

  constructor(v: DockView) {
    this.v = v;
  }

  /** At the start of a render: is the main root painted as a phone, and which group is its bar. */
  begin(l: Layout): boolean {
    const main = mainRoot(l);
    this.on = main?.presentation === 'mobile';
    const top = main?.children[0];
    this.mainGroup = this.on && top !== undefined && l.nodes[top]?.kind === 'tabs' ? top : null;
    if (!this.on) this.closeAll(false);
    return this.on;
  }

  get active(): boolean {
    return this.on;
  }

  isBar(group: Id): boolean {
    return this.on && group === this.mainGroup;
  }

  /** Where the mobile view puts a group's header: the bar below, or on top in a sheet (hueco 38). */
  forcedHeader(group: Id): 'block-end' | 'block-start' | null {
    if (!this.on) return null;
    if (group === this.mainGroup) return 'block-end';
    const l = this.v.layout();
    const r = l.nodes[rootOf(l, group) ?? ''];
    // In a dock inside a panel, the tabs go on top (`diseno-presentaciones.md`, 10, 18).
    return r?.kind === 'root' && (r.place.type === 'sheet' || r.place.type === 'nested') ? 'block-start' : null;
  }

  /** The tab bar, for the sheets' space. */
  barEl(): HTMLElement | null {
    return this.mainGroup ? (this.v.groups.get(this.mainGroup)?.headerEl ?? null) : null;
  }

  /**
   * The panels «All panels» lists besides the bar's left-out tabs: those in
   * sheets and the hidden ones (decision 3). Those placed in a dock inside a
   * panel are in its own tabs, not here (`diseno-presentaciones.md`, 10, 18).
   */
  private outside(): Entry[] {
    const v = this.v;
    const l = v.layout();
    const recent = new Set([...v.recent.values()].flat());
    const out: Entry[] = [];
    for (const id of Object.keys(v.dock.state.doc.instances)) {
      if (!v.isKnown(id)) continue;
      const p = panelNode(l, id);
      const r = p ? l.nodes[rootOf(l, p.id) ?? ''] : undefined;
      const inSheet = r?.kind === 'root' && r.place.type === 'sheet';
      if (!p || p.hidden) out.push({ instance: id, hidden: true, inSheet, recent: recent.has(id) });
      else if (inSheet) out.push({ instance: id, hidden: false, inSheet, recent: recent.has(id) });
    }
    return out;
  }

  outsideCount(): number {
    return this.on ? this.outside().length : 0;
  }

  /** The top bar, painted after the main root so its group's actions can move in (hueco 28). */
  topBar(p: Pass): HTMLElement {
    const { v, r, l } = p;
    const key = 'tsl:mobile-top';
    p.seen.add(key);
    const el = r.el(key, () => {
      const e = v.doc.createElement('div');
      e.className = 'tsl-mobile-top';
      e.dataset.tsl = 'mobile-top';
      const h = v.doc.createElement('h2');
      h.className = 'tsl-mobile-title';
      const name = v.doc.createElement('span');
      name.dir = 'auto';
      h.append(name);
      const actions = v.doc.createElement('div');
      actions.className = 'tsl-mobile-actions';
      const menu = v.doc.createElement('button');
      menu.type = 'button';
      menu.className = 'tsl-mobile-menu';
      menu.dataset.tsl = 'mobile-menu';
      menu.dataset.tslControl = '';
      menu.setAttribute('aria-haspopup', 'menu');
      menu.setAttribute('aria-expanded', 'false');
      // The tab menu of the active panel, with what the presentation allows (decision 2).
      menu.addEventListener('click', () => {
        const act = this.mainGroup ? v.layout().active[this.mainGroup] : undefined;
        if (act) v.menuBuilders.openTab(menu, act);
      });
      e.append(h, actions, menu);
      return e;
    });
    this.top = el;
    el.lang = v.lang;
    const [h, actions, menu] = [...el.children] as [HTMLElement, HTMLElement, HTMLButtonElement];
    const nameEl = h.firstElementChild as HTMLElement;
    const act = this.mainGroup ? l.active[this.mainGroup] : undefined;
    const shown = act && !panelNode(l, act)?.hidden && v.isKnown(act) ? act : undefined;
    const name = shown ? v.panelName(shown) : null;
    if (nameEl.textContent !== (name?.text ?? '')) nameEl.textContent = name?.text ?? '';
    if (name?.lang) nameEl.lang = name.lang;
    menu.hidden = !shown;
    const label = name ? v.messages.tabMenu(name.text) : '';
    menu.setAttribute('aria-label', label);
    menu.dataset.tslTip = label;
    v.icon(menu, 'groupMenu', '⋯');
    if (this.mainGroup) v.groups.get(this.mainGroup)?.placeActions(actions);
    return el;
  }

  /**
   * An open sheet covers the bottom of the main panel: with peek and half, the
   * panel shrinks to what is left (WCAG 2.4.11); with full, only it is inert,
   * and both bars stay in use (decision 4).
   */
  cover(px: number, full: boolean): void {
    const v = this.v;
    const main = v.edges.frame?.querySelector<HTMLElement>(':scope > .tsl-root');
    if (!main) return;
    if (this.on && px > 0) main.style.setProperty('--tsl-sheet-cover', `${Math.round(px)}px`);
    else main.style.removeProperty('--tsl-sheet-cover');
    const panels = this.mainGroup ? v.groups.get(this.mainGroup)?.el.querySelector<HTMLElement>(':scope > .tsl-panels') : null;
    if (panels) panels.inert = this.on && full;
  }

  /** Focus the main root's active tab: where focus goes when what had it is gone (decision 5). */
  focusMain(): void {
    const v = this.v;
    if (this.mainGroup && v.layout().nodes[this.mainGroup]) {
      v.flush();
      v.focusActive(this.mainGroup);
      const a = v.doc.activeElement;
      if (a && a !== v.doc.body) return;
    }
    v.focusFirst();
  }

  /**
   * «All panels»: a sheet of the dock with a search box and a `listbox` of the
   * panels not in the bar, marked «Recent» and «Hidden». It goes over the open
   * sheet without changing its height (decision 3).
   */
  openAll(anchor: HTMLElement): void {
    const v = this.v;
    this.closeAll(false);
    const doc = anchor.ownerDocument;
    const m = v.messages;
    const dialog = doc.createElement('dialog');
    dialog.className = 'tsl-sheet tsl-all';
    dialog.dataset.tsl = 'all-panels';
    dialog.dataset.height = 'full';
    // It appears in place, without sliding.
    dialog.toggleAttribute('data-tsl-still', true);
    dialog.setAttribute('popover', 'manual');
    dialog.lang = v.lang;
    const title = doc.createElement('div');
    title.className = 'tsl-sheet-title';
    const h = doc.createElement('h2');
    h.className = 'tsl-sheet-name';
    h.id = `tsl-all-${++uid}`;
    h.textContent = m.mobile.allPanels();
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'tsl-sheet-close';
    close.dataset.tsl = 'all-close';
    close.setAttribute('aria-label', m.sheet.close(m.mobile.allPanels()));
    close.dataset.tslTip = m.sheet.close(m.mobile.allPanels());
    v.icon(close, 'close', '×');
    title.append(h, close);
    dialog.setAttribute('aria-labelledby', h.id);
    const input = doc.createElement('input');
    input.className = 'tsl-picker-input tsl-all-search';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-label', m.searchPanels());
    input.dir = 'auto';
    const list = doc.createElement('div');
    list.className = 'tsl-picker-list tsl-all-list';
    list.setAttribute('role', 'listbox');
    list.id = `tsl-all-list-${uid}`;
    list.setAttribute('aria-label', m.mobile.allPanels());
    input.setAttribute('aria-controls', list.id);
    dialog.append(title, input, list);

    // The bar's left-out tabs, then those in sheets and the hidden ones; recent ones first.
    const left = this.mainGroup ? (v.groups.get(this.mainGroup)?.overflowed ?? []) : [];
    const recent = new Set([...v.recent.values()].flat());
    const entries: Entry[] = [...left.map((instance) => ({ instance, hidden: false, inSheet: false, recent: recent.has(instance) })), ...this.outside()];
    entries.sort((a, b) => Number(b.recent) - Number(a.recent));
    let current = 0;
    let shown: Entry[] = [];
    const draw = (): void => {
      const q = input.value.trim().toLocaleLowerCase(v.lang);
      shown = entries.filter((e) => v.panelName(e.instance).text.toLocaleLowerCase(v.lang).includes(q));
      current = Math.min(current, Math.max(0, shown.length - 1));
      list.replaceChildren(
        ...shown.map((e, i) => {
          const o = doc.createElement('div');
          o.className = 'tsl-option';
          o.setAttribute('role', 'option');
          o.id = `${list.id}-${i}`;
          o.setAttribute('aria-selected', String(i === current));
          const name = v.panelName(e.instance);
          const n = doc.createElement('span');
          n.dir = 'auto';
          if (name.lang) n.lang = name.lang;
          n.textContent = name.text;
          o.append(n);
          const marks = [e.recent ? m.mobile.recent() : '', e.hidden ? m.mobile.hidden() : e.inSheet ? m.mobile.inSheet() : ''].filter(Boolean);
          for (const mark of marks) {
            const s = doc.createElement('span');
            s.className = 'tsl-all-mark';
            s.textContent = `, ${mark}`;
            o.append(s);
          }
          o.addEventListener('pointerdown', (ev) => ev.preventDefault());
          o.addEventListener('click', () => choose(e));
          return o;
        }),
      );
      const cur = list.children[current];
      if (cur) input.setAttribute('aria-activedescendant', cur.id);
      else input.removeAttribute('aria-activedescendant');
    };
    const choose = (e: Entry): void => {
      this.closeAll(true);
      // Where it is: its sheet opens; a hidden one is shown (decision 3, hueco 26).
      const r = v.act(e.hidden ? { type: 'panel.show', instance: e.instance } : { type: 'panel.activate', instance: e.instance });
      if (r.status !== 'applied') return;
      if (e.hidden) v.act({ type: 'panel.activate', instance: e.instance });
      v.flush();
      const g = v.groupOfInstance(e.instance);
      if (g && (g === this.mainGroup || hostAbove(v.layout(), g) !== undefined)) v.focusTab(e.instance);
    };
    input.addEventListener('input', () => {
      current = 0;
      draw();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') current = Math.min(current + 1, shown.length - 1);
      else if (e.key === 'ArrowUp') current = Math.max(current - 1, 0);
      else if (e.key === 'Enter') {
        const x = shown[current];
        if (x) choose(x);
      } else return;
      e.preventDefault();
      draw();
    });
    close.addEventListener('click', () => this.closeAll(true));
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.all?.watcher && !e.defaultPrevented) {
        e.preventDefault();
        this.closeAll(true);
      }
    });
    const onDoc = (e: PointerEvent): void => {
      const t = e.target as Element | null;
      if (!t || dialog.contains(t) || t === anchor || anchor.contains(t) || t.closest?.(CAME_OUT)) return;
      this.closeAll(false);
    };
    doc.addEventListener('pointerdown', onDoc, true);
    v.surfaceOf(anchor).container.append(dialog);
    showWithoutFocus(dialog);
    const s = this.space();
    Object.assign(dialog.style, { position: 'fixed', margin: '0', inset: 'auto', left: `${s.left}px`, width: `${s.width}px`, top: `${s.top}px`, height: `${Math.max(0, s.bottom - s.top)}px` });
    const watcher = closeWatcher(v.winOf(anchor));
    if (watcher) watcher.onclose = () => this.all?.watcher === watcher && this.closeAll(true);
    this.all = { dialog, anchor, watcher, off: () => doc.removeEventListener('pointerdown', onDoc, true) };
    anchor.setAttribute('aria-expanded', 'true');
    draw();
    focusEl(input);
  }

  private space(): { top: number; bottom: number; left: number; width: number } {
    const v = this.v;
    const f = (v.edges.frame ?? v.container).getBoundingClientRect();
    const top = this.top?.isConnected ? this.top.getBoundingClientRect().bottom : f.top;
    const bar = this.barEl();
    const bottom = bar ? bar.getBoundingClientRect().top : f.bottom;
    return { top, bottom, left: f.left, width: f.width };
  }

  /** Close «All panels»; focus back on «More» when asked. */
  closeAll(refocus: boolean): void {
    const a = this.all;
    if (!a) return;
    this.all = null;
    a.off();
    const w = a.watcher;
    a.watcher = null;
    w?.destroy();
    a.dialog.remove();
    a.anchor.setAttribute('aria-expanded', 'false');
    if (refocus) {
      if (a.anchor.isConnected && !a.anchor.hidden) focusEl(a.anchor);
      else afterPaint(this.v.activeWin(), () => this.focusMain());
    }
  }

  get allOpen(): boolean {
    return !!this.all;
  }

  dispose(): void {
    this.closeAll(false);
  }
}
