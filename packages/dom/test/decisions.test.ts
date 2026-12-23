// SPDX-License-Identifier: GPL-3.0-or-later
// Decisions accepted by mykl on 2026-12-12 (`docs/diseno-dom.md`, 9).
import { cmd } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DomPanelType, PanelContext } from '../src/index.ts';
import { created, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

const focused = (): HTMLElement => document.activeElement as HTMLElement;
const tooltip = (): HTMLElement => q('[data-tsl="tooltip"]');
// It shows 500 ms after focus or hover: about 30 frames, so a wait for it needs more than `until`'s 30.
const tipShown = (): boolean => tooltip().matches(':popover-open');
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const overlap = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('focus mode works like maximizing the active group', () => {
  it('the other groups are inert, F6 stays in the group, and only its panel prints', async () => {
    const { dock } = setup();
    await until(() => created.includes('terminal'));
    dock.dispatch(cmd.focus.group({ group: 'bottom' }));
    dock.dispatch(cmd.group.focusMode({ on: true }));
    await frames(2);
    expect(group('side').hasAttribute('inert')).toBe(true);
    expect(group('docs').hasAttribute('inert')).toBe(true);
    expect(group('bottom').hasAttribute('inert')).toBe(false);
    tab('terminal').focus();
    await userEvent.keyboard('{F6}');
    expect(group('bottom').contains(focused())).toBe(true);
    window.dispatchEvent(new Event('beforeprint'));
    const marked = [...document.querySelectorAll<HTMLElement>('.tsl-tabpanel[data-tsl-print]')].map((p) => p.dataset.tslInstance);
    window.dispatchEvent(new Event('afterprint'));
    expect(marked).toEqual(['terminal']);
  });
});

describe('closing is pending only when the panel has to ask', () => {
  it('without close, with a yes, and with a promise', async () => {
    let answer: boolean | Promise<boolean> = true;
    const asking: DomPanelType = { id: 'asking', name: 'Asking', document: true, create: () => ({ close: () => answer }) };
    const { dock } = setup({ types: [...TYPES, asking] });
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'plain' }));
    dock.dispatch(cmd.panel.open({ panelType: 'asking', instance: 'a1' }));
    dock.dispatch(cmd.panel.open({ panelType: 'asking', instance: 'a2' }));
    dock.dispatch(cmd.panel.activate({ instance: 'a1' }));
    await frames(3);
    expect(dock.dispatch(cmd.panel.close({ instance: 'plain' })).status).toBe('applied');
    expect(dock.dispatch(cmd.panel.close({ instance: 'a1' })).status).toBe('applied');
    dock.dispatch(cmd.panel.activate({ instance: 'a2' }));
    await frames(2);
    answer = Promise.resolve(true);
    const r = dock.dispatch(cmd.panel.close({ instance: 'a2' }));
    expect(r.status).toBe('pending');
    if (r.status === 'pending') expect((await r.result).status).toBe('applied');
  });
});

describe('language', () => {
  it('names carry the dock language unless setTitle says another; setLanguage retexts', async () => {
    let outline = 'Esquema';
    const titled: DomPanelType = {
      id: 'titled',
      name: 'Titled',
      single: true,
      create: (ctx: PanelContext) => ctx.setTitle('Hello', { lang: 'en' }),
    };
    const types = [...TYPES.filter((t) => t.id !== 'outline'), { ...(TYPES.find((t) => t.id === 'outline') as DomPanelType), name: () => outline }, titled];
    const { dock, view } = setup({ types }, { lang: 'es' });
    dock.dispatch(cmd.panel.open({ panelType: 'titled', at: { kind: 'group', group: 'bottom' } }));
    dock.dispatch(cmd.panel.activate({ instance: 'titled' }));
    await frames(3);
    await until(() => q('.tsl-name', tab('titled')).textContent === 'Hello');
    const name = (id: string): HTMLElement => q('.tsl-name', tab(id));
    expect(name('outline').lang).toBe('es');
    expect(name('outline').textContent).toBe('Esquema');
    expect(name('titled').lang).toBe('en');
    outline = 'Plan';
    view.setLanguage('fr', { empty: { title: () => 'Rien ici' } });
    view.flush();
    expect(name('outline').lang).toBe('fr');
    expect(name('outline').textContent).toBe('Plan');
    expect(name('titled').lang).toBe('en');
    expect(q('.tsl-empty-title').textContent).toBe('Rien ici');
    view.setMessages({});
    view.flush();
    expect(q('.tsl-empty-title').textContent).toBe('No panels here');
  });
});

