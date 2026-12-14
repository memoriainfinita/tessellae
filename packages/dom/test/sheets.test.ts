// SPDX-License-Identifier: GPL-3.0-or-later
/** Mobile view and sheets (`diseno-presentaciones.md`, 7, decisions A, D, 2 to 5 and their huecos). */
import axe from 'axe-core';
import { activeLayout, build, MOBILE_LAYOUT, type FactoryLayout, type SheetNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import type { DomPanelType, PanelContext } from '../src/index.ts';
import type { Step } from './commands.ts';
import { DESKTOP, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);

const plain = (label: string) => (ctx: PanelContext) => {
  const b = ctx.host.ownerDocument.createElement('button');
  b.textContent = `${label} button`;
  ctx.host.append(b);
  return { dispose() {} };
};
const MORE: DomPanelType[] = ['Search', 'Problems', 'Output', 'Debug', 'Notes'].map((name) => ({ id: name.toLowerCase(), name, single: true, create: plain(name) }));
const ALL = [...TYPES, ...MORE];

const PHONE: FactoryLayout = {
  id: 'phone',
  presentation: 'mobile',
  widths: ['compact'],
  main: build.tabs(['explorer', 'terminal'], { id: 'main' }),
  sheets: [{ node: build.tabs(['outline'], { id: 'notes' }) }, { node: build.tabs(['notes'], { id: 'second' }) }],
};
const WIDE: FactoryLayout = { ...DESKTOP, widths: ['medium', 'expanded'] };
const PHONE_SIZE = { width: 380, height: 640 };

const sheetEl = (g: string): HTMLElement => group(g).closest<HTMLElement>('[data-tsl="sheet"]') as HTMLElement;
const sheetOf = (state: Parameters<typeof activeLayout>[0], g: string): SheetNode => {
  const l = activeLayout(state);
  return l.nodes[l.nodes[g]?.parent ?? ''] as SheetNode;
};

describe('mobile view', () => {
  it('paints a top bar with the title, the tab bar below, and the width on the container', async () => {
    const { container } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    expect(container.dataset.tslWidth).toBe('compact mobile');
    const top = q('[data-tsl="mobile-top"]');
    expect(q('h2', top).textContent).toBe('Explorer');
    const menu = q('[data-tsl="mobile-menu"]', top);
    expect(menu.getAttribute('aria-label')).toBe('Explorer menu');
    expect(group('main').hasAttribute('data-tsl-bar')).toBe(true);
    expect(group('main').dataset.header).toBe('block-end');
    const bar = q('.tsl-header', group('main')).getBoundingClientRect();
    expect(bar.height).toBeGreaterThanOrEqual(55);
    expect(Math.abs(bar.bottom - container.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => x.id)).toEqual([]);
  });

  it('the top bar menu is the tab menu, without what the presentation refuses', async () => {
    setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    await userEvent.click(q('[data-tsl="mobile-menu"]'));
    await until(() => !!document.querySelector('.tsl-menu'));
    const labels = [...document.querySelectorAll('.tsl-menuitem')].map((x) => x.textContent ?? '');
    expect(labels.some((x) => x.startsWith('Move'))).toBe(true);
    expect(labels.some((x) => x.startsWith('Float'))).toBe(false);
  });

  it('«More (N)» counts what is not in the bar and opens «All panels»', async () => {
    const wide: FactoryLayout = { ...PHONE, main: build.tabs(['explorer', 'terminal', 'search', 'problems', 'output', 'debug'], { id: 'main' }) };
    const { dock } = setup({ types: ALL, layouts: [wide, WIDE] }, {}, { width: 320, height: 640 });
    await frames();
    const more = q('.tsl-more', group('main'));
    expect(more.hidden).toBe(false);
    const shown = [...group('main').querySelectorAll<HTMLElement>('[role="tab"]')].filter((t) => !t.hidden);
    // Room for 4 slots at 320 px: 3 tabs and «More»; plus the two sheets' panels.
    expect(shown.length).toBe(3);
    expect(more.textContent).toBe('More (5)');
    await userEvent.click(more);
    await until(() => !!document.querySelector('[data-tsl="all-panels"]:popover-open'));
    const all = q('[data-tsl="all-panels"]');
    expect(document.activeElement).toBe(q('[role="combobox"]', all));
    const options = [...all.querySelectorAll('[role="option"]')].map((o) => o.textContent ?? '');
    expect(options).toHaveLength(5);
    expect(options.some((o) => o.startsWith('Outline') && o.includes('In a sheet'))).toBe(true);
    // Choosing one in a sheet opens its sheet, at half (decision 4).
    const outline = [...all.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith('Outline')) as HTMLElement;
    await userEvent.click(outline);
    await frames();
    expect(document.querySelector('[data-tsl="all-panels"]')).toBe(null);
    expect(sheetOf(dock.state, 'notes').height).toBe('half');
  });

  it('keeps the active tab in the bar when it is further on', async () => {
    const wide: FactoryLayout = { ...PHONE, main: build.tabs(['explorer', 'terminal', 'search', 'problems', 'output', 'debug'], { id: 'main', active: 'debug' }) };
    setup({ types: ALL, layouts: [wide, WIDE] }, {}, { width: 320, height: 640 });
    await frames();
    expect(tab('debug').hidden).toBe(false);
  });

  it('the dock makes the mobile layout when the app has none for a mobile width', async () => {
    const { dock, container } = setup({ types: ALL, layouts: [WIDE] }, {}, PHONE_SIZE);
    await frames();
    expect(dock.state.view.layout).toBe(MOBILE_LAYOUT);
    expect(container.querySelector('.tsl-group[data-tsl-bar]')).not.toBe(null);
    // Back to a desktop width, the app's layout (the zoom crossing widths).
    container.style.width = '1000px';
    await until(() => dock.state.view.layout === 'desktop');
    await frames();
    expect(container.querySelector('.tsl-group[data-tsl-bar]')).toBe(null);
    expect(container.querySelector('[data-tsl="mobile-top"]')).toBe(null);
  });
});

describe('sheet', () => {
  it('opens at half, focus on its handle, the main panel shrinks; closes with focus back', async () => {
    const { dock, notes } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    tab('explorer').focus();
    dock.dispatch({ type: 'panel.activate', instance: 'outline' });
    await frames();
    const s = sheetEl('notes');
    expect(s.matches(':popover-open')).toBe(true);
    const handle = q('[data-tsl="sheet-handle"]', s);
    expect(document.activeElement).toBe(handle);
    expect(handle.getAttribute('aria-label')).toBe('Sheet height: half');
    // With one panel there is no tab strip: its menu is in the title row.
    expect(q('[data-tsl="sheet-menu"]', s).getAttribute('aria-label')).toBe('Outline menu');
    expect(document.getElementById(s.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Outline');
    await frames();
    expect(notes.some((n) => n.includes('Outline sheet, half height'))).toBe(true);
    // Above the tab bar; the main panel ends where the sheet starts.
    const bar = q('.tsl-header', group('main')).getBoundingClientRect();
    const sr = s.getBoundingClientRect();
    expect(Math.abs(sr.bottom - bar.top)).toBeLessThanOrEqual(1);
    const panels = q(':scope > .tsl-panels', group('main')).getBoundingClientRect();
    expect(panels.bottom).toBeLessThanOrEqual(sr.top + 1);
    await userEvent.click(q('[data-tsl="sheet-close"]', s));
    await frames();
    expect(sheetOf(dock.state, 'notes').height).toBe('closed');
    expect(s.matches(':popover-open')).toBe(false);
    expect(document.activeElement).toBe(tab('explorer'));
  });

  it('the handle menu sets the height; full makes only the main panel inert', async () => {
    const { dock } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    dock.dispatch({ type: 'panel.activate', instance: 'outline' });
    await frames();
    await userEvent.click(q('[data-tsl="sheet-handle"]', sheetEl('notes')));
    await until(() => !!document.querySelector('.tsl-menu'));
    const items = [...document.querySelectorAll<HTMLElement>('.tsl-menuitem')];
    expect(items.map((i) => i.getAttribute('role'))).toEqual(['menuitemradio', 'menuitemradio', 'menuitemradio']);
    await userEvent.click(items.find((i) => i.textContent?.startsWith('Full')) as HTMLElement);
    await frames();
    expect(sheetOf(dock.state, 'notes').height).toBe('full');
    expect(q(':scope > .tsl-panels', group('main')).inert).toBe(true);
    expect(q('.tsl-header', group('main')).closest('[inert]')).toBe(null);
    expect(q('[data-tsl="mobile-top"]').closest('[inert]')).toBe(null);
  });

  it('Escape closes it', async () => {
    const { dock } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    // Opened from «All panels», by a click: focus on its handle, Escape closes it and focus goes back to «More».
    await userEvent.click(q('.tsl-more', group('main')));
    await until(() => !!document.querySelector('[data-tsl="all-panels"]'));
    await userEvent.click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith('Outline')) as HTMLElement);
    await frames();
    expect(document.activeElement?.getAttribute('data-tsl')).toBe('sheet-handle');
    expect(sheetOf(dock.state, 'notes').height).toBe('half');
    await userEvent.keyboard('{Escape}');
    await until(() => sheetOf(dock.state, 'notes').height === 'closed');
    await frames();
    expect(document.activeElement).toBe(q('.tsl-more', group('main')));
  });

  it('only one sheet is open at a time', async () => {
    const { dock } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    dock.dispatch({ type: 'panel.activate', instance: 'outline' });
    await frames();
    dock.dispatch({ type: 'panel.activate', instance: 'notes' });
    await frames();
    expect(sheetOf(dock.state, 'notes').height).toBe('closed');
    expect(sheetOf(dock.state, 'second').height).toBe('half');
    expect(document.querySelectorAll('[data-tsl="sheet"]:popover-open')).toHaveLength(1);
  });

  it('dragging the handle settles on the nearest height, and below peek closes', async () => {
    const { dock } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    dock.dispatch({ type: 'panel.activate', instance: 'outline' });
    await frames();
    const h = q('[data-tsl="sheet-handle"]', sheetEl('notes')).getBoundingClientRect();
    const x = h.left + h.width / 2;
    const y = h.top + h.height / 2;
    await mouse([{ type: 'down', x, y }, { type: 'move', x, y: 40, n: 8 }, { type: 'up', x, y: 40 }]);
    await frames();
    expect(sheetOf(dock.state, 'notes').height).toBe('full');
    // The height change slides in; measure where it ends.
    await new Promise((r) => setTimeout(r, 300));
    const h2 = q('[data-tsl="sheet-handle"]', sheetEl('notes')).getBoundingClientRect();
    await mouse([{ type: 'down', x, y: h2.top + 4 }, { type: 'move', x, y: 630, n: 8 }, { type: 'up', x, y: 630 }]);
    await frames();
    expect(sheetOf(dock.state, 'notes').height).toBe('closed');
  });

  it('has no axe violations with a sheet open', async () => {
    const { dock, container } = setup({ types: ALL, layouts: [PHONE, WIDE] }, {}, PHONE_SIZE);
    await frames();
    dock.dispatch({ type: 'panel.activate', instance: 'outline' });
    await frames();
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => x.id)).toEqual([]);
  });
});
