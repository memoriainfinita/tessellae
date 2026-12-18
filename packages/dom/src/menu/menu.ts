// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Menus with the APG menu pattern, in a popover (top layer) placed with
 * script. Enter, Space and arrows open; Escape closes and gives focus back;
 * Tab closes and leaves; disabled items stay focusable.
 */
import { afterPaint, focusEl } from '../focus.ts';

export interface MenuItem {
  readonly label: string;
  /** Focusable but inert, with `aria-disabled`. */
  readonly disabled?: boolean;
  /** Called when a disabled item is chosen, to say why (locked layout). */
  readonly whyDisabled?: () => void;
  readonly checked?: boolean;
  /** With `checked`: an on/off item (`menuitemcheckbox`) instead of one choice among several. */
  readonly toggle?: boolean;
  /** `aria-keyshortcuts` value. */
  readonly keys?: string | null;
  /** The same shortcut as shown, in the user's keyboard layout. */
  readonly keysText?: string | null;
  /** Opens a submenu, built when opened; a promise opens it once it resolves, if the menu is still open. */
  readonly submenu?: () => readonly MenuItem[] | Promise<readonly MenuItem[]>;
  readonly run?: () => void;
  /** While the item has focus (preview of a move target); called with `false` when it loses it. */
  readonly highlight?: (on: boolean) => void;
  /** Visual separator before this item. */
  readonly separatorBefore?: boolean;
  /** Choosing it runs it and leaves the menu open, to repeat. */
  readonly keepOpen?: boolean;
  /**
   * Name of the group it belongs to: consecutive items with the same name go
   * in one `role="group"` with that name, shown above them («Factory», «My
   * layouts»; `diseno-ajustes.md`, E).
   */
  readonly group?: string;
}

interface Open {
  readonly el: HTMLElement;
  readonly items: readonly MenuItem[];
  readonly buttons: HTMLElement[];
  readonly parent: Open | null;
  readonly opener: HTMLElement;
  current: number;
}

let counter = 0;

export class MenuHost {
  private stack: Open[] = [];
  private returnTo: HTMLElement | null = null;
  private readonly onDocPointer = (e: PointerEvent): void => {
    if (!this.stack.some((o) => o.el.contains(e.target as Node))) this.close(false);
  };

  /** Where the open menu lives: the dock's container in the opener's document. */
  private container: HTMLElement | null;
  private readonly containerFor: (doc: Document) => HTMLElement;
  private readonly isRtl: () => boolean;
  private readonly lang: () => string;
  private button: HTMLElement | null = null;

  /** `container`: the dock's, or, with several windows, the dock's container in a given document. */
  constructor(container: HTMLElement | ((doc: Document) => HTMLElement), isRtl: () => boolean, lang: () => string) {
    this.containerFor = typeof container === 'function' ? container : () => container;
    this.container = typeof container === 'function' ? null : container;
    this.isRtl = isRtl;
    this.lang = lang;
  }

  /** The container of the menu open now, or of the first one. */
  private box(): HTMLElement {
    this.container ??= this.containerFor(document);
    return this.container;
  }

  get isOpen(): boolean {
    return this.stack.length > 0;
  }

  /** The document of the open menu, if one is open: what it says goes there. */
  get openDoc(): Document | null {
    return this.stack.length > 0 ? this.box().ownerDocument : null;
  }

  /** Open a menu next to `anchor`; focus goes to the first item (or the last with `last`). */
  open(anchor: HTMLElement, items: readonly MenuItem[], options: { label: string; last?: boolean; at?: { x: number; y: number }; note?: string } = { label: '' }): void {
    this.close(false);
    // From inside one of the dock's windows, the menu goes in it: outside a modal dialog everything is inert.
    this.container = anchor.closest<HTMLElement>('dialog[open]') ?? this.containerFor(anchor.ownerDocument);
    this.returnTo = anchor;
    // A menu button (APG) says it is open; other openers (a tab, a separator) do not.
    if (anchor.getAttribute('aria-haspopup') === 'menu') {
      anchor.setAttribute('aria-expanded', 'true');
      this.button = anchor;
    }
    anchor.ownerDocument.addEventListener('pointerdown', this.onDocPointer, true);
    this.push(anchor, items, options.label, null, options.last ?? false, options.at, options.note);
  }

