// SPDX-License-Identifier: GPL-3.0-or-later
// Pointer and touch drag (`docs/diseno-arrastre.md`).
import { activeLayout, cmd, panelNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, server } from 'vitest/browser';
import type { Step } from './commands.ts';
import { frames, group, q, setup as base, tab, until, WIDE_SIDE } from './helpers.ts';

/** Every drag here points at the side group's tabs: room for them in any font. */
const setup: typeof base = (extra = {}, mount = {}, size) => base({ layouts: [WIDE_SIDE], ...extra }, mount, size);

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);
const touch = (steps: Step[]): Promise<void> => commands.touch(steps, window.innerWidth);
const center = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const order = (g: string): string[] => [...group(g).querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.dataset.tslInstance as string);
const width = (id: string): number => group(id).getBoundingClientRect().width;
const sep = (): HTMLElement => q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
const isChromium = server.browser === 'chromium';

describe('separator drag with the pointer', () => {
  it('live: resizes while moving, one undo step for the whole drag', async () => {
    const { dock } = setup();
    await frames(2);
    const before = width('side');
    const s = center(sep());
    await mouse([{ type: 'down', ...s }, { type: 'move', x: s.x + 30, y: s.y, n: 3 }]);
    await frames(3);
    const mid = width('side');
    expect(mid).toBeGreaterThan(before + 10);
    await mouse([{ type: 'move', x: s.x + 80, y: s.y, n: 3 }, { type: 'up', x: s.x + 80, y: s.y }]);
    await frames(3);
    expect(width('side')).toBeGreaterThan(mid + 20);
    dock.dispatch(cmd.history.undo());
    await frames(2);
    expect(Math.abs(width('side') - before)).toBeLessThan(2);
    expect(dock.history.canUndo()).toBe(false);
  });

  it('Escape puts the size back and leaves no undo step', async () => {
    const { dock, container } = setup();
    await frames(2);
    const before = width('side');
    const s = center(sep());
    await mouse([{ type: 'down', ...s }, { type: 'move', x: s.x + 60, y: s.y, n: 3 }]);
    await frames(3);
    expect(width('side')).toBeGreaterThan(before + 20);
    expect(container.querySelector('.tsl-dock')?.hasAttribute('data-tsl-dragging') ?? container.hasAttribute('data-tsl-dragging')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await mouse([{ type: 'up', x: s.x + 60, y: s.y }]);
    await frames(3);
    expect(Math.abs(width('side') - before)).toBeLessThan(2);
    expect(dock.history.canUndo()).toBe(false);
  });

  it('on release: a dashed line follows, the size changes when let go', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.prefs.set({ prefs: { resize: 'release' } }));
    await frames(2);
    const before = width('side');
    const s = center(sep());
    await mouse([{ type: 'down', ...s }, { type: 'move', x: s.x + 70, y: s.y, n: 3 }]);
    await frames(2);
    expect(Math.abs(width('side') - before)).toBeLessThan(2);
    const line = q('.tsl-resize-line');
    expect(Math.abs(line.getBoundingClientRect().left - (s.x + 70))).toBeLessThan(3);
    await mouse([{ type: 'up', x: s.x + 70, y: s.y }]);
    await frames(3);
    expect(document.querySelector('.tsl-resize-line')).toBeNull();
    expect(width('side')).toBeGreaterThan(before + 50);
  });

  it('a plain click on the separator does not resize', async () => {
    const { dock } = setup();
    await frames(2);
    const before = width('side');
    const s = center(sep());
    await mouse([{ type: 'down', ...s }, { type: 'up', ...s }]);
    await frames(2);
    expect(Math.abs(width('side') - before)).toBeLessThan(2);
    expect(dock.history.canUndo()).toBe(false);
  });
});

