// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Layout button and menu, files, notices and the locked note
 * (`diseno-ajustes.md`, D, E, G, J, O, T, V and Z).
 *
 * - The button says «Layout», and «Layout · Locked» with a lock while the
 *   layout is locked; while loading it is `aria-disabled` and opens nothing.
 * - The menu lists the factory layouts and the user's own as choices, applied
 *   to the current width; the mobile one only at mobile widths. What the lock
 *   refuses is disabled, not removed.
 * - Export writes the active layout as JSON; import reads one and adds it.
 * - A notice at the top of the dock says a saved layout could not be opened
 *   (until closed) or a file could not be imported.
 */
import { COMMANDS, MOBILE_LAYOUT, type Command, type Id } from '@tessellae/core';
import type { LayoutCtx } from '../dialogs/context.ts';
import { myLayoutsDialog } from '../dialogs/my-layouts.ts';
import { preferencesDialog } from '../dialogs/preferences.ts';
import { saveAsDialog } from '../dialogs/save-as.ts';
import { shortcutEditor, shortcutHelp } from '../dialogs/shortcuts.ts';
import { focusEl } from '../focus.ts';
import { Matcher } from '../keys.ts';
import type { MenuItem } from '../menu/menu.ts';

/** How long the locked note stays, unless the user does something first. */
const NOTE_MS = 4000;

export interface LayoutsHost extends LayoutCtx {
  /** The dock's container in the main window: notices go at its top. */
  readonly container: HTMLElement;
  readonly doc: Document;
  /** The window the user is in now, for files and the note. */
  activeWin(): Window & typeof globalThis;
}

export class Layouts {
  private readonly buttons = new Set<HTMLButtonElement>();
  private notice: HTMLElement | null = null;
  private note: { el: HTMLElement; timer: number; off: () => void } | null = null;
  private readonly cleanups: (() => void)[] = [];

  private readonly v: LayoutsHost;

  constructor(v: LayoutsHost) {
    this.v = v;
    const dock = v.dock;
    this.cleanups.push(
      dock.subscribe((now, before) => {
        if (now.doc.layouts !== before.doc.layouts || now.view.layout !== before.view.layout) this.refreshButtons();
      }),
      dock.events.on('loadFailed', () => void this.showLoadNotice()),
      dock.events.on('importFailed', (e) => this.importFailed(e.reason)),
    );
    void dock.ready.then(() => {
      this.refreshButtons();
      return this.showLoadNotice();
    });
  }

  // The button