describe('separator menu button', () => {
  it('shows while the separator has focus, Tab reaches it, and it opens the menu', async () => {
    setup();
    await frames(2);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    const btn = sep.nextElementSibling as HTMLButtonElement;
    expect(btn.classList.contains('tsl-sep-menu')).toBe(true);
    expect(getComputedStyle(btn).display).toBe('none');
    sep.focus();
    expect(getComputedStyle(btn).display).not.toBe('none');
    expect(btn.getAttribute('aria-label')).toMatch(/^Size options for /);
    await userEvent.tab();
    expect(focused()).toBe(btn);
    await userEvent.keyboard('{Enter}');
    await until(() => !!document.querySelector('[role="menu"]'));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await until(() => focused() === btn);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    await userEvent.tab({ shift: true });
    expect(focused()).toBe(sep);
  });

  it('follows its separator when it moves with the keys', async () => {
    setup();
    await frames(2);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    sep.focus();
    const middle = (e: Element): number => e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2;
    const before = middle(sep);
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await frames();
    expect(middle(sep)).toBeGreaterThan(before + 50);
    expect(Math.abs(middle(sep.nextElementSibling as Element) - middle(sep))).toBeLessThan(1);
  });

  it('opens with a click too: pressing it takes focus, also in Safari, and does not hide it', async () => {
    setup();
    await frames(2);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    sep.focus();
    await userEvent.click(sep.nextElementSibling as HTMLElement);
    expect(document.querySelector('[role="menu"]')).not.toBe(null);
  });
});

describe('tooltips (WCAG 1.4.13)', () => {
  it('show on keyboard focus without covering the button, and Escape dismisses without moving focus', async () => {
    setup();
    await frames(2);
    const side = group('side');
    const menuBtn = q<HTMLButtonElement>('.tsl-groupmenu', side);
    tab('explorer').focus();
    for (let i = 0; i < 6 && focused() !== menuBtn; i++) await userEvent.tab();
    expect(focused()).toBe(menuBtn);
    await until(tipShown, 120);
    expect(tooltip().textContent).toBe('Group menu');
    expect(overlap(tooltip().getBoundingClientRect(), menuBtn.getBoundingClientRect())).toBe(false);
    expect(tooltip().getAttribute('aria-hidden')).toBe('true');
    await userEvent.keyboard('{Escape}');
    expect(tipShown()).toBe(false);
    expect(focused()).toBe(menuBtn);
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('show on hover, stay while the pointer is on them, and go when it leaves', async () => {
    setup();
    await frames(2);
    const menuBtn = q<HTMLButtonElement>('.tsl-groupmenu', group('side'));
    await userEvent.hover(menuBtn);
    await until(tipShown, 120);
    await userEvent.hover(tooltip());
    await sleep(300);
    expect(tipShown()).toBe(true);
    await userEvent.hover(q('.tsl-group[data-tsl-node="docs"] .tsl-empty-title'));
    await until(() => !tipShown());
  });

  it('a tip under a resting pointer does not take the app\'s Escape', async () => {
    setup();
    await until(() => created.includes('explorer'));
    const input = q<HTMLInputElement>('[data-test="explorer-input"]');
    const heard: string[] = [];
    input.addEventListener('keydown', (e) => heard.push(e.key));
    await userEvent.hover(q<HTMLButtonElement>('.tsl-groupmenu', group('side')));
    await until(tipShown, 120);
    input.focus();
    await userEvent.keyboard('{Escape}');
    expect(heard).toEqual(['Escape']);
    expect(tipShown()).toBe(false);
  });

  it('a tab wider than its strip shrinks to it: the name is cut and its close button stays in view', async () => {
    const { dock } = setup({}, {}, { width: 600, height: 400 });
    const long = 'A document with a name far too long for any tab strip';
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'long', title: long, at: { kind: 'group', group: 'side' } }));
    dock.dispatch(cmd.panel.activate({ instance: 'long' }));
    await frames(3);
    const t = tab('long');
    const list = t.parentElement as HTMLElement;
    const em = parseFloat(getComputedStyle(t).fontSize);
    // The strip is narrower than the 16em cap, or this test would prove nothing.
    expect(list.clientWidth).toBeLessThan(16 * em);
    const lr = list.getBoundingClientRect();
    t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const tr = t.getBoundingClientRect();
    expect(tr.width).toBeLessThanOrEqual(lr.width + 0.5);
    const close = q<HTMLElement>('.tsl-close', t).getBoundingClientRect();
    expect(close.width).toBeGreaterThan(0);
    expect(close.left).toBeGreaterThanOrEqual(lr.left - 0.5);
    expect(close.right).toBeLessThanOrEqual(lr.right + 0.5);
    const n = q('.tsl-name', t);
    expect(n.scrollWidth).toBeGreaterThan(n.clientWidth);
    t.focus();
    await until(tipShown, 120);
    expect(tooltip().textContent).toBe(long);
  });

  it('a cut tab name shows the whole name; a whole one shows none', async () => {
    // Wide enough for «Explorer» to fit whole in what the strip leaves beside «More».
    const { dock } = setup({}, {}, { width: 1000, height: 400 });
    const long = 'A document with a name far too long for any tab strip';
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'long', title: long, at: { kind: 'group', group: 'side' } }));
    await frames(3);
    const t = tab('long');
    const n = q('.tsl-name', t);
    expect(n.scrollWidth).toBeGreaterThan(n.clientWidth);
    expect(t.getAttribute('aria-label') ?? t.textContent).toContain(long);
    tab('explorer').focus();
    await userEvent.keyboard('{End}');
    expect(focused()).toBe(t);
    await until(tipShown, 120);
    expect(tooltip().textContent).toBe(long);
    await userEvent.keyboard('{Home}');
    expect(focused()).toBe(tab('explorer'));
    await frames();
    expect(tipShown()).toBe(false);
  });
});

