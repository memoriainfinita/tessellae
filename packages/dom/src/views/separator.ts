// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Separator with the keys and values of the APG window splitter, but exposed as
 * a slider: on a focused `separator` NVDA stays in browse mode and keeps the
 * arrows for itself (`docs/pruebas.md`, 20). The dock decides what each arrow
 * does, mirrored in right-to-left; arrows step 1/50 of the whole (at least
 * 8 px), Shift 1/10. Presses in a row make one history step, sealed when focus
 * leaves the separator. The same one serves splits and mosaics (`views/cut.ts`).
 */
import type { Axis, Id, SplitNode } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import type { DockView } from '../view.ts';
import { cutOf, separatorStep, type SepWhere } from './cut.ts';
import { separatorDrag } from './separator-drag.ts';

/** A separator as painted last: what it moves, and the node before it. */
interface Painted {
  readonly where: SepWhere;
  readonly node: Id;
}

const states = new WeakMap<HTMLElement, Painted>();

/** The separator an element is, or whose menu button it is, as painted last. */
export function separatorAt(el: HTMLElement): Painted | undefined {
  const sep = buttons.get(el)?.sep ?? el;
  return states.get(sep);
}

/** What a separator says of itself. */
export interface SepText {
  readonly axis: Axis;
  /** The node before it. */
  readonly node: Id;
  /** Share of what is before it, 0 to 1. */
  readonly share: number;
  readonly label: string;
  readonly value: string;
  /** Elements it measures, for `aria-controls`. */
  readonly controls: readonly (HTMLElement | null)[];
}

/** An element's id, made from its node when it has none. */
export function idOf(el: HTMLElement): string {
  if (!el.id) el.id = `tsl-node-${(el.dataset.tslNode ?? '').replace(/[^\w-]/g, '_')}`;
  return el.id;
}

export function paintSeparator(v: DockView, el: HTMLElement, where: SepWhere, t: SepText): void {
  const first = !states.has(el);
  states.set(el, { where, node: t.node });
  if (first) setup(v, el);
  el.setAttribute('role', 'slider');
  el.tabIndex = 0;
  el.dataset.tsl = 'separator';
  el.dataset.axis = t.axis;
  el.lang = v.lang;
  el.dataset.tslControl = '';
  // A slider's orientation is the axis it moves along, not that of its line.
  el.setAttribute('aria-orientation', t.axis === 'inline' ? 'horizontal' : 'vertical');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.setAttribute('aria-valuenow', String(Math.round(t.share * 100)));
  el.setAttribute('aria-valuetext', t.value);
  el.setAttribute('aria-label', t.label);
  const ids = t.controls.flatMap((c) => (c ? [idOf(c)] : []));
  if (ids.length) el.setAttribute('aria-controls', ids.join(' '));
  else el.removeAttribute('aria-controls');
  if (!v.lockedOut('size.grow')) el.removeAttribute('aria-disabled');
  else el.setAttribute('aria-disabled', 'true');
}

/**
 * `index - 1` is the child before the separator; `endIndex` the child after,
 * the same as `index` unless children with nothing to show lie between.
 */
export function renderSeparator(v: DockView, el: HTMLElement, n: SplitNode, index: number, px: readonly number[], endIndex = index): void {
  const start = n.children[index - 1] as Id;
  const total = px.reduce((a, b) => a + b, 0);
  const share = total > 0 ? (px[index - 1] ?? 0) / total : 0;
  const name = v.nodeName(start);
  paintSeparator(v, el, { split: n.id, index }, {
    axis: n.axis,
    node: start,
    share,
    label: v.messages.separatorLabel(name, v.nodeName(n.children[endIndex] as Id)),
    value: v.messages.separatorValue(name, v.messages.percent(share, v.lang)),
    // The primary pane, a group or a split (`spec-dom.md`, separator).
    controls: [v.nodeEl(start)],
  });
}

/**
 * The menu button that shows while its separator has focus (`spec-dom.md`, 3),
 * a sibling because a separator's children are presentational. It sits over
 * the line; Tab from the separator reaches it. `along`: the part of the line
 * it stands in the middle of; the whole line without it.
 */
