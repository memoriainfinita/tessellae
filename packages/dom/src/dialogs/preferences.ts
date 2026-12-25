// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * «Layout preferences» (`diseno-ajustes.md`, L and AA): the user's six
 * preferences, each applied when changed, as differences from the app's.
 * The delay is in seconds here and in ms in the document; it is disabled with
 * hover off. «Reset preferences» puts the six back; neither enters the
 * history. The app may hide some with `hiddenPrefs`; a group left empty does
 * not show.
 */
import type { Prefs } from '@tessellae/core';
import type { LayoutCtx } from './context.ts';
import { openDialog } from './dialog.ts';

/** The preferences this window shows, by key. */
export type ShownPref = 'peekOnHover' | 'dimUnfocused' | 'tabOverflow' | 'pinnedTabs' | 'resize' | 'closedWindow';

const MAX_DELAY_S = 5;
let counter = 0;

export function preferencesDialog(v: LayoutCtx, opener: HTMLElement | null, openShortcuts: (opener: HTMLElement) => void): void {
  const m = v.messages.prefs;
  const l = v.messages.layouts;
  const hidden = new Set<string>(v.options.hiddenPrefs ?? []);
  const uid = `tsl-prefs-${++counter}`;
  let stop: (() => void) | undefined;
  openDialog(v, opener, { title: m.title(), closeLabel: l.close(m.title()), name: 'preferences', onClose: () => stop?.() }, (d) => {
    const set = (prefs: Partial<Omit<Prefs, 'shortcuts'>>): void => {
      v.act({ type: 'prefs.set', prefs });
    };
    const refresh: (() => void)[] = [];

    const fieldset = (legend: string): HTMLFieldSetElement => {
      const f = d.make('fieldset', 'tsl-fieldset');
      f.append(d.make('legend', '', legend));
      return f;
    };
    const checkbox = (key: 'peekOnHover' | 'dimUnfocused', text: string): HTMLLabelElement => {
      const label = d.make('label', 'tsl-check');
      const input = d.make('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => set({ [key]: input.checked }));
      refresh.push(() => {
        input.checked = v.dock.prefs()[key];
      });
      label.append(input, d.doc.createTextNode(text));
      return label;
    };
    const radios = <K extends 'tabOverflow' | 'pinnedTabs' | 'resize' | 'closedWindow'>(f: HTMLFieldSetElement, key: K, options: readonly [Prefs[K], string][]): void => {
      for (const [value, text] of options) {
        const label = d.make('label', 'tsl-check');
        const input = d.make('input');
        input.type = 'radio';
        input.name = `${uid}-${key}`;
        input.value = String(value);
        input.addEventListener('change', () => input.checked && set({ [key]: value } as Partial<Prefs>));
        refresh.push(() => {
          input.checked = v.dock.prefs()[key] === value;
        });
        label.append(input, d.doc.createTextNode(text));
        f.append(label);
      }
    };

    // Panels: hover with its delay, and dimming.
    const panels = fieldset(m.panels());
    if (!hidden.has('peekOnHover')) {
      panels.append(checkbox('peekOnHover', m.peek()));
      const delay = d.make('div', 'tsl-check tsl-indent');
      const label = d.make('label', '', m.delay());
      const input = d.make('input', 'tsl-input tsl-number');
      input.type = 'number';
      input.min = '0';
      input.max = String(MAX_DELAY_S);
      input.step = '0.1';
      // Decimals as the dock's language writes them, where the browser follows `lang` (`diseno-ajustes.md`, AA).
      input.lang = v.lang;
      input.id = `${uid}-delay`;
      label.htmlFor = input.id;
      // The unit is part of the name; shown short beside the field.
      input.setAttribute('aria-label', m.delayLabel());
      const unit = d.make('span', '', m.seconds());
      unit.setAttribute('aria-hidden', 'true');
      input.addEventListener('change', () => {
        // What the browser could not read comes empty: Firefox with a decimal comma where `lang` writes a point.
        // Nothing changes, and the field shows the delay again.
        const s = Number(input.value);
        if (input.validity.badInput || input.value.trim() === '' || !Number.isFinite(s)) {
          input.value = String(v.dock.prefs().peekDelay / 1000);
          return;
        }
        const ms = Math.round(Math.min(MAX_DELAY_S, Math.max(0, s)) * 10) * 100;
        set({ peekDelay: ms });
      });
      refresh.push(() => {
        const p = v.dock.prefs();
        input.value = String(p.peekDelay / 1000);
        input.disabled = !p.peekOnHover;
      });
      delay.append(label, input, unit);
      panels.append(delay);
    }
    if (!hidden.has('dimUnfocused')) panels.append(checkbox('dimUnfocused', m.dim()));

    const overflow = fieldset(m.overflow());
    if (!hidden.has('tabOverflow'))
      radios(overflow, 'tabOverflow', [
        ['menu', m.overflowMenu()],
        ['wrap', m.overflowWrap()],
        ['scroll', m.overflowScroll()],
      ]);
    const pinned = fieldset(m.pinned());
    if (!hidden.has('pinnedTabs'))
      radios(pinned, 'pinnedTabs', [
        ['row', m.pinnedRow()],
        ['inline', m.pinnedInline()],
      ]);
    const resizing = fieldset(m.resizing());
    if (!hidden.has('resize'))
      radios(resizing, 'resize', [
        ['live', m.resizeLive()],
        ['release', m.resizeRelease()],
      ]);
    const closing = fieldset(m.closedWindow());
    // Only where the dock opens separate windows (reported from titulus, 2026-12-25).
    if (!hidden.has('closedWindow') && v.places.has('window'))
      radios(closing, 'closedWindow', [
        ['float', m.closedFloat()],
        ['place', m.closedPlace()],
      ]);
    // A group with nothing left is not shown.
    for (const f of [panels, overflow, pinned, resizing, closing]) if (f.querySelector('input')) d.body.append(f);

    const shortcuts = d.button(l.shortcuts(), () => openShortcuts(shortcuts));
    const reset = d.button(m.reset(), () => resetAll(v, hidden));
    const gap = d.make('span', 'tsl-dialog-gap');
    d.footer.append(shortcuts, gap, reset, d.button(l.done(), () => d.close(), { primary: true }));
    const sync = (): void => refresh.forEach((f) => f());
    sync();
    stop = v.dock.subscribe((now, before) => {
      if (now.doc.prefs !== before.doc.prefs) sync();
    });
  });
}

/** The shown preferences back to the app's values; the hidden ones and the shortcuts stay. */
function resetAll(v: LayoutCtx, hidden: ReadonlySet<string>): void {
  const def = v.dock.defaultPrefs();
  const prefs: Record<string, unknown> = {};
  for (const k of ['peekOnHover', 'peekDelay', 'dimUnfocused', 'tabOverflow', 'pinnedTabs', 'resize', 'closedWindow'] as const) {
    const shownAs = k === 'peekDelay' ? 'peekOnHover' : k;
    if (!hidden.has(shownAs)) prefs[k] = def[k];
  }
  v.act({ type: 'prefs.set', prefs: prefs as Partial<Prefs> });
}
