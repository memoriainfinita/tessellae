// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A stack of panels shown one under another, with the APG accordion pattern
 * (`diseno-presentaciones.md`, 2): each header is a heading holding a button
 * with `aria-expanded`; Enter or Space toggles, arrows, Home and End move
 * between headers. A panel whose type never collapses has a plain header.
 * Collapsed is hidden: its content is created the first time it opens and
 * stays mounted.
 */
import { allows, holderOf, hostChain, isPassage, type DockState, type Id, type Layout, type PanelNode, type StackNode } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import { setText } from '../render/reconcile.ts';
import type { DockView } from '../view.ts';

let uid = 0;

interface Entry {
  readonly el: HTMLElement;
  head: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly title: HTMLElement;
  readonly name: HTMLElement;
  readonly extra: HTMLElement;
  readonly actions: HTMLElement;
  readonly menuBtn: HTMLButtonElement;
  readonly cleanup: (() => void) | void;
  node: Id;
}

export class StackView {
  readonly el: HTMLElement;
  private readonly entries = new Map<Id, Entry>();
  private renaming: HTMLInputElement | null = null;
  private order: Id[] = [];

  private readonly v: DockView;
  readonly id: Id;

  constructor(v: DockView, id: Id) {
    this.v = v;
    this.id = id;
    this.el = v.make('div', 'tsl-stack', id);
    this.el.dataset.tsl = 'stack';
  }

  /** Never collapses: its type says `size.collapse: false`. */
  private fixedOpen(instance: Id): boolean {
    const inst = this.v.dock.state.doc.instances[instance];
    return (inst ? this.v.dock.type(inst.type) : undefined)?.size?.collapse === false;
  }

  /**
   * Level of its headings: the one the app chose at mount (`stackHeadingLevel`),
   * as in the design canvas, and one more for each accordion it is inside of
   * (`diseno-presentaciones.md`, 10, hueco 5).
   */
  private headingLevel(l: Layout): number {
    const around = hostChain(l, this.id).filter((h) => holderOf(l, h)?.kind === 'stack').length;
    return Math.min(6, Math.max(1, Math.round(this.v.options.stackHeadingLevel ?? 3)) + around);
  }

  /** Another level, as it went into a nested dock or out of it: a new heading around the same button. */
  private relevel(e: Entry, level: number): void {
    if (e.head.tagName === `H${level}`) return;
    const a = e.head.ownerDocument.activeElement as HTMLElement | null;
    const focus = a && e.head.contains(a) ? a : null;
    const head = e.head.ownerDocument.createElement(`h${level}`);
    head.className = e.head.className;
    head.append(...e.head.childNodes);
    e.head.replaceWith(head);
    e.head = head;
    focusEl(focus);
  }