describe('tab drag with the mouse', () => {
  it('a click under 4 px activates and does not drag', async () => {
    setup();
    await frames(2);
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 2, y: p.y }, { type: 'up', x: p.x + 2, y: p.y }]);
    await frames(2);
    expect(tab('outline').getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('.tsl-ghost')).toBeNull();
  });

  it('dropping on the centre of another group moves the tab there, with a copy and a preview on the way', async () => {
    const { dock } = setup();
    await frames(2);
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y + 10, n: 3 }]);
    await frames(1);
    expect(q('.tsl-ghost').textContent).toBe('Outline');
    const target = center(group('bottom'));
    await mouse([{ type: 'move', ...target, n: 5 }]);
    await frames(2);
    const cell = q('.tsl-compass-cell[data-side="center"]');
    expect(cell.hasAttribute('data-on')).toBe(true);
    expect(q('.tsl-preview').hidden).toBe(false);
    await mouse([{ type: 'up', ...target }]);
    await frames(3);
    expect(order('bottom')).toContain('outline');
    expect(document.querySelector('.tsl-ghost, .tsl-compass-cell')).toBeNull();
    expect(q('.tsl-preview').hidden).toBe(true);
    expect(document.activeElement).toBe(tab('outline'));
    dock.dispatch(cmd.history.undo());
    await frames(2);
    expect(order('side')).toContain('outline');
  });

  it('a compass side splits the group beside it', async () => {
    const { dock } = setup();
    await frames(2);
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y, n: 3 }]);
    const target = center(group('bottom'));
    await mouse([{ type: 'move', ...target, n: 4 }]);
    await frames(2);
    const right = q('.tsl-compass-cell[data-side="inline-end"]:not([data-edge])');
    const r = center(right);
    await mouse([{ type: 'move', ...r, n: 2 }]);
    await frames(1);
    expect(right.hasAttribute('data-on')).toBe(true);
    await mouse([{ type: 'up', ...r }]);
    await frames(3);
    const l = activeLayout(dock.state);
    const g = l.nodes[panelNode(l, 'outline')?.parent ?? ''];
    const parent = g?.parent ? l.nodes[g.parent] : undefined;
    expect(parent?.kind).toBe('split');
    expect(parent?.kind === 'split' && parent.children).toContain('bottom');
  });

  it('only valid targets are drawn: the own group of a single tab offers no centre', async () => {
    setup();
    await frames(2);
    const p = center(tab('terminal'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 10, y: p.y - 20, n: 3 }]);
    await mouse([{ type: 'move', ...center(group('bottom')), n: 3 }]);
    await frames(2);
    expect(document.querySelector('.tsl-compass:not(.tsl-compass-edges) .tsl-compass-cell[data-side="center"]')).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await mouse([{ type: 'up', ...center(group('bottom')) }]);
  });

  it('in its own strip, a line marks the place and the drop reorders', async () => {
    setup();
    await frames(2);
    expect(order('side')).toEqual(['explorer', 'outline']);
    const from = center(tab('explorer'));
    const end = tab('outline').getBoundingClientRect();
    const to = { x: end.right - 3, y: from.y };
    await mouse([{ type: 'down', ...from }, { type: 'move', x: from.x + 10, y: from.y, n: 2 }, { type: 'move', ...to, n: 4 }]);
    await frames(2);
    expect(document.querySelector('.tsl-insert')).not.toBeNull();
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    expect(order('side')).toEqual(['outline', 'explorer']);
  });

  it('into another strip at a place', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.panel.open({ panelType: 'editor' }));
    dock.dispatch(cmd.panel.open({ panelType: 'editor' }));
    await frames(3);
    const docs = order('docs');
    expect(docs.length).toBe(2);
    const from = center(tab('outline'));
    const first = tab(docs[0] as string).getBoundingClientRect();
    const to = { x: first.left + 4, y: first.top + first.height / 2 };
    await mouse([{ type: 'down', ...from }, { type: 'move', x: from.x + 10, y: from.y, n: 2 }, { type: 'move', ...to, n: 5 }]);
    await frames(2);
    expect(document.querySelector('.tsl-insert')).not.toBeNull();
    await mouse([{ type: 'up', ...to }]);
    await frames(3);
    expect(order('docs')[0]).toBe('outline');
  });

  it('Escape cancels: nothing moves and the overlays go', async () => {
    const { dock, container } = setup();
    await frames(2);
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y, n: 3 }, { type: 'move', ...center(group('bottom')), n: 3 }]);
    await frames(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await mouse([{ type: 'up', ...center(group('bottom')) }]);
    await frames(2);
    expect(order('side')).toContain('outline');
    expect(container.querySelector('.tsl-ghost, .tsl-compass, .tsl-insert')).toBeNull();
    expect(container.querySelector('[data-tsl-dragging]')).toBeNull();
    expect(dock.history.canUndo()).toBe(false);
  });

  it('panels take no pointer events while dragging, so an iframe cannot swallow the drag', async () => {
    setup();
    await frames(2);
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y, n: 3 }]);
    await frames(1);
    const panels = q('.tsl-panels');
    expect(getComputedStyle(panels).pointerEvents).toBe('none');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await mouse([{ type: 'up', x: p.x + 20, y: p.y }]);
    await frames(1);
    expect(getComputedStyle(panels).pointerEvents).not.toBe('none');
  });

  it('a group drags from the empty part of its header', async () => {
    // Wide enough that the side group's header has room after its tabs.
    const { dock } = setup({}, {}, { width: 1200, height: 600 });
    await frames(2);
    const header = q('.tsl-header', group('side'));
    // The main list: the pinned one is hidden here.
    const list = q('[role="tablist"]:not(.tsl-pinned)', header).getBoundingClientRect();
    const tabs = [...header.querySelectorAll('[role="tab"]')].map((t) => t.getBoundingClientRect().right);
    const x = Math.max(...tabs) + 8;
    expect(x).toBeLessThan(list.right);
    const from = { x, y: list.top + list.height / 2 };
    await mouse([{ type: 'down', ...from }, { type: 'move', x: x + 10, y: from.y + 10, n: 2 }]);
    await frames(1);
    expect(q('.tsl-ghost strong').textContent).toBeTruthy();
    const target = center(group('bottom'));
    await mouse([{ type: 'move', ...target, n: 4 }]);
    await frames(2);
    const r = center(q('.tsl-compass:not(.tsl-compass-edges) .tsl-compass-cell[data-side="block-start"]'));
    await mouse([{ type: 'move', ...r, n: 2 }, { type: 'up', ...r }]);
    await frames(3);
    const l = activeLayout(dock.state);
    const side = l.nodes.side;
    const parent = side?.parent ? l.nodes[side.parent] : undefined;
    expect(parent?.kind === 'split' && parent.axis === 'block' && parent.children.includes('bottom')).toBe(true);
  });
});

