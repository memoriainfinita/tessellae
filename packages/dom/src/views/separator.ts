// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Separator with the keys and values of the APG window splitter, but exposed as
 * a slider: on a focused `separator` NVDA stays in browse mode and keeps the
 * arrows for itself (`docs/pruebas.md`, 20). The dock decides what each arrow
 * does, mirrored in right-to-left; arrows step 1/50 of the split (at least
 * 8 px), Shift 1/10. Presses in a row make one history step, sealed when focus
 * leaves the separator.
 */
import type { Id, SplitNode } from '@tessellae/core';
import type { DockView } from '../view.ts';
import { separatorDrag } from './separator-drag.ts';

interface SepState {
  split: Id;
  index: number;
}

const states = new WeakMap<HTMLElement, SepState>();

/**
 * `index - 1` is the child before the separator; `endIndex` the child after,
 * the same as `index` unless children with nothing to show lie between.
 */
export function renderSeparator(v: DockView, el: HTMLElement, n: SplitNode, index: number, px: readonly number[], endIndex = index): void {
  const first = !states.has(el);
  states.set(el, { split: n.id, index });
  if (first) setup(v, el);
  const start = n.children[index - 1] as Id;
  const end = n.children[endIndex] as Id;
  const total = px.reduce((a, b) => a + b, 0);
  const a = px[index - 1] ?? 0;
  const pct = total > 0 ? a / total : 0;
  const startName = v.nodeName(start);
  el.setAttribute('role', 'slider');
  el.tabIndex = 0;
  el.dataset.tsl = 'separator';
  el.lang = v.lang;
  el.dataset.tslControl = '';
  // A slider's orientation is the axis it moves along, not that of its line.
  el.setAttribute('aria-orientation', n.axis === 'inline' ? 'horizontal' : 'vertical');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
  el.setAttribute('aria-valuetext', v.messages.separatorValue(startName, v.messages.percent(pct, v.lang)));
  el.setAttribute('aria-label', v.messages.separatorLabel(startName, v.nodeName(end)));
  // The primary pane, a group or a split (`spec-dom.md`, separator).
  const ctrl = v.nodeEl(start);
  if (ctrl) {
    if (!ctrl.id) ctrl.id = `tsl-node-${start.replace(/[^\w-]/g, '_')}`;
    el.setAttribute('aria-controls', ctrl.id);
  } else el.removeAttribute('aria-controls');
  if (!v.lockedOut('size.grow')) el.removeAttribute('aria-disabled');
  else el.setAttribute('aria-disabled', 'true');
}

/**
 * The menu button that shows while its separator has focus (`spec-dom.md`, 3),
 * a sibling because a separator's children are presentational. It sits over
 * the line; Tab from the separator reaches it.
 */
export function renderSeparatorButton(v: DockView, btn: HTMLElement, sep: HTMLElement, n: SplitNode, index: number, endIndex = index): void {
  const b = btn as HTMLButtonElement;
  if (!b.type || b.type !== 'button') b.type = 'button';
  b.dataset.tsl = 'separator-menu';
  b.lang = v.lang;
  b.dataset.tslControl = '';
  b.setAttribute('aria-haspopup', 'menu');
  if (!b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', 'false');
  const start = n.children[index - 1] as Id;
  const label = v.messages.separatorMenu(v.nodeName(start), v.nodeName(n.children[endIndex] as Id));
  b.setAttribute('aria-label', label);
  b.dataset.tslTip = label;
  v.icon(b, 'separatorMenu', '⋯');
  b.dataset.axis = n.axis;
  buttons.set(b, { split: n.id, index });
  if (!sepOf.has(b)) {
    sepOf.set(b, sep);
    const place = (): void => {
      if (b.dataset.axis === 'inline') {
        b.style.left = `${sep.offsetLeft + sep.offsetWidth / 2}px`;
        b.style.top = '';
      } else {
        b.style.top = `${sep.offsetTop + sep.offsetHeight / 2}px`;
        b.style.left = '';
      }
    };
    // Shown from script, not only by `:focus`: with CSS alone it would hide
    // between the separator's blur and its own focus, and Tab would lose focus.
    const show = (): void => {
      place();
      b.toggleAttribute('data-tsl-shown', true);
    };
    const leave = (e: FocusEvent): void => {
      const to = e.relatedTarget as Node | null;
      if (to !== sep && to !== b) b.removeAttribute('data-tsl-shown');
    };
    sep.addEventListener('focus', show);
    b.addEventListener('focus', show);
    sep.addEventListener('focusout', leave);
    b.addEventListener('focusout', leave);
    b.addEventListener('click', () => {
      const s = buttons.get(b);
      if (s) v.menuBuilders.openSeparator(b, s.split, s.index);
    });
  }
}

const buttons = new WeakMap<HTMLElement, SepState>();
const sepOf = new WeakMap<HTMLElement, HTMLElement>();

/** Step of a separator in px: 1/50 of the split, or 1/10 for the large one; 8 px at least. The menu's Larger and Smaller use the large one. */
export function separatorStep(split: SplitNode, large: boolean): number {
  return Math.max(8, Math.round((split.basis ?? 0) / (large ? 10 : 50)));
}

function setup(v: DockView, el: HTMLElement): void {
  const key = (): string => {
    const s = states.get(el) as SepState;
    return `sep:${s.split}:${s.index}`;
  };
  el.addEventListener('keydown', (e) => {
    const s = states.get(el);
    if (!s) return;
    const split = v.layout().nodes[s.split];
    if (split?.kind !== 'split') return;
    const start = split.children[s.index - 1] as Id;
    const basis = split.basis ?? 0;
    const step = separatorStep(split, e.shiftKey);
    const rtl = v.rtl();
    const grow = split.axis === 'inline' ? (rtl ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
    const shrink = split.axis === 'inline' ? (rtl ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
    let handled = true;
    if (e.key === grow) v.act({ type: 'size.grow', node: start, by: step }, { merge: key() });
    else if (e.key === shrink) v.act({ type: 'size.shrink', node: start, by: step }, { merge: key() });
    else if (e.key === 'Home') v.act({ type: 'size.shrink', node: start, by: basis || 1e6 }, { merge: key() });
    else if (e.key === 'End') v.act({ type: 'size.grow', node: start, by: basis || 1e6 }, { merge: key() });
    else if (e.key === 'Enter') {
      const sizes = split.sizes;
      const collapsed = (sizes[s.index - 1] ?? 0) <= 0;
      v.act({ type: collapsed ? 'size.expand' : 'size.collapse', node: start });
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') v.menuBuilders.openSeparator(el, s.split, s.index);
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
  el.addEventListener('focusout', () => v.dock.history.seal());
  separatorDrag(v, el, () => states.get(el));
  el.addEventListener('dblclick', () => {
    const s = states.get(el);
    const split = s ? v.layout().nodes[s.split] : undefined;
    if (s && split?.kind === 'split') v.act({ type: 'size.reset', node: split.children[s.index - 1] as Id });
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const s = states.get(el);
    if (s && !v.menus.isOpen) v.menuBuilders.openSeparator(el, s.split, s.index, { x: e.clientX, y: e.clientY });
  });
}
