// SPDX-License-Identifier: GPL-3.0-or-later
// Fixed and zones presentations (`docs/diseno-presentaciones.md`).
import axe from 'axe-core';
import { activeLayout, build, cmd, groupOf, panelNode, type FactoryLayout } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DomPanelType } from '../src/index.ts';
import { created, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

const TOOLS: DomPanelType = {
  id: 'tools',
  name: 'Tools',
  single: true,
  size: { collapse: false },
  create: (ctx) => {
    created.push(ctx.instance);
    const b = ctx.host.ownerDocument.createElement('button');
    b.textContent = 'Tools button';
    ctx.host.append(b);
  },
};
const ALL = [...TYPES, TOOLS];

const FIXED: FactoryLayout = {
  id: 'fixed',
  presentation: 'fixed',
  main: build.split('inline', [1, build.stack(['outline', 'terminal', 'tools'], [true, false, true])], [3, build.tabs(['explorer'], { id: 'a' })]),
};

const ZONES: FactoryLayout = {
  id: 'zones',
  presentation: 'zones',
  main: build.zones({
    start: [0.25, build.tabs(['explorer', 'outline'], { id: 's' })],
    bottom: [0.3, build.tabs(['terminal'], { id: 'b' })],
    documents: build.tabs([], { id: 'docs', role: 'documents' }),
  }),
};

const toggle = (instance: string): HTMLButtonElement => q(`[data-tsl="entry"][data-tsl-instance="${instance}"] .tsl-entry-toggle`);
const violations = async (el: Element): Promise<string[]> => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};
const regionName = (r: HTMLElement): string => document.getElementById(r.getAttribute('aria-labelledby') ?? '')?.textContent ?? '';
const menuItem = (label: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((m) => m.textContent?.startsWith(label));
const menuLabels = (): string[] => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].map((m) => m.textContent?.trim() ?? '');
const stackId = (dock: ReturnType<typeof setup>['dock']): string => {
  const l = activeLayout(dock.state);
  return Object.values(l.nodes).find((n) => n.kind === 'stack')?.id as string;
};

