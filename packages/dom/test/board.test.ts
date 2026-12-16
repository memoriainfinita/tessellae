// SPDX-License-Identifier: GPL-3.0-or-later
/** The board (`diseno-presentaciones.md`, 8). */
import axe from 'axe-core';
import { activeLayout, build, cmd, type Cell, type FactoryLayout, type GridNode, type TabsNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, server, userEvent } from 'vitest/browser';
import type { Step } from './commands.ts';
import type { DomPanelType } from '../src/index.ts';
import { frames, q, setup, TYPES, until } from './helpers.ts';

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);
const touch = (steps: Step[]): Promise<void> => commands.touch(steps, window.innerWidth);
const isChromium = server.browser === 'chromium';

const BOARD: FactoryLayout = {
  id: 'board',
  presentation: 'board',
  main: build.board(
    {},
    [{ col: 0, row: 0, cols: 4, rows: 1 }, 'explorer'],
    [{ col: 4, row: 0, cols: 4, rows: 1 }, 'outline'],
    [{ col: 8, row: 0, cols: 4, rows: 2 }, 'terminal'],
  ),
};

/** The same board with a floating window, to bring a tab in from outside. */
const WITH_FLOAT: FactoryLayout = {
  ...BOARD,
  id: 'board-float',
  main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'explorer']),
  floating: [{ rect: { x: 600, y: 300, width: 300, height: 200 }, node: build.tabs(['outline', 'terminal'], { id: 'fl' }) }],
};

const boardSetup = (layout: FactoryLayout = BOARD, size?: { width: number; height: number }) => setup({ layouts: [layout] }, {}, size);

const handle = (name: string): HTMLButtonElement => q<HTMLButtonElement>(`[data-tsl="widget-handle"][aria-label="Move ${name}"]`);
const widget = (name: string): HTMLElement => handle(name).closest<HTMLElement>('[data-tsl-widget]') as HTMLElement;

function grid(dock: ReturnType<typeof setup>['dock']): GridNode {
  return Object.values(activeLayout(dock.state).nodes).find((n): n is GridNode => n.kind === 'grid') as GridNode;
}

function cellOf(dock: ReturnType<typeof setup>['dock'], instance: string): Cell | undefined {
  const l = activeLayout(dock.state);
  const g = grid(dock);
  const k = g.children.findIndex((c) => (l.nodes[c] as TabsNode).children.some((p) => (l.nodes[p] as { instance?: string }).instance === instance));
  return g.cells[k];
}

const key = (k: string, opts: KeyboardEventInit = {}): boolean =>
  (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts }));

const center = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
};

