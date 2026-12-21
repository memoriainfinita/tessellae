// SPDX-License-Identifier: GPL-3.0-or-later
/** The mosaic, «Grid» (`docs/diseno-presentaciones.md`, 9). */
import axe from 'axe-core';
import { activeLayout, build, cmd, type DockOptions, type FactoryLayout, type MosaicNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import type { Step } from './commands.ts';
import type { DomPanelType, MountOptions } from '../src/index.ts';
import { events, frames, group, q, setup, tab, until } from './helpers.ts';

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);

const NAMES = ['meters', 'scope', 'mixer', 'notes', 'clock', 'map'] as const;
/** Documents loaded by the iframe of each panel: one per time it is loaded. */
const loads: string[] = [];

const type = (id: string, size: DomPanelType['size'] = {}): DomPanelType => ({
  id,
  name: id.charAt(0).toUpperCase() + id.slice(1),
  single: true,
  ...(size ? { size } : {}),
  create: (ctx) => {
    const b = ctx.host.ownerDocument.createElement('button');
    b.textContent = `${id} button`;
    ctx.host.append(b);
    return { visible: (v) => events.push(`${id}:${v ? 'shown' : 'hidden'}`) };
  },
});

const withFrame = (id: string): DomPanelType => ({
  ...type(id),
  create: (ctx) => {
    const f = ctx.host.ownerDocument.createElement('iframe');
    f.title = id;
    f.srcdoc = `<p>${id}</p>`;
    f.addEventListener('load', () => loads.push(id));
    ctx.host.append(f);
    return {};
  },
});

const TYPES: DomPanelType[] = NAMES.map((n) => type(n));

/** Groups `g-meters`, `g-scope`…, one panel each. */
const gridOf = (names: readonly string[], options: Parameters<typeof build.mosaic>[0] = {}): FactoryLayout => ({
  id: 'grid',
  main: build.mosaic(options, ...names.map((n) => build.tabs([n], { id: `g-${n}` }))),
});

function grid(names: readonly string[] = NAMES, options: Parameters<typeof build.mosaic>[0] = { columns: 3 }, extra: Partial<DockOptions> = {}, mount: MountOptions = {}, size?: { width: number; height: number }) {
  // One width class: below 600 px the default ones change to the mobile layout.
  return setup({ types: TYPES, layouts: [gridOf(names, options)], widths: [{ id: 'wide' }], ...extra }, mount, size);
}

