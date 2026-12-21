// SPDX-License-Identifier: GPL-3.0-or-later
/** Panels in the edges (`diseno-presentaciones.md`, 7, decisions 6 to 10 and its huecos). */
import axe from 'axe-core';
import { activeLayout, build, rootOf, type FactoryLayout, type RootNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import type { Step } from './commands.ts';
import { created, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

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

  it('the layout shown next shares its own area, not what the edges of the one before left', async () => {
    // Outline and Terminal are in the edges of EDGES.
    // One to three: what the edges took, shared out in equal parts afterwards, would show (not with halves).
    const parts = (prefix: string) => build.split('inline', [1, build.tabs(['explorer'], { id: `${prefix}-a` })], [3, build.tabs([], { id: `${prefix}-b`, role: 'documents' })]);
    const PLAIN: FactoryLayout = { id: 'plain', main: parts('p') };
    // The same edges as EDGES: the main root measures the same, and nothing resizes to tell.
    const SAME: FactoryLayout = { id: 'same', main: parts('s'), edges: EDGES.edges ?? [] };
    const { dock } = setup({ layouts: [EDGES, PLAIN, SAME] });
    await frames();
    const widths = (prefix: string): number[] => [group(`${prefix}-a`), group(`${prefix}-b`)].map((g) => Math.round(g.getBoundingClientRect().width));
    for (const [layout, prefix] of [['plain', 'p'], ['edges', ''], ['same', 's']] as const) {
      dock.dispatch({ type: 'layout.switch', layout });
      await frames(6);
      if (!prefix) continue;
      const [a, b] = widths(prefix);
      expect(Math.abs((a ?? 0) * 3 - (b ?? 0)), `${layout}: ${a} and ${b}`).toBeLessThanOrEqual(4);
      // In px, so it was measured: proportions would look the same.
      const split = Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'split' && n.parent === 'r:main');
      expect(split?.kind === 'split' ? split.basis : 'none', layout).toBeTypeOf('number');
    }
  });
});