export function paintSeparatorButton(v: DockView, btn: HTMLElement, sep: HTMLElement, where: SepWhere, axis: Axis, label: string, along: HTMLElement | null = null): void {
  const b = btn as HTMLButtonElement;
  if (!b.type || b.type !== 'button') b.type = 'button';
  b.dataset.tsl = 'separator-menu';
  b.lang = v.lang;
  b.dataset.tslControl = '';
  b.setAttribute('aria-haspopup', 'menu');
  if (!b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-label', label);
  b.dataset.tslTip = label;
  v.icon(b, 'separatorMenu', '⋯');
  b.dataset.axis = axis;
  const was = buttons.get(b);
  // While it shows, it follows its separator: once this paint is done, when the new place can be measured.
  if (was && b.hasAttribute('data-tsl-shown')) queueMicrotask(was.place);
  if (was) buttons.set(b, { ...was, sep, where, along });
  else {
    const place = (): void => {
      const part = buttons.get(b)?.along;
      if (b.dataset.axis === 'inline') {
        b.style.left = `${sep.offsetLeft + sep.offsetWidth / 2}px`;
        b.style.top = part ? `${part.offsetTop + part.offsetHeight / 2}px` : '';
      } else {
        b.style.top = `${sep.offsetTop + sep.offsetHeight / 2}px`;
        b.style.left = part ? `${part.offsetLeft + part.offsetWidth / 2}px` : '';
      }
    };
    buttons.set(b, { sep, where, along, place });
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
    // Safari gives a button no focus when pressed: the separator would lose it, and this would hide before its click.
    b.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      focusEl(b);
    });
    b.addEventListener('click', () => {
      const s = buttons.get(b);
      if (s) v.menuBuilders.openSeparator(b, s.where);
    });
  }
}

export function renderSeparatorButton(v: DockView, btn: HTMLElement, sep: HTMLElement, n: SplitNode, index: number, endIndex = index): void {
  const label = v.messages.separatorMenu(v.nodeName(n.children[index - 1] as Id), v.nodeName(n.children[endIndex] as Id));
  paintSeparatorButton(v, btn, sep, { split: n.id, index }, n.axis, label);
}

const buttons = new WeakMap<HTMLElement, { readonly sep: HTMLElement; readonly where: SepWhere; readonly along: HTMLElement | null; readonly place: () => void }>();

function setup(v: DockView, el: HTMLElement): void {
  const cut = (): ReturnType<typeof cutOf> => {
    const s = states.get(el);
    return s && cutOf(v, s.where);
  };
  el.addEventListener('keydown', (e) => {
    const c = cut();
    if (!c) return;
    const merge = `sep:${c.key}`;
    const step = separatorStep(c, e.shiftKey);
    const rtl = v.rtl();
    const grow = c.axis === 'inline' ? (rtl ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
    const shrink = c.axis === 'inline' ? (rtl ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
    let handled = true;
    if (e.key === grow) v.act(c.command('size.grow', step), { merge });
    else if (e.key === shrink) v.act(c.command('size.shrink', step), { merge });
    else if (e.key === 'Home') v.act(c.command('size.shrink', c.basis || 1e6), { merge });
    else if (e.key === 'End') v.act(c.command('size.grow', c.basis || 1e6), { merge });
    else if (e.key === 'Enter') v.act(c.command(c.folded ? 'size.expand' : 'size.collapse'));
    else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') v.menuBuilders.openSeparator(el, c.where);
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
  el.addEventListener('focusout', () => v.dock.history.seal());
  separatorDrag(v, el, () => {
    const s = states.get(el);
    return s ? [s.where] : [];
  });
  el.addEventListener('dblclick', () => {
    const c = cut();
    if (c) v.act(c.command('size.reset'));
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const s = states.get(el);
    if (s && !v.menus.isOpen) v.menuBuilders.openSeparator(el, s.where, { x: e.clientX, y: e.clientY });
  });
}