describe('the dock\'s texts carry its language (WCAG 3.1.2)', () => {
  it('header, empty state, separator, menus, live region; never the app\'s panels', async () => {
    document.documentElement.lang = 'en';
    const { view } = setup({}, { lang: 'es' });
    await until(() => created.includes('explorer'));
    const langOf = (el: Element): string => (el.closest('[lang]') as HTMLElement | null)?.lang ?? '';
    expect(langOf(q('.tsl-header', group('side')))).toBe('es');
    expect(langOf(q('.tsl-empty-title'))).toBe('es');
    expect(langOf(q('.tsl-separator'))).toBe('es');
    expect(langOf(q('.tsl-live'))).toBe('es');
    expect(langOf(q('[data-test="explorer-input"]'))).toBe('en');
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    expect(langOf(q('[role="menu"]'))).toBe('es');
    await userEvent.keyboard('{Escape}');
    view.setLanguage('fr');
    view.flush();
    expect(langOf(q('.tsl-header', group('side')))).toBe('fr');
    expect(langOf(q('.tsl-live'))).toBe('fr');
  });
});

describe('tab group colours', () => {
  const luminance = (rgb: string): number => {
    const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((c) => {
      const v = Number(c) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string): number => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };

  for (const scheme of ['light', 'dark'] as const) {
    it(`all eight reach 3:1 against the background in ${scheme}`, async () => {
      const { container } = setup();
      container.style.colorScheme = scheme;
      await frames();
      const bg = getComputedStyle(group('side')).backgroundColor;
      for (const c of ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'grey']) {
        const probe = document.createElement('span');
        probe.style.color = `var(--tsl-group-${c})`;
        container.append(probe);
        const fg = getComputedStyle(probe).color;
        probe.remove();
        expect([c, ratio(fg, bg) >= 3]).toEqual([c, true]);
      }
    });
  }
});

describe('a group without header', () => {
  it('keeps its menu box in its own corner', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.group.header({ group: 'bottom', position: 'none' }));
    await frames(2);
    const g = group('bottom').getBoundingClientRect();
    const h = q('.tsl-header', group('bottom')).getBoundingClientRect();
    expect(h.top).toBeGreaterThanOrEqual(g.top - 1);
    expect(h.right).toBeLessThanOrEqual(g.right + 1);
    expect(h.bottom).toBeLessThanOrEqual(g.bottom + 1);
  });
});
