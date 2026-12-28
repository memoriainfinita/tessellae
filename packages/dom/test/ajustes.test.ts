// SPDX-License-Identifier: GPL-3.0-or-later
// Saving, files, the Layout button and the settings windows (`docs/diseno-ajustes.md`).
import axe from 'axe-core';
import { build, cmd, createDock, type StorageAdapter, type StoredBackup } from '@tessellae/core';
import { describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { indexedDbStorage, mountDock } from '../src/index.ts';
import { es } from '../src/messages-es.ts';
import type { Step } from './commands.ts';
import { frames, q, setup, tab, TYPES, until, WIDE_SIDE } from './helpers.ts';

type DockDocument = ReturnType<typeof createDock>['state']['doc'];
const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);
const focused = (): Element | null => document.activeElement;
const violations = async (el: Element): Promise<string[]> => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};
const menuItem = (label: string): HTMLElement => {
  const el = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.firstElementChild?.textContent === label);
  if (!el) throw new Error(`no menu item ${label}`);
  return el;
};
const button = (text: string, root: ParentNode = document): HTMLButtonElement => {
  const b = [...root.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === text || x.getAttribute('aria-label') === text);
  if (!b) throw new Error(`no button ${text}`);
  return b;
};
const live = (root: ParentNode): string => [...root.querySelectorAll('[aria-live]')].map((e) => e.textContent).join(' ');

/** The dock with a Layout button placed before it. */
function withButton(...args: Parameters<typeof setup>) {
  const s = setup(...args);
  const b = s.view.layoutButton();
  document.body.prepend(b);
  return { ...s, button: b };
}

async function openMenu(b: HTMLElement): Promise<void> {
  b.click();
  await until(() => document.querySelector('[role="menu"]') !== null);
}

describe('the Layout button and menu', () => {
  it('lists factory and own layouts in named groups, with the width note; no axe violations', async () => {
    const { dock, button: b } = withButton({ layouts: [{ ...desktopLike(), name: 'Desktop' }, { id: 'focus', name: 'Focus', main: build.tabs(['explorer'], { id: 'g' }) }] });
    await dock.ready;
    dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' }));
    await frames(2);
    expect(b.textContent).toBe('Layout');
    expect(b.getAttribute('aria-haspopup')).toBe('menu');
    await openMenu(b);
    const groups = [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="group"]')];
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Factory', 'My layouts']);
    expect([...groups[0]!.querySelectorAll('[role="menuitemradio"]')].map((x) => x.firstElementChild?.textContent)).toEqual(['Desktop', 'Focus']);
    expect(menuItem('Podcast').getAttribute('aria-checked')).toBe('true');
    // An own layout has no factory layout to go back to.
    expect(menuItem('Reset layout').getAttribute('aria-disabled')).toBe('true');
    expect(menuItem('Lock layout').getAttribute('role')).toBe('menuitemcheckbox');
    const menu = q('[role="menu"]');
    expect(menu.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.getElementById(menu.getAttribute('aria-describedby') as string)?.textContent).toBe('Applies at this window width');
    expect(await violations(menu)).toEqual([]);
    menuItem('Focus').click();
    await frames(2);
    expect(dock.state.view.layout).toBe('focus');
  });

  it('says when the layout is locked, with a lock and the word', async () => {
    const { dock, button: b } = withButton();
    await dock.ready;
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames(2);
    expect(b.textContent).toBe('Layout · Locked');
    expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    await openMenu(b);
    expect(menuItem('Lock layout').getAttribute('aria-checked')).toBe('true');
    expect(menuItem('Undo layout change').getAttribute('aria-disabled')).toBe('true');
  });

  it('opens nothing while loading', async () => {
    let release: (d: null) => void = () => {};
    const storage: StorageAdapter = { load: () => new Promise((r) => (release = r)), save: async () => {}, backup: async () => {} };
    const { dock, button: b } = withButton({ storage });
    expect(b.getAttribute('aria-disabled')).toBe('true');
    b.click();
    await frames(2);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    release(null);
    await dock.ready;
    await frames(2);
    expect(b.hasAttribute('aria-disabled')).toBe(false);
  });

  it('a shortcut opens the menu by the button; shortcuts wait while a window is open', async () => {
    const { dock, button: b } = withButton({ shortcuts: { 'layout.menu': ['Alt+Shift+KeyL'] } });
    await dock.ready;
    await frames(2);
    tab('explorer').focus();
    await userEvent.keyboard('{Alt>}{Shift>}L{/Shift}{/Alt}');
    await until(() => document.querySelector('[role="menu"]') !== null);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    menuItem('Save as…').click();
    await until(() => document.querySelector('dialog[data-tsl="save-as"][open]') !== null);
    const input = q<HTMLInputElement>('dialog[data-tsl="save-as"] input');
    await until(() => focused() === input);
    // The dock's F6 waits while the window is open. Firefox's own F6, to the address bar, is left to it.
    await userEvent.keyboard('{F6}');
    await frames(2);
    expect(focused()?.closest('.tsl-group')).toBeNull();
    expect(document.querySelector('dialog[data-tsl="save-as"]')?.hasAttribute('open')).toBe(true);
  });
});

