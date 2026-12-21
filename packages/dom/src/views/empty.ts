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
  if (custom && !ownShown.has(el)) {
    if (active || el.hasChildNodes()) return undefined;
    const useOwn = (): void => {
      el.replaceChildren();
      ownShown.add(el);
      fillOwn(v, el, owner);
    };
    let undo: (() => void) | void;
    try {
      undo = custom(owner, el, useOwn);
    } catch (error) {
      useOwn();
      v.report(error);
    }
    return () => {
      ownShown.delete(el);
      try {
        undo?.();
      } catch (error) {
        v.report(error);
      }
      // What is left when the app gave no cleanup, or the dock's own in its place.
      if (!undo || el.querySelector('.tsl-empty-open')) el.replaceChildren();
    };
  }
  fillOwn(v, el, owner);
  return undefined;
}

/** Empty states where the app's own failed and the dock's shows (`diseno-adaptadores.md`, hueco 8). */
const ownShown = new WeakSet<HTMLElement>();

function fillOwn(v: DockView, el: HTMLElement, owner: Id): void {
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
}