const nodeOf = (dock: ReturnType<typeof setup>['dock']): MosaicNode => Object.values(activeLayout(dock.state).nodes).find((n): n is MosaicNode => n.kind === 'mosaic') as MosaicNode;
const seps = (track: 'column' | 'row'): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-tsl="separator"][data-tsl-track="${track}"]`)];
const box = (name: string): DOMRect => group(`g-${name}`).getBoundingClientRect();
const strips = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-tsl="strip"]')];
const item = (label: string): HTMLElement => {
  const all = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const el = all.find((x) => x.firstElementChild?.textContent === label);
  if (!el) throw new Error(`no item «${label}» in ${all.map((x) => x.firstElementChild?.textContent).join(' | ')}`);
  return el;
};
const items = (): (string | null | undefined)[] => [...document.querySelectorAll<HTMLElement>('[role="menu"]:last-of-type > [role^="menuitem"]')].map((x) => x.firstElementChild?.textContent);
const openGroupMenu = async (name: string): Promise<void> => userEvent.click(q('[data-tsl="group-menu"]', group(`g-${name}`)));
const axeClean = async (el: Element): Promise<string[]> => {
  const r = await axe.run(el as HTMLElement, { rules: { region: { enabled: false } } });
  return r.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

describe('grid: paint', () => {
  it('puts the groups by rows, with a separator per cut, named by its number and panels; no axe violations', async () => {
    const { container } = grid();
    await frames();
    expect(Math.abs(box('meters').width - box('map').width)).toBeLessThan(1.5);
    expect(box('scope').left).toBeGreaterThanOrEqual(box('meters').right);
    expect(box('notes').top).toBeGreaterThanOrEqual(box('meters').bottom);
    expect(box('notes').left).toBe(box('meters').left);
    expect(seps('column').map((s) => s.getAttribute('aria-label'))).toEqual([
      'Resize column 1, Meters and 1 more, and column 2, Scope and 1 more',
      'Resize column 2, Scope and 1 more, and column 3, Mixer and 1 more',
    ]);
    const row = seps('row')[0] as HTMLElement;
    expect(row.getAttribute('aria-label')).toBe('Resize row 1, Meters and 2 more, and row 2, Notes and 2 more');
    const col = seps('column')[0] as HTMLElement;
    expect([col.getAttribute('role'), col.getAttribute('aria-orientation'), col.getAttribute('aria-valuenow'), col.getAttribute('aria-valuetext')]).toEqual(['slider', 'horizontal', '33', 'Column 1 33%']);
    expect([row.getAttribute('aria-orientation'), row.getAttribute('aria-valuetext')]).toEqual(['vertical', 'Row 1 50%']);
    expect(col.getAttribute('aria-controls')?.split(' ').map((id) => document.getElementById(id)?.dataset.tslNode)).toEqual(['g-meters', 'g-notes']);
    expect(document.querySelectorAll('[data-tsl="mosaic-cross"]').length).toBe(2);
    expect(await axeClean(container)).toEqual([]);
  });

  it('Tab goes by reading order: each separator after the group it follows', async () => {
    grid();
    await frames();
    const order = [...q('[data-tsl="mosaic"]').children].flatMap((e) => {
      const x = e as HTMLElement;
      return x.classList.contains('tsl-group') ? [x.dataset.tslNode?.slice(2)] : x.dataset.tsl === 'separator' ? [x.dataset.tslTrack] : [];
    });
    expect(order).toEqual(['meters', 'column', 'scope', 'column', 'mixer', 'row', 'notes', 'clock', 'map']);
  });

  it('the last group of an incomplete row takes the columns left, and their cut stops above it', async () => {
    grid(NAMES.slice(0, 5));
    await frames();
    expect(Math.abs(box('clock').right - box('mixer').right)).toBeLessThan(1);
    expect(box('clock').left).toBe(box('scope').left);
    const [first, second] = seps('column') as [HTMLElement, HTMLElement];
    expect(Math.abs(first.getBoundingClientRect().bottom - box('clock').bottom)).toBeLessThan(1);
    expect(Math.abs(second.getBoundingClientRect().bottom - box('mixer').bottom)).toBeLessThan(1);
  });

  it('automatic columns follow the width without reloading an iframe, and keep focus', async () => {
    loads.length = 0;
    const { container, dock } = grid(NAMES, { columns: 'auto' }, { types: NAMES.map((n) => (n === 'meters' ? type(n) : withFrame(n))) });
    await until(() => loads.length === 5, 120);
    await frames();
    expect(dock.mosaic(nodeOf(dock).id)?.inline.sizes.length).toBe(3);
    tab('clock').focus();
    const el = group('g-clock');
    container.style.width = '500px';
    await until(() => dock.mosaic(nodeOf(dock).id)?.inline.sizes.length === 2);
    await frames(4);
    expect(seps('column').length).toBe(1);
    expect(seps('row').length).toBe(2);
    container.style.width = '320px';
    await until(() => dock.mosaic(nodeOf(dock).id)?.inline.sizes.length === 1);
    await frames(4);
    container.style.width = '1000px';
    await until(() => dock.mosaic(nodeOf(dock).id)?.inline.sizes.length === 3);
    await frames(10);
    expect(loads.length).toBe(5);
    expect(group('g-clock')).toBe(el);
    expect(document.activeElement).toBe(tab('clock'));
  });

  it('swapping moves only the two in the DOM, and adding moves none: the other iframes stay', async () => {
    loads.length = 0;
    const { dock } = grid(NAMES, { columns: 3 }, { types: NAMES.map(withFrame) });
    await until(() => loads.length === 6, 120);
    await frames();
    loads.length = 0;
    const hasMoveBefore = 'moveBefore' in Element.prototype;
    dock.dispatch(cmd.mosaic.swap({ group: 'g-meters', axis: 'block', side: 'end' }));
    await frames(12);
    expect([...loads].sort()).toEqual(hasMoveBefore ? [] : ['meters', 'notes']);
    expect(nodeOf(dock).children.map((c) => c.slice(2))).toEqual(['notes', 'scope', 'mixer', 'meters', 'clock', 'map']);
    expect(box('meters').top).toBeGreaterThan(box('notes').top);
  });

  it('rows that do not fit at their least size scroll together; the focused group comes into view', async () => {
    const tall = NAMES.map((n) => type(n, { min: 250 }));
    const { dock } = grid(NAMES, { columns: 2 }, { types: tall }, {}, { width: 600, height: 400 });
    await frames();
    const m = q('[data-tsl="mosaic"]');
    expect(m.tabIndex).toBe(-1);
    if (m.scrollHeight <= m.clientHeight) expect.fail(`it does not scroll: ${m.scrollHeight} in ${m.clientHeight}`);
    expect(dock.mosaic(nodeOf(dock).id)?.inline.sizes.length).toBe(2);
    expect(m.scrollTop).toBe(0);
    tab('meters').focus();
    for (let i = 0; i < 4; i++) await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(tab('clock'));
    const r = box('clock');
    expect(r.top).toBeGreaterThanOrEqual(m.getBoundingClientRect().top - 1);
    expect(r.bottom).toBeLessThanOrEqual(m.getBoundingClientRect().bottom + 1);
    // Maximized over it: at its place whatever it was scrolled to, and back there afterwards (hueco 42).
    const was = m.scrollTop;
    expect(was).toBeGreaterThan(50);
    dock.dispatch(cmd.group.maximize({ group: 'g-clock' }));
    await frames();
    const big = box('clock');
    expect([Math.round(big.top - m.getBoundingClientRect().top), Math.round(big.height)]).toEqual([0, 400]);
    dock.dispatch(cmd.group.maximize({ group: null }));
    await frames();
    expect(Math.abs(m.scrollTop - was)).toBeLessThan(2);
  });

  it('a hidden group takes no cell and comes back to its own', async () => {
    const { dock } = grid(NAMES.slice(0, 4), { columns: 2 });
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'scope' }));
    await frames();
    expect(box('mixer').left).toBeGreaterThan(box('meters').left);
    expect(box('mixer').top).toBe(box('meters').top);
    dock.dispatch(cmd.panel.show({ instance: 'scope' }));
    await frames();
    expect(box('scope').top).toBe(box('meters').top);
    expect(box('mixer').top).toBeGreaterThan(box('meters').top);
  });
});

describe('grid: separators', () => {
  it('arrows resize the column in every row; Enter collapses it into a strip and opens it', async () => {
    const { dock, notes } = grid();
    await frames();
    const before = box('meters').width;
    const sep = seps('column')[0] as HTMLElement;
    sep.focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await frames();
    expect(box('meters').width).toBeGreaterThan(before + 90);
    expect(Math.abs(box('notes').width - box('meters').width)).toBeLessThan(0.5);
    events.length = 0;
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(strips().length).toBe(1);
    expect(strips()[0]?.querySelector('.tsl-visually-hidden')?.textContent).toBe('Meters and 1 more');
    expect(getComputedStyle(group('g-notes')).visibility).toBe('hidden');
    expect(document.activeElement).toBe(sep);
    await until(() => notes.includes('Column 1 collapsed'));
    expect(events).toEqual(['meters:hidden', 'notes:hidden']);
    // Its strip is one F6 stop, in place of its groups.
    tab('map').focus();
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(strips()[0]);
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(tab('scope'));
    await userEvent.click(strips()[0] as HTMLElement);
    await frames();
    expect(strips().length).toBe(0);
    expect(document.activeElement).toBe(tab('meters'));
    await until(() => notes.includes('Column 1 expanded'));
    expect(nodeOf(dock).folded).toBeUndefined();
  });

  it('a row: the arrows go up and down, and focus inside what collapses goes to its strip', async () => {
    const { dock } = grid();
    await frames();
    const before = box('meters').height;
    (seps('row')[0] as HTMLElement).focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    await frames();
    expect(box('map').height).toBeGreaterThan(box('mixer').height + 30);
    expect(before - box('meters').height).toBeGreaterThan(15);
    tab('scope').focus();
    dock.dispatch(cmd.size.collapse({ node: 'g-scope', axis: 'block' }));
    await frames();
    expect(strips().map((s) => s.querySelector('.tsl-visually-hidden')?.textContent)).toEqual(['Meters and 2 more']);
    expect(document.activeElement).toBe(strips()[0]);
    expect(strips()[0]?.getBoundingClientRect().width).toBeGreaterThan(990);
  });

  it('a last group over a collapsed column stays in the others, and the strip stops above it', async () => {
    const { dock } = grid(NAMES.slice(0, 5));
    await frames();
    dock.dispatch(cmd.size.collapse({ node: 'g-mixer' }));
    await frames();
    const s = (strips()[0] as HTMLElement).getBoundingClientRect();
    expect(getComputedStyle(group('g-clock')).visibility).toBe('visible');
    expect(s.bottom).toBeLessThanOrEqual(box('clock').top + 1);
    expect(Math.abs(box('clock').right - s.right)).toBeLessThan(1.5);
  });

  it('drags the column of every row; Escape puts it back and leaves no step', async () => {
    const { dock } = grid();
    await frames();
    const before = box('meters').width;
    const r = (seps('column')[0] as HTMLElement).getBoundingClientRect();
    const at = { x: Math.round(r.left), y: Math.round(r.top + 80) };
    await mouse([{ type: 'down', ...at }, { type: 'move', x: at.x + 60, y: at.y, n: 4 }]);
    await frames(4);
    expect(Math.abs(box('notes').width - before - 60)).toBeLessThan(3);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await mouse([{ type: 'up', x: at.x + 60, y: at.y }]);
    await frames();
    expect(Math.abs(box('meters').width - before)).toBeLessThan(0.5);
    expect(dock.history.canUndo()).toBe(false);
    await mouse([{ type: 'down', ...at }, { type: 'move', x: at.x + 60, y: at.y, n: 4 }, { type: 'up', x: at.x + 60, y: at.y }]);
    await frames();
    expect(Math.abs(box('meters').width - before - 60)).toBeLessThan(3);
    dock.dispatch(cmd.history.undo());
    expect(dock.history.canUndo()).toBe(false);
  });

  it('the cross moves both axes in one step; on release, two lines', async () => {
    const { dock } = grid();
    await frames();
    const { width, height } = box('meters');
    const c = q('[data-tsl="mosaic-cross"]');
    expect(c.getAttribute('aria-hidden')).toBe('true');
    const r = c.getBoundingClientRect();
    const at = { x: Math.round(r.left), y: Math.round(r.top) };
    await mouse([{ type: 'down', ...at }, { type: 'move', x: at.x + 50, y: at.y - 40, n: 4 }, { type: 'up', x: at.x + 50, y: at.y - 40 }]);
    await frames();
    expect(Math.abs(box('meters').width - width - 50)).toBeLessThan(3);
    expect(Math.abs(box('meters').height - height + 40)).toBeLessThan(3);
    dock.dispatch(cmd.history.undo());
    await frames();
    expect([Math.round(box('meters').width), Math.round(box('meters').height)]).toEqual([Math.round(width), Math.round(height)]);
    expect(dock.history.canUndo()).toBe(false);
    dock.dispatch(cmd.prefs.set({ prefs: { resize: 'release' } }));
    await mouse([{ type: 'down', ...at }, { type: 'move', x: at.x + 50, y: at.y - 40, n: 4 }]);
    await frames(2);
    expect(document.querySelectorAll('.tsl-resize-line').length).toBe(2);
    expect(Math.abs(box('meters').width - width)).toBeLessThan(0.5);
    await mouse([{ type: 'up', x: at.x + 50, y: at.y - 40 }]);
    await frames();
    expect(Math.abs(box('meters').width - width - 50)).toBeLessThan(3);
    expect(Math.abs(box('meters').height - height + 40)).toBeLessThan(3);
    dock.dispatch(cmd.history.undo());
    expect(dock.history.canUndo()).toBe(false);
  });

  it('its menu says the number, resizes without dragging, and its button stands off the cross', async () => {
    grid();
    await frames();
    const before = box('meters').width;
    const sep = seps('column')[0] as HTMLElement;
    sep.focus();
    const btn = sep.nextElementSibling as HTMLElement;
    expect(btn.getAttribute('aria-label')).toBe('Size options for column 1 and column 2');
    const b = btn.getBoundingClientRect();
    const c = q('[data-tsl="mosaic-cross"]').getBoundingClientRect();
    expect(Math.abs(b.top + b.height / 2 - (box('meters').top + box('meters').height / 2))).toBeLessThan(2);
    expect(c.top - b.bottom).toBeGreaterThan(50);
    await userEvent.click(btn);
    expect(items()).toEqual(['Make column 1 larger', 'Make column 1 smaller', 'Default size', 'Equal columns', 'Collapse']);
    await userEvent.click(item('Make column 1 larger'));
    await frames();
    expect(box('meters').width).toBeGreaterThan(before + 90);
    await userEvent.keyboard('{Escape}');
  });

  it('right to left: the grid mirrors, and so do the arrows and the drag', async () => {
    const { container } = grid();
    container.dir = 'rtl';
    await frames();
    expect(box('meters').left).toBeGreaterThan(box('scope').left);
    const before = box('meters').width;
    const sep = seps('column')[0] as HTMLElement;
    sep.focus();
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    await frames();
    const after = box('meters').width;
    expect(after).toBeGreaterThan(before + 90);
    const r = sep.getBoundingClientRect();
    const at = { x: Math.round(r.left), y: Math.round(r.top + 80) };
    await mouse([{ type: 'down', ...at }, { type: 'move', x: at.x + 40, y: at.y, n: 4 }, { type: 'up', x: at.x + 40, y: at.y }]);
    await frames();
    expect(Math.abs(after - box('meters').width - 40)).toBeLessThan(3);
  });

  it('focus on a separator that goes: to the one before, or to the first group', async () => {
    const { container } = grid(NAMES, { columns: 'auto' });
    await frames();
    (seps('column')[1] as HTMLElement).focus();
    container.style.width = '500px';
    await until(() => seps('column').length === 1);
    await frames();
    expect(document.activeElement).toBe(seps('column')[0]);
    container.style.width = '320px';
    await until(() => seps('column').length === 0);
    await frames();
    expect(document.activeElement).toBe(tab('meters'));
  });
});

describe('grid: menus and announcements', () => {
  it('«Grid»: columns, equal sizes and moves that stay open; what cannot be says why', async () => {
    const { dock, notes } = grid();
    await frames();
    await openGroupMenu('meters');
    await userEvent.click(item('Grid'));
    expect(items()).toEqual(['Columns', 'Equal sizes', 'Move left', 'Move right', 'Move up', 'Move down', 'Change grid to splits']);
    expect(item('Move left').getAttribute('aria-disabled')).toBe('true');
    item('Move left').click();
    await until(() => notes.includes('Meters has no group to its left'));
    await userEvent.click(item('Move right'));
    await until(() => notes.includes('Meters, row 1, column 2'));
    await userEvent.click(item('Move right'));
    await until(() => notes.includes('Meters, row 1, column 3'));
    await userEvent.click(item('Columns'));
    expect(items()).toEqual(['Automatic', '1 column', '2 columns', '3 columns', '4 columns', '5 columns', '6 columns']);
    expect(item('3 columns').getAttribute('aria-checked')).toBe('true');
    await userEvent.click(item('2 columns'));
    await until(() => notes.includes('Grid with 2 columns'));
    expect(nodeOf(dock).columns).toBe(2);
    // Back to the button that opened the menu, in its new place; in Safari, which gives it no focus, to its tab.
    await until(() => group('g-meters').contains(document.activeElement));
  });

  it('a fixed number that does not fit says how many do', async () => {
    const { notes, dock } = grid(NAMES, { columns: 2 }, {}, {}, { width: 500, height: 600 });
    await frames();
    dock.dispatch(cmd.mosaic.columns({ mosaic: nodeOf(dock).id, columns: 6 }));
    await until(() => notes.includes('6 columns, 4 fit now'));
    await frames();
    await openGroupMenu('meters');
    await userEvent.click(item('Grid'));
    await userEvent.click(item('Columns'));
    expect(item('6 columns, 4 fit now').getAttribute('aria-checked')).toBe('true');
    await userEvent.keyboard('{Escape}{Escape}{Escape}');
  });

  it('in and out: from a separator and from a group; focus never falls to the page', async () => {
    const { dock, notes } = setup();
    await frames();
    const sep = q('[data-tsl="separator"][data-axis="inline"]');
    sep.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await userEvent.click(item('Arrange as grid'));
    await until(() => notes.includes('3 groups in a grid'));
    await frames(6);
    expect(nodeOf(dock).children).toEqual(['side', 'docs', 'bottom']);
    expect(document.activeElement).toBe(tab('explorer'));
    await userEvent.click(q('[data-tsl="group-menu"]', group('side')));
    await userEvent.click(item('Grid'));
    await userEvent.click(item('Change grid to splits'));
    await until(() => notes.includes('Grid changed to splits'));
    await frames(6);
    expect(nodeOf(dock)).toBeUndefined();
    // Back to the button that opened the menu, or in Safari to the tab.
    expect(group('side').contains(document.activeElement)).toBe(true);
    await userEvent.click(q('[data-tsl="group-menu"]', group('side')));
    expect(items()).toContain('Arrange as grid');
    await userEvent.keyboard('{Escape}');
  });

  it('a group maximized inside a split inside another fills the whole root', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.group.maximize({ group: 'docs' }));
    await frames();
    const r = group('docs').getBoundingClientRect();
    const root = q('.tsl-root').getBoundingClientRect();
    expect([r.width, r.height]).toEqual([root.width, root.height]);
  });

  it('undo with focus on a separator of the grid it takes away goes to the group before it', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.mosaic.arrange({ node: Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'split' && n.axis === 'inline')?.id as string }));
    await frames();
    (seps('column')[0] as HTMLElement).focus();
    dock.dispatch(cmd.history.undo());
    await frames();
    expect(document.activeElement).toBe(tab('explorer'));
  });

  it('«Move…»: before each group and at the end, each place previewed on its side', async () => {
    const { dock, notes } = grid(NAMES.slice(0, 3));
    await frames();
    tab('meters').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await userEvent.click(item('Move…'));
    await userEvent.click(item('In the grid'));
    expect(items()).toEqual(['Before Mixer', 'At the end']);
    const p = q('[data-tsl="preview"]').getBoundingClientRect();
    expect(Math.abs(p.left - box('mixer').left)).toBeLessThan(1);
    expect(Math.abs(p.width - box('mixer').width / 2)).toBeLessThan(1);
    await userEvent.click(item('At the end'));
    await until(() => notes.includes('Meters, row 1, column 3'));
    expect(nodeOf(dock).children).toEqual(['g-scope', 'g-mixer', 'g-meters']);
    await until(() => document.activeElement === tab('meters'));
  });

  it('a grid beside another part has a name of its own', async () => {
    const layout: FactoryLayout = {
      id: 'part',
      main: build.split('inline', [3, build.mosaic({ columns: 2 }, build.tabs(['meters'], { id: 'g-meters' }), build.tabs(['scope'], { id: 'g-scope' }), build.tabs(['mixer'], { id: 'g-mixer' }))], [1, build.tabs(['notes'], { id: 'g-notes' })]),
    };
    const { dock } = setup({ types: TYPES, layouts: [layout] });
    await frames();
    const sep = [...document.querySelectorAll<HTMLElement>('[data-tsl="separator"]:not([data-tsl-track])')][0] as HTMLElement;
    expect(sep.getAttribute('aria-label')).toBe('Resize Grid with Meters, Scope and 1 more and Notes');
    // A maximized group fills the root, not only the grid.
    dock.dispatch(cmd.group.maximize({ group: 'g-scope' }));
    await frames();
    expect(Math.round(box('scope').width)).toBe(1000);
  });

  it('locked: nothing changes and the menu says why; the automatic number still follows the width', async () => {
    const { dock, container, notes } = grid(NAMES, { columns: 'auto' });
    await frames();
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    await openGroupMenu('meters');
    await userEvent.click(item('Grid'));
    expect(item('Change grid to splits').getAttribute('aria-disabled')).toBe('true');
    item('Move right').click();
    await until(() => notes.includes('The layout is locked'));
    await userEvent.keyboard('{Escape}{Escape}');
    container.style.width = '500px';
    await until(() => dock.mosaic(nodeOf(dock).id)?.inline.sizes.length === 2);
  });

  it('a step the app stops says so', async () => {
    const { dock, notes } = grid(NAMES, { columns: 3 }, { intercept: (c: { type: string }) => c.type !== 'mosaic.swap' } as Partial<DockOptions>);
    await frames();
    await openGroupMenu('meters');
    await userEvent.click(item('Grid'));
    await userEvent.click(item('Move down'));
    await until(() => notes.includes('The app did not allow it'));
    expect(nodeOf(dock).children[0]).toBe('g-meters');
  });

  it('in the fixed presentation it resizes and collapses, with no «Grid» menu', async () => {
    grid(NAMES, { columns: 3 }, { layouts: [{ ...gridOf(NAMES, { columns: 3 }), presentation: 'fixed' }] });
    await frames();
    await openGroupMenu('meters');
    expect(items()).not.toContain('Grid');
    expect(items()).not.toContain('Arrange as grid');
    await userEvent.keyboard('{Escape}');
    await until(() => group('g-meters').contains(document.activeElement));
    (seps('column')[0] as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(strips().length).toBe(1);
  });

  it('the shortcuts an app or a user gives open the submenus and arrange', async () => {
    const { dock } = grid();
    dock.dispatch(cmd.prefs.set({ prefs: { shortcuts: { 'mosaic.columns': ['Dock+KeyC'], 'mosaic.swap': ['Dock+KeyG'] } } } as never));
    await frames();
    tab('scope').focus();
    await userEvent.keyboard('{Alt>}{Shift>}c{/Shift}{/Alt}');
    expect(items()[0]).toBe('Automatic');
    await userEvent.keyboard('{Escape}');
    await frames(4);
    await userEvent.keyboard('{Alt>}{Shift>}g{/Shift}{/Alt}');
    expect(items()).toEqual(['Move left', 'Move right', 'Move up', 'Move down']);
    await userEvent.keyboard('{Escape}');
  });
});

describe('grid: dragging', () => {
  const header = (name: string): { x: number; y: number } => {
    const r = tab(name).getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  };
  const cell = (side: string): { x: number; y: number } => {
    const r = q(`.tsl-compass:not(.tsl-compass-edges) .tsl-compass-cell[data-side="${side}"]`).getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  };
  const middle = (name: string): { x: number; y: number } => ({ x: Math.round(box(name).left + box(name).width / 2), y: Math.round(box(name).top + box(name).height / 2) });

  it('the compass puts it before or after a cell, or inside its group', async () => {
    const { dock, notes } = grid();
    await frames();
    const s = header('meters');
    await mouse([{ type: 'down', ...s }, { type: 'move', ...middle('clock'), n: 6 }]);
    await frames();
    const sides = [...document.querySelectorAll<HTMLElement>('.tsl-compass:not(.tsl-compass-edges) .tsl-compass-cell')].map((c) => c.dataset.side);
    expect(sides).toEqual(['center', 'inline-end', 'inline-start']);
    const to = cell('inline-end');
    await mouse([{ type: 'move', ...to, n: 3 }]);
    const p = q('[data-tsl="preview"]').getBoundingClientRect();
    expect(Math.abs(p.right - box('clock').right)).toBeLessThan(1);
    await mouse([{ type: 'up', ...to }]);
    await frames(4);
    expect(nodeOf(dock).children.map((c) => c.slice(2))).toEqual(['scope', 'mixer', 'notes', 'clock', 'meters', 'map']);
    await until(() => notes.includes('Meters, row 2, column 2'));
    expect(document.activeElement).toBe(tab('meters'));
  });

  it('with one column the sides are above and below', async () => {
    const { dock } = grid(NAMES.slice(0, 3), { columns: 1 });
    await frames();
    await mouse([{ type: 'down', ...header('meters') }, { type: 'move', ...middle('mixer'), n: 6 }]);
    await frames();
    const to = cell('block-end');
    await mouse([{ type: 'move', ...to, n: 3 }, { type: 'up', ...to }]);
    await frames(4);
    expect(nodeOf(dock).children).toEqual(['g-scope', 'g-mixer', 'g-meters']);
  });

  it('near the edge of a grid that scrolls, it scrolls; Escape stops it', async () => {
    const tall = NAMES.map((n) => type(n, { min: 250 }));
    grid(NAMES, { columns: 2 }, { types: tall }, {}, { width: 600, height: 400 });
    await frames();
    const m = q('[data-tsl="mosaic"]');
    const b = m.getBoundingClientRect();
    const s = header('meters');
    await mouse([{ type: 'down', ...s }, { type: 'move', x: Math.round(b.left + 100), y: Math.round(b.bottom - 6), n: 6 }]);
    await until(() => m.scrollTop > 60, 60);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await mouse([{ type: 'up', x: Math.round(b.left + 100), y: Math.round(b.bottom - 6) }]);
    const at = m.scrollTop;
    await frames(6);
    expect(m.scrollTop).toBe(at);
  });
});

describe('grid: places', () => {
  it('in a floating window it counts the columns of what is seen', async () => {
    const layout: FactoryLayout = {
      id: 'float',
      main: build.tabs(['map'], { id: 'g-map' }),
      floating: [{ rect: { x: 40, y: 40, width: 620, height: 300 }, node: build.mosaic({}, build.tabs(['meters'], { id: 'g-meters' }), build.tabs(['scope'], { id: 'g-scope' })) }],
    };
    const { dock } = setup({ types: TYPES, layouts: [layout] });
    await frames(6);
    expect(box('scope').top).toBe(box('meters').top);
    const id = nodeOf(dock).id;
    const body = q('.tsl-float-body').getBoundingClientRect();
    expect(dock.state.view.spaces[id]).toEqual({ inline: Math.round(body.width), block: Math.round(body.height) });
  });

  it('printing: every panel seen prints, as blocks; a collapsed column does not', async () => {
    const { dock, container } = grid();
    await frames();
    dock.dispatch(cmd.size.collapse({ node: 'g-meters' }));
    await frames();
    window.dispatchEvent(new Event('beforeprint'));
    expect(container.querySelectorAll('[data-tsl-print]').length).toBe(4);
    window.dispatchEvent(new Event('afterprint'));
  });

  it('a panel opened takes a cell of its own at the end', async () => {
    const { dock, notes } = grid(NAMES.slice(0, 5));
    await frames();
    tab('meters').focus();
    dock.dispatch(cmd.panel.open({ panelType: 'map' }));
    await until(() => notes.some((n) => /^Map opened, row 2, column 3$/.test(n)));
    await frames();
    expect(nodeOf(dock).children.length).toBe(6);
  });
});

