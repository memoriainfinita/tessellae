// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Empty state: named and focusable, with the command to open panels; the app
 * may put its own (`prd.md`, Grupos: estado vacío). Shown in an empty group,
 * and for the whole dock when nothing is left on screen.
 */
import type { Id } from '@tessellae/core';
import { setText } from '../render/reconcile.ts';
import type { DockView } from '../view.ts';

/**
 * Fill or refresh an empty state (`el`: a focusable `role="group"`). Returns the cleanup of the app's own empty
 * state when it was put in this call; `active` says one is already there.
 */
export function paintEmpty(v: DockView, el: HTMLElement, owner: Id, active: boolean): (() => void) | undefined {
  el.lang = v.lang;
  el.setAttribute('aria-label', v.messages.empty.title());
  const custom = v.options.empty;
  if (custom) {
    if (!active && !el.hasChildNodes()) return custom(owner, el) ?? (() => el.replaceChildren());
    return undefined;
  }
  if (!el.hasChildNodes()) {
    const p = v.doc.createElement('p');
    p.className = 'tsl-empty-title';
    const b = v.doc.createElement('button');
    b.type = 'button';
    b.className = 'tsl-empty-open';
    b.dataset.tsl = 'empty-open';
    b.setAttribute('aria-haspopup', 'menu');
    b.addEventListener('click', () => v.menuBuilders.openPanels(b, owner));
    el.append(p, b);
  }
  setText(el.querySelector('.tsl-empty-title') as HTMLElement, v.messages.empty.title());
  setText(el.querySelector('.tsl-empty-open') as HTMLElement, v.messages.empty.open());
  return undefined;
}