  /** Close every level; focus goes back to the opener unless `refocus` is false. */
  close(refocus = true): void {
    if (!this.stack.length) return;
    for (const o of this.stack.reverse()) {
      o.items[o.current]?.highlight?.(false);
      o.el.remove();
    }
    this.stack = [];
    const button = this.button;
    this.button = null;
    this.box().ownerDocument.removeEventListener('pointerdown', this.onDocPointer, true);
    const back = this.returnTo;
    this.returnTo = null;
    // The button says closed only once focus is back: a button shown only while
    // open or focused (the separator's) must not vanish before it gets focus.
    const collapse = (): void => button?.setAttribute('aria-expanded', 'false');
    if (refocus && back?.isConnected) {
      const win = back.ownerDocument.defaultView;
      if (win)
        afterPaint(win, () => {
          focusEl(back);
          collapse();
        });
      else {
        focusEl(back);
        collapse();
      }
    } else collapse();
  }

  private push(opener: HTMLElement, items: readonly MenuItem[], label: string, parent: Open | null, last: boolean, at?: { x: number; y: number }, note?: string): void {
    const doc = this.box().ownerDocument;
    const el = doc.createElement('div');
    el.className = 'tsl-menu';
    el.setAttribute('role', 'menu');
    el.id = `tsl-menu-${++counter}`;
    if (label) el.setAttribute('aria-label', label);
    el.dataset.tsl = 'menu';
    el.lang = this.lang();
    el.setAttribute('popover', 'manual');
    el.dir = this.isRtl() ? 'rtl' : 'ltr';
    const buttons: HTMLElement[] = [];
    let box: HTMLElement = el;
    let boxGroup: string | undefined;
    items.forEach((item, i) => {
      if (item.separatorBefore && i > 0) {
        const sep = doc.createElement('div');
        sep.setAttribute('role', 'separator');
        sep.className = 'tsl-menu-sep';
        el.append(sep);
        box = el;
        boxGroup = undefined;
      }
      if (item.group !== boxGroup) {
        boxGroup = item.group;
        box = el;
        if (item.group !== undefined) {
          box = doc.createElement('div');
          box.setAttribute('role', 'group');
          box.className = 'tsl-menu-group';
          // The group's name: shown here for the eye, given to assistive technology as the group's name.
          box.setAttribute('aria-label', item.group);
          const head = doc.createElement('div');
          head.className = 'tsl-menu-heading';
          head.setAttribute('aria-hidden', 'true');
          head.textContent = item.group;
          box.append(head);
          el.append(box);
        }
      }
      const b = doc.createElement('div');
      b.className = 'tsl-menuitem';
      b.tabIndex = -1;
      b.setAttribute('role', item.checked === undefined ? 'menuitem' : item.toggle ? 'menuitemcheckbox' : 'menuitemradio');
      if (item.checked !== undefined) b.setAttribute('aria-checked', String(item.checked));
      if (item.disabled) b.setAttribute('aria-disabled', 'true');
      if (item.submenu) {
        b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-expanded', 'false');
      }
      if (item.keys) b.setAttribute('aria-keyshortcuts', item.keys);
      const text = doc.createElement('span');
      text.textContent = item.label;
      text.dir = 'auto';
      b.append(text);
      if (item.keysText) {
        // Seen, not read: `aria-keyshortcuts` already gives it to assistive technology.
        const k = doc.createElement('span');
        k.className = 'tsl-menu-keys';
        k.setAttribute('aria-hidden', 'true');
        k.dir = 'ltr';
        k.textContent = item.keysText;
        b.append(k);
      }
      b.addEventListener('click', () => this.activate(open, i));
      b.addEventListener('pointermove', () => {
        if (open.current !== i) this.focusItem(open, i);
      });
      // Focus moved by other means (a screen reader's virtual cursor, a script) is the current item.
      b.addEventListener('focus', () => {
        open.current = i;
      });
      box.append(b);
      buttons.push(b);
    });
    if (note) {
      // Said with the menu, shown under it.
      const n = doc.createElement('div');
      n.className = 'tsl-menu-note';
      n.id = `${el.id}-note`;
      n.textContent = note;
      el.append(n);
      el.setAttribute('aria-describedby', n.id);
    }
    const open: Open = { el, items, buttons, parent, opener, current: -1 };
    el.addEventListener('keydown', (e) => this.onKey(e, open));
    this.box().append(el);
    try {
      el.showPopover();
    } catch {
      // Without popover support the menu stays in the dock container.
    }
    this.place(el, opener, parent !== null, at);
    this.stack.push(open);
    if (items.length) this.focusItem(open, last ? items.length - 1 : 0);
  }

