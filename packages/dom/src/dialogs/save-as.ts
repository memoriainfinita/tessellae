// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * «Save layout as» (`diseno-ajustes.md`, C and AB): the field starts empty
 * with focus. A name already taken by an own layout is said beside the field
 * and the button becomes «Replace it», which keeps that layout's id; a factory
 * layout's name is refused. An empty name is said beside the field; the
 * button is never disabled.
 */
import { FACTORY_NAME, NAME_TAKEN, type Id } from '@tessellae/core';
import type { LayoutCtx } from './context.ts';
import { openDialog } from './dialog.ts';

let counter = 0;

export function saveAsDialog(v: LayoutCtx, opener: HTMLElement | null): void {
  const m = v.messages.layouts;
  const id = `tsl-saveas-${++counter}`;
  openDialog(v, opener, { title: m.saveAsTitle(), closeLabel: m.close(m.saveAsTitle()), name: 'save-as' }, (d) => {
    const label = d.make('label', 'tsl-field-label', m.name());
    label.htmlFor = `${id}-name`;
    const input = d.make('input', 'tsl-input');
    input.id = `${id}-name`;
    input.type = 'text';
    input.dir = 'auto';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-describedby', `${id}-msg`);
    const msg = d.make('p', 'tsl-field-msg');
    msg.id = `${id}-msg`;
    // Said as it changes: a name already in use, or what is missing.
    msg.setAttribute('aria-live', 'polite');
    const field = d.make('div', 'tsl-field');
    field.append(label, input, msg);
    d.body.append(field);

    let replace: Id | undefined;
    const setMsg = (text: string, warn: boolean): void => {
      msg.textContent = text;
      msg.dataset.tslWarn = warn ? 'true' : 'false';
      if (warn) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    };
    const check = (): void => {
      const name = input.value.trim();
      replace = undefined;
      save.textContent = m.save();
      if (!name) return setMsg('', false);
      const owner = shownOwner(v, name);
      if (owner?.factory) return setMsg(m.factoryName(owner.name), true);
      if (owner) {
        replace = owner.id;
        save.textContent = m.replace();
        return setMsg(m.exists(owner.name), true);
      }
      setMsg('', false);
    };
    const submit = (): void => {
      const name = input.value.trim();
      if (!name) {
        setMsg(m.emptyName(), true);
        input.focus();
        return;
      }
      check();
      if (shownOwner(v, name)?.factory) {
        input.focus();
        return;
      }
      const r = v.act({ type: 'layout.saveAs', name, ...(replace !== undefined ? { replace } : {}) });
      if (r.status === 'applied') d.close();
      else if (r.status === 'rejected' && (r.detail === FACTORY_NAME || r.detail === NAME_TAKEN)) {
        check();
        input.focus();
      }
    };
    const cancel = d.button(m.cancel(), () => d.close());
    const save = d.button(m.save(), submit, { primary: true });
    input.addEventListener('input', check);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    d.footer.append(cancel, save);
  });
}

/**
 * The layout that has this name as shown, without case or outer spaces: the
 * names the user sees, the mobile one from the catalog included. The core
 * refuses the same names again (`commands/layout.ts`, `nameOwner`).
 */
export function shownOwner(v: LayoutCtx, name: string, except?: Id): { id: Id; name: string; factory: boolean } | undefined {
  const key = name.trim().toLowerCase();
  let own: { id: Id; name: string; factory: boolean } | undefined;
  for (const id of v.dock.state.doc.order) {
    const l = v.dock.state.doc.layouts[id];
    if (!l || id === except) continue;
    const shown = v.layoutLabel(id);
    if (shown.trim().toLowerCase() !== key) continue;
    if (l.origin) return { id, name: shown, factory: true };
    own ??= { id, name: shown, factory: false };
  }
  return own;
}