describe('board', () => {
  it('paints widgets as named groups with a handle, a name and a menu; no tabs; no axe violations', async () => {
    const { container } = boardSetup();
    await frames(3);
    q('[data-tsl="board"]');
    const names = [...container.querySelectorAll<HTMLElement>('[data-tsl-widget]')].map((w) => document.getElementById(w.getAttribute('aria-labelledby') ?? '')?.textContent);
    expect(names).toEqual(['Explorer', 'Outline', 'Terminal']);
    expect(widget('Outline').getAttribute('role')).toBe('group');
    expect(handle('Outline').getAttribute('aria-pressed')).toBe('false');
    expect(handle('Outline').getAttribute('aria-description')).toBe('column 5, row 1, 4 by 1');
    expect(q('[data-tsl="group-menu"]', widget('Outline')).getAttribute('aria-label')).toBe('Outline menu');
    expect(container.querySelectorAll('[role="tab"]:not([hidden] *)').length).toBe(0);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });

  it('the DOM follows reading order, and so does F6', async () => {
    const { container } = boardSetup({
      ...BOARD,
      main: build.board({}, [{ col: 8, row: 0, cols: 4, rows: 1 }, 'terminal'], [{ col: 0, row: 1, cols: 4, rows: 1 }, 'outline'], [{ col: 0, row: 0, cols: 4, rows: 1 }, 'explorer']),
    });
    await frames(3);
    const order = [...container.querySelectorAll('[data-tsl="widget-handle"]')].map((h) => h.getAttribute('aria-label'));
    expect(order).toEqual(['Move Explorer', 'Move Terminal', 'Move Outline']);
    handle('Explorer').focus();
    key('F6');
    await frames(2);
    expect(document.activeElement).toBe(handle('Terminal'));
    key('F6');
    await frames(2);
    expect(document.activeElement).toBe(handle('Outline'));
  });

  it('move mode: arrows move, Shift and arrows resize, each step said with who went down; Escape puts all back', async () => {
    const { dock, notes } = boardSetup();
    await frames(3);
    handle('Explorer').focus();
    handle('Explorer').click();
    await frames(1);
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('true');
    expect(notes.at(-1)).toContain('Moving Explorer');
    key('ArrowRight');
    await frames(2);
    expect(cellOf(dock, 'explorer')).toEqual({ col: 1, row: 0, cols: 4, rows: 1 });
    expect(cellOf(dock, 'outline')).toEqual({ col: 4, row: 1, cols: 4, rows: 1 });
    await until(() => notes.includes('Explorer, column 2, row 1, 4 by 1, Outline moved down'));
    key('ArrowRight', { shiftKey: true });
    await frames(2);
    expect(cellOf(dock, 'explorer')).toEqual({ col: 1, row: 0, cols: 5, rows: 1 });
    expect(document.activeElement).toBe(handle('Explorer'));
    // With the handle's tooltip shown, the first Escape is the tooltip's (hueco 19).
    if (document.querySelector('.tsl-tooltip:popover-open')) {
      key('Escape');
      await frames(1);
      expect(cellOf(dock, 'explorer')).toEqual({ col: 1, row: 0, cols: 5, rows: 1 });
      expect(handle('Explorer').getAttribute('aria-pressed')).toBe('true');
    }
    key('Escape');
    await frames(2);
    expect(cellOf(dock, 'explorer')).toEqual({ col: 0, row: 0, cols: 4, rows: 1 });
    expect(cellOf(dock, 'outline')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('false');
    await until(() => notes.some((n) => n.includes('Explorer back where it was')));
  });

  it('a batch of steps is one history step; Tab releases the handle and keeps them', async () => {
    const { dock } = boardSetup();
    await frames(3);
    handle('Explorer').focus();
    handle('Explorer').click();
    key('ArrowDown');
    key('ArrowDown');
    await frames(2);
    expect(cellOf(dock, 'explorer')?.row).toBe(2);
    handle('Explorer').blur();
    await frames(1);
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('false');
    dock.dispatch({ type: 'history.undo' });
    await frames(2);
    expect(cellOf(dock, 'explorer')?.row).toBe(0);
  });

  it('undo with the handle pressed releases it first, then undoes the steps', async () => {
    const { dock } = boardSetup();
    await frames(3);
    handle('Explorer').focus();
    handle('Explorer').click();
    key('ArrowDown');
    await frames(2);
    expect(cellOf(dock, 'explorer')?.row).toBe(1);
    key('Z', { altKey: true, shiftKey: true, code: 'KeyZ' });
    await frames(2);
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('false');
    expect(cellOf(dock, 'explorer')?.row).toBe(0);
  });

  it('at the edge a step is refused and said why; the menu shows it off', async () => {
    const { notes } = boardSetup();
    await frames(3);
    handle('Explorer').focus();
    handle('Explorer').click();
    key('ArrowLeft');
    await until(() => notes.some((n) => n.includes('Explorer is at the left edge')));
    handle('Explorer').click();
    q<HTMLButtonElement>('[data-tsl="group-menu"]', widget('Explorer')).click();
    await until(() => !!document.querySelector('[role="menu"]'));
    const items = [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')];
    const item = (t: string): HTMLElement | undefined => items.find((i) => i.textContent?.startsWith(t));
    expect(item('Move left')?.getAttribute('aria-disabled')).toBe('true');
    expect(item('Move up')?.getAttribute('aria-disabled')).toBe('true');
    expect(item('Move right')?.getAttribute('aria-disabled')).not.toBe('true');
    expect(item('Remove from board')).toBeTruthy();
  });

  it('the menu steps a cell at a time, and stays open', async () => {
    const { dock } = boardSetup();
    await frames(3);
    q<HTMLButtonElement>('[data-tsl="group-menu"]', widget('Terminal')).click();
    await until(() => !!document.querySelector('[role="menu"]'));
    const item = (t: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((i) => i.textContent?.startsWith(t)) as HTMLElement;
    item('Move down').click();
    await frames(2);
    expect(cellOf(dock, 'terminal')).toEqual({ col: 8, row: 1, cols: 4, rows: 2 });
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    item('Narrower').click();
    await frames(2);
    expect(cellOf(dock, 'terminal')?.cols).toBe(3);
  });

  it('a locked layout: the handle says so and nothing moves', async () => {
    const { dock, notes } = boardSetup();
    await frames(3);
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames(2);
    handle('Explorer').focus();
    handle('Explorer').click();
    await frames(1);
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('false');
    await until(() => notes.some((n) => /locked/i.test(n)));
  });

  it('dragging the handle moves the widget to the cell under the pointer, in one step', async () => {
    const { dock } = boardSetup();
    await frames(3);
    const from = center(handle('Explorer'));
    const board = q('[data-tsl="board"]').getBoundingClientRect();
    const to = { x: Math.round(board.left + board.width * 0.55), y: Math.round(from.y + 200) };
    await mouse([{ type: 'down', ...from }, { type: 'move', ...to, n: 8 }]);
    await frames(2);
    expect(q('[data-tsl="board-drop"]').hidden).toBe(false);
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    const c = cellOf(dock, 'explorer') as Cell;
    expect(c.row).toBeGreaterThan(0);
    expect(c.col).toBeGreaterThan(0);
    expect(q('[data-tsl="board-drop"]').hidden).toBe(true);
  });

  it('near its bottom edge the board scrolls while dragging, and the widget lands where it is seen', async () => {
    const { dock } = boardSetup({ ...BOARD, main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'explorer'], [{ col: 8, row: 0, cols: 4, rows: 6 }, 'terminal']) }, { width: 1000, height: 220 });
    await frames(4);
    const board = q('[data-tsl="board"]');
    expect(board.scrollHeight).toBeGreaterThan(board.clientHeight + 40);
    const r = board.getBoundingClientRect();
    const from = center(handle('Explorer'));
    const to = { x: from.x, y: Math.round(r.bottom - 5) };
    await mouse([{ type: 'down', ...from }, { type: 'move', ...to, n: 8 }]);
    await until(() => board.scrollTop > 40, 60);
    await until(() => board.scrollTop >= board.scrollHeight - board.clientHeight - 1, 200);
    await frames(2);
    const drop = q('[data-tsl="board-drop"]').getBoundingClientRect();
    expect(drop.top).toBeLessThan(to.y);
    expect(drop.bottom).toBeGreaterThan(to.y - 60);
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    // Only the rows 0 to 2 are in view without scrolling.
    expect((cellOf(dock, 'explorer') as Cell).row).toBeGreaterThan(3);
  });

  it('the corner changes the size, on release when the preference says so', async () => {
    const { dock } = boardSetup();
    dock.dispatch(cmd.prefs.set({ prefs: { resize: 'release' } }));
    await frames(3);
    const corner = q('[data-tsl="widget-resize"]', widget('Explorer')).getBoundingClientRect();
    const p = { x: Math.round(corner.left + 4), y: Math.round(corner.top + 4) };
    const to = { x: p.x + 180, y: p.y + 100 };
    await mouse([{ type: 'down', ...p }, { type: 'move', ...to, n: 8 }]);
    await frames(2);
    expect(cellOf(dock, 'explorer')).toEqual({ col: 0, row: 0, cols: 4, rows: 1 });
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    const c = cellOf(dock, 'explorer') as Cell;
    expect(c.cols).toBeGreaterThan(4);
    expect(c.rows).toBeGreaterThan(1);
  });

  it('a tab from a floating window dropped on the board becomes a widget in that cell', async () => {
    const { dock } = boardSetup(WITH_FLOAT);
    await frames(3);
    const t = q('[role="tab"][data-tsl-instance="outline"]');
    const from = center(t);
    const board = q('[data-tsl="board"]').getBoundingClientRect();
    const to = { x: Math.round(board.left + 60), y: Math.round(board.top + 300) };
    await mouse([{ type: 'down', ...from }, { type: 'move', ...to, n: 10 }]);
    await frames(2);
    expect(q('[data-tsl="board-drop"]').hidden).toBe(false);
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    const c = cellOf(dock, 'outline') as Cell;
    expect(c).toBeTruthy();
    expect(c.col).toBe(0);
    expect(c.row).toBeGreaterThan(0);
  });

  it('removed and opened again from the menu, a widget comes back to its cell; focus goes to the next one', async () => {
    const { dock, container } = boardSetup();
    await frames(3);
    q<HTMLButtonElement>('[data-tsl="group-menu"]', widget('Outline')).click();
    await until(() => !!document.querySelector('[role="menu"]'));
    ([...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((i) => i.textContent?.startsWith('Remove from board')) as HTMLElement).click();
    await frames(3);
    expect(document.activeElement).toBe(handle('Terminal'));
    expect(widget('Terminal')).toBeTruthy();
    expect(container.querySelectorAll('[data-tsl-widget]:not([data-tsl-gone])').length).toBe(2);
    q<HTMLButtonElement>('[data-tsl="group-menu"]', widget('Explorer')).click();
    await until(() => !!document.querySelector('[role="menu"]'));
    ([...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((i) => i.textContent?.startsWith('Open panel on the board')) as HTMLElement).click();
    await until(() => document.querySelectorAll('[role="menu"]').length > 1);
    ([...document.querySelectorAll<HTMLElement>('[role="menu"]:last-of-type [role^="menuitem"]')].find((i) => i.textContent === 'Outline') as HTMLElement).click();
    await frames(3);
    expect(cellOf(dock, 'outline')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    await until(() => document.activeElement === handle('Outline'));
  });

  it('right to left: the right arrow moves toward the start', async () => {
    const { dock, container } = boardSetup();
    container.dir = 'rtl';
    await frames(3);
    handle('Outline').focus();
    handle('Outline').click();
    key('ArrowRight');
    await frames(2);
    expect(cellOf(dock, 'outline')?.col).toBe(3);
  });

  it('narrow: widgets go one under another, and moving is off with its reason', async () => {
    const wide = (c: Cell): Cell => ({ ...c, col: c.col * 2, cols: c.cols * 2 });
    const { container, notes } = boardSetup(
      { ...BOARD, main: build.board({ columns: 24 }, [wide({ col: 0, row: 0, cols: 4, rows: 1 }), 'explorer'], [wide({ col: 4, row: 0, cols: 4, rows: 1 }), 'outline'], [wide({ col: 8, row: 0, cols: 4, rows: 2 }), 'terminal']) },
      { width: 700, height: 600 },
    );
    await frames(4);
    await until(() => q('[data-tsl="board"]').hasAttribute('data-tsl-stacked'));
    const tops = [...container.querySelectorAll<HTMLElement>('[data-tsl-widget]')].map((w) => Math.round(w.getBoundingClientRect().top));
    expect(tops[1]).toBeGreaterThan(tops[0] as number);
    expect(tops[2]).toBeGreaterThan(tops[1] as number);
    handle('Explorer').focus();
    handle('Explorer').click();
    await frames(1);
    expect(handle('Explorer').getAttribute('aria-pressed')).toBe('false');
    expect(notes.length).toBeGreaterThan(0);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => x.id)).toEqual([]);
  });

  it('a tab shortcut on a widget does nothing and says there are no tabs', async () => {
    const { dock, notes } = boardSetup();
    await frames(3);
    handle('Outline').focus();
    const before = JSON.stringify(activeLayout(dock.state));
    key('!', { altKey: true, shiftKey: true, code: 'Digit1' });
    await until(() => notes.includes('A widget has no tabs'));
    expect(JSON.stringify(activeLayout(dock.state))).toBe(before);
  });

  it('F2 on the handle renames, when the panel allows it', async () => {
    const { dock } = boardSetup({ ...BOARD, main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'editor']) });
    await frames(3);
    const h = q<HTMLButtonElement>('[data-tsl="widget-handle"]');
    h.focus();
    await userEvent.keyboard('{F2}');
    const input = q<HTMLInputElement>('[data-tsl="rename"]');
    input.value = 'Draft';
    await userEvent.keyboard('{Enter}');
    await frames(2);
    expect(Object.values(dock.state.doc.instances).some((i) => i.title === 'Draft')).toBe(true);
  });
});