describe('Save as', () => {
  it('refuses a factory name, offers to replace an own one, and says what it did', async () => {
    const { dock, button: b, notes } = withButton({ layouts: [{ ...desktopLike(), name: 'Desktop' }] });
    await dock.ready;
    await openMenu(b);
    menuItem('Save as…').click();
    const d = await waitDialog('save-as');
    const input = q<HTMLInputElement>('input', d);
    await until(() => focused() === input);
    await userEvent.type(input, 'desktop');
    expect(live(d)).toBe('A factory layout is named Desktop. Choose another name.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    button('Save', d).click();
    expect(d.open).toBe(true);
    await userEvent.clear(input);
    await userEvent.type(input, 'Podcast');
    expect(await violations(d)).toEqual([]);
    await userEvent.keyboard('{Enter}');
    await until(() => !d.isConnected || !d.open);
    expect(dock.layoutName(dock.state.view.layout)).toBe('Podcast');
    expect(notes.at(-1)).toBe('Layout saved as Podcast');
    await until(() => focused() === b);
    const id = dock.state.view.layout;
    // The same name again: replace it, same layout.
    await openMenu(b);
    menuItem('Save as…').click();
    const d2 = await waitDialog('save-as');
    const input2 = q<HTMLInputElement>('input', d2);
    await userEvent.type(input2, ' podcast ');
    expect(live(d2)).toBe('A layout named Podcast already exists.');
    button('Replace it', d2).click();
    await until(() => !d2.open);
    expect(dock.state.view.layout).toBe(id);
    expect(dock.state.doc.order.filter((x) => x === id)).toHaveLength(1);
  });

  it('an empty name asks for one', async () => {
    const { dock, button: b } = withButton();
    await dock.ready;
    await openMenu(b);
    menuItem('Save as…').click();
    const d = await waitDialog('save-as');
    button('Save', d).click();
    expect(live(d)).toBe('Enter a name');
    expect(d.open).toBe(true);
    await userEvent.keyboard('{Escape}');
    await until(() => !d.open);
    await until(() => focused() === b);
  });
});

describe('My layouts', () => {
  it('renames in place and deletes after asking', async () => {
    const { dock, button: b, notes } = withButton();
    await dock.ready;
    dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' }));
    dock.dispatch(cmd.layout.switch({ layout: 'desktop' }));
    await openMenu(b);
    menuItem('My layouts…').click();
    const d = await waitDialog('my-layouts');
    expect(await violations(d)).toEqual([]);
    button('Rename Podcast', d).click();
    const input = await waitFor(() => d.querySelector<HTMLInputElement>('input'));
    await until(() => focused() === input);
    await userEvent.clear(input);
    await userEvent.type(input, 'Live show{Enter}');
    await until(() => d.textContent?.includes('Live show') ?? false);
    expect(notes.at(-1)).toBe('Layout renamed to Live show');
    expect(focused()?.getAttribute('aria-label')).toBe('Rename Live show');
    // Escape leaves the rename, not the window.
    button('Rename Live show', d).click();
    await waitFor(() => d.querySelector<HTMLInputElement>('input'));
    await userEvent.keyboard('{Escape}');
    expect(d.open).toBe(true);
    expect(d.querySelector('input')).toBeNull();
    button('Delete Live show', d).click();
    const c = await waitDialog('confirm-remove');
    expect(c.getAttribute('role')).toBe('alertdialog');
    expect(q('h2', c).textContent).toBe('Delete Live show?');
    // Focus on Cancel: a stray Enter takes nothing.
    await until(() => focused()?.textContent === 'Cancel');
    expect(await violations(c)).toEqual([]);
    button('Delete', c).click();
    await until(() => !c.isConnected || !c.open);
    expect(Object.values(dock.state.doc.layouts).filter((l) => !l.origin)).toHaveLength(0);
    expect(notes.at(-1)).toBe('Layout Live show deleted');
    expect(d.textContent).toContain('No layouts of your own yet');
  });
});

describe('Preferences', () => {
  it('in Spanish with the catalog that ships: the layout menu and the window, with no violations', async () => {
    const { dock, button: b } = withButton({}, { lang: 'es', messages: es });
    await dock.ready;
    await openMenu(b);
    menuItem('Preferencias…').click();
    const d = await waitDialog('preferences');
    expect(await violations(d)).toEqual([]);
    expect(d.textContent).toContain('Al cerrar una ventana aparte');
    expect(d.textContent).toContain('Volver a su sitio');
    expect(d.textContent).not.toMatch(/Layout preferences|Reset preferences/);
  });

  it('changes what it shows, the delay waits for hover, and hidden ones stay out', async () => {
    const { dock, button: b } = withButton({}, { hiddenPrefs: ['dimUnfocused'] });
    await dock.ready;
    await openMenu(b);
    menuItem('Preferences…').click();
    const d = await waitDialog('preferences');
    expect(await violations(d)).toEqual([]);
    expect(d.textContent).not.toContain('Dim unfocused groups');
    const delay = q<HTMLInputElement>('input[type="number"]', d);
    expect(delay.disabled).toBe(true);
    const peek = [...d.querySelectorAll<HTMLLabelElement>('label')].find((l) => l.textContent === 'Show edge panels on hover')?.querySelector('input') as HTMLInputElement;
    peek.click();
    expect(dock.prefs().peekOnHover).toBe(true);
    expect(delay.disabled).toBe(false);
    delay.value = '0.8';
    delay.dispatchEvent(new Event('change'));
    expect(dock.prefs().peekDelay).toBe(800);
    // What the browser could not read comes empty (Firefox, a comma where the dock writes a point): nothing changes.
    delay.value = '';
    delay.dispatchEvent(new Event('change'));
    expect(dock.prefs().peekDelay).toBe(800);
    expect(delay.value).toBe('0.8');
    const wrap = [...d.querySelectorAll<HTMLLabelElement>('label')].find((l) => l.textContent === 'Several rows')?.querySelector('input') as HTMLInputElement;
    wrap.click();
    expect(dock.prefs().tabOverflow).toBe('wrap');
    const place = [...d.querySelectorAll<HTMLLabelElement>('label')].find((l) => l.textContent === 'Go back to its place')?.querySelector('input') as HTMLInputElement;
    place.click();
    expect(dock.prefs().closedWindow).toBe('place');
    expect(dock.state.doc.prefs).toEqual({ peekOnHover: true, peekDelay: 800, tabOverflow: 'wrap', closedWindow: 'place' });
    button('Reset preferences', d).click();
    expect(dock.state.doc.prefs).toEqual({});
    expect(wrap.checked).toBe(false);
  });
});

describe('Keyboard shortcuts', () => {
  const row = (d: Element, name: string): HTMLTableRowElement => {
    const r = [...d.querySelectorAll<HTMLTableRowElement>('tr[data-tsl-shortcut]')].find((x) => x.querySelector('th')?.textContent === name);
    if (!r) throw new Error(`no row ${name}`);
    return r;
  };

  it('the help list opens the editor; no axe violations in either', async () => {
    const { dock, button: b } = withButton();
    await dock.ready;
    await openMenu(b);
    menuItem('Keyboard shortcuts…').click();
    const h = await waitDialog('shortcut-help');
    expect(h.textContent).toContain('Maximize group');
    expect(await violations(h)).toEqual([]);
    button('Edit shortcuts…', h).click();
    const d = await waitDialog('shortcut-editor');
    expect(await violations(d)).toEqual([]);
  });

  it('records a key; an exact clash moves it after asking; Escape leaves the recording only', async () => {
    const { dock, view } = setup();
    await dock.ready;
    const opener = document.createElement('button');
    opener.textContent = 'Layout';
    document.body.prepend(opener);
    view.openLayoutMenu(opener);
    menuItem('Preferences…').click();
    const p = await waitDialog('preferences');
    button('Keyboard shortcuts…', p).click();
    const d = await waitDialog('shortcut-editor');
    button('Change shortcut for All panels…', d).click();
    const rec = await waitFor(() => d.querySelector<HTMLElement>('[role="textbox"]'));
    await until(() => focused() === rec);
    // A plain letter types text.
    await userEvent.keyboard('a');
    expect(live(row(d, 'All panels…'))).toBe('A single key types text. Add Ctrl, Alt or Shift.');
    await userEvent.keyboard('{Escape}');
    expect(d.open).toBe(true);
    expect(d.querySelector('[role="textbox"]')).toBeNull();
    button('Change shortcut for All panels…', d).click();
    await until(() => focused()?.getAttribute('role') === 'textbox');
    await userEvent.keyboard('{Alt>}{Shift>}{Enter}{/Shift}{/Alt}');
    button('Save', row(d, 'All panels…')).click();
    const c = await waitDialog('confirm-shortcut');
    expect(q('h2', c).textContent).toBe('Already used by Maximize group.');
    button('Use for All panels…', c).click();
    await until(() => !c.open || !c.isConnected);
    expect(dock.shortcuts()['panels.all']?.keys).toEqual(['Alt+Shift+Enter']);
    // Without keys it leaves the map in use.
    expect(dock.shortcuts()['group.maximize']).toBeUndefined();
    expect(row(d, 'Maximize group').textContent).toContain('Not set');
    button('Reset all', d).click();
    expect(dock.state.doc.prefs.shortcuts ?? {}).toEqual({});
  });

  it('a sequence that starts with another key asks before it is used', async () => {
    const { dock, view } = setup();
    await dock.ready;
    const opener = document.createElement('button');
    document.body.prepend(opener);
    view.openLayoutMenu(opener);
    menuItem('Preferences…').click();
    button('Keyboard shortcuts…', await waitDialog('preferences')).click();
    const d = await waitDialog('shortcut-editor');
    button('Change shortcut for All panels…', d).click();
    await until(() => focused()?.getAttribute('role') === 'textbox');
    await userEvent.keyboard('{Alt>}{Shift>}M{/Shift}{/Alt}');
    button('Add second key', d).click();
    await until(() => focused()?.getAttribute('role') === 'textbox');
    await userEvent.keyboard('k');
    button('Save', row(d, 'All panels…')).click();
    const c = await waitDialog('confirm-shortcut');
    expect(q('h2', c).textContent).toBe('Starts with the shortcut of Move panel….');
    button('Use anyway', c).click();
    await until(() => !c.open || !c.isConnected);
    expect(dock.shortcuts()['panels.all']?.keys).toEqual(['Alt+Shift+KeyM KeyK']);
    // The other is left without the key that would cut it short.
    expect(dock.shortcuts()['panel.move']).toBeUndefined();
  });
});

describe('windows at 320 px and right to left', () => {
  it('fit the screen less 16 px, wrap without scrolling sideways, and mirror with the dock', async () => {
    await page.viewport(320, 700);
    try {
      const { dock, container, view } = setup({}, {}, { width: 320, height: 600 });
      container.dir = 'rtl';
      await dock.ready;
      const opener = document.createElement('button');
      opener.textContent = 'Layout';
      document.body.prepend(opener);
      view.openLayoutMenu(opener);
      menuItem('Keyboard shortcuts…').click();
      button('Edit shortcuts…', await waitDialog('shortcut-help')).click();
      const d = await waitDialog('shortcut-editor');
      const r = d.getBoundingClientRect();
      expect(r.width).toBeLessThanOrEqual(304.5);
      expect(r.left).toBeGreaterThanOrEqual(7.5);
      const body = q('.tsl-dialog-body', d);
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
      expect(getComputedStyle(d).direction).toBe('rtl');
      expect(await violations(d)).toEqual([]);
    } finally {
      await page.viewport(1280, 800);
    }
  });
});

describe('files', () => {
  it('exports the active layout and imports it back as an own layout', async () => {
    const { dock, button: b, notes } = withButton({}, { exportName: 'ensayo' });
    await dock.ready;
    let written: Blob | null = null;
    let suggested = '';
    const w = window as unknown as Record<string, unknown>;
    const had = w.showSaveFilePicker;
    w.showSaveFilePicker = async (o: { suggestedName: string }) => {
      suggested = o.suggestedName;
      return { createWritable: async () => ({ write: async (d: Blob) => void (written = d), close: async () => {} }) };
    };
    try {
      await openMenu(b);
      menuItem('Export to file…').click();
      await until(() => written !== null);
    } finally {
      if (had) w.showSaveFilePicker = had;
      else delete w.showSaveFilePicker;
    }
    expect(suggested).toMatch(/^ensayo-\d{4}-\d{2}-\d{2}\.json$/);
    const text = await (written as unknown as Blob).text();
    expect(text).toContain('\n  "format"');
    const file = JSON.parse(text) as DockDocument;
    expect(file.order).toHaveLength(1);
    await importFile(b, text);
    await until(() => Object.values(dock.state.doc.layouts).some((l) => !l.origin));
    expect(dock.layoutName(dock.state.view.layout)).toBe('Imported layout');
    expect(notes.at(-1)).toBe('Layout imported as Imported layout');
  });

  it('a file that is not a layout says so, at the top of the dock and aloud', async () => {
    const { dock, container, button: b, notes } = withButton();
    await dock.ready;
    await importFile(b, '{ not json');
    const n = await waitFor(() => container.querySelector<HTMLElement>('[data-tsl="notice"]'));
    expect(n.textContent).toContain("This file isn't a layout");
    expect(notes.at(-1)).toBe("This file isn't a layout");
    expect(await violations(n)).toEqual([]);
    await importFile(b, JSON.stringify({ ...dock.exportLayout(), format: 999 }));
    await until(() => container.querySelector('[data-tsl="notice"]')?.textContent?.includes('newer') ?? false);
    button('Dismiss', container).click();
    expect(container.querySelector('[data-tsl="notice"]')).toBeNull();
  });

  it('a saved layout kept apart is announced until dismissed, and can be exported', async () => {
    const kept: StoredBackup[] = [{ id: 'b1', date: '2026-12-18T10:00:00.000Z', reason: 'invalid', original: { broken: true }, seen: false }];
    const storage: StorageAdapter = {
      load: async () => null,
      save: async () => {},
      backup: async () => {},
      backups: async () => kept,
      markSeen: async (id) => {
        const b = kept.find((x) => x.id === id);
        if (b) kept[kept.indexOf(b)] = { ...b, seen: true };
      },
    };
    const { dock, container } = withButton({ storage });
    await dock.ready;
    const n = await waitFor(() => container.querySelector<HTMLElement>('[data-tsl="notice"]'));
    expect(n.textContent).toContain("Your saved layout couldn't be opened");
    expect(button('Export saved layout…', n)).toBeTruthy();
    button('Dismiss', n).click();
    await until(() => kept[0]?.seen === true);
  });
});

describe('the lock and unavailable panels', () => {
  it('a drag refused by the lock shows a note near the pointer, gone at the next action', async () => {
    // Room for the Outline tab in any font (helpers.ts, WIDE_SIDE).
    const { dock, container } = setup({ layouts: [WIDE_SIDE] });
    await dock.ready;
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames(2);
    const r = tab('outline').getBoundingClientRect();
    const s = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    await mouse([{ type: 'down', ...s }, { type: 'move', x: s.x + 40, y: s.y + 40, n: 4 }, { type: 'up', x: s.x + 40, y: s.y + 40 }]);
    const note = await waitFor(() => container.querySelector<HTMLElement>('[data-tsl="locked-note"]'));
    expect(note.textContent).toBe('Layout is locked. Unlock it from the Layout menu.');
    expect(note.getAttribute('aria-hidden')).toBe('true');
    await userEvent.keyboard('{Shift}');
    expect(container.querySelector('[data-tsl="locked-note"]')).toBeNull();
  });

  it('with two or more unavailable panels, one item removes them all', async () => {
    // Saved by an app that had two more types.
    const gone = [{ id: 'gone1', name: 'Gone 1', document: true as const, create: () => {} }, { id: 'gone2', name: 'Gone 2', document: true as const, create: () => {} }];
    const before = createDock({ types: [...TYPES, ...gone], layouts: [desktopLike()] });
    await before.ready;
    before.dispatch(cmd.panel.open({ panelType: 'gone1' }));
    before.dispatch(cmd.panel.open({ panelType: 'gone2' }));
    const saved = before.state.doc;
    before.dispose();
    const { dock, container, notes } = setup({ storage: { load: async () => saved, save: async () => {}, backup: async () => {} } });
    await dock.ready;
    await frames(2);
    const open = [...container.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === 'Open panel…');
    (open as HTMLButtonElement).click();
    await until(() => document.querySelector('[role="menu"]') !== null);
    menuItem('Remove 2 unavailable panels').click();
    await frames(2);
    expect(Object.values(dock.state.doc.instances).filter((i) => i.type.startsWith('gone'))).toHaveLength(0);
    expect(notes.length).toBeGreaterThan(0);
  });
});

describe('IndexedDB storage', () => {
  it('saves, loads, keeps originals apart and tells other tabs', async () => {
    const database = `tsl-test-${Math.random().toString(36).slice(2)}`;
    const a = indexedDbStorage({ name: 'dock', database });
    const other = indexedDbStorage({ name: 'dock', database });
    expect(await a.load()).toBeNull();
    let heard = 0;
    let mine = 0;
    const stop = other.watch?.(() => void heard++);
    const stopMine = a.watch?.(() => void mine++);
    const doc = { format: 1, saved: true } as unknown as DockDocument;
    await a.save(doc);
    expect(await other.load()).toEqual(doc);
    await until(() => heard > 0, 60);
    // Its own saves are not news to it.
    expect(mine).toBe(0);
    await a.backup({ raw: 1 }, 'invalid');
    await a.backup({ raw: 2 }, 'newer');
    const list = (await a.backups?.()) ?? [];
    expect(list.map((b) => b.reason)).toEqual(['newer', 'invalid']);
    expect(list.every((b) => !b.seen)).toBe(true);
    await a.markSeen?.(list[0]!.id);
    expect(((await a.backups?.()) ?? []).find((b) => b.id === list[0]!.id)?.seen).toBe(true);
    stop?.();
    stopMine?.();
    await new Promise<void>((r) => {
      const del = indexedDB.deleteDatabase(database);
      del.onsuccess = del.onerror = del.onblocked = () => r();
    });
  });

  it('opens the database again after the browser closed it', async () => {
    const database = `tsl-test-${Math.random().toString(36).slice(2)}`;
    const opened: IDBDatabase[] = [];
    const real = indexedDB.open.bind(indexedDB);
    const spy = vi.spyOn(indexedDB, 'open').mockImplementation((...args) => {
      const req = real(...args);
      req.addEventListener('success', () => opened.push(req.result));
      return req;
    });
    const a = indexedDbStorage({ name: 'dock', database });
    await a.save({ format: 1, n: 1 } as unknown as DockDocument);
    // What the browser does when the site's data is cleared or its disk fails.
    opened[0]!.close();
    opened[0]!.dispatchEvent(new Event('close'));
    await a.save({ format: 1, n: 2 } as unknown as DockDocument);
    expect(await a.load()).toEqual({ format: 1, n: 2 });
    expect(opened).toHaveLength(2);
    spy.mockRestore();
    opened[1]!.close();
    indexedDB.deleteDatabase(database);
  });

  it('the dock takes another tab’s change and keeps what it shows', async () => {
    const database = `tsl-test-${Math.random().toString(36).slice(2)}`;
    const one = createDock({ types: TYPES, layouts: [desktopLike()], storage: indexedDbStorage({ name: 'd', database }) });
    const two = createDock({ types: TYPES, layouts: [desktopLike()], storage: indexedDbStorage({ name: 'd', database }) });
    await one.ready;
    await two.ready;
    const container = document.createElement('div');
    container.style.height = '400px';
    document.body.replaceChildren(container);
    const view = mountDock(two, container);
    one.dispatch(cmd.prefs.set({ prefs: { tabOverflow: 'scroll' } }));
    await until(() => two.prefs().tabOverflow === 'scroll', 120);
    view.dispose();
    one.dispose();
    two.dispose();
  });
});

function desktopLike() {
  return {
    id: 'desktop',
    main: build.split('inline', [1, build.tabs(['explorer', 'outline'], { id: 'side' })], [3, build.tabs([], { id: 'docs', role: 'documents' })]),
  } as const;
}

async function waitFor<T>(get: () => T | null | undefined): Promise<T> {
  let v: T | null | undefined = null;
  await until(() => (v = get()) != null);
  return v as T;
}

async function waitDialog(name: string): Promise<HTMLDialogElement> {
  return waitFor(() => document.querySelector<HTMLDialogElement>(`dialog[data-tsl="${name}"][open]`));
}

/** Choose Import layout… and hand it a file, without the system's file picker. */
async function importFile(b: HTMLElement, text: string): Promise<void> {
  const proto = HTMLInputElement.prototype;
  const click = proto.click;
  proto.click = function (this: HTMLInputElement) {
    if (this.type !== 'file') return click.call(this);
    const dt = new DataTransfer();
    dt.items.add(new File([text], 'layout.json', { type: 'application/json' }));
    this.files = dt.files;
    this.dispatchEvent(new Event('change'));
  };
  try {
    await openMenu(b);
    menuItem('Import from file…').click();
    await frames(4);
  } finally {
    proto.click = click;
  }
}