  private place(el: HTMLElement, opener: HTMLElement, sub: boolean, at?: { x: number; y: number }): void {
    const win = el.ownerDocument.defaultView;
    if (!win) return;
    const r = opener.getBoundingClientRect();
    const m = el.getBoundingClientRect();
    const rtl = this.isRtl();
    let x: number;
    let y: number;
    if (at) {
      x = rtl ? at.x - m.width : at.x;
      y = at.y;
    } else if (sub) {
      x = rtl ? r.left - m.width : r.right;
      y = r.top;
    } else {
      x = rtl ? r.right - m.width : r.left;
      y = r.bottom;
    }
    x = Math.max(0, Math.min(x, win.innerWidth - m.width));
    if (y + m.height > win.innerHeight) y = Math.max(0, (sub || at ? y : r.top) - m.height);
    el.style.position = 'fixed';
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.style.margin = '0';
  }

  private focusItem(o: Open, i: number): void {
    if (o.current === i) return;
    o.items[o.current]?.highlight?.(false);
    o.current = i;
    focusEl(o.buttons[i]);
    o.items[i]?.highlight?.(true);
  }

  private activate(o: Open, i: number, viaKey = false): void {
    const item = o.items[i];
    if (!item) return;
    if (item.disabled) {
      item.whyDisabled?.();
      return;
    }
    if (item.submenu) {
      this.openSub(o, i);
      return;
    }
    if (item.keepOpen) {
      // Repeatable (a separator's Larger and Smaller): the menu stays, so one pointer can press it again (WCAG 2.5.7).
      item.run?.();
      return;
    }
    item.highlight?.(false);
    const back = this.returnTo;
    // The opener says closed only once focus is back on it (see `close`).
    const button = this.button;
    this.button = null;
    this.close(false);
    item.run?.();
    // A command that moved focus wins; otherwise focus goes back to the opener, never to body.
    const doc = this.box().ownerDocument;
    const win = doc.defaultView;
    const settle = (): void => {
      const a = doc.activeElement;
      if ((!a || a === doc.body || !a.isConnected) && back?.isConnected) focusEl(back);
      button?.setAttribute('aria-expanded', 'false');
    };
    if (win) afterPaint(win, settle);
    else settle();
    void viaKey;
  }

  private openSub(o: Open, i: number): void {
    const item = o.items[i];
    if (!item?.submenu) return;
    while (this.stack[this.stack.length - 1] !== o) this.popOne();
    const b = o.buttons[i] as HTMLElement;
    b.setAttribute('aria-expanded', 'true');
    const items = item.submenu();
    if (!(items instanceof Promise)) {
      this.push(b, items, item.label, o, false);
      return;
    }
    // Built after a browser question (screens: `diseno-presentaciones.md`, 6, 14): opened if the menu is still there.
    b.setAttribute('aria-busy', 'true');
    void items.then(
      (list) => {
        b.removeAttribute('aria-busy');
        if (this.stack[this.stack.length - 1] === o && b.isConnected) this.push(b, list, item.label, o, false);
      },
      () => {
        b.removeAttribute('aria-busy');
        b.setAttribute('aria-expanded', 'false');
      },
    );
  }

  private popOne(): void {
    const top = this.stack.pop();
    if (!top) return;
    top.items[top.current]?.highlight?.(false);
    top.el.remove();
    top.opener.setAttribute('aria-expanded', 'false');
  }

  private onKey(e: KeyboardEvent, o: Open): void {
    const n = o.items.length;
    const rtl = this.isRtl();
    const into = rtl ? 'ArrowLeft' : 'ArrowRight';
    const out = rtl ? 'ArrowRight' : 'ArrowLeft';
    let handled = true;
    switch (e.key) {
      case 'ArrowDown':
        this.focusItem(o, (o.current + 1) % n);
        break;
      case 'ArrowUp':
        this.focusItem(o, (o.current - 1 + n) % n);
        break;
      case 'Home':
        this.focusItem(o, 0);
        break;
      case 'End':
        this.focusItem(o, n - 1);
        break;
      case 'Enter':
      case ' ':
        this.activate(o, o.current, true);
        break;
      case into:
        if (o.items[o.current]?.submenu) this.openSub(o, o.current);
        break;
      case out:
      case 'Escape':
        if (o.parent) {
          this.popOne();
          focusEl(o.opener);
          if (o.parent) o.parent.current = o.parent.buttons.indexOf(o.opener);
          o.parent?.items[o.parent.current]?.highlight?.(true);
        } else if (e.key === 'Escape') this.close(true);
        else handled = false;
        break;
      case 'Tab':
        this.close(false);
        handled = false;
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLocaleLowerCase();
          for (let k = 1; k <= n; k++) {
            const j = (o.current + k) % n;
            if (o.items[j]?.label.toLocaleLowerCase().startsWith(ch)) {
              this.focusItem(o, j);
              break;
            }
          }
        } else handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
}