describe('board and live content', () => {
  it('a widget moved past another in reading order keeps its iframe loaded, where moveBefore() exists', async () => {
    if (typeof (Element.prototype as Element & { moveBefore?: unknown }).moveBefore !== 'function') return;
    let loads = 0;
    const FRAME: DomPanelType = {
      id: 'frame',
      name: 'Frame',
      single: true,
      create: (ctx) => {
        const f = ctx.host.ownerDocument.createElement('iframe');
        f.title = 'Frame content';
        f.srcdoc = '<p>hi</p>';
        f.addEventListener('load', () => loads++);
        ctx.host.append(f);
      },
    };
    const L: FactoryLayout = { id: 'b', presentation: 'board', main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'frame'], [{ col: 4, row: 0, cols: 4, rows: 1 }, 'explorer']) };
    const { dock } = setup({ types: [...TYPES, FRAME], layouts: [L] });
    await until(() => loads === 1);
    handle('Frame').focus();
    handle('Frame').click();
    key('ArrowDown');
    await frames(5);
    expect(cellOf(dock, 'frame')?.row).toBe(1);
    expect(document.activeElement).toBe(handle('Frame'));
    expect(loads).toBe(1);
  });
});

describe.runIf(isChromium)('board with a finger (Chromium, CDP)', () => {
  it('the handle drags without the hold', async () => {
    const { dock } = boardSetup();
    await frames(3);
    const from = center(handle('Explorer'));
    const to = { x: from.x + 10, y: from.y + 220 };
    await touch([{ type: 'down', ...from }, { type: 'move', ...to, n: 8 }, { type: 'up', ...to }]);
    await frames(3);
    expect((cellOf(dock, 'explorer') as Cell).row).toBeGreaterThan(0);
  });
});
