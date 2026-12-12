// SPDX-License-Identifier: GPL-3.0-or-later
// PRD gaps closed on 2026-12-12 (`docs/diseno-dom.md`, 9).
import { build, cmd } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { en, type DomPanelType } from '../src/index.ts';
import { Matcher, platformOf } from '../src/keys.ts';
import { frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

const focused = (): HTMLElement => document.activeElement as HTMLElement;
const menuItems = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="menu"]:last-of-type [role^="menuitem"]')];
const item = (label: string | RegExp): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((b) =>
    typeof label === 'string' ? b.querySelector('span')?.textContent === label : label.test(b.querySelector('span')?.textContent ?? ''),
  );
  if (!found) throw new Error(`no menu item ${label}`);
  return found;
};
const sizeOf = (id: string): number => group(id).getBoundingClientRect().width;
const order = (g: string): string[] => [...group(g).querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.dataset.tslInstance as string);

describe('separator menu: larger and smaller with one pointer (WCAG 2.5.7)', () => {
  it('each press resizes and the menu stays open to press again', async () => {
    setup();
    await frames(2);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    const btn = sep.nextElementSibling as HTMLButtonElement;
    sep.focus();
    btn.click();
    await until(() => !!document.querySelector('[role="menu"]'));
    const before = sizeOf('side');
    item(/^Make .* larger$/).click();
    await frames(2);
    const once = sizeOf('side');
    expect(once).toBeGreaterThan(before);
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    item(/^Make .* larger$/).click();
    await frames(2);
    const twice = sizeOf('side');
    expect(twice).toBeGreaterThan(once);
    item(/^Make .* smaller$/).click();
    await frames(2);
    expect(sizeOf('side')).toBeLessThan(twice);
    await userEvent.keyboard('{Escape}');
    await until(() => !document.querySelector('[role="menu"]'));
  });

  it('a separator whose first side is a split controls that split', async () => {
    setup({
      layouts: [
        {
          id: 'nested',
          widths: ['compact', 'medium', 'expanded'],
          main: build.split('inline', [1, build.split('block', [1, build.tabs(['explorer'], { id: 'a' })], [1, build.tabs(['outline'], { id: 'b' })])], [1, build.tabs(['terminal'], { id: 'c' })]),
        },
      ],
    });
    await frames(2);
    const top = q('.tsl-dock .tsl-split');
    const sep = q(':scope > .tsl-separator', top);
    const inner = q(':scope > .tsl-split', top);
    expect(inner.id).not.toBe('');
    expect(sep.getAttribute('aria-controls')).toBe(inner.id);
  });
});

describe('reordering tabs without dragging', () => {
  it('«Move…» offers places in the same group', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' }));
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e2' }));
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e3' }));
    await frames(3);
    expect(order('docs')).toEqual(['e1', 'e2', 'e3']);
    tab('e3').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    item('Move…').click();
    await until(() => menuItems().some((b) => b.textContent === 'In this group'));
    item('In this group').click();
    await until(() => menuItems().some((b) => /^Before /.test(b.textContent ?? '')));
    // Same names get their place; «At the end» is left out because e3 is already there.
    expect(menuItems().map((b) => b.textContent)).toEqual(['Before Editor, tab 1', 'Before Editor, tab 2']);
    menuItems()[0]?.click();
    await frames(3);
    expect(order('docs')).toEqual(['e3', 'e1', 'e2']);
    expect(focused()).toBe(tab('e3'));
  });

  it('labels name only visible tabs and leave out places that change nothing visible', async () => {
    const { dock } = setup();
    // Hidden between explorer and outline.
    dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'group', group: 'side', index: 1 } }));
    dock.dispatch(cmd.panel.hide({ instance: 'terminal' }));
    await frames(3);
    expect(order('side')).toEqual(['explorer', 'outline']);
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    item('Move…').click();
    await until(() => menuItems().some((b) => b.textContent === 'In this group'));
    item('In this group').click();
    await until(() => menuItems().some((b) => b.textContent === 'At the end'));
    expect(menuItems().map((b) => b.textContent)).toEqual(['At the end']);
    await userEvent.keyboard('{Escape}{Escape}{Escape}');
  });
});