  update(node: StackNode, l: Layout, s: DockState, covered: boolean, placed: Set<Id>, concealed = false): void {
    const v = this.v;
    this.el.toggleAttribute('inert', covered);
    const level = this.headingLevel(l);
    // In focus mode, only the section on the way to the group that fills the dock (10, 11).
    const through = node.children.some((c) => isPassage(s, (l.nodes[c] as PanelNode | undefined)?.instance ?? ''));
    this.el.toggleAttribute('data-tsl-passage', through);
    const els: HTMLElement[] = [];
    const order: Id[] = [];
    node.children.forEach((c, i) => {
      const p = l.nodes[c];
      if (p?.kind !== 'panel' || p.hidden || !v.isKnown(p.instance)) return;
      const e = this.entry(p, level);
      e.node = p.id;
      this.relevel(e, level);
      const passage = through && isPassage(s, p.instance);
      e.el.toggleAttribute('data-tsl-passage', passage);
      order.push(p.instance);
      const rec = v.hosts.get(p.instance);
      placed.add(p.instance);
      const fixed = this.fixedOpen(p.instance);
      const open = fixed || node.expanded[i] !== false;
      const name = v.panelName(p.instance);
      e.head.lang = v.lang;
      setText(e.name, name.text);
      if (name.lang) e.name.lang = name.lang;
      else e.name.removeAttribute('lang');
      const notes: string[] = [];
      if (rec.deco.modified) notes.push(v.messages.modified());
      if (rec.deco.warning) notes.push(rec.deco.warning);
      if (rec.failure) notes.push(v.messages.failure.title(name.text));
      setText(e.extra, notes.length ? `, ${notes.join(', ')}` : '');
      e.el.toggleAttribute('data-tsl-warning', !!rec.deco.warning || !!rec.failure);
      e.el.toggleAttribute('data-tsl-modified', !!rec.deco.modified);
      e.el.toggleAttribute('data-tsl-expanded', open);
      e.el.toggleAttribute('data-tsl-fixed', fixed);
      // A plain header for a panel that never collapses; the name moves between the two.
      e.toggle.hidden = fixed;
      e.title.hidden = !fixed;
      const holder = fixed ? e.title : e.toggle;
      // Moved only when it changes: moving it under a press loses the click in WebKit.
      if (e.name.parentElement !== holder) holder.append(e.name, e.extra);
      e.toggle.setAttribute('aria-expanded', String(open));
      e.toggle.setAttribute('aria-controls', rec.panel.id);
      e.toggle.dataset.tslTip = name.text;
      e.toggle.dataset.tslTipCut = '';
      const label = v.messages.tabMenu(name.text);
      e.menuBtn.setAttribute('aria-label', label);
      e.menuBtn.dataset.tslTip = label;
      // Its panel: named by the header, not a region (`prd.md`, Principios: regions in zones, not in each panel).
      rec.panel.setAttribute('role', 'group');
      rec.panel.setAttribute('aria-labelledby', (fixed ? e.title : e.toggle).id);
      // Focus inside a panel that folds goes to its header (WCAG 2.4.11).
      if (!open && rec.panel.contains(rec.panel.ownerDocument.activeElement)) focusEl(e.toggle);
      rec.panel.classList.toggle('tsl-inactive', !open);
      rec.panel.toggleAttribute('inert', !open);
      v.hosts.setShown(rec, open && !covered && !concealed && (!through || passage));
      if (open) v.tabpanelFocusable(rec);
      v.setChildren(e.el, [e.head.parentElement as HTMLElement, rec.panel], true);
      els.push(e.el);
    });
    for (const [inst, e] of this.entries) {
      if (!order.includes(inst)) {
        e.cleanup?.();
        e.el.remove();
        this.entries.delete(inst);
      }
    }
    this.order = order;
    v.setChildren(this.el, els, false);
  }

  private entry(p: PanelNode, level: number): Entry {
    const found = this.entries.get(p.instance);
    if (found) return found;
    const v = this.v;
    const doc = v.doc;
    const instance = p.instance;
    const el = doc.createElement('div');
    el.className = 'tsl-entry';
    el.dataset.tsl = 'entry';
    el.dataset.tslInstance = instance;
    const bar = doc.createElement('div');
    bar.className = 'tsl-entry-bar';
    bar.dataset.tsl = 'entry-bar';
    const head = doc.createElement(`h${level}`);
    head.className = 'tsl-entry-head';
    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'tsl-entry-toggle';
    toggle.id = `tsl-entry-${++uid}`;
    toggle.dataset.tsl = 'entry-toggle';
    toggle.dataset.tslControl = '';
    toggle.dataset.tslInstance = instance;
    const chevron = doc.createElement('span');
    chevron.className = 'tsl-chevron';
    v.icon(chevron, 'chevron', '›');
    toggle.append(chevron);
    const title = doc.createElement('span');
    title.className = 'tsl-entry-title';
    title.id = `tsl-entry-${++uid}`;
    title.dataset.tsl = 'entry-title';
    const name = doc.createElement('span');
    name.className = 'tsl-name';
    // A window that holds the accordion is named by it.
    name.id = `tsl-entry-${++uid}`;
    name.dir = 'auto';
    const extra = doc.createElement('span');
    extra.className = 'tsl-extra tsl-visually-hidden';
    head.append(toggle, title);
    const actions = doc.createElement('div');
    actions.className = 'tsl-actions';
    actions.dataset.tsl = 'actions';
    const menuBtn = doc.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'tsl-entry-menu';
    menuBtn.dataset.tsl = 'entry-menu';
    menuBtn.dataset.tslControl = '';
    menuBtn.setAttribute('aria-haspopup', 'menu');
    menuBtn.setAttribute('aria-expanded', 'false');
    v.icon(menuBtn, 'groupMenu', '⋯');
    bar.append(head, actions, menuBtn);
    el.append(bar);

    toggle.addEventListener('click', () => this.toggle(instance));
    toggle.addEventListener('keydown', (e) => this.onKey(e, instance));
    menuBtn.addEventListener('click', () => v.menuBuilders.openEntry(menuBtn, instance));
    bar.addEventListener('contextmenu', (e) => {
      if ((e.target as Element).closest('.tsl-actions')) return;
      e.preventDefault();
      if (v.menus.isOpen) return;
      const at = e.button === 2 || e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined;
      v.menuBuilders.openEntry(this.header(instance), instance, at);
    });
    const e: Entry = { el, head, toggle, title, name, extra, actions, menuBtn, cleanup: v.fillSlot(v.options.entryActions, instance, actions), node: p.id };
    this.entries.set(instance, e);
    return e;
  }

