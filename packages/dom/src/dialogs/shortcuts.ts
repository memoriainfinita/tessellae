// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The shortcut editor and the help list (`diseno-ajustes.md`, M, N, W and X).
 * The editor lists every id of the map, by group, with search by name and by
 * chord. «Change» records keys in place: the dock's shortcuts do nothing
 * meanwhile, Escape cancels, and a second chord is added only on request
 * («Add second key»), never by waiting. A chord another command uses, or one
 * that starts with another's, is asked about. Each change is one
 * `prefs.set`. The help list is the same, read only, with the fixed keys.
 */
import { ALWAYS_ACTIVE, chordProblems, conflicts, resolveSequence, type ShortcutDefault } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import { eventChord, sequenceText } from '../keys.ts';
import type { MenuItem } from '../menu/menu.ts';
import { confirmDialog } from './confirm.ts';
import type { LayoutCtx } from './context.ts';
import { openDialog, type Dialog } from './dialog.ts';

/** Group of a shortcut id, in the order the lists show them. */
const GROUP_ORDER = ['groups', 'tabs', 'windows', 'layout', 'app'] as const;
function groupOf(id: string): (typeof GROUP_ORDER)[number] {
  if (/^group\.tab\.\d$/.test(id) || id.startsWith('panel.') || id === 'group.nextTab' || id === 'group.prevTab') return 'tabs';
  if (id.startsWith('focus.') || id === 'group.maximize' || id === 'panels.all') return 'groups';
  if (id.startsWith('window.') || id.startsWith('edge.') || id.startsWith('sheet.') || id.startsWith('mosaic.')) return 'windows';
  if (id.startsWith('history.') || id.startsWith('layout.') || id === 'prefs.open' || id === 'shortcuts.help') return 'layout';
  return 'app';
}

/** Keys that do not change, for the help list: id of the text, and the keys as shown. */
const FIXED: readonly { readonly id: string; readonly group: (typeof GROUP_ORDER)[number]; readonly keys: readonly string[] | 'arrows' }[] = [
  { id: 'menu', group: 'groups', keys: ['Shift+F10', 'ContextMenu'] },
  { id: 'tabs', group: 'tabs', keys: 'arrows' },
  { id: 'resize', group: 'tabs', keys: 'arrows' },
  { id: 'collapse', group: 'tabs', keys: ['Enter'] },
  { id: 'extremes', group: 'tabs', keys: ['Home', 'End'] },
  { id: 'close', group: 'groups', keys: ['Escape'] },
];

const role = <E extends HTMLElement>(el: E, r: string): E => {
  el.setAttribute('role', r);
  return el;
};
const naming = (v: LayoutCtx) => (id: string): string => v.messages.shortcuts.name(id) || id;
const show = (v: LayoutCtx, seq: string): string => sequenceText(seq, v.platform, v.keyLayout, v.messages.keyNames) ?? seq;

/** Ids in list order: by group, then as the map has them. */
function ordered(map: Readonly<Record<string, ShortcutDefault>>): string[] {
  const ids = Object.keys(map);
  return GROUP_ORDER.flatMap((g) => ids.filter((id) => groupOf(id) === g));
}

let counter = 0;

export function shortcutHelp(v: LayoutCtx, opener: HTMLElement | null): void {
  const s = v.messages.shortcuts;
  const l = v.messages.layouts;
  openDialog(v, opener, { title: s.helpTitle(), closeLabel: l.close(s.helpTitle()), name: 'shortcut-help' }, (d) => {
    const map = v.dock.shortcuts();
    const name = naming(v);
    for (const g of GROUP_ORDER) {
      const rows: [string, string][] = [];
      for (const id of ordered(map)) if (groupOf(id) === g && map[id]?.keys.length) rows.push([name(id), (map[id] as ShortcutDefault).keys.map((k) => show(v, k)).join(', ')]);
      for (const f of FIXED) if (f.group === g) rows.push([s.fixed(f.id), f.keys === 'arrows' ? s.arrows() : f.keys.map((k) => show(v, k)).join(', ')]);
      if (!rows.length) continue;
      const h = d.make('h3', 'tsl-dialog-section', s.group(g));
      const dl = d.make('dl', 'tsl-keys-list');
      for (const [n, k] of rows) {
        const dt = d.make('dt', '', n);
        const dd = d.make('dd', '', k);
        dd.dir = 'ltr';
        dl.append(dt, dd);
      }
      d.body.append(h, dl);
    }
    // Only text inside: the list takes focus itself, so the keyboard can scroll it.
    d.body.tabIndex = 0;
    d.body.setAttribute('role', 'region');
    d.body.setAttribute('aria-labelledby', d.el.getAttribute('aria-labelledby') ?? '');
    const edit = d.button(s.edit(), () => {
      d.close();
      shortcutEditor(v, opener);
    });
    d.footer.append(edit, d.make('span', 'tsl-dialog-gap'), d.button(l.done(), () => d.close(), { primary: true }));
  });
}