describe('tabs in several rows', () => {
  it('arrows follow reading order across rows and the focused tab is never hidden', async () => {
    const { dock } = setup({}, {}, { width: 700, height: 500 });
    dock.dispatch(cmd.prefs.set({ prefs: { tabOverflow: 'wrap' } }));
    for (let i = 1; i <= 10; i++) dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: `w${i}`, title: `Document number ${i}` }));
    await frames(4);
    const tabs = [...group('docs').querySelectorAll<HTMLElement>('[role="tab"]')];
    const rows = new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top)));
    expect(rows.size).toBeGreaterThan(1);
    expect(q<HTMLButtonElement>('.tsl-more', group('docs')).hidden).toBe(true);
    tabs[0]?.focus();
    const list = q('.tsl-tablist:not(.tsl-pinned)', group('docs'));
    for (let i = 1; i < tabs.length; i++) {
      await userEvent.keyboard('{ArrowRight}');
      expect(focused()).toBe(tabs[i]);
      // Whole inside the tab list, which clips nothing in this mode.
      const r = focused().getBoundingClientRect();
      const box = list.getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(box.top - 1);
      expect(r.bottom).toBeLessThanOrEqual(box.bottom + 1);
      expect(r.left).toBeGreaterThanOrEqual(box.left - 1);
      expect(r.right).toBeLessThanOrEqual(box.right + 1);
    }
    expect(list.scrollHeight).toBeLessThanOrEqual(list.clientHeight + 1);
    // The panel still has room under the rows.
    expect(q('.tsl-panels', group('docs')).getBoundingClientRect().height).toBeGreaterThan(0);
  });
});

describe('shortcuts are shown', () => {
  it('menus show them as the user sees them and tabs carry aria-keyshortcuts', async () => {
    const { dock } = setup();
    await frames(2);
    const platform = platformOf(window);
    const aria = Matcher.ariaKeys(dock.shortcuts(), 'group.tab.1', platform);
    expect(aria).toBeTruthy();
    expect(tab('explorer').getAttribute('aria-keyshortcuts')).toBe(aria);
    expect(tab('outline').getAttribute('aria-keyshortcuts')).toBe(Matcher.ariaKeys(dock.shortcuts(), 'group.tab.2', platform));
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await until(() => !!document.querySelector('[role="menu"]'));
    const move = item('Move…');
    const shown = q('.tsl-menu-keys', move);
    expect(shown.getAttribute('aria-hidden')).toBe('true');
    expect(shown.textContent).toBe(platform === 'mac' ? '⌃⇧M' : 'Alt+Shift+M');
    await userEvent.keyboard('{Escape}');
  });

  it('digits and punctuation show what the key types in the layout', () => {
    const map = { a: { keys: ['Ctrl+Digit1'], scope: 'controls' as const }, b: { keys: ['Ctrl+BracketLeft'], scope: 'controls' as const } };
    const azerty = new Map([['Digit1', '&'], ['BracketLeft', '^']]);
    expect(Matcher.displayKeys(map, 'a', 'other', azerty, en.keyNames)).toBe('Ctrl+&');
    expect(Matcher.displayKeys(map, 'b', 'other', azerty, en.keyNames)).toBe('Ctrl+^');
    expect(Matcher.displayKeys(map, 'a', 'other', null, en.keyNames)).toBe('Ctrl+1');
    expect(Matcher.displayKeys(map, 'b', 'other', null, { ...en.keyNames, Ctrl: 'Strg' })).toBe('Strg+[');
  });
});

