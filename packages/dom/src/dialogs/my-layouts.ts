// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * «My layouts» (`diseno-ajustes.md`, F): the own layouts, the one in use
 * marked. Rename in place, with Save and Cancel: Enter saves, Escape cancels
 * without closing the window. Delete asks first, with focus on Cancel: it is
 * not in the history. Factory layouts are not here: they are neither renamed
 * nor deleted.
 */
import type { Id } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import { confirmDialog } from './confirm.ts';
import type { LayoutCtx } from './context.ts';
import { openDialog, type Dialog } from './dialog.ts';
import { shownOwner } from './save-as.ts';

let counter = 0;

export function myLayoutsDialog(v: LayoutCtx, opener: HTMLElement | null): void {
  const m = v.messages.layouts;
  const uid = `tsl-mine-${++counter}`;
  let stop: (() => void) | undefined;
  openDialog(v, opener, { title: m.manageTitle(), closeLabel: m.close(m.manageTitle()), name: 'my-layouts', onClose: () => stop?.() }, (d) => {
    const list = d.make('ul', 'tsl-layout-list');
    list.setAttribute('aria-labelledby', `${d.el.getAttribute('aria-labelledby')}`);
    const empty = d.make('p', 'tsl-dialog-text', m.none());
    d.body.append(list, empty);
    let editing: Id | null = null;

    const own = (): Id[] => v.dock.state.doc.order.filter((id) => {
      const l = v.dock.state.doc.layouts[id];
      return !!l && !l.origin;
    });

    const render = (focus?: { id: Id; what: 'rename' | 'remove' | 'input' } | 'first'): void => {
      const ids = own();
      empty.hidden = ids.length > 0;
      list.hidden = ids.length === 0;
      list.replaceChildren(...ids.map((id) => row(d, id)));
      if (focus === 'first') focusEl(list.querySelector<HTMLElement>('button') ?? d.footer.querySelector('button'));
      else if (focus) focusEl(list.querySelector<HTMLElement>(`[data-tsl-layout="${CSS.escape(focus.id)}"] [data-tsl-do="${focus.what}"]`));
    };

    const row = (dd: Dialog, id: Id): HTMLElement => {
      const name = v.layoutLabel(id);
      const li = dd.make('li', 'tsl-layout-row');
      li.dataset.tslLayout = id;
      if (editing === id) {
        const input = dd.make('input', 'tsl-input');
        input.type = 'text';
        input.dir = 'auto';
        input.value = name;
        input.dataset.tslDo = 'input';
        input.setAttribute('aria-label', m.newName(name));
        const msgId = `${uid}-${id}-msg`;
        input.setAttribute('aria-describedby', msgId);
        const msg = dd.make('p', 'tsl-field-msg');
        msg.id = msgId;
        msg.setAttribute('aria-live', 'polite');
        const cancel = (): void => {
          editing = null;
          render({ id, what: 'rename' });
        };
        const save = (): void => {
          const next = input.value.trim();
          if (!next) {
            msg.textContent = m.emptyName();
            input.setAttribute('aria-invalid', 'true');
            return;
          }
          const owner = shownOwner(v, next, id);
          if (owner) {
            msg.textContent = owner.factory ? m.factoryName(owner.name) : m.exists(owner.name);
            input.setAttribute('aria-invalid', 'true');
            return;
          }
          if (next !== name) {
            const r = v.act({ type: 'layout.rename', layout: id, name: next });
            if (r.status === 'pending' || (r.status === 'rejected' && r.reason !== 'no-change')) return;
          }
          editing = null;
          render({ id, what: 'rename' });
        };
        input.addEventListener('keydown', (e) => {
          if (e.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          } else if (e.key === 'Escape') {
            // Cancels the rename; the window stays.
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        });
        li.append(input, dd.button(m.save(), save, { primary: true }), dd.button(m.cancel(), cancel), msg);
        return li;
      }
      const text = dd.make('span', 'tsl-layout-name', name);
      text.dir = 'auto';
      li.append(text);
      if (v.dock.state.view.layout === id) li.append(dd.make('span', 'tsl-layout-inuse', `· ${m.inUse()}`));
      const rename = dd.button(m.rename(), () => {
        editing = id;
        render({ id, what: 'input' });
        list.querySelector<HTMLInputElement>('[data-tsl-do="input"]')?.select();
      }, { label: m.renameLabel(name) });
      rename.dataset.tslDo = 'rename';
      const remove = dd.button(m.remove(), () => {
        confirmDialog(v, remove, {
          title: m.removeConfirm(name),
          text: m.cannotUndo(),
          ok: m.remove(),
          cancel: m.cancel(),
          name: 'confirm-remove',
          onOk: () => {
            const before = own();
            const at = before.indexOf(id);
            const r = v.act({ type: 'layout.remove', layout: id });
            if (r.status !== 'applied') return;
            const after = own();
            const next = after[Math.min(at, after.length - 1)];
            render(next !== undefined ? { id: next, what: 'remove' } : 'first');
          },
        });
      }, { label: m.removeLabel(name) });
      remove.dataset.tslDo = 'remove';
      const actions = dd.make('span', 'tsl-layout-actions');
      actions.append(rename, remove);
      li.append(actions);
      return li;
    };

    d.footer.append(d.button(m.done(), () => d.close(), { primary: true }));
    render();
    // Another tab, or the app, changes the list while it is open.
    stop = v.dock.subscribe((now, before) => {
      if (now.doc.layouts !== before.doc.layouts || now.doc.order !== before.doc.order || now.view.layout !== before.view.layout) {
        if (editing === null) render();
      }
    });
  });
}
