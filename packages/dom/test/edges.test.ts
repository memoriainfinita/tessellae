// SPDX-License-Identifier: GPL-3.0-or-later
/** Panels in the edges (`diseno-presentaciones.md`, 7, decisions 6 to 10 and its huecos). */
import axe from 'axe-core';
import { activeLayout, build, rootOf, type FactoryLayout, type RootNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { created, frames, group, q, setup, tab, until } from './helpers.ts';

const EDGES: FactoryLayout = {
  id: 'edges',
  widths: ['compact', 'medium', 'expanded'],
  main: build.split('inline', [1, build.tabs(['explorer'], { id: 'side' })], [3, build.tabs([], { id: 'docs', role: 'documents' })]),
  edges: [
    { side: 'block-end', node: build.tabs(['terminal'], { id: 'bottom' }) },
    { side: 'inline-end', node: build.tabs(['outline'], { id: 'right', autoHide: true }) },
  ],
};

const edgeRoot = (state: Parameters<typeof activeLayout>[0], side: string): RootNode | undefined => {
  const l = activeLayout(state);
  return l.roots.map((r) => l.nodes[r]).find((r): r is RootNode => r?.kind === 'root' && r.place.type === 'edge' && r.place.side === side);
};

const strip = (side: string): HTMLElement => q(`[data-tsl="edge-strip"][data-side="${side}"]`);
const peekButton = (g: string): HTMLButtonElement => q<HTMLButtonElement>(`[data-tsl="edge-button"][data-tsl-group="${g}"]`);
const peekOpen = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-tsl="peek"]:popover-open');

describe('docked edge', () => {
  it('paints a docked edge beside the main root, as a named region with a separator', async () => {
    const { container } = setup({ layouts: [EDGES] });
    await frames();
    const area = q('[data-tsl="edge"][data-side="block-end"]');
    expect(area.getAttribute('role')).toBe('region');
    expect(document.getElementById(area.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Bottom edge');
    expect(area.contains(group('bottom'))).toBe(true);
    // The main root ends where the edge starts; the edge spans only the centre.
    const main = q('.tsl-frame > .tsl-root').getBoundingClientRect();
    const a = area.getBoundingClientRect();
    expect(Math.abs(main.bottom - a.top)).toBeLessThanOrEqual(2);
    expect(a.height).toBeGreaterThan(80);
    expect(container.scrollHeight).toBeLessThanOrEqual(container.clientHeight + 1);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => x.id)).toEqual([]);
  });

  it('sizes the edge with the separator keys, in one history step, and resets it', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    const sep = q('[data-tsl="edge-separator"][data-side="block-end"]');
    expect(sep.getAttribute('aria-label')).toBe('Size of the bottom edge');
    expect(sep.getAttribute('role')).toBe('slider');
    expect(sep.getAttribute('aria-orientation')).toBe('vertical');
    const before = Number(sep.getAttribute('aria-valuenow'));
    sep.focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    await frames();
    const root = edgeRoot(dock.state, 'block-end');
    const after = root?.place.type === 'edge' ? root.place.size ?? 0 : 0;
    expect(after).toBeGreaterThan(before);
    expect(Number(sep.getAttribute('aria-valuenow'))).toBe(after);
    sep.blur();
    dock.dispatch({ type: 'history.undo' });
    const back = edgeRoot(dock.state, 'block-end');
    expect(back?.place.type === 'edge' ? back.place.size : 'x').toBeUndefined();
    // Enter folds: the edge's groups hide in it (hueco 22).
    sep.focus();
    await userEvent.keyboard('{Enter}');
    await frames();
    const g = activeLayout(dock.state).nodes['bottom'];
    expect(g?.kind === 'tabs' && g.autoHide).toBe(true);
    expect(document.activeElement).toBe(peekButton('bottom'));
  });

  it('never leaves the main root under its minimum', async () => {
    const { dock } = setup({ layouts: [EDGES] }, {}, { width: 800, height: 400 });
    await frames();
    const root = edgeRoot(dock.state, 'block-end') as RootNode;
    dock.dispatch({ type: 'edge.size', root: root.id, size: 5000 });
    await frames();
    const main = q('.tsl-frame > .tsl-root').getBoundingClientRect();
    const min = dock.minSpace(activeLayout(dock.state).roots[0] as string).block;
    expect(main.height).toBeGreaterThanOrEqual(min - 1);
  });
});