describe('the dock’s own icons can be replaced', () => {
  it('close, group menu and separator menu use the app’s icons, hidden from assistive technology', async () => {
    const icon = (name: string) => (): Element => Object.assign(document.createElement('i'), { className: `app-${name}` });
    setup({}, { dockIcons: { close: icon('close'), groupMenu: icon('menu'), separatorMenu: icon('sep') } });
    await frames(2);
    expect(q('.tsl-close i.app-close', tab('explorer')).getAttribute('aria-hidden')).toBe('true');
    expect(q('.tsl-groupmenu i.app-menu', group('side')).getAttribute('aria-hidden')).toBe('true');
    expect(q('.tsl-sep-menu i.app-sep')).toBeTruthy();
    expect(q('.tsl-groupmenu', group('side')).getAttribute('aria-label')).toBe('Group menu');
  });
});

describe('English texts use Intl', () => {
  it('numbers and plurals', () => {
    expect(en.more(1234)).toBe('1,234 more');
    expect(en.tabGroupToggle('Docs', 1)).toBe('Docs, 1 tab');
    expect(en.tabGroupToggle('Docs', 2)).toBe('Docs, 2 tabs');
  });
});

describe('a second close while the app decides', () => {
  it('asks the panel once', async () => {
    let asked = 0;
    let answer: (v: boolean) => void = () => {};
    const asking: DomPanelType = {
      id: 'asking',
      name: 'Asking',
      document: true,
      create: () => ({
        close: () => {
          asked++;
          return new Promise<boolean>((r) => (answer = r));
        },
      }),
    };
    const { dock } = setup({ types: [...TYPES, asking] });
    dock.dispatch(cmd.panel.open({ panelType: 'asking', instance: 'a' }));
    await frames(3);
    tab('a').focus();
    await userEvent.keyboard('{Delete}');
    await userEvent.keyboard('{Delete}');
    expect(asked).toBe(1);
    answer(true);
    await until(() => !document.querySelector('[data-tsl-instance="a"]'));
  });
});

describe('pinned tabs in the same row', () => {
  it('one list, pinned first, each saying it is pinned; F6 has no second list', async () => {
    const pinnable = TYPES.map((t) => ({ ...t, permissions: { ...t.permissions, pin: true } }));
    const { dock } = setup({ types: pinnable });
    dock.dispatch(cmd.panel.pin({ instance: 'outline', pinned: true }));
    await frames(2);
    expect(q('.tsl-pinned', group('side')).hidden).toBe(false);
    dock.dispatch(cmd.prefs.set({ prefs: { pinnedTabs: 'inline' } }));
    await frames(2);
    expect(q('.tsl-pinned', group('side')).hidden).toBe(true);
    expect(order('side')).toEqual(['outline', 'explorer']);
    expect(tab('outline').parentElement).toBe(tab('explorer').parentElement);
    expect(q('.tsl-extra', tab('outline')).textContent).toContain('Pinned');
    expect(q('.tsl-extra', tab('explorer')).textContent).not.toContain('Pinned');
  });
});

describe('single tab header', () => {
  it('shows only the active tab and More reaches the rest', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.group.singleTab({ group: 'side', on: true }));
    await frames(3);
    expect(order('side')).toEqual(['explorer']);
    const more = q<HTMLButtonElement>('.tsl-more', group('side'));
    await until(() => !more.hidden);
    expect(more.textContent).toBe('1 more');
    more.click();
    await until(() => !!document.querySelector('[role="listbox"]'));
    const opt = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Outline'));
    opt?.click();
    await frames(3);
    expect(order('side')).toEqual(['outline']);
    expect(focused()).toBe(tab('outline'));
  });

  it('is a checkbox in the group menu', async () => {
    setup();
    await frames(2);
    q<HTMLButtonElement>('.tsl-groupmenu', group('side')).click();
    await until(() => !!document.querySelector('[role="menu"]'));
    const single = item('Show only the active tab');
    expect(single.getAttribute('role')).toBe('menuitemcheckbox');
    expect(single.getAttribute('aria-checked')).toBe('false');
    single.click();
    await frames(3);
    expect(group('side').hasAttribute('data-tsl-single')).toBe(true);
  });
});