describe('dropping with the pointer', () => {
  const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);
  const center = (el: Element): { x: number; y: number } => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  it('a tab dropped on a group docked in an edge goes into it', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames(2);
    const p = center(tab('explorer'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y + 10, n: 3 }]);
    const target = center(group('bottom'));
    await mouse([{ type: 'move', ...target, n: 5 }]);
    await frames(2);
    expect(q('.tsl-compass-cell[data-side="center"]').hasAttribute('data-on')).toBe(true);
    await mouse([{ type: 'up', ...target }]);
    await frames(3);
    const l = activeLayout(dock.state);
    expect(l.nodes['bottom']?.kind === 'tabs' && l.nodes['bottom'].children).toContain('p:explorer');
  });

  it('on the button of a hidden group, never peeked: it lights, takes the tab, and focus goes to the button', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames(2);
    const p = center(tab('explorer'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x + 20, y: p.y + 10, n: 3 }]);
    const target = center(peekButton('right'));
    await mouse([{ type: 'move', ...target, n: 5 }]);
    await frames(2);
    expect(peekButton('right').hasAttribute('data-on')).toBe(true);
    // It does not peek: what peeks is drawn above the compass and the copy.
    expect(peekOpen()).toBeNull();
    await mouse([{ type: 'up', ...target }]);
    await frames(3);
    const l = activeLayout(dock.state);
    expect(l.nodes['right']?.kind === 'tabs' && l.nodes['right'].children).toContain('p:explorer');
    expect(peekButton('right').hasAttribute('data-on')).toBe(false);
    await until(() => document.activeElement === peekButton('right'));
    dock.dispatch({ type: 'history.undo' });
    const back = activeLayout(dock.state);
    expect(back.nodes['right']?.kind === 'tabs' && back.nodes['right'].children).not.toContain('p:explorer');
  });

  it('on the button of its own group: nothing lights and nothing moves', async () => {
    const two: FactoryLayout = { ...EDGES, edges: [{ side: 'inline-end', node: build.tabs(['outline', 'terminal'], { id: 'right', autoHide: true }) }] };
    const { dock } = setup({ layouts: [two] });
    await frames(2);
    await userEvent.click(peekButton('right'));
    await until(() => !!peekOpen());
    const p = center(tab('outline'));
    await mouse([{ type: 'down', ...p }, { type: 'move', x: p.x - 30, y: p.y + 10, n: 3 }]);
    await frames(2);
    // The drag started.
    expect(document.querySelector('.tsl-ghost')).not.toBeNull();
    const target = center(peekButton('right'));
    await mouse([{ type: 'move', ...target, n: 5 }]);
    await frames(2);
    expect(peekButton('right').hasAttribute('data-on')).toBe(false);
    await mouse([{ type: 'up', ...target }]);
    await frames(3);
    const l = activeLayout(dock.state);
    expect(l.nodes['right']?.kind === 'tabs' && l.nodes['right'].children).toEqual(['p:outline', 'p:terminal']);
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
    expect(q('.tsl-visually-hidden', b).textContent).toBe('Outline');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    // Its content is not made until it first peeks (hueco 29).
    expect(created.some((c) => c.includes('outline') || false)).toBe(false);
  });

  it('a long right-to-left name, on either side, lies on its side and is cut along its line with room for its marks (W3C alreq 3.1.1, 7.4)', async () => {
    const arabic = 'مُسْتَكْشِفُ الْمِلَفَّاتِ والمجلدات والمشاريع المفتوحة';
    const types = TYPES.map((t) => (t.id === 'outline' || t.id === 'terminal' ? { ...t, name: arabic } : t));
    const sides: FactoryLayout = {
      id: 'sides',
      main: build.tabs(['explorer'], { id: 'side' }),
      edges: [
        { side: 'inline-start', node: build.tabs(['terminal'], { id: 'left', autoHide: true }) },
        { side: 'inline-end', node: build.tabs(['outline'], { id: 'right', autoHide: true }) },
      ],
    };
    setup({ layouts: [sides], types }, {}, { width: 700, height: 170 });
    await frames(2);
    for (const g of ['left', 'right']) {
      const b = peekButton(g);
      // The name's own part: the text in parts (`writeNames`).
      const n = q('.tsl-edge-name > .tsl-part[dir]', b);
      expect(n.textContent).toBe(arabic);
      expect(n.matches(':dir(rtl)')).toBe(true);
      const sn = getComputedStyle(n);
      expect(sn.textOrientation).toBe('sideways');
      expect(sn.textOverflow).toBe('ellipsis');
      // Cut: the name shrank to its button, so the ellipsis shows (seen in the three browsers).
      expect(n.scrollHeight).toBeGreaterThan(n.clientHeight);
      expect(n.getBoundingClientRect().height).toBeLessThanOrEqual(b.getBoundingClientRect().height);
      // Across the line the name's clip box reaches past it, and the button does not clip.
      expect(parseFloat(sn.paddingLeft)).toBeGreaterThan(0);
      expect(parseFloat(sn.paddingRight)).toBeGreaterThan(0);
      const sb = getComputedStyle(b);
      expect(sb.overflowX).toBe('visible');
      expect(sb.overflowY).toBe('clip');
    }
  });

  it('a left-to-right name keeps the mixed orientation, so CJK stays upright', async () => {
    setup({ layouts: [EDGES] });
    await frames();
    const n = q('.tsl-edge-name > .tsl-part[dir]', peekButton('right'));
    expect(n.matches(':dir(ltr)')).toBe(true);
    expect(getComputedStyle(n).textOrientation).toBe('mixed');
  });

  describe('a group with more panels: the name and how many more, each cut at its own end', () => {
    const long = 'مُسْتَكْشِفُ الْمِلَفَّاتِ والمجلدات والمشاريع المفتوحة';
    const types = TYPES.map((t) => (t.id === 'outline' ? { ...t, name: long } : t));
    const several: FactoryLayout = {
      id: 'several',
      main: build.tabs(['explorer'], { id: 'side' }),
      edges: [{ side: 'inline-end', node: build.tabs(['outline', 'terminal', 'editor'], { id: 'right', autoHide: true, active: 'outline' }) }],
    };
    const parts = (b: HTMLElement): HTMLElement[] => [...b.querySelectorAll<HTMLElement>('.tsl-edge-name > .tsl-part')];
    const cut = (el: HTMLElement): boolean => el.scrollHeight > el.clientHeight + 1;

    it('the name in its own language shows its start; the words stay whole; the name to readers is the text', async () => {
      // Tall enough for the words in their share (half the button).
      setup({ layouts: [several], types }, {}, { width: 700, height: 300 });
      await frames(2);
      const b = peekButton('right');
      const [name, words] = parts(b) as [HTMLElement, HTMLElement];
      expect([name.textContent, name.lang, name.dir]).toEqual([long, 'en', 'auto']);
      expect(name.matches(':dir(rtl)')).toBe(true);
      expect(getComputedStyle(name).textOrientation).toBe('sideways');
      expect(cut(name)).toBe(true);
      expect(words.textContent).toBe(' and 2 more');
      expect(words.hasAttribute('dir')).toBe(false);
      expect(cut(words)).toBe(false);
      // Parts are boxes and would put spaces in the name: hidden, and a copy says it (WCAG 2.5.3).
      expect(parts(b).every((x) => x.getAttribute('aria-hidden') === 'true')).toBe(true);
      expect(page.getByRole('button', { name: `${long} and 2 more`, exact: true }).elements()).toContain(b);
      expect(q('.tsl-visually-hidden > [dir]', b).lang).toBe('en');
    });

    it('cut, it shows the whole text in its tooltip', async () => {
      setup({ layouts: [several], types }, {}, { width: 700, height: 300 });
      await frames(2);
      const b = peekButton('right');
      await userEvent.hover(b);
      // Past the tooltip's 500 ms delay.
      await until(() => q('[data-tsl="tooltip"]').matches(':popover-open'), 90);
      expect(q('[data-tsl="tooltip"]').textContent).toBe(`${long} and 2 more`);
    });

    it('whole, it shows none, though the room for tall marks reaches past the button', async () => {
      setup({ layouts: [EDGES] }, {}, { width: 1000, height: 400 });
      await frames(2);
      const b = peekButton('right');
      await userEvent.hover(b);
      await new Promise((r) => setTimeout(r, 800));
      expect(q('[data-tsl="tooltip"]').matches(':popover-open')).toBe(false);
    });

    it('a long message leaves room for the name; a change of language rewrites parts and copy', async () => {
      const { view } = setup({ layouts: [several] }, {}, { width: 700, height: 170 });
      await frames(2);
      view.setLanguage('de', { groupLabel: (n: readonly string[], m: number) => `${n.join(', ')} und ${m} weitere Bereiche in diesem Rand` });
      await frames(2);
      const b = peekButton('right');
      const [name, words] = parts(b) as [HTMLElement, HTMLElement];
      expect(name.textContent).toBe('Outline');
      expect(words.textContent).toBe(' und 2 weitere Bereiche in diesem Rand');
      // Every part an equal share: the name, the shorter, stays whole; the words are cut.
      expect(cut(words)).toBe(true);
      expect(cut(name)).toBe(false);
      expect(name.clientHeight).toBeGreaterThan(0);
      expect(q('.tsl-visually-hidden', b).textContent).toBe('Outline und 2 weitere Bereiche in diesem Rand');
      expect(b.lang).toBe('de');
    });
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

  it('«To group» offers a hidden group never peeked; it peeks with focus on the tab, as for any group', async () => {
    const { dock } = setup({ layouts: [EDGES] });
    await frames();
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent): void => void errors.push(e.error);
    window.addEventListener('error', onError);
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('.tsl-menu'));
    const item = (label: string): HTMLElement =>
      [...document.querySelectorAll<HTMLElement>('.tsl-menuitem')].find((x) => x.textContent?.startsWith(label)) as HTMLElement;
    await userEvent.click(item('Move'));
    await until(() => !!item('To group'));
    await userEvent.click(item('To group'));
    await until(() => !!item('Outline'));
    await userEvent.hover(item('Outline'));
    await userEvent.click(item('Outline'));
    await frames(3);
    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
    const l = activeLayout(dock.state);
    expect(l.nodes['right']?.kind === 'tabs' && l.nodes['right'].children).toContain('p:explorer');
    await until(() => document.activeElement === tab('explorer'));
    expect(peekOpen()?.contains(tab('explorer'))).toBe(true);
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