export function shortcutEditor(v: LayoutCtx, opener: HTMLElement | null): void {
  const s = v.messages.shortcuts;
  const l = v.messages.layouts;
  const uid = `tsl-keys-${++counter}`;
  let stop: (() => void) | undefined;
  openDialog(v, opener, { title: s.title(), closeLabel: l.close(s.title()), name: 'shortcut-editor', onClose: () => stop?.() }, (d) => {
    const name = naming(v);
    const searchLabel = d.make('label', 'tsl-field-label', s.find());
    const search = d.make('input', 'tsl-input');
    search.type = 'search';
    search.id = `${uid}-find`;
    searchLabel.htmlFor = search.id;
    const count = d.make('p', 'tsl-field-msg');
    count.setAttribute('role', 'status');
    // Explicit table roles: at phone widths the rows stack with CSS display, and WebKit drops a
    // table's semantics when its display changes (styles.css, «Three columns do not fit»).
    const table = role(d.make('table', 'tsl-keys-table'), 'table');
    const head = role(d.make('thead'), 'rowgroup');
    const hr = role(d.make('tr'), 'row');
    const thName = role(d.make('th', '', s.command()), 'columnheader');
    thName.scope = 'col';
    const thKeys = role(d.make('th', '', s.shortcut()), 'columnheader');
    thKeys.scope = 'col';
    const thDo = role(d.make('th'), 'columnheader');
    thDo.scope = 'col';
    // Named for screen readers; the buttons say it to the eye.
    thDo.append(d.make('span', 'tsl-visually-hidden', s.actions()));
    hr.append(thName, thKeys, thDo);
    head.append(hr);
    table.append(head);
    const field = d.make('div', 'tsl-field');
    field.append(searchLabel, search, count);
    d.body.append(field, table);

    /** Id being recorded, the chords so far, and what the row says. */
    let capture: { id: string; chords: string[]; msg: string } | null = null;

    const userMap = (): Record<string, readonly string[] | null> => ({ ...(v.dock.state.doc.prefs.shortcuts ?? {}) });
    const setKeys = (changes: Record<string, readonly string[] | null>): void => {
      v.act({ type: 'prefs.set', prefs: { shortcuts: changes } });
    };

    const render = (focus?: { id: string; what: string }): void => {
      const map = v.dock.shortcuts();
      const base = v.dock.defaultShortcuts();
      const all = { ...base, ...map };
      const q = search.value.trim().toLowerCase();
      for (const b of table.querySelectorAll('tbody')) b.remove();
      let shown = 0;
      for (const g of GROUP_ORDER) {
        const ids = ordered(all).filter((id) => groupOf(id) === g);
        const rows: HTMLTableRowElement[] = [];
        for (const id of ids) {
          const keys = map[id]?.keys ?? [];
          const texts = keys.map((k) => show(v, k));
          if (q && !name(id).toLowerCase().includes(q) && !texts.some((t) => t.toLowerCase().includes(q))) continue;
          rows.push(row(d, id, texts));
        }
        if (!rows.length) continue;
        shown += rows.length;
        const body = role(d.make('tbody'), 'rowgroup');
        const gr = role(d.make('tr', 'tsl-keys-group'), 'row');
        const gh = role(d.make('th', '', s.group(g)), 'rowheader');
        gh.scope = 'rowgroup';
        gh.colSpan = 3;
        gr.append(gh);
        body.append(gr, ...rows);
        table.append(body);
      }
      count.textContent = s.count(shown);
      if (focus) focusEl(table.querySelector<HTMLElement>(`[data-tsl-shortcut="${CSS.escape(focus.id)}"] [data-tsl-do="${focus.what}"]`));
    };

    const row = (dd: Dialog, id: string, texts: string[]): HTMLTableRowElement => {
      const tr = role(dd.make('tr'), 'row');
      tr.dataset.tslShortcut = id;
      const n = name(id);
      const th = role(dd.make('th', '', n), 'rowheader');
      th.scope = 'row';
      const keysCell = role(dd.make('td', 'tsl-keys-cell'), 'cell');
      const doCell = role(dd.make('td', 'tsl-keys-do'), 'cell');
      const always = ALWAYS_ACTIVE.has(id);
      if (capture?.id === id) {
        // Recording: text and a frame say it, not colour alone (`diseno-ajustes.md`, X).
        const rec = dd.make('div', 'tsl-capture');
        rec.tabIndex = 0;
        rec.dataset.tslDo = 'capture';
        rec.setAttribute('role', 'textbox');
        rec.setAttribute('aria-label', s.changeLabel(n));
        rec.setAttribute('aria-describedby', `${uid}-${id}-cap`);
        const chordsText = capture.chords.map((c) => show(v, c)).join(' ');
        rec.textContent = capture.chords.length === 0 ? s.press() : capture.chords.length === 1 && capture.msg === 'second' ? s.pressSecond(chordsText) : chordsText;
        const msg = dd.make('p', 'tsl-field-msg');
        msg.id = `${uid}-${id}-cap`;
        msg.setAttribute('aria-live', 'polite');
        msg.textContent = capture.msg === 'second' ? '' : capture.msg;
        rec.addEventListener('keydown', (e) => onCaptureKey(e, id));
        keysCell.append(rec, msg);
        const cancel = dd.button(l.cancel(), () => endCapture(id));
        if (capture.chords.length > 0 && capture.msg !== 'second') {
          const save = dd.button(l.save(), () => commit(id), { primary: true });
          save.dataset.tslDo = 'save';
          doCell.append(save);
          if (capture.chords.length === 1) {
            const second = dd.button(s.secondKey(), () => {
              if (!capture) return;
              capture = { ...capture, msg: 'second' };
              render({ id, what: 'capture' });
            });
            doCell.append(second);
          }
        }
        doCell.append(cancel);
      } else {
        keysCell.textContent = texts.length ? texts.join(', ') : s.notSet();
        keysCell.dir = texts.length ? 'ltr' : '';
        if (always) keysCell.append(dd.make('span', 'tsl-badge', s.alwaysOn()));
        const change = dd.button(s.change(), () => startCapture(id), { label: s.changeLabel(n) });
        change.dataset.tslDo = 'change';
        const more = dd.button('⋯', () => openRowMenu(more, id), { label: s.moreLabel(n) });
        more.dataset.tslDo = 'more';
        more.dataset.tslTip = s.moreLabel(n);
        more.setAttribute('aria-haspopup', 'menu');
        more.setAttribute('aria-expanded', 'false');
        more.classList.add('tsl-icon-button');
        doCell.append(change, more);
      }
      tr.append(th, keysCell, doCell);
      return tr;
    };

    const openRowMenu = (anchor: HTMLElement, id: string): void => {
      const base = v.dock.defaultShortcuts()[id]?.keys ?? [];
      const cur = v.dock.shortcuts()[id]?.keys ?? [];
      const same = base.length === cur.length && base.every((k, i) => k === cur[i]);
      const items: MenuItem[] = [];
      if (!ALWAYS_ACTIVE.has(id)) items.push({ label: s.remove(), disabled: cur.length === 0, run: () => (setKeys({ [id]: null }), render({ id, what: 'more' })) });
      items.push({ label: s.resetOne(), disabled: same, run: () => (setKeys({ [id]: base }), render({ id, what: 'more' })) });
      v.menus.open(anchor, items, { label: s.moreLabel(name(id)) });
    };

    const startCapture = (id: string): void => {
      capture = { id, chords: [], msg: '' };
      render({ id, what: 'capture' });
    };
    const endCapture = (id: string): void => {
      capture = null;
      render({ id, what: 'change' });
    };

    const onCaptureKey = (e: KeyboardEvent, id: string): void => {
      if (!capture) return;
      if (e.key === 'Tab') return;
      // Every key is the dock's to record, none goes on to the page.
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return endCapture(id);
      const chord = eventChord(e);
      if (!chord) return;
      const waitingSecond = capture.msg === 'second';
      const chords = waitingSecond ? [...capture.chords, chord] : [chord];
      const problems = chordProblems(chords.join(' '), v.platform);
      // A plain key is fine as the second step of a sequence.
      const relevant = waitingSecond ? problems.filter((p) => p !== 'single-character') : problems;
      if (relevant.length) {
        capture = { id, chords: waitingSecond ? capture.chords : [], msg: s.problem(relevant[0] as 'invalid') };
        render({ id, what: 'capture' });
        return;
      }
      capture = { id, chords, msg: '' };
      render({ id, what: 'capture' });
    };

    const commit = (id: string): void => {
      if (!capture || capture.chords.length === 0) return;
      const seq = capture.chords.join(' ');
      const map = v.dock.shortcuts();
      const next = { ...map, [id]: { keys: [seq], scope: map[id]?.scope ?? v.dock.defaultShortcuts()[id]?.scope ?? 'controls' } };
      const mine = conflicts(next, v.platform).filter((c) => c.ids.includes(id));
      const exact = mine.find((c) => !c.prefix);
      const prefix = mine.find((c) => c.prefix);
      const apply = (also: Record<string, readonly string[] | null> = {}): void => {
        capture = null;
        setKeys({ ...also, [id]: [seq] });
        render({ id, what: 'change' });
      };
      const opener = table.querySelector<HTMLElement>(`[data-tsl-shortcut="${CSS.escape(id)}"] [data-tsl-do="save"]`);
      if (exact) {
        const other = exact.ids.find((x) => x !== id) as string;
        confirmDialog(v, opener, {
          title: s.usedBy(name(other)),
          ok: s.useFor(name(id)),
          cancel: l.cancel(),
          name: 'confirm-shortcut',
          // The other command keeps its other keys, if it has any.
          onOk: () => {
            const taken = resolveSequence(seq, v.platform);
            apply({ [other]: (map[other]?.keys ?? []).filter((k) => resolveSequence(k, v.platform) !== taken) });
          },
        });
        return;
      }
      if (prefix) {
        const other = prefix.ids.find((x) => x !== id) as string;
        // The other loses the key that would cut this one short, or that this one cuts short (`diseno-ajustes.md`, W).
        const mine = resolveSequence(seq, v.platform);
        const clash = (k: string): boolean => {
          const theirs = resolveSequence(k, v.platform);
          return mine !== null && theirs !== null && (mine.startsWith(`${theirs} `) || theirs.startsWith(`${mine} `));
        };
        confirmDialog(v, opener, {
          title: s.startsWith(name(other)),
          ok: s.useAnyway(),
          cancel: l.cancel(),
          name: 'confirm-shortcut',
          onOk: () => apply({ [other]: (map[other]?.keys ?? []).filter((k) => !clash(k)) }),
        });
        return;
      }
      apply();
    };

    search.addEventListener('input', () => render());
    const resetAll = d.button(s.resetAll(), () => {
      const changes: Record<string, readonly string[] | null> = {};
      const base = v.dock.defaultShortcuts();
      for (const id of Object.keys(userMap())) changes[id] = base[id]?.keys ?? null;
      capture = null;
      if (Object.keys(changes).length) setKeys(changes);
      render();
    });
    d.footer.append(resetAll, d.make('span', 'tsl-dialog-gap'), d.button(l.done(), () => d.close(), { primary: true }));
    render();
    stop = v.dock.subscribe((now, before) => {
      if (now.doc.prefs !== before.doc.prefs && !capture) render();
    });
  });
}
