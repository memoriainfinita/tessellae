// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tooltips for icon-only buttons and cut names, following WCAG 1.4.13
 * (`spec-dom.md`, 3): they also show on keyboard focus, never cover their
 * element, the pointer can move onto them, they stay until the pointer or
 * focus leaves, and Escape dismisses them without moving anything.
 *
 * Elements opt in with `data-tsl-tip` (the text). With `data-tsl-tip-cut`
 * the tip shows only while the element's `.tsl-name` is cut short. The tip
 * repeats what the accessible name or description already says, so it is
 * hidden from assistive technology.
 */
const HOVER_DELAY = 500;
const LEAVE_GRACE = 150;
const GAP = 4;

export class Tooltip {
  private readonly el: HTMLElement;
  private readonly win: Window & typeof globalThis;
  private target: HTMLElement | null = null;
  private showTimer = 0;
  private hideTimer = 0;
  private readonly cleanups: (() => void)[] = [];

  constructor(container: HTMLElement) {
    const doc = container.ownerDocument;
    const win = doc.defaultView;
    if (!win) throw new Error('tessellae: the container has no window');
    this.win = win as Window & typeof globalThis;
    this.el = doc.createElement('div');
    this.el.className = 'tsl-tooltip';
    this.el.dataset.tsl = 'tooltip';
    this.el.setAttribute('role', 'tooltip');
    this.el.setAttribute('aria-hidden', 'true');
    this.el.setAttribute('popover', 'manual');
    container.append(this.el);

    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => {
      t.addEventListener(type, fn as EventListener, capture);
      this.cleanups.push(() => t.removeEventListener(type, fn as EventListener, capture));
    };
    on(container, 'pointerover', (e) => {
      const t = this.tipOf(e.target);
      if (t === this.target) return this.cancelHide();
      if (t) this.schedule(t);
    });
    on(container, 'pointerout', (e) => {
      const to = e.relatedTarget as Node | null;
      if (this.target && to && (this.target.contains(to) || this.el.contains(to))) return;
      this.cancelShow();
      if (this.target) this.scheduleHide();
    });
    on(this.el, 'pointerenter', () => this.cancelHide());
    on(this.el, 'pointerleave', () => this.scheduleHide());
    on(container, 'focusin', (e) => {
      const t = this.tipOf(e.target);
      // Only for keyboard focus: a click already shows what it does.
      if (t && t.matches(':focus-visible')) this.show(t);
      else if (this.target && !this.target.matches(':hover')) this.hide();
    });
    on(container, 'focusout', (e) => {
      if (this.target && isNode(e.target) && this.target.contains(e.target) && !this.target.matches(':hover')) this.hide();
    });
    on(doc, 'keydown', (e) => {
      if (e.key !== 'Escape' || !this.target) return;
      // Escape is the tooltip's only while focus is on its element; elsewhere
      // (a tip under a resting pointer) it hides and the key goes on to the app.
      const own = this.target.contains(doc.activeElement);
      this.hide();
      if (own) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    on(doc, 'pointerdown', () => this.hide(), true);
  }

  get visible(): boolean {
    return this.target !== null;
  }

  private tipOf(node: EventTarget | null): HTMLElement | null {
    if (!isNode(node) || node.nodeType !== 1) return null;
    const el = node as Element;
    const t = el.closest<HTMLElement>('[data-tsl-tip]');
    if (!t || !t.dataset.tslTip) return null;
    if (t.dataset.tslTipCut !== undefined) {
      // A text in parts is cut when any part is; one in vertical text, along its height.
      const parts = [...t.querySelectorAll<HTMLElement>('.tsl-part')];
      if (!parts.length) parts.push(t.querySelector<HTMLElement>('.tsl-name') ?? t);
      if (!parts.some((x) => this.isCut(x))) return null;
    }
    return t;
  }

  private isCut(el: HTMLElement): boolean {
    const vertical = (el.ownerDocument.defaultView ?? this.win).getComputedStyle(el).writingMode !== 'horizontal-tb';
    return vertical ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1;
  }

  private schedule(t: HTMLElement): void {
    this.cancelShow();
    this.cancelHide();
    // Moving from one tip to the next shows the next at once.
    if (this.target) return this.show(t);
    this.showTimer = this.win.setTimeout(() => this.show(t), HOVER_DELAY);
  }

  private show(t: HTMLElement): void {
    this.cancelShow();
    this.cancelHide();
    // The element (or the whole dock) may have left the document while the delay ran.
    if (!t.isConnected || !this.el.isConnected) return this.hide();
    this.target = t;
    this.el.textContent = t.dataset.tslTip ?? '';
    this.el.dir = 'auto';
    const lang = t.closest<HTMLElement>('[lang]')?.lang;
    if (lang) this.el.lang = lang;
    if (!this.el.matches(':popover-open')) this.el.showPopover();
    this.place(t);
  }

  /** Below the element, or above when there is no room; never over it. */
  private place(t: HTMLElement): void {
    const r = t.getBoundingClientRect();
    const tip = this.el.getBoundingClientRect();
    const vw = this.win.innerWidth;
    const vh = this.win.innerHeight;
    let top = r.bottom + GAP;
    if (top + tip.height > vh && r.top - GAP - tip.height >= 0) top = r.top - GAP - tip.height;
    let left = r.left + r.width / 2 - tip.width / 2;
    left = Math.max(GAP, Math.min(left, vw - tip.width - GAP));
    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
  }

  hide(): void {
    this.cancelShow();
    this.cancelHide();
    if (!this.target) return;
    this.target = null;
    if (this.el.matches(':popover-open')) this.el.hidePopover();
  }

  private scheduleHide(): void {
    this.cancelHide();
    this.hideTimer = this.win.setTimeout(() => this.hide(), LEAVE_GRACE);
  }

  private cancelShow(): void {
    if (this.showTimer) this.win.clearTimeout(this.showTimer);
    this.showTimer = 0;
  }

  private cancelHide(): void {
    if (this.hideTimer) this.win.clearTimeout(this.hideTimer);
    this.hideTimer = 0;
  }

  dispose(): void {
    this.hide();
    for (const c of this.cleanups) c();
    this.el.remove();
  }
}

/** A node of any window: `instanceof Node` fails across windows (`spec-dom.md`, 9). */
function isNode(x: unknown): x is Node {
  return !!x && typeof x === 'object' && typeof (x as Node).nodeType === 'number';
}
