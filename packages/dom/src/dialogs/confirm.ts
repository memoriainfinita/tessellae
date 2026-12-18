// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A question with Cancel and one action (`diseno-ajustes.md`, F, M and W):
 * an `alertdialog`, focus on Cancel, so a stray Enter does nothing it cannot
 * take back.
 */
import { openDialog, type DialogHost } from './dialog.ts';

export interface ConfirmOptions {
  readonly title: string;
  readonly text?: string;
  readonly ok: string;
  readonly cancel: string;
  readonly name: string;
  readonly onOk: () => void;
  readonly onCancel?: () => void;
}

export function confirmDialog(host: DialogHost, opener: HTMLElement | null, o: ConfirmOptions): void {
  let cancelButton: HTMLButtonElement | null = null;
  let chosen = false;
  openDialog(
    host,
    opener,
    {
      title: o.title,
      closeLabel: o.cancel,
      role: 'alertdialog',
      name: o.name,
      noClose: true,
      initial: () => cancelButton,
      onClose: () => {
        if (!chosen) o.onCancel?.();
      },
    },
    (d) => {
      if (o.text) {
        const p = d.make('p', 'tsl-dialog-text', o.text);
        p.id = `${d.el.getAttribute('aria-labelledby')}-text`;
        d.el.setAttribute('aria-describedby', p.id);
        d.body.append(p);
      }
      cancelButton = d.button(o.cancel, () => d.close());
      const ok = d.button(
        o.ok,
        () => {
          chosen = true;
          d.close();
          o.onOk();
        },
        { primary: true },
      );
      d.footer.append(cancelButton, ok);
    },
  );
}
