// SPDX-License-Identifier: GPL-3.0-or-later
import axe from 'axe-core';
import { build, cmd, type FactoryLayout } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../../src/styles.css';
import { frames, q, setup, tab, TYPES, until, created } from '../helpers.ts';

const forced = matchMedia('(forced-colors: active)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

describe('forced colours', () => {
  it('reports what the browser emulates', () => {
    // Recorded, not asserted: engines differ in what Playwright can emulate.
    console.info(`forced-colors: ${forced}, reduced-motion: ${reduced}`);
    expect(typeof forced).toBe('boolean');
  });

  it.runIf(forced)('the active tab, separator and pressed buttons keep a border or outline', async () => {
    const { dock, container } = setup();
    dock.dispatch(cmd.tabGroup.create({ group: 'side', members: ['outline'], name: 'Docs', color: 'blue' }));
    await until(() => created.length >= 1);
    await frames(3);
    const active = q('[role="tab"][aria-selected="true"]');
    const a = getComputedStyle(active);
    const marked = (s: CSSStyleDeclaration): boolean =>
      ['Top', 'Bottom', 'Left', 'Right'].some((side) => s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none' && parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0) ||
      (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0);
    expect(marked(a)).toBe(true);
    const sep = q('.tsl-separator');
    // The line is the separator's own background, which must differ from the page's.
    expect(getComputedStyle(sep).backgroundColor).not.toBe(getComputedStyle(container).backgroundColor);
    expect(getComputedStyle(sep).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    const chip = q('.tsl-chip');
    expect(marked(getComputedStyle(chip))).toBe(true);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

/** The Layout button, notices and windows (`diseno-ajustes.md`, 3). */
describe('settings', () => {
  it.runIf(forced)('the locked Layout button, the notice and the key capture frame keep a border', async () => {
    const { dock, view } = setup();
    await dock.ready;
    const b = view.layoutButton();
    document.body.prepend(b);
    try {
      const border = (el: Element): boolean => {
        const s = getComputedStyle(el);
        return ['top', 'right', 'bottom', 'left'].some((side) => s.getPropertyValue(`border-${side}-style`) !== 'none' && parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0);
      };
      dock.dispatch(cmd.layout.lock({ locked: true }));
      await until(() => b.hasAttribute('data-tsl-locked'));
      expect(border(b)).toBe(true);
      dock.dispatch({ type: 'layout.import', document: { format: 1 }, name: 'Imported' });
      await until(() => !!document.querySelector('[data-tsl="notice"]'));
      expect(border(q('[data-tsl="notice"]'))).toBe(true);
      view.openLayoutMenu(b);
      [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.firstElementChild?.textContent === 'Keyboard shortcuts…')!.click();
      await until(() => !!document.querySelector('dialog[data-tsl="shortcut-help"][open]'));
      [...q('dialog[data-tsl="shortcut-help"][open]').querySelectorAll('button')].find((x) => x.textContent === 'Edit shortcuts…')!.click();
      await until(() => !!document.querySelector('dialog[data-tsl="shortcut-editor"][open]'));
      const editor = q<HTMLDialogElement>('dialog[data-tsl="shortcut-editor"][open]');
      editor.querySelector<HTMLButtonElement>('button[aria-label^="Change shortcut for"]')!.click();
      await until(() => !!editor.querySelector('.tsl-capture'));
      const capture = q('.tsl-capture', editor);
      expect(getComputedStyle(capture).borderTopStyle).toBe('dashed');
      expect(border(capture)).toBe(true);
      const r = await axe.run(editor, { rules: { region: { enabled: false } } });
      expect(r.violations.map((v) => v.id)).toEqual([]);
      editor.close();
    } finally {
      b.remove();
    }
  });
});

describe('menus', () => {
  it('the check mark is drawn but not read', async () => {
    const { dock, view } = setup();
    await dock.ready;
    const b = view.layoutButton();
    document.body.prepend(b);
    try {
      view.openLayoutMenu(b);
      await until(() => !!document.querySelector('[role="menuitemradio"][aria-checked="true"]'));
      const item = q('[role="menuitemradio"][aria-checked="true"]');
      // The engines give the alternative text after the slash; an empty one leaves the mark out of the name.
      expect(getComputedStyle(item, '::before').content).toBe('"✓" / ""');
      await userEvent.keyboard('{Escape}');
    } finally {
      b.remove();
    }
  });

  it('the arrow of an item that opens another menu is drawn with no character', async () => {
    setup();
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('.tsl-menuitem[aria-haspopup]'));
    const arrow = getComputedStyle(q('.tsl-menuitem[aria-haspopup]'), '::after');
    expect([arrow.content, parseFloat(arrow.borderTopWidth) > 0]).toEqual(['""', true]);
    await userEvent.keyboard('{Escape}');
  });

  it.runIf(forced)('an item that is off is painted apart from one that is on', async () => {
    const { dock, view } = setup();
    await dock.ready;
    const b = view.layoutButton();
    document.body.prepend(b);
    try {
      dock.dispatch(cmd.layout.lock({ locked: true }));
      await until(() => b.hasAttribute('data-tsl-locked'));
      view.openLayoutMenu(b);
      await until(() => !!document.querySelector('[role^="menuitem"]'));
      const items = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
      const off = items.find((m) => m.getAttribute('aria-disabled') === 'true');
      const on = items.find((m) => m.getAttribute('aria-disabled') !== 'true');
      expect(off && on).toBeTruthy();
      expect(getComputedStyle(off as HTMLElement).color).not.toBe(getComputedStyle(on as HTMLElement).color);
      await userEvent.keyboard('{Escape}');
    } finally {
      b.remove();
    }
  });
});

/** The grid (`diseno-presentaciones.md`, 9). */
describe('grid', () => {
  const GRID: FactoryLayout = { id: 'grid', main: build.mosaic({ columns: 2 }, ...['explorer', 'outline', 'terminal'].map((t) => build.tabs([t]))) };

  it.runIf(forced)('its separators and crosses are seen in forced colours', async () => {
    const { container } = setup({ layouts: [GRID] });
    await frames(3);
    const page = getComputedStyle(container).backgroundColor;
    for (const s of document.querySelectorAll('.tsl-mosaic > .tsl-separator')) expect([page, 'rgba(0, 0, 0, 0)']).not.toContain(getComputedStyle(s).backgroundColor);
    const mark = getComputedStyle(q('.tsl-mosaic-cross-mark'));
    expect([mark.borderTopStyle, parseFloat(mark.borderTopWidth) > 0, mark.borderTopColor === page]).toEqual(['solid', true, false]);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it.runIf(reduced)('nothing in it moves by itself', async () => {
    setup({ layouts: [GRID] });
    await frames(3);
    for (const e of [q('.tsl-mosaic'), ...q('.tsl-mosaic').children]) {
      const s = getComputedStyle(e);
      expect(Math.max(...[...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map((d) => parseFloat(d) || 0))).toBeLessThanOrEqual(0.01);
    }
  });
});

describe('reduced motion', () => {
  it.runIf(reduced)('menus and the move preview have no transition or animation', async () => {
    setup();
    await frames();
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const menu = q('[role="menu"]');
    const durations = (el: Element): number[] => {
      const s = getComputedStyle(el);
      return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map((d) => parseFloat(d) || 0);
    };
    expect(Math.max(...durations(menu))).toBeLessThanOrEqual(0.01);
    for (const t of document.querySelectorAll('[role="tab"]')) expect(Math.max(...durations(t))).toBeLessThanOrEqual(0.01);
    await userEvent.keyboard('{Escape}');
  });
});

/** Edges, sheets and the mobile view (`diseno-presentaciones.md`, 7, decisions 4 and 7; hueco 35). */
const PHONE: FactoryLayout = {
  id: 'phone',
  presentation: 'mobile',
  widths: ['compact'],
  main: build.tabs(['explorer', 'terminal'], { id: 'main' }),
  sheets: [{ node: build.tabs(['outline'], { id: 'notes' }), height: 'half' }],
};
const EDGED: FactoryLayout = { id: 'edged', widths: ['medium', 'expanded'], main: build.tabs(['explorer', 'terminal'], { id: 'm' }), edges: [{ side: 'inline-end', node: build.tabs(['outline'], { id: 'right', autoHide: true }) }] };

describe('edges and sheets under the media preferences', () => {
  it.runIf(reduced)('a sheet changes height without a transition', async () => {
    setup({ layouts: [PHONE, EDGED] }, {}, { width: 380, height: 640 });
    await frames();
    const sheet = q('[data-tsl="sheet"]');
    expect(Math.max(...getComputedStyle(sheet).transitionDuration.split(',').map((d) => parseFloat(d) || 0))).toBeLessThanOrEqual(0.01);
  });

  it.runIf(forced)('the sheet and its handle, and the peeking strip button, keep a border', async () => {
    const { container, dock } = setup({ layouts: [PHONE, EDGED] }, {}, { width: 380, height: 640 });
    await frames();
    const border = (el: Element): boolean => getComputedStyle(el).borderTopStyle !== 'none' && parseFloat(getComputedStyle(el).borderTopWidth) > 0;
    expect(border(q('[data-tsl="sheet"]'))).toBe(true);
    expect(border(q('[data-tsl="sheet-handle"]'))).toBe(true);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    container.style.width = '1000px';
    await until(() => dock.state.view.layout === 'edged');
    await frames();
    await userEvent.click(q('[data-tsl="edge-button"]'));
    await until(() => !!document.querySelector('[data-tsl="peek"]:popover-open'));
    expect(border(q('[data-tsl="edge-button"]'))).toBe(true);
  });
});

/** Nested docks (`diseno-presentaciones.md`, 10, 2). */
describe('nested docks', () => {
  it.runIf(forced)('the frame and its label are told apart in forced colours', async () => {
    const { container } = setup({
      types: TYPES.map((t) => (t.id === 'explorer' ? { ...t, hostsDock: true } : t)),
      layouts: [{ id: 'nest', main: build.tabs(['explorer'], { id: 'm' }), nested: [{ host: 'explorer', node: build.split('inline', [1, build.tabs(['outline'])], [1, build.tabs(['terminal'])]) }] }],
    });
    await frames(4);
    const s = getComputedStyle(q('[data-tsl="nested"]'));
    expect([s.borderTopStyle, parseFloat(s.borderTopWidth) > 0, s.borderTopColor === getComputedStyle(container).backgroundColor]).toEqual(['solid', true, false]);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

const BOARD: FactoryLayout = { id: 'board', presentation: 'board', main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'explorer'], [{ col: 4, row: 0, cols: 4, rows: 1 }, 'outline']) };

describe('the board under the media preferences', () => {
  it.runIf(forced)('widgets, the pressed handle and the drop spot keep a border or outline', async () => {
    const { container } = setup({ layouts: [BOARD] });
    await frames(3);
    const marked = (el: Element): boolean => {
      const s = getComputedStyle(el);
      return (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth) > 0) || (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0);
    };
    expect(marked(q('[data-tsl-widget]'))).toBe(true);
    const h = q<HTMLButtonElement>('[data-tsl="widget-handle"]');
    h.focus();
    h.click();
    await frames();
    expect(h.getAttribute('aria-pressed')).toBe('true');
    expect(marked(h)).toBe(true);
    const drop = q('[data-tsl="board-drop"]');
    drop.hidden = false;
    expect(marked(drop)).toBe(true);
    drop.hidden = true;
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