  /** A new Layout button for the app to place (`diseno-ajustes.md`, D); the dock keeps it up to date. */
  button(): HTMLButtonElement {
    const b = this.v.doc.createElement('button');
    b.type = 'button';
    b.className = 'tsl-layout-button';
    b.dataset.tsl = 'layout-button';
    b.setAttribute('aria-haspopup', 'menu');
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => this.openMenu(b));
    this.buttons.add(b);
    this.paintButton(b);
    return b;
  }

  /** A Layout button on the page, to open the menu by it. */
  shownButton(): HTMLButtonElement | null {
    for (const b of this.buttons) if (b.isConnected && b.offsetParent !== null) return b;
    return null;
  }

  /** Language or texts changed. */
  retext(): void {
    this.refreshButtons();
  }

  private refreshButtons(): void {
    for (const b of this.buttons) {
      if (!b.isConnected && b.dataset.tslSeen) {
        this.buttons.delete(b);
        continue;
      }
      if (b.isConnected) b.dataset.tslSeen = '1';
      this.paintButton(b);
    }
  }

  private paintButton(b: HTMLButtonElement): void {
    const m = this.v.messages.layouts;
    const loading = this.v.dock.status === 'loading';
    const locked = !!this.v.dock.state.doc.layouts[this.v.dock.state.view.layout]?.locked;
    b.lang = this.v.lang;
    b.replaceChildren();
    if (locked) b.append(this.lockIcon());
    const text = this.v.doc.createElement('span');
    text.textContent = locked ? `${m.button()} · ${m.locked()}` : m.button();
    b.append(text);
    b.toggleAttribute('data-tsl-locked', locked);
    if (loading) b.setAttribute('aria-disabled', 'true');
    else b.removeAttribute('aria-disabled');
  }

  /** A padlock in `currentColor`, so it follows the text and forced colours; the app's `lock` icon if it gave one. */
  private lockIcon(): Element {
    const own = this.v.options.dockIcons?.lock;
    if (own) {
      const el = own();
      el.setAttribute('aria-hidden', 'true');
      return el;
    }
    const NS = 'http://www.w3.org/2000/svg';
    const svg = this.v.doc.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'tsl-layout-lock');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const body = this.v.doc.createElementNS(NS, 'rect');
    for (const [k, val] of Object.entries({ x: '3', y: '7', width: '10', height: '7', rx: '1.5', fill: 'currentColor' })) body.setAttribute(k, val);
    const shackle = this.v.doc.createElementNS(NS, 'path');
    for (const [k, val] of Object.entries({ d: 'M5 7V5a3 3 0 0 1 6 0v2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' })) shackle.setAttribute(k, val);
    svg.append(shackle, body);
    return svg;
  }

  // The menu

  /** Open the Layout menu by any element: apps with their own menus call it (`diseno-ajustes.md`, D). */
  openMenu(anchor: HTMLElement): void {
    const v = this.v;
    // Loading: nothing to choose yet (`diseno-ajustes.md`, Z).
    if (v.dock.status === 'loading') return;
    const m = v.messages.layouts;
    const state = v.dock.state;
    const cur = state.doc.layouts[state.view.layout];
    const locked = !!cur?.locked;
    const mobileWidth = v.dock.widths().find((w) => w.id === state.view.widthClass)?.mobile ?? false;
    const refused = (type: Command['type']): boolean => locked && !COMMANDS[type].whenLocked;
    const why = (): void => v.say(v.messages.rejected('locked'));
    const keys = (id: string): { keys: string | null; keysText: string | null } => {
      const map = v.dock.shortcuts();
      return { keys: Matcher.ariaKeys(map, id, v.platform), keysText: Matcher.displayKeys(map, id, v.platform, v.keyLayout, v.messages.keyNames) };
    };
    const choice = (id: Id, group: string): MenuItem => ({
      label: v.layoutLabel(id),
      group,
      checked: id === state.view.layout,
      run: () => {
        if (id !== state.view.layout) v.act({ type: 'layout.switch', layout: id });
      },
    });
    const items: MenuItem[] = [];
    for (const id of state.doc.order) {
      const l = state.doc.layouts[id];
      // The mobile layout only where it applies (`diseno-ajustes.md`, V).
      if (!l?.origin || (id === MOBILE_LAYOUT && !mobileWidth)) continue;
      items.push(choice(id, m.factory()));
    }
    for (const id of state.doc.order) if (state.doc.layouts[id] && !state.doc.layouts[id]?.origin) items.push(choice(id, m.mine()));
    items.push(
      { label: m.saveAs(), separatorBefore: true, ...keys('layout.saveAs'), run: () => saveAsDialog(v, anchor) },
      { label: m.manage(), run: () => myLayoutsDialog(v, anchor) },
      // In the canvas's order (`Fija`): files, then lock and reset.
      { label: m.export(), run: () => void this.exportLayout(anchor) },
      { label: m.import(), run: () => this.importLayout(anchor) },
      { label: m.lock(), checked: locked, toggle: true, ...keys('layout.lock'), run: () => v.act({ type: 'layout.lock', locked: !locked }) },
      {
        label: m.reset(),
        // An own layout has no factory layout to go back to.
        disabled: !cur?.origin || refused('layout.reset'),
        ...(cur?.origin ? { whyDisabled: why } : {}),
        run: () => v.act({ type: 'layout.reset' }),
      },
      { label: m.undo(), separatorBefore: true, disabled: !v.dock.history.canUndo() || refused('history.undo'), ...(locked ? { whyDisabled: why } : {}), ...keys('history.undo'), run: () => v.act({ type: 'history.undo' }) },
      { label: m.redo(), disabled: !v.dock.history.canRedo() || refused('history.redo'), ...(locked ? { whyDisabled: why } : {}), ...keys('history.redo'), run: () => v.act({ type: 'history.redo' }) },
      { label: m.preferences(), separatorBefore: true, ...keys('prefs.open'), run: () => this.preferences(anchor) },
      { label: m.shortcuts(), ...keys('shortcuts.help'), run: () => shortcutHelp(v, anchor) },
    );
    v.menus.open(anchor, items, { label: m.button(), ...(v.dock.widths().length > 1 ? { note: m.widthNote() } : {}) });
  }

  saveAs(opener: HTMLElement | null): void {
    saveAsDialog(this.v, opener);
  }

  preferences(opener: HTMLElement | null): void {
    preferencesDialog(this.v, opener, (o) => shortcutEditor(this.v, o));
  }

  help(opener: HTMLElement | null): void {
    shortcutHelp(this.v, opener);
  }

  // Files

  /** File name: the app's start, then the date, as `layouts-2026-12-17.json` (`diseno-ajustes.md`, J). */
  private fileName(): string {
    const d = new Date();
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${this.v.options.exportName ?? 'layouts'}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  }

  async exportLayout(anchor: HTMLElement): Promise<void> {
    const doc = this.v.dock.exportLayout(this.v.options.exportState);
    await this.saveFile(anchor, JSON.stringify(doc, null, 2));
  }

  /** The original kept apart, exactly as it was read (`diseno-ajustes.md`, G). */
  private async exportBackup(anchor: HTMLElement): Promise<void> {
    const list = await this.v.dock.backups();
    const b = list.find((x) => !x.seen) ?? list[0];
    if (!b) return;
    const raw = typeof b.original === 'string' ? b.original : JSON.stringify(b.original, null, 2);
    await this.saveFile(anchor, raw);
  }

  private async saveFile(anchor: HTMLElement, text: string): Promise<void> {
    const win = (anchor.ownerDocument.defaultView ?? this.v.activeWin()) as Window & {
      showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }>;
    };
    const blob = new Blob([text], { type: 'application/json' });
    if (typeof win.showSaveFilePicker === 'function') {
      try {
        const h = await win.showSaveFilePicker({ suggestedName: this.fileName(), types: [{ accept: { 'application/json': ['.json'] } }] });
        const w = await h.createWritable();
        await w.write(blob);
        await w.close();
      } catch {
        // Cancelled by the user, or refused: nothing to say.
      }
      return;
    }
    const a = anchor.ownerDocument.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = this.fileName();
    a.hidden = true;
    anchor.ownerDocument.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  importLayout(anchor: HTMLElement): void {
    const input = anchor.ownerDocument.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      void file.text().then(
        (text) => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(text);
          } catch {
            this.importFailed('invalid');
            return;
          }
          this.clearNotice('import');
          this.v.act({ type: 'layout.import', document: parsed, name: this.v.messages.layouts.imported() });
        },
        () => this.importFailed('invalid'),
      );
    });
    input.addEventListener('cancel', () => input.remove());
    anchor.ownerDocument.body.append(input);
    input.click();
  }

  // Notices

  private importFailed(reason: string): void {
    const text = this.v.messages.layouts.importFailed(reason);
    this.showNotice('import', [text], []);
    // The core does not say import failures; the notice has no live region of its own.
    this.v.say(text);
  }

  /** A saved layout could not be opened: a notice while an original kept apart is unseen (`diseno-ajustes.md`, G). */
  private async showLoadNotice(): Promise<void> {
    const v = this.v;
    const list = await v.dock.backups();
    const unseen = list.filter((b) => !b.seen);
    const failed = v.dock.status === 'failed';
    if (!unseen.length && !failed) return;
    const m = v.messages.layouts;
    const lines = unseen.length ? [m.loadFailed()] : [];
    if (failed) lines.push(m.notSaving());
    const actions: [string, (b: HTMLElement) => void][] = unseen.length ? [[m.exportBackup(), (b) => void this.exportBackup(b)]] : [];
    this.showNotice('load', lines, actions, async () => {
      for (const b of unseen) await v.dock.markBackupSeen(b.id);
    });
  }

  private showNotice(kind: 'load' | 'import', lines: string[], actions: [string, (b: HTMLElement) => void][], onDismiss?: () => void | Promise<void>): void {
    const v = this.v;
    const doc = v.doc;
    this.notice?.remove();
    const el = doc.createElement('div');
    el.className = 'tsl-notice';
    el.dataset.tsl = 'notice';
    el.dataset.tslNotice = kind;
    el.lang = v.lang;
    const text = doc.createElement('div');
    text.className = 'tsl-notice-text';
    for (const line of lines) {
      const p = doc.createElement('p');
      p.textContent = line;
      text.append(p);
    }
    el.append(text);
    for (const [label, run] of actions) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'tsl-button';
      b.textContent = label;
      b.addEventListener('click', () => run(b));
      el.append(b);
    }
    const x = doc.createElement('button');
    x.type = 'button';
    x.className = 'tsl-notice-close';
    x.setAttribute('aria-label', v.messages.layouts.dismiss());
    x.dataset.tslTip = v.messages.layouts.dismiss();
    v.closeIcon(x);
    x.addEventListener('click', () => {
      const back = el.contains(doc.activeElement);
      el.remove();
      if (this.notice === el) this.notice = null;
      void onDismiss?.();
      if (back) focusEl(this.v.container.querySelector<HTMLElement>('[role="tab"][tabindex="0"]'));
    });
    el.append(x);
    v.container.prepend(el);
    this.notice = el;
  }

  private clearNotice(kind: 'load' | 'import'): void {
    if (this.notice?.dataset.tslNotice === kind) {
      this.notice.remove();
      this.notice = null;
    }
  }

  // The locked note

  /**
   * Something was tried with the layout locked: a short note near the pointer
   * says why and how to unlock (`diseno-ajustes.md`, O). It goes after
   * `NOTE_MS` or at the next action; the refusal is announced apart.
   */
  lockedNote(at: { x: number; y: number }, doc: Document): void {
    this.hideNote();
    const win = doc.defaultView;
    if (!win) return;
    const el = doc.createElement('div');
    el.className = 'tsl-locked-note';
    el.dataset.tsl = 'locked-note';
    el.lang = this.v.lang;
    // Said by the announcement already: seen, not read twice.
    el.setAttribute('aria-hidden', 'true');
    el.textContent = this.v.messages.layouts.lockedNote();
    const host = doc === this.v.doc ? this.v.container : this.v.containerOf(doc);
    host.append(el);
    const r = el.getBoundingClientRect();
    const x = Math.max(4, Math.min(at.x + 12, win.innerWidth - r.width - 4));
    const y = at.y + 16 + r.height > win.innerHeight ? at.y - r.height - 8 : at.y + 16;
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(Math.max(4, y))}px`;
    const next = (): void => this.hideNote();
    // The next action, after this one has ended.
    const arm = win.setTimeout(() => {
      doc.addEventListener('pointerdown', next, true);
      doc.addEventListener('keydown', next, true);
    }, 0);
    const timer = win.setTimeout(next, NOTE_MS);
    this.note = {
      el,
      timer,
      off: () => {
        win.clearTimeout(arm);
        win.clearTimeout(timer);
        doc.removeEventListener('pointerdown', next, true);
        doc.removeEventListener('keydown', next, true);
      },
    };
  }

  private hideNote(): void {
    if (!this.note) return;
    this.note.off();
    this.note.el.remove();
    this.note = null;
  }

  dispose(): void {
    this.hideNote();
    this.notice?.remove();
    for (const c of this.cleanups) c();
    for (const b of this.buttons) b.remove();
    this.buttons.clear();
  }
}
