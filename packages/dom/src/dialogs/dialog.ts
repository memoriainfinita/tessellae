// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The dock's own windows (`diseno-ajustes.md`, D, Q, X and Y): a modal
 * `<dialog>` in the dock's container of the window it was asked from, so it
 * opens there and takes the dock's styles. `showModal()` keeps focus inside;
 * Escape closes it (the browser's `cancel`, also the Android back button where
 * the browser sends it), and focus goes back to what opened it. While one is
 * open the dock's shortcuts, F6 too, do nothing.
 */
import { afterPaint, focusEl, focusables } from '../focus.ts';

export interface DialogHost {
  /** The dock's container in a document: dialogs go there. */
  containerOf(doc: Document): HTMLElement;
  readonly lang: string;
  rtl(): boolean;
  /** One more or one fewer dialog open. */
  dialogOpened(on: boolean): void;
  /** The close button's icon, the dock's or the app's. */
  closeIcon(el: HTMLElement): void;
}

export interface DialogOptions {
  readonly title: string;
  /** Close button's name: «Close Keyboard shortcuts». */
  readonly closeLabel: string;
  /** `alertdialog` for a question that cannot be undone. */
  readonly role?: 'dialog' | 'alertdialog';
  /** Stable `data-tsl` name. */
  readonly name: string;
  /** Element to focus first; the first focusable one otherwise. */
  readonly initial?: () => HTMLElement | null | undefined;
  /** Without the close button in the header (a question with its own Cancel). */
  readonly noClose?: boolean;
  readonly onClose?: () => void;
}

export interface Dialog {
  readonly el: HTMLDialogElement;
  readonly body: HTMLElement;
  readonly footer: HTMLElement;
  readonly doc: Document;
  /** Make an element of this dialog's document. */
  make<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K];
  /** A button for the footer or the body. */
  button(text: string, run: () => void, opts?: { primary?: boolean; label?: string }): HTMLButtonElement;
  close(): void;
  readonly closed: boolean;
}

let counter = 0;

export function openDialog(host: DialogHost, opener: HTMLElement | null, opts: DialogOptions, build: (d: Dialog) => void): Dialog {
  // Where it was asked: a separate window's own document (`diseno-ajustes.md`, Y).
  const doc = opener?.ownerDocument ?? host.containerOf(document).ownerDocument;
  const container = host.containerOf(doc);
  const win = doc.defaultView;
  const id = `tsl-dialog-${++counter}`;
  const el = doc.createElement('dialog');
  el.className = 'tsl-dialog';
  el.dataset.tsl = opts.name;
  el.lang = host.lang;
  el.dir = host.rtl() ? 'rtl' : 'ltr';
  if (opts.role === 'alertdialog') el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-labelledby', `${id}-title`);
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const head = make('div', 'tsl-dialog-head');
  const h = make('h2', 'tsl-dialog-title', opts.title);
  h.id = `${id}-title`;
  head.append(h);
  const body = make('div', 'tsl-dialog-body');
  const footer = make('div', 'tsl-dialog-foot');
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    el.close();
    el.remove();
    host.dialogOpened(false);
    opts.onClose?.();
    // Back to what opened it, once the dialog is gone.
    if (opener?.isConnected) {
      if (win) afterPaint(win, () => focusEl(opener));
      else focusEl(opener);
    }
  };
  if (!opts.noClose) {
    const x = make('button', 'tsl-dialog-close');
    x.type = 'button';
    x.setAttribute('aria-label', opts.closeLabel);
    x.dataset.tslTip = opts.closeLabel;
    host.closeIcon(x);
    x.addEventListener('click', close);
    head.append(x);
  }
  el.append(head, body, footer);
  // Escape, and the system's back where the browser maps it to the dialog's cancel.
  el.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  const button = (text: string, run: () => void, o: { primary?: boolean; label?: string } = {}): HTMLButtonElement => {
    const b = make('button', o.primary ? 'tsl-button tsl-button-primary' : 'tsl-button', text);
    b.type = 'button';
    if (o.label) b.setAttribute('aria-label', o.label);
    b.addEventListener('click', run);
    return b;
  };
  const dialog: Dialog = {
    el,
    body,
    footer,
    doc,
    make,
    button,
    close,
    get closed() {
      return closed;
    },
  };
  build(dialog);
  if (!footer.childElementCount) footer.remove();
  if (!body.childElementCount) body.remove();
  container.append(el);
  host.dialogOpened(true);
  el.showModal();
  const first = opts.initial?.() ?? focusables(body)[0] ?? focusables(el)[0];
  focusEl(first);
  return dialog;
}