describe.runIf(isChromium)('touch (Chromium, CDP)', () => {
  it('moving before the hold scrolls instead of dragging', async () => {
    setup();
    await frames(2);
    const p = center(tab('outline'));
    await touch([{ type: 'down', ...p }, { type: 'move', x: p.x - 40, y: p.y, n: 4 }, { type: 'up', x: p.x - 40, y: p.y }]);
    await frames(2);
    expect(order('side')).toEqual(['explorer', 'outline']);
    expect(document.querySelector('.tsl-ghost')).toBeNull();
  });

  it('hold, then move: the tab drags to another group', async () => {
    setup();
    await frames(2);
    const p = center(tab('outline'));
    const target = center(group('bottom'));
    await touch([{ type: 'down', ...p }, { type: 'wait', n: 420 }, { type: 'move', x: p.x + 20, y: p.y + 20, n: 3 }, { type: 'move', ...target, n: 6 }]);
    await frames(2);
    expect(q('.tsl-compass-cell[data-side="center"]').hasAttribute('data-on')).toBe(true);
    await touch([{ type: 'up', ...target }]);
    await frames(3);
    expect(order('bottom')).toContain('outline');
  });

  it('a finger drags the separator at once', async () => {
    setup();
    await frames(2);
    const before = width('side');
    const s = center(sep());
    await touch([{ type: 'down', ...s }, { type: 'move', x: s.x + 60, y: s.y, n: 4 }, { type: 'up', x: s.x + 60, y: s.y }]);
    await frames(3);
    expect(width('side')).toBeGreaterThan(before + 30);
  });
});

it('the drag waits for the layout lock: a locked layout announces and does not drag', async () => {
  const { dock, notes } = setup();
  dock.dispatch(cmd.layout.lock({ locked: true }));
  await frames(2);
  const p = center(tab('outline'));
  await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 30, y: p.y, n: 3 }, { type: 'up', x: p.x + 30, y: p.y }]);
  await frames(2);
  expect(document.querySelector('.tsl-ghost')).toBeNull();
  await until(() => notes.length > 0);
});