describe('fixed: accordion', () => {
  it('paints headings with buttons, a plain header for a panel that never collapses, and no axe violations', async () => {
    const { container } = setup({ types: ALL, layouts: [FIXED] });
    await until(() => created.includes('outline') && created.includes('tools'));
    const heads = [...container.querySelectorAll<HTMLElement>('.tsl-entry-head')];
    expect(heads.map((h) => h.tagName)).toEqual(['H3', 'H3', 'H3']);
    expect(toggle('outline').getAttribute('aria-expanded')).toBe('true');
    expect(toggle('terminal').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('tools').hidden).toBe(true);
    expect(q('[data-tsl-instance="tools"] .tsl-entry-title').textContent).toContain('Tools');
    // Collapsed is hidden: its content is not created until it opens.
    expect(created).not.toContain('terminal');
    expect(await violations(container)).toEqual([]);
  });

  it('Enter toggles; arrows, Home and End move between the headers', async () => {
    setup({ types: ALL, layouts: [FIXED] });
    await frames();
    toggle('outline').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(toggle('terminal'));
    await userEvent.keyboard('{Enter}');
    await until(() => toggle('terminal').getAttribute('aria-expanded') === 'true');
    await until(() => created.includes('terminal'));
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(toggle('outline'));
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(toggle('terminal'));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(toggle('outline'));
  });

  it('collapsing with focus inside moves it to the header', async () => {
    const { dock } = setup({ types: ALL, layouts: [FIXED] });
    await until(() => created.includes('outline'));
    q<HTMLButtonElement>('[data-test="outline-button"]').focus();
    const node = Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'panel' && n.instance === 'outline')?.id as string;
    dock.dispatch(cmd.size.collapse({ node }));
    await until(() => document.activeElement === toggle('outline'));
  });

  it('the header menu offers collapse and hide, never Move', async () => {
    setup({ types: ALL, layouts: [FIXED] });
    await frames();
    toggle('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    // The second label is followed by its shortcut.
    const labels = menuLabels();
    expect(labels).toHaveLength(3);
    expect(labels[0]).toBe('Collapse');
    expect(labels[1]?.startsWith('Hide')).toBe(true);
    expect(labels[2]).toBe('Open panel');
    await userEvent.keyboard('{Escape}');
    await until(() => document.activeElement === toggle('outline'));
  });

  it('the tab menu has no Move and a tab press starts no drag', async () => {
    setup({ types: ALL, layouts: [FIXED] });
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    expect(menuLabels().some((l) => l.startsWith('Move'))).toBe(false);
    await userEvent.keyboard('{Escape}');
  });

  it('Open panel places a panel not in the layout without moving anything', async () => {
    const other: FactoryLayout = { id: 'other', main: build.tabs(['broken'], { id: 'o' }) };
    const { dock } = setup({ types: ALL, layouts: [FIXED, other] });
    await frames();
    expect(dock.state.view.layout).toBe('fixed');
    q<HTMLButtonElement>('.tsl-groupmenu', group('a')).click();
    await until(() => !!menuItem('Open panel'));
    menuItem('Open panel')?.click();
    await until(() => !!menuItem('Broken'));
    menuItem('Broken')?.click();
    await until(() => groupOf(activeLayout(dock.state), 'broken')?.id === 'a');
  });

  it('with every panel hidden, the dock shows its empty state, which opens them again', async () => {
    const only: FactoryLayout = { id: 'only', presentation: 'fixed', main: build.stack(['outline', 'terminal'], [true, false]) };
    const { dock, container } = setup({ types: ALL, layouts: [only] });
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await frames();
    expect(container.querySelector('[data-tsl="dock-empty"]')).toBeNull();
    // Hiding the last one from its header menu leaves the dock's empty state, with focus.
    toggle('terminal').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!menuItem('Hide'));
    menuItem('Hide')?.click();
    await until(() => !!container.querySelector('[data-tsl="dock-empty"]'));
    const empty = q('[data-tsl="dock-empty"]', container);
    await until(() => document.activeElement === empty);
    expect(empty.getAttribute('role')).toBe('group');
    expect(empty.getAttribute('aria-label')).toBe('No panels here');
    expect(getComputedStyle(q('.tsl-stack', container)).display).toBe('none');
    expect(await violations(container)).toEqual([]);
    // Its command opens a hidden panel back in its place.
    q<HTMLButtonElement>('.tsl-empty-open', empty).click();
    await until(() => !!menuItem('Terminal'));
    menuItem('Terminal')?.click();
    await until(() => !container.querySelector('[data-tsl="dock-empty"]'));
    expect(panelNode(activeLayout(dock.state), 'terminal')?.hidden).toBeFalsy();
  });

  it('a panel that failed shows its failure panel in the stack, with a mark on its header', async () => {
    const layout: FactoryLayout = { ...FIXED, main: build.split('inline', [1, build.stack(['outline', 'broken'])], [3, build.tabs(['explorer'], { id: 'a' })]) };
    setup({ types: ALL, layouts: [layout] });
    const entry = (): HTMLElement => q('[data-tsl="entry"][data-tsl-instance="broken"]');
    await until(() => !!entry().querySelector('.tsl-failure'));
    await until(() => entry().hasAttribute('data-tsl-warning'));
    expect(q('.tsl-extra', entry()).textContent).toContain('could not be opened');
  });

  it('a separator spans a child with nothing to show, naming and resizing its neighbours', async () => {
    const layout: FactoryLayout = {
      ...FIXED,
      main: build.split('inline', [1, build.tabs(['explorer'], { id: 'a' })], [1, build.stack(['outline'])], [1, build.tabs(['terminal'], { id: 'b' })]),
    };
    const { dock, container } = setup({ types: ALL, layouts: [layout] });
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await until(() => container.querySelectorAll('.tsl-split > .tsl-separator').length === 1);
    const sep = q('.tsl-split > .tsl-separator');
    expect(sep.getAttribute('aria-label')).toBe('Resize Explorer and Terminal');
    const before = group('a').getBoundingClientRect().width;
    sep.focus();
    await userEvent.keyboard('{ArrowRight}');
    await until(() => group('a').getBoundingClientRect().width > before + 4);
  });

  it('the move shortcut says it is not available in this layout', async () => {
    const { notes } = setup({ types: ALL, layouts: [FIXED] });
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    expect(notes).toContain('Not available in this layout');
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('F6 stops at each open panel of the stack by its header, then at the group', async () => {
    setup({ types: ALL, layouts: [FIXED] });
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(toggle('outline'));
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(q('[data-tsl-instance="tools"] .tsl-entry-menu'));
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(tab('explorer'));
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    expect(document.activeElement).toBe(q('[data-tsl-instance="tools"] .tsl-entry-menu'));
  });

  it('a stack collapsed in its split leaves a vertical strip that expands it', async () => {
    // Tools never collapses, so a stack holding it does not either: this one has no Tools.
    const layout: FactoryLayout = { ...FIXED, main: build.split('inline', [1, build.stack(['outline', 'terminal'])], [3, build.tabs(['explorer'], { id: 'a' })]) };
    const { dock, container } = setup({ types: ALL, layouts: [layout] });
    await frames();
    expect(dock.dispatch(cmd.size.collapse({ node: stackId(dock) })).status).toBe('applied');
    await until(() => !!container.querySelector('.tsl-strip'));
    const strip = q<HTMLButtonElement>('.tsl-strip');
    expect(strip.dataset.axis).toBe('inline');
    expect(q('.tsl-visually-hidden', strip).textContent).toBe('Outline, Terminal');
    expect(strip.getAttribute('aria-expanded')).toBe('false');
    expect(Math.round(strip.getBoundingClientRect().width)).toBe(32);
    expect(await violations(container)).toEqual([]);
    strip.click();
    await until(() => !container.querySelector('.tsl-strip'));
    await until(() => document.activeElement === toggle('outline'), 60);
  });
});

describe('renderers', () => {
  it("an app's renderer composes the built-in views and its own nodes", async () => {
    const { container } = setup(
      { types: ALL, layouts: [{ ...FIXED, id: 'own', presentation: 'board' }], presentations: [{ id: 'board', containers: ['split', 'stack', 'tabs'] }] },
      {
        renderers: [
          {
            id: 'board',
            paint: (ctx, id) => {
              const el = ctx.node(id);
              el.dataset.board = ctx.layout.nodes[id]?.kind ?? '';
              return el;
            },
          },
        ],
      },
    );
    await frames();
    expect(q('.tsl-stack', container).dataset.board).toBe('stack');
    expect(group('a').dataset.board).toBe('tabs');
    expect(toggle('outline')).toBeTruthy();
  });
});

describe('zones', () => {
  it('names each zone as a region, documents included, with no axe violations', async () => {
    const { container } = setup({ types: ALL, layouts: [ZONES] });
    await frames();
    const regions = [...container.querySelectorAll<HTMLElement>('[role="region"]')];
    expect(regions.map(regionName).sort()).toEqual(['Bottom zone', 'Documents', 'Start zone']);
    // The name carries the dock's language; the region, holding the app's panels, carries none.
    expect(regions.some((r) => r.hasAttribute('lang'))).toBe(false);
    expect(await violations(container)).toEqual([]);
  });

  it('an emptied zone is not painted, keeps no separator, and comes back from Move', async () => {
    const { dock, container, notes } = setup({ types: ALL, layouts: [ZONES] });
    await frames();
    dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'group', group: 's' } }));
    await until(() => group('b').hasAttribute('data-tsl-gone'));
    expect(getComputedStyle(group('b')).display).toBe('none');
    expect([...container.querySelectorAll<HTMLElement>('[role="region"]')].map(regionName)).not.toContain('Bottom zone');
    const block = group('docs').parentElement as HTMLElement;
    expect(block.querySelectorAll(':scope > .tsl-separator').length).toBe(0);
    expect(await violations(container)).toEqual([]);
    tab('terminal').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    const move = [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((m) => m.textContent?.startsWith('Move'));
    move?.click();
    await until(() => menuLabels().includes('To Bottom zone'));
    [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find((m) => m.textContent === 'To Bottom zone')?.click();
    await until(() => groupOf(activeLayout(dock.state), 'terminal')?.id === 'b');
    await until(() => !group('b').hasAttribute('data-tsl-gone'));
    expect(notes).toContain('Terminal moved to Bottom zone');
  });

  it('a collapsed bottom zone leaves a bar with its name', async () => {
    const { dock, container } = setup({ types: ALL, layouts: [ZONES] });
    await frames();
    dock.dispatch(cmd.size.collapse({ node: 'b' }));
    await until(() => !!container.querySelector('.tsl-strip'));
    const bar = q('.tsl-strip');
    expect(bar.dataset.axis).toBe('block');
    expect(q('.tsl-visually-hidden', bar).textContent).toBe('Terminal');
    expect(Math.round(bar.getBoundingClientRect().height)).toBe(32);
  });

  it('places the corners mirrored in right-to-left', async () => {
    const layout: FactoryLayout = {
      id: 'z',
      presentation: 'zones',
      main: build.zones({
        start: [0.25, build.tabs(['explorer'], { id: 's' })],
        top: [0.25, build.tabs(['outline'], { id: 't' })],
        documents: build.tabs([], { id: 'docs', role: 'documents' }),
        corners: { topStart: 'top' },
      }),
    };
    const { container } = setup({ types: ALL, layouts: [layout] });
    container.dir = 'rtl';
    await frames();
    const s = group('s').getBoundingClientRect();
    const t = group('t').getBoundingClientRect();
    const d = group('docs').getBoundingClientRect();
    expect(s.left).toBeGreaterThan(d.left);
    // The top zone owns the corner: it spans over the start zone.
    expect(t.right).toBeGreaterThanOrEqual(s.right - 1);
    expect(t.bottom).toBeLessThanOrEqual(s.top + 1);
  });

  it('keeps working at 320 px without horizontal overflow', async () => {
    // Claiming `compact`: without it, the dock makes the mobile layout there (`diseno-presentaciones.md`, 7, D).
    const { container } = setup({ types: ALL, layouts: [{ ...ZONES, widths: ['compact', 'medium', 'expanded'] }] }, {}, { width: 320, height: 480 });
    await frames();
    const dock = container.querySelector('.tsl-dock') ?? container;
    expect(dock.scrollWidth).toBeLessThanOrEqual(320);
    // Reached by keyboard, the focused tab is shown (WCAG 2.4.11).
    // From the documents' empty state, Shift F6 goes to the start zone's active tab.
    q('.tsl-empty', group('docs')).focus();
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    expect(document.activeElement).toBe(tab('explorer'));
    await userEvent.keyboard('{ArrowRight}');
    // A hidden pinned row takes no room.
    expect(getComputedStyle(q('.tsl-pinned', group('s'))).display).toBe('none');
    expect(document.activeElement).toBe(tab('outline'));
    await frames();
    // A zone narrower than a tab cannot show it whole; under 600 px the app's mobile layout applies (`prd.md`, Disposiciones).
    const r = tab('outline').getBoundingClientRect();
    const list = tab('outline').parentElement?.getBoundingClientRect() as DOMRect;
    expect(Math.min(r.right, list.right) - Math.max(r.left, list.left)).toBeGreaterThan(0);
    expect(dock.scrollWidth).toBeLessThanOrEqual(320);
    // The overflowing list is no Tab stop of its own (Firefox would make it one).
    const tablist = tab('outline').parentElement as HTMLElement;
    expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth);
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).not.toBe(tablist);
    // The type's minimum holds on the first measurement: Explorer asks for 100 px.
    expect(group('s').getBoundingClientRect().width).toBeGreaterThan(99);
  });
});
