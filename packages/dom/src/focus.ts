// SPDX-License-Identifier: GPL-3.0-or-later

/** Run after a painted frame: two animation frames (`pruebas.md`, 7). */
export function afterPaint(win: Window, fn: () => void): void {
  win.requestAnimationFrame(() => win.requestAnimationFrame(fn));
}

/**
 * Move focus; never to `body`. The dock's own elements take focus without
 * scrolling (a tab is revealed by scrolling its list only), so `focus()` never
 * scrolls a group's hidden overflow. Inside a panel's host the browser scrolls
 * as usual: the app's content is the app's.
 */
export function focusEl(el: Element | null | undefined): boolean {
  if (!el || !(el as HTMLElement).focus) return false;
  (el as HTMLElement).focus({ preventScroll: !el.closest('.tsl-host') });
  return el.ownerDocument.activeElement === el;
}

/** Focusable descendants in tab order, visible ones only. */
export function focusables(root: Element): HTMLElement[] {
  const sel = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex],[contenteditable="true"]';
  return [...root.querySelectorAll<HTMLElement>(sel)].filter((el) => el.tabIndex >= 0 && !el.closest('[inert]'));
}

/** Elements are compared by tag name across windows, where `instanceof` fails (`spec-dom.md`, 9). */
export function isTag(el: unknown, tag: string): el is HTMLElement {
  return !!el && typeof el === 'object' && (el as Element).tagName === tag.toUpperCase();
}