  /** Expand or collapse a panel. */
  toggle(instance: Id): void {
    const e = this.entries.get(instance);
    if (!e || this.fixedOpen(instance)) return;
    const open = e.toggle.getAttribute('aria-expanded') === 'true';
    this.v.act({ type: open ? 'size.collapse' : 'size.expand', node: e.node });
  }

  /** Arrows, Home and End between the headers (APG accordion); Shift F10 and the menu key open its menu. */
  private onKey(e: KeyboardEvent, instance: Id): void {
    const heads = this.order.map((i) => this.entries.get(i)?.toggle).filter((b): b is HTMLButtonElement => !!b && !b.hidden);
    const at = heads.findIndex((b) => b.dataset.tslInstance === instance);
    let to: HTMLButtonElement | undefined;
    if (e.key === 'ArrowDown') to = heads[(at + 1) % heads.length];
    else if (e.key === 'ArrowUp') to = heads[(at - 1 + heads.length) % heads.length];
    else if (e.key === 'Home') to = heads[0];
    else if (e.key === 'End') to = heads[heads.length - 1];
    else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      e.stopPropagation();
      this.v.menuBuilders.openEntry(e.currentTarget as HTMLElement, instance);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    focusEl(to ?? null);
  }

  /** The focusable header of a panel: its toggle, or its menu button when it never collapses. */
  header(instance: Id): HTMLElement {
    const e = this.entries.get(instance);
    if (!e) return this.el;
    return e.toggle.hidden ? e.menuBtn : e.toggle;
  }

  focusHeader(instance: Id): boolean {
    return focusEl(this.header(instance));
  }

  /** Instances shown, in order. */
  instances(): readonly Id[] {
    return this.order;
  }

  /** Open panels, in order: F6 stops at each (`diseno-presentaciones.md`, 2). */
  openInstances(): Id[] {
    return this.order.filter((i) => this.entries.get(i)?.el.hasAttribute('data-tsl-expanded'));
  }

  /** F2: a text field over the name, outside the heading. */
  startRename(instance: Id): boolean {
    const v = this.v;
    const inst = v.dock.state.doc.instances[instance];
    const type = inst ? v.dock.type(inst.type) : undefined;
    const e = this.entries.get(instance);
    if (!type?.rename || !e) return false;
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
    let done = false;
    const finish = (commit: boolean): void => {
      if (done) return;
      done = true;
      const value = input.value.trim();
      input.remove();
      this.renaming = null;
      if (commit && value !== name) v.act({ type: 'panel.rename', instance, title: value || null });
      v.flush();
      this.focusHeader(instance);
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        finish(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    (e.head.parentElement as HTMLElement).append(input);
    this.renaming = input;
    input.focus();
    input.select();
    return true;
  }

  /** May the user close or hide it from here. */
  closable(instance: Id): boolean {
    const inst = this.v.dock.state.doc.instances[instance];
    return allows(inst ? this.v.dock.type(inst.type) : undefined, 'close');
  }

  dispose(): void {
    for (const e of this.entries.values()) e.cleanup?.();
    this.entries.clear();
  }
}