describe('strip and peek', () => {
  it('shows a strip with a button per hidden group, named by its panel', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    const s = strip('inline-end');
    expect(s.getAttribute('role')).toBe('toolbar');
    expect(s.getAttribute('aria-label')).toBe('Right edge');
    expect(s.getAttribute('aria-orientation')).toBe('vertical');
    const b = peekButton('right');
    expect(b.textContent).toBe('Outline');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    // Its content is not made until it first peeks (hueco 29).
    expect(created.some((c) => c.includes('outline') || false)).toBe(false);
  });

  it('peeks on click, Escape closes it and focus goes back to the button', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    const b = peekButton('right');
    await userEvent.click(b);
    await until(() => !!peekOpen());
    expect(dock.state.view.peek).toBe('right');
    expect(b.getAttribute('aria-expanded')).toBe('true');
    const d = peekOpen() as HTMLElement;
    expect(d.contains(group('right'))).toBe(true);
    // Placed right after its button (hueco 31).
    expect(b.nextElementSibling).toBe(d);
    expect(q('[data-tsl="peek-keep"]', d).getAttribute('aria-label')).toBe('Keep Outline docked');
    await userEvent.keyboard('{Escape}');
    await until(() => !peekOpen());
    expect(dock.state.view.peek).toBe(null);
    expect(document.activeElement).toBe(b);
  });

  it('Escape from inside the panel, and its hide button, leave it closed with focus on the button', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    const b = peekButton('right');
    for (const close of [() => userEvent.keyboard('{Escape}'), async () => q<HTMLButtonElement>('[data-tsl="peek-hide"]').click()]) {
      await userEvent.click(b);
      await until(() => !!peekOpen() && created.includes('outline'));
      q('[data-test="outline-button"]').focus();
      await frames();
      await close();
      await frames(4);
      expect(peekOpen()).toBe(null);
      expect(dock.state.view.peek).toBe(null);
      expect(document.activeElement).toBe(b);
    }
  });

  it('peeks on keyboard focus, Enter goes in, and it closes when focus leaves both', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    tab('explorer').focus();
    peekButton('right').focus();
    await until(() => !!peekOpen());
    // Focus stays on the button.
    expect(document.activeElement).toBe(peekButton('right'));
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(group('right').contains(document.activeElement)).toBe(true);
    tab('explorer').focus();
    await until(() => !peekOpen());
    expect(dock.state.view.peek).toBe(null);
  });

  it('a menu opened from the peek does not close it; Escape closes the menu first', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    await userEvent.click(peekButton('right'));
    await until(() => !!peekOpen());
    const menuBtn = q('.tsl-groupmenu', group('right'));
    await userEvent.click(menuBtn);
    await until(() => !!document.querySelector('.tsl-menu'));
    expect(peekOpen()).not.toBe(null);
    await userEvent.keyboard('{Escape}');
    await frames();
    expect(document.querySelector('.tsl-menu')).toBe(null);
    expect(peekOpen()).not.toBe(null);
  });

  it('closes on a click outside', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    await userEvent.click(peekButton('right'));
    await until(() => !!peekOpen());
    await userEvent.click(group('side'));
    await until(() => !peekOpen());
  });

  it('«Keep docked» docks it open', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    await userEvent.click(peekButton('right'));
    await until(() => !!peekOpen());
    await userEvent.click(q('[data-tsl="peek-keep"]', peekOpen() as HTMLElement));
    await frames();
    const g = activeLayout(dock.state).nodes['right'];
    expect(g?.kind === 'tabs' && !g.autoHide).toBe(true);
    expect(q('[data-tsl="edge"][data-side="inline-end"]').contains(group('right'))).toBe(true);
    expect(document.querySelector('[data-tsl="edge-strip"][data-side="inline-end"]')).toBe(null);
  });

  it('peeks on hover only with the preference, after its delay', async () => {
    const { dock } = setup({ layouts: [EDGES], prefs: { peekOnHover: true, peekDelay: 50 } });
    await frames();
    await userEvent.hover(peekButton('right'));
    await until(() => !!peekOpen(), 60);
    expect(dock.state.view.peek).toBe('right');
    // The pointer can go into the panel and it stays (WCAG 1.4.13).
    await userEvent.hover(group('right'));
    await frames(10);
    expect(peekOpen()).not.toBe(null);
    await userEvent.hover(group('side'));
    await until(() => !peekOpen(), 60);
  });

  it('F6 stops at the strip, before the edge', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    tab('explorer').focus();
    const seen: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      await userEvent.keyboard('{F6}');
      await frames();
      const a = document.activeElement as HTMLElement;
      seen.push(a.closest<HTMLElement>('[data-tsl="edge-strip"]') ? 'strip' : (a.closest<HTMLElement>('.tsl-group')?.dataset.tslNode ?? null));
    }
    expect(seen).toContain('strip');
    expect(seen).toContain('bottom');
  });

  it('has no axe violations with the peek open', async () => {
    const { container } = setup({ layouts: [EDGES] });
    await frames();
    await userEvent.click(peekButton('right'));
    await until(() => !!peekOpen());
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((x) => x.id)).toEqual([]);
  });
});

describe('getting to the edge', () => {
  it('«Hide in the left edge» from «Move…» is one history step', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    const t = tab('explorer');
    t.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('.tsl-menu'));
    const item = (label: string): HTMLElement =>
      [...document.querySelectorAll<HTMLElement>('.tsl-menuitem')].find((x) => x.textContent?.startsWith(label)) as HTMLElement;
    await userEvent.click(item('Move'));
    await until(() => !!item('Edge'));
    await userEvent.click(item('Edge'));
    await until(() => !!item('Hide in the left edge'));
    await userEvent.click(item('Hide in the left edge'));
    await frames();
    const l = activeLayout(dock.state);
    const g = Object.values(l.nodes).find((n) => n.kind === 'tabs' && n.children.some((c) => l.nodes[c]?.kind === 'panel' && (l.nodes[c] as { instance: string }).instance === 'explorer'));
    expect(g?.kind === 'tabs' && g.autoHide).toBe(true);
    const r = l.nodes[rootOf(l, g?.id ?? '') ?? ''];
    expect(r?.kind === 'root' && r.place.type === 'edge' && r.place.side).toBe('inline-start');
    dock.dispatch({ type: 'history.undo' });
    const back = activeLayout(dock.state);
    expect(back.nodes['side']?.kind).toBe('tabs');
    expect(rootOf(back, 'side')).toBe('r:main');
  });

  it('Alt+Shift+B opens the sides as a menu', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{Alt>}{Shift>}B{/Shift}{/Alt}');
    await until(() => !!document.querySelector('.tsl-menu'));
    const labels = [...document.querySelectorAll('.tsl-menuitem')].map((x) => x.textContent ?? '');
    expect(labels.some((x) => x.startsWith('Dock to the left edge'))).toBe(true);
    expect(labels.some((x) => x.startsWith('Hide in the bottom edge'))).toBe(true);
  });
});
