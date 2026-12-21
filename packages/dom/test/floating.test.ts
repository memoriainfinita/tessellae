// SPDX-License-Identifier: GPL-3.0-or-later
// Floating windows (`docs/diseno-presentaciones.md`, 5).
import axe from 'axe-core';
import { activeLayout, build, cmd, fixedPresentation, groupOf, panelNode, rootOf, zonesPresentation, type DockState, type FactoryLayout, type Rect, type RootNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import type { DomPanelType } from '../src/index.ts';
import type { Step } from './commands.ts';
import { created, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);

const floats = (s: DockState): RootNode[] => {
  const l = activeLayout(s);
  return l.roots.map((r) => l.nodes[r]).filter((r): r is RootNode => r?.kind === 'root' && r.place.type === 'floating');
};
const rectOf = (s: DockState, i = 0): Rect => {
  const r = floats(s)[i];
  if (r?.place.type !== 'floating') throw new Error('no window');
  return r.place.rect;
};
const win = (): HTMLElement => q('[data-tsl="float"]');
const handle = (): HTMLButtonElement => q('[data-tsl="float-handle"]');
const regionName = (el: HTMLElement): string =>
  (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
const menuItem = (label: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((m) => m.textContent?.trim().startsWith(label));
const menuLabels = (): string[] => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].map((m) => m.textContent?.trim() ?? '');
const violations = async (el: Element): Promise<string[]> => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};
const center = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** Float Outline from its tab with the shortcut, and wait for its window. */
async function floatOutline(): Promise<void> {
  tab('outline').focus();
  await userEvent.keyboard('{Alt>}{Shift>}f{/Shift}{/Alt}');
  await until(() => !!document.querySelector('[data-tsl="float"]'));
  // Focus follows the panel after the paint: wait for it before the test moves focus.
  await until(() => document.activeElement === tab('outline'));
  await frames(4);
}

describe('floating windows', () => {
  it('floats a tab with the shortcut: a named region, focus on its tab, announced, no axe violations', async () => {
    const { dock, notes } = setup();
    await floatOutline();
    expect(floats(dock.state)).toHaveLength(1);
    const w = win();
    expect(w.tagName).toBe('SECTION');
    expect(w.getAttribute('role')).toBe('region');
    expect(regionName(w)).toBe('Floating window Outline');
    await until(() => document.activeElement === tab('outline'));
    expect(w.contains(tab('outline'))).toBe(true);
    expect(notes.some((n) => n.includes('in a floating window'))).toBe(true);
    // Not covering the group it came from (decision 11).
    const r = rectOf(dock.state);
    expect(r.width).toBeGreaterThanOrEqual(480);
    expect(await violations(document.body)).toEqual([]);
  });

  it('a group with one tab: the header is the title bar, with handle, Dock, Maximize, menu and Close', async () => {
    setup();
    await floatOutline();
    const g = q('[data-tsl="float"] .tsl-group');
    const header = q('.tsl-header', g);
    expect(q('[data-tsl="titlebar"]').hidden).toBe(true);
    expect(header.contains(handle())).toBe(true);
    expect(handle().getAttribute('aria-label')).toBe('Move Outline window');
    expect(document.getElementById(handle().getAttribute('aria-describedby') ?? '')?.textContent).toContain('Arrow keys');
    expect(q('[data-tsl="float-dock"]').getAttribute('aria-label')).toBe('Dock Outline');
    expect(header.contains(q('[data-tsl="float-max"]'))).toBe(true);
    expect(header.contains(q('[data-tsl="float-close"]'))).toBe(true);
    for (const b of header.querySelectorAll<HTMLElement>('.tsl-winbtn')) {
      const r = b.getBoundingClientRect();
      expect(r.width).toBeGreaterThanOrEqual(24);
      expect(r.height).toBeGreaterThanOrEqual(24);
    }
  });

  it('several groups: a title bar of its own, each group with its header', async () => {
    const { dock } = setup();
    await floatOutline();
    const g = groupOf(activeLayout(dock.state), 'outline')?.id as string;
    dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'beside', node: g, axis: 'inline', side: 'end' } }));
    await until(() => !q('[data-tsl="titlebar"]').hidden);
    const bar = q('[data-tsl="titlebar"]');
    expect(bar.contains(handle())).toBe(true);
    expect(q('[data-tsl="float-title"] > .tsl-visually-hidden').textContent).toBe('Outline, Terminal');
    expect(regionName(win())).toBe('Floating window Outline Terminal');
  });

  it('the handle: arrows move 10 px, Shift resizes, a burst is one history step, the edge is said', async () => {
    const { dock, notes } = setup();
    await floatOutline();
    const before = rectOf(dock.state);
    handle().focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}');
    let r = rectOf(dock.state);
    expect([r.x - before.x, r.y - before.y]).toEqual([20, 10]);
    await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}');
    r = rectOf(dock.state);
    expect([r.width - before.width, r.height - before.height]).toEqual([10, 10]);
    // One step for the whole burst while the handle had focus.
    handle().blur();
    dock.dispatch(cmd.history.undo());
    expect(rectOf(dock.state)).toEqual(before);
    // Against the start edge.
    dock.dispatch(cmd.window.setRect({ root: floats(dock.state)[0]?.id as string, rect: { ...before, x: 0 } }));
    await frames();
    handle().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(notes).toContain('At the edge of the dock');
  });

  it('right to left: arrows move as they point, and Position names physical places', async () => {
    const { dock, container } = setup();
    container.dir = 'rtl';
    await floatOutline();
    const before = rectOf(dock.state);
    handle().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(rectOf(dock.state).x).toBe(before.x + 10);
    const box = win().getBoundingClientRect();
    await userEvent.keyboard('{Enter}');
    await until(() => !!menuItem('Top left'));
    menuItem('Top left')?.click();
    await until(() => win().getBoundingClientRect().left === container.getBoundingClientRect().left);
    expect(win().getBoundingClientRect().top).toBe(container.getBoundingClientRect().top);
    expect(box.width).toBe(win().getBoundingClientRect().width);
  });

  it('Position and Size without dragging, each announced', async () => {
    const { dock, notes, container } = setup();
    await floatOutline();
    handle().focus();
    await userEvent.keyboard('{Enter}');
    await until(() => !!menuItem('Bottom right'));
    expect(menuLabels()).toEqual(['Top left', 'Top', 'Top right', 'Left', 'Centre', 'Right', 'Bottom left', 'Bottom', 'Bottom right']);
    menuItem('Bottom right')?.click();
    await frames();
    const c = container.getBoundingClientRect();
    const w = win().getBoundingClientRect();
    expect(Math.round(w.right)).toBe(Math.round(c.right));
    expect(Math.round(w.bottom)).toBe(Math.round(c.bottom));
    expect(notes).toContain('Outline window: Bottom right');
    const before = rectOf(dock.state);
    q('[data-tsl="float-menu"], .tsl-group[data-tsl-titlebar] .tsl-groupmenu').click();
    await until(() => !!menuItem('Size'));
    menuItem('Size')?.click();
    await until(() => !!menuItem('Smaller'));
    menuItem('Smaller')?.click();
    await frames();
    expect(rectOf(dock.state).width).toBeLessThan(before.width);
    expect(notes.some((n) => /Outline window \d+ by \d+ pixels/.test(n))).toBe(true);
  });

  it('Dock puts it back where it was, and says where', async () => {
    const { dock, notes } = setup();
    await floatOutline();
    q('[data-tsl="float-dock"]').click();
    await until(() => !document.querySelector('[data-tsl="float"]'));
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
    expect(notes.some((n) => n.startsWith('Docked in'))).toBe(true);
    await until(() => group('side').contains(document.activeElement));
  });

  it('fixed with floating on: «Float» in the accordion menu, and Dock back into the stack', async () => {
    const TOOLS: DomPanelType = { id: 'tools', name: 'Tools', single: true, create: () => {} };
    const FIXED: FactoryLayout = {
      id: 'fixed',
      presentation: 'fixed',
      main: build.split('inline', [1, build.stack(['outline', 'tools'])], [3, build.tabs(['explorer'], { id: 'a' })]),
    };
    const { dock } = setup({ types: [...TYPES, TOOLS], layouts: [FIXED], presentations: [{ ...fixedPresentation, floating: true }] });
    await until(() => created.includes('outline'));
    const head = q('[data-tsl="entry"][data-tsl-instance="tools"] .tsl-entry-toggle');
    head.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!menuItem('Float'));
    expect(menuItem('Move…')).toBeUndefined();
    menuItem('Float')?.click();
    await until(() => !!document.querySelector('[data-tsl="float"]'));
    // Only «Dock» in the window menu: nothing moves in fixed.
    q('.tsl-group[data-tsl-titlebar] .tsl-groupmenu').click();
    await until(() => !!menuItem('Dock'));
    expect(menuItem('Dock to')).toBeUndefined();
    menuItem('Dock')?.click();
    await until(() => !document.querySelector('[data-tsl="float"]'));
    expect(q('[data-tsl="entry"][data-tsl-instance="tools"]')).toBeTruthy();
    expect(floats(dock.state)).toEqual([]);
  });

  it('where nothing floats, the shortcut says so', async () => {
    const FIXED: FactoryLayout = { id: 'fixed', presentation: 'fixed', main: build.tabs(['explorer', 'outline'], { id: 'a' }) };
    const { notes } = setup({ layouts: [FIXED] });
    await until(() => created.includes('explorer'));
    tab('explorer').focus();
    await userEvent.keyboard('{Alt>}{Shift>}f{/Shift}{/Alt}');
    expect(notes).toContain('Not available in this layout');
  });

  it('Maximize covers the main root and the other windows; restore brings them back', async () => {
    const { dock } = setup();
    await floatOutline();
    q('[data-tsl="float-max"]').click();
    await until(() => win().hasAttribute('data-tsl-maximized'));
    expect(group('side').hasAttribute('inert')).toBe(true);
    expect(group('bottom').hasAttribute('inert')).toBe(true);
    const w = win().getBoundingClientRect();
    const c = q('.tsl-roots').getBoundingClientRect();
    expect([w.width, w.height]).toEqual([c.width, c.height]);
    expect(dock.readingOrder().map((o) => o.group)).toEqual([groupOf(activeLayout(dock.state), 'outline')?.id]);
    // The window itself stays usable and on top.
    expect(win().hasAttribute('inert')).toBe(false);
    const p = center(win());
    expect(win().contains(document.elementFromPoint(p.x, p.y))).toBe(true);
    q('[data-tsl="float-max"]').click();
    await until(() => !win().hasAttribute('data-tsl-maximized'));
    expect(group('side').hasAttribute('inert')).toBe(false);
  });

  it('focus mode on a window group: the window fills the dock and stays usable', async () => {
    const { dock } = setup();
    await floatOutline();
    dock.dispatch(cmd.group.focusMode({ on: true }));
    await until(() => win().hasAttribute('data-tsl-maximized'));
    expect(win().hasAttribute('inert')).toBe(false);
    expect(group('side').hasAttribute('inert')).toBe(true);
    const p = center(win());
    expect(win().contains(document.elementFromPoint(p.x, p.y))).toBe(true);
  });

  it('a maximized group of the main root stays under the windows (decision 17)', async () => {
    const { dock } = setup();
    await floatOutline();
    dock.dispatch(cmd.group.maximize({ group: 'bottom' }));
    await until(() => group('bottom').hasAttribute('data-tsl-max'));
    expect(win().hasAttribute('inert')).toBe(false);
    const p = center(win());
    expect(win().contains(document.elementFromPoint(p.x, p.y))).toBe(true);
  });

  it('a panel hidden in a window comes back in it from «Open panel» of a main group (gap 4)', async () => {
    const { dock } = setup();
    await floatOutline();
    const root = floats(dock.state)[0]?.id;
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await until(() => !document.querySelector('[data-tsl="float"]'));
    q('.tsl-group[data-tsl-node="bottom"] .tsl-groupmenu').click();
    await until(() => !!menuItem('Open panel'));
    menuItem('Open panel')?.click();
    await until(() => !!menuItem('Outline'));
    menuItem('Outline')?.click();
    await until(() => !!document.querySelector('[data-tsl="float"]'));
    expect(rootOf(activeLayout(dock.state), groupOf(activeLayout(dock.state), 'outline')?.id as string)).toBe(root);
  });

  it('under zones, a window splits freely inside (gap 17)', async () => {
    const ZONES: FactoryLayout = {
      id: 'zones',
      presentation: 'zones',
      main: build.zones({ start: [0.25, build.tabs(['explorer', 'outline'], { id: 's' })], bottom: [0.3, build.tabs(['terminal'], { id: 'b' })], documents: build.tabs([], { id: 'docs', role: 'documents' }) }),
    };
    const { dock } = setup({ layouts: [ZONES], presentations: [{ ...zonesPresentation, floating: true }] });
    await floatOutline();
    const g = groupOf(activeLayout(dock.state), 'outline')?.id as string;
    expect(dock.targets({ instance: 'terminal' }).some((t) => t.kind === 'beside' && t.node === g)).toBe(true);
  });

  it('a press raises a window without a history step', async () => {
    const { dock } = setup();
    await floatOutline();
    tab('terminal').focus();
    await userEvent.keyboard('{Alt>}{Shift>}f{/Shift}{/Alt}');
    await until(() => document.querySelectorAll('[data-tsl="float"]').length === 2);
    await until(() => document.activeElement === tab('terminal'));
    await frames(4);
    const [back] = floats(dock.state);
    const backEl = q(`[data-tsl="float"][data-tsl-window="${back?.id}"]`);
    expect(backEl.hasAttribute('data-tsl-front')).toBe(false);
    const order = [...document.querySelectorAll('[data-tsl="float"]')];
    backEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await until(() => backEl.hasAttribute('data-tsl-front'));
    // Same DOM order: raising moves nothing.
    expect([...document.querySelectorAll('[data-tsl="float"]')]).toEqual(order);
    // Focus raises too.
    const [, front] = floats(dock.state);
    const frontEl = q(`[data-tsl="float"][data-tsl-window="${front?.id}"]`);
    tab('explorer').focus();
    tab('terminal').focus();
    await until(() => frontEl.hasAttribute('data-tsl-front'));
    dock.dispatch(cmd.history.undo());
    // The undo took back the second float, not the raises.
    expect(floats(dock.state)).toHaveLength(1);
  });

  it('off screen: painted inside a smaller dock without saving, back in place when it grows', async () => {
    const { dock, container } = setup();
    await floatOutline();
    const id = floats(dock.state)[0]?.id as string;
    dock.dispatch(cmd.window.setRect({ root: id, rect: { x: 600, y: 300, width: 300, height: 200 } }));
    await frames();
    container.style.width = '700px';
    await until(() => Math.round(win().getBoundingClientRect().right) <= Math.round(container.getBoundingClientRect().right));
    expect(rectOf(dock.state)).toEqual({ x: 600, y: 300, width: 300, height: 200 });
    container.style.width = '1000px';
    await until(() => Math.round(win().getBoundingClientRect().left - container.getBoundingClientRect().left) === 600);
  });

  it('moves with the pointer, snaps to the dock edge with its guide, and Ctrl lets it go free', async () => {
    const { dock, notes, container } = setup();
    await floatOutline();
    const c = container.getBoundingClientRect();
    const h = center(handle());
    const r0 = rectOf(dock.state);
    // Drop 5 px from the start edge: it snaps to it.
    const dx = -(r0.x - 5);
    await mouse([{ type: 'down', ...h }, { type: 'move', x: h.x + dx / 2, y: h.y, n: 4 }, { type: 'move', x: h.x + dx, y: h.y, n: 4 }]);
    await until(() => !!document.querySelector('[data-tsl="guide"]'));
    expect(q('[data-tsl="guide"]').textContent).toBe('Aligned with the dock');
    await mouse([{ type: 'up', x: h.x + dx, y: h.y }]);
    await until(() => rectOf(dock.state).x === 0);
    expect(document.querySelector('[data-tsl="guide"]')).toBeNull();
    expect(notes).toContain('Outline window moved, aligned with the dock');
    expect(Math.round(win().getBoundingClientRect().left)).toBe(Math.round(c.left));
    // Escape puts it back.
    const h2 = center(handle());
    await mouse([{ type: 'down', ...h2 }, { type: 'move', x: h2.x + 100, y: h2.y + 50, n: 5 }]);
    await userEvent.keyboard('{Escape}');
    await mouse([{ type: 'up', x: h2.x + 100, y: h2.y + 50 }]);
    await frames();
    expect(rectOf(dock.state).x).toBe(0);
    // With Ctrl held, 5 px from the edge stays 5 px.
    const h3 = center(handle());
    await mouse([{ type: 'down', ...h3 }, { type: 'move', x: h3.x + 30, y: h3.y, n: 3 }]);
    await userEvent.keyboard('{Control>}');
    await mouse([{ type: 'move', x: h3.x + 5, y: h3.y, n: 3 }, { type: 'up', x: h3.x + 5, y: h3.y }]);
    await userEvent.keyboard('{/Control}');
    await until(() => rectOf(dock.state).x !== 0);
    expect(rectOf(dock.state).x).toBe(5);
  });

  it('resizes from the end corner, not below its content minimums', async () => {
    const { dock } = setup();
    await floatOutline();
    const before = rectOf(dock.state);
    const p = center(q('[data-tsl="float-resize"]'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 40, y: p.y + 30, n: 4 }, { type: 'up', x: p.x + 40, y: p.y + 30 }]);
    await until(() => rectOf(dock.state).width !== before.width);
    const r = rectOf(dock.state);
    expect(r.width - before.width).toBeGreaterThanOrEqual(36);
    expect(r.height - before.height).toBeGreaterThanOrEqual(26);
    const q2 = center(q('[data-tsl="float-resize"]'));
    await mouse([{ type: 'down', ...q2 }, { type: 'move', x: q2.x - 2000, y: q2.y - 2000, n: 4 }, { type: 'up', x: q2.x - 2000, y: q2.y - 2000 }]);
    await frames();
    expect(rectOf(dock.state).width).toBeGreaterThanOrEqual(120);
  });

  it('Shift at the drop floats a tab there', async () => {
    const { dock } = setup();
    await until(() => created.includes('explorer'));
    const t = center(tab('terminal'));
    await mouse([{ type: 'down', ...t }, { type: 'move', x: t.x + 30, y: t.y - 200, n: 6 }]);
    await userEvent.keyboard('{Shift>}');
    await mouse([{ type: 'move', x: t.x + 40, y: t.y - 210, n: 2 }, { type: 'up', x: t.x + 40, y: t.y - 210 }]);
    await userEvent.keyboard('{/Shift}');
    await until(() => floats(dock.state).length === 1);
    expect(rootOf(activeLayout(dock.state), groupOf(activeLayout(dock.state), 'terminal')?.id as string)).toBe(floats(dock.state)[0]?.id);
  });

  it('Close window: focus goes back to the group that had it; F6 reaches the window', async () => {
    const { dock } = setup();
    await until(() => created.includes('explorer'));
    tab('terminal').focus();
    await floatOutline();
    // F6 from the main root's last group gets to the window.
    tab('terminal').focus();
    await userEvent.keyboard('{F6}');
    await until(() => win().contains(document.activeElement));
    q('[data-tsl="float-close"]').click();
    await until(() => !document.querySelector('[data-tsl="float"]'));
    await until(() => group('bottom').contains(document.activeElement));
    // Outline is hidden, not closed: its window waits unpainted, to come back where it was (gap 4).
    expect(floats(dock.state)).toHaveLength(1);
    dock.dispatch(cmd.panel.show({ instance: 'outline' }));
    await until(() => !!document.querySelector('[data-tsl="float"]'));
  });

  describe('a window that holds only an accordion', () => {
    const ACCORDION: FactoryLayout = {
      id: 'accordion',
      main: build.split('inline', [1, build.tabs(['explorer'], { id: 'side' })], [3, build.tabs([], { id: 'docs', role: 'documents' })]),
      floating: [{ rect: { x: 200, y: 80, width: 320, height: 300 }, node: build.stack(['outline', 'terminal']) }],
    };

    it('is named by its panels, and «Close window» closes them', async () => {
      const { dock } = setup({ layouts: [ACCORDION] });
      await until(() => created.includes('terminal'));
      expect(regionName(win())).toBe('Floating window Outline Terminal');
      q('[data-tsl="float-close"]').click();
      await until(() => !document.querySelector('[data-tsl="float"]'));
      expect(dock.visiblePanels().sort()).toEqual(['explorer']);
    });

    it('«Dock to» takes its panels there, in one history step', async () => {
      const { dock } = setup({ layouts: [ACCORDION] });
      await until(() => created.includes('terminal'));
      q('[data-tsl="float-menu"]').click();
      await until(() => !!menuItem('Dock to'));
      menuItem('Dock to')?.click();
      await until(() => !!menuItem('To group'));
      menuItem('To group')?.click();
      await until(() => !!menuItem('Explorer'));
      menuItem('Explorer')?.click();
      await until(() => floats(dock.state).length === 0);
      const l = activeLayout(dock.state);
      expect(['outline', 'terminal'].map((i) => groupOf(l, i)?.id)).toEqual(['side', 'side']);
      dock.dispatch({ type: 'history.undo' });
      const back = activeLayout(dock.state);
      const win = floats(dock.state)[0]?.id;
      expect(['outline', 'terminal'].map((i) => rootOf(back, panelNode(back, i)?.id ?? ''))).toEqual([win, win]);
      expect(win).toBeTruthy();
    });
  });

  it('«Move…» names the groups of a window; «Dock to» lists the main ones', async () => {
    const { dock } = setup();
    await floatOutline();
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!menuItem('Move…'));
    menuItem('Move…')?.click();
    await until(() => !!menuItem('To group'));
    menuItem('To group')?.click();
    await until(() => !!menuItem('Outline, in a floating window'));
    await userEvent.keyboard('{Escape}{Escape}{Escape}');
    await frames();
    q('.tsl-group[data-tsl-titlebar] .tsl-groupmenu').click();
    await until(() => !!menuItem('Dock to'));
    menuItem('Dock to')?.click();
    await until(() => !!menuItem('To group'));
    menuItem('To group')?.click();
    await until(() => !!menuItem('Terminal'));
    menuItem('Terminal')?.click();
    await until(() => floats(dock.state).length === 0);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('bottom');
  });

  it('locked: the handle says so and does not move it; raising still works', async () => {
    const { dock, notes } = setup();
    await floatOutline();
    const before = rectOf(dock.state);
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    expect(handle().getAttribute('aria-disabled')).toBe('true');
    expect(q('[data-tsl="float-dock"]').getAttribute('aria-disabled')).toBe('true');
    handle().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(rectOf(dock.state)).toEqual(before);
    expect(notes).toContain('The layout is locked');
    // Closing the whole window is a layout change too (gap 2).
    expect(q('[data-tsl="float-close"]').getAttribute('aria-disabled')).toBe('true');
    q('[data-tsl="float-close"]').click();
    await frames();
    expect(document.querySelector('[data-tsl="float"]')).not.toBeNull();
  });

  it('an iframe is not reloaded by floating or docking, where moveBefore() exists', async () => {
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
    const L: FactoryLayout = { id: 'l', main: build.split('inline', [1, build.tabs(['explorer', 'frame'], { id: 'side' })], [2, build.tabs(['terminal'], { id: 'b' })]) };
    const { dock } = setup({ types: [...TYPES, FRAME], layouts: [L] });
    dock.dispatch(cmd.panel.activate({ instance: 'frame' }));
    await until(() => loads === 1);
    dock.dispatch(cmd.window.float({ what: { instance: 'frame' } }));
    await until(() => !!document.querySelector('[data-tsl="float"] iframe'));
    await frames(5);
    q('[data-tsl="float-dock"]').click();
    await until(() => !document.querySelector('[data-tsl="float"]'));
    await frames(5);
    expect(loads).toBe(1);
  });
});
