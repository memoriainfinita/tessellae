// SPDX-License-Identifier: GPL-3.0-or-later
import axe from 'axe-core';
import { activeLayout, build, cmd, panelNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { eventChord, type DomPanelType, type PanelContext } from '../src/index.ts';
import { created, events, frames, q, setup, tab, until } from './helpers.ts';

const focused = (): Element | null => document.activeElement;
const violations = async (el: Element): Promise<string[]> => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};
const menuItem = (label: string): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((m) => m.firstElementChild?.textContent === label) as HTMLElement;

describe('keys follow the keyboard layout', () => {
  const ev = (init: KeyboardEventInit): KeyboardEvent => new KeyboardEvent('keydown', init);
  it('letters by key, digits by code', () => {
    // QWERTZ: the Z key sits where QWERTY has Y.
    expect(eventChord(ev({ key: 'Z', code: 'KeyY', altKey: true, shiftKey: true }))).toBe('Alt+Shift+KeyZ');
    // AZERTY: M sits where QWERTY has the semicolon.
    expect(eventChord(ev({ key: 'M', code: 'Semicolon', altKey: true, shiftKey: true }))).toBe('Alt+Shift+KeyM');
    // Shift changes the digit's character, not its code.
    expect(eventChord(ev({ key: '!', code: 'Digit1', altKey: true, shiftKey: true }))).toBe('Alt+Shift+Digit1');
    // A non-Latin letter goes by code.
    expect(eventChord(ev({ key: 'ж', code: 'Semicolon', ctrlKey: true }))).toBe('Ctrl+Semicolon');
    expect(eventChord(ev({ key: 'F6', code: 'F6' }))).toBe('F6');
    expect(eventChord(ev({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }))).toBe(null);
  });
});

describe('announcements say names, never ids', () => {
  it('undo names the command and layout switches name the layout', async () => {
    const { dock, notes } = setup({
      layouts: [
        { id: 'desktop', name: 'Desk', widths: ['medium', 'expanded'], main: build.tabs(['explorer', 'outline'], { id: 'a' }) },
        { id: 'phone', name: () => 'Phone', widths: ['compact'], main: build.tabs(['explorer', 'outline'], { id: 'b' }) },
      ],
    });
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    dock.dispatch(cmd.history.undo());
    dock.setViewport({ width: 400, height: 600 });
    await frames(2);
    expect(notes.join(' | ')).toContain('Undone: hide panel');
    expect(notes.join(' | ')).toContain('Layout Phone');
    for (const n of notes) expect(n).not.toMatch(/\b[a-z]+\.[a-z]+\b/i);
  });
});

describe('focus is never left on body', () => {
  it('when the app hides the focused tab', async () => {
    const { dock, container } = setup();
    await frames();
    tab('outline').focus();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await frames(2);
    expect(focused()).not.toBe(document.body);
    expect(container.contains(focused())).toBe(true);
  });
});

describe('overflow', () => {
  it('More counts the tabs out of view; the focused tab is whole and the dock does not scroll', async () => {
    const { dock, container } = setup({}, {}, { width: 700, height: 400 });
    for (let i = 0; i < 8; i++) dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: `e${i}`, title: `Document number ${i}` }));
    await frames(4);
    const docs = q('.tsl-group[data-tsl-node="docs"]');
    const more = q<HTMLButtonElement>('.tsl-more', docs);
    await until(() => !more.hidden);
    const list = q('.tsl-tablist:not(.tsl-pinned)', docs);
    q('[role="tab"]', list).focus();
    await userEvent.keyboard('{End}');
    await frames(2);
    const t = focused() as HTMLElement;
    const lr = list.getBoundingClientRect();
    const tr = t.getBoundingClientRect();
    expect(tr.left).toBeGreaterThanOrEqual(lr.left - 1);
    expect(tr.right).toBeLessThanOrEqual(lr.right + 1);
    // Only the tab list scrolls: nothing between it and the container.
    for (let el: HTMLElement | null = list.parentElement; el && el !== container.parentElement; el = el.parentElement) {
      expect([el.className, el.scrollLeft, el.scrollTop]).toEqual([el.className, 0, 0]);
    }
    const count = (): number => Number(/\d+/.exec(more.textContent ?? '')?.[0]);
    const hidden = count();
    expect(hidden).toBeGreaterThan(0);
    expect(hidden).toBeLessThan(8);
    // More and the group menu stay in the row of the tabs.
    expect(Math.round(more.getBoundingClientRect().top)).toBe(Math.round(lr.top));

    // A collapsed tab group's members are not counted as out of view.
    dock.dispatch(cmd.tabGroup.create({ group: 'docs', members: ['e0', 'e1', 'e2'], name: 'Old', color: 'grey' }));
    const tg = (activeLayout(dock.state).nodes.docs as { tabGroups?: { id: string }[] }).tabGroups?.[0]?.id as string;
    dock.dispatch(cmd.tabGroup.collapse({ group: 'docs', tabGroup: tg, collapsed: true }));
    await frames(4);
    const shown = list.querySelectorAll('[role="tab"]').length;
    expect(more.hidden || count() < shown).toBe(true);
  });
});

describe('locked layout', () => {
  it('choosing a disabled item says the layout is locked', async () => {
    const { dock, notes } = setup();
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    notes.length = 0;
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    menuItem('Move…').focus();
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(notes).toContain('The layout is locked');
    await userEvent.keyboard('{Escape}');
  });
});

describe('pinned tabs and tab groups', () => {
  it('pinned tabs go in their own row', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.panel.pin({ instance: 'outline', pinned: true }));
    await frames(2);
    const side = q('.tsl-group[data-tsl-node="side"]');
    const pinned = q('.tsl-pinned', side);
    const main = q('.tsl-tablist:not(.tsl-pinned)', side);
    expect(pinned.getAttribute('aria-label')).toBe('Pinned');
    expect(pinned.getBoundingClientRect().bottom).toBeLessThanOrEqual(main.getBoundingClientRect().top + 1);
  });

  it('a tab group is created, coloured and collapsed from menus', async () => {
    const { dock } = setup();
    await frames();
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    menuItem('Add to new tab group').focus();
    await userEvent.keyboard('{Enter}');
    await frames(2);
    const chip = q<HTMLButtonElement>('.tsl-chip');
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(chip.textContent).toBe('Group 1, 1 tab');
    chip.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    menuItem('Colour').focus();
    await userEvent.keyboard('{ArrowRight}');
    menuItem('Green').focus();
    await userEvent.keyboard('{Enter}');
    await frames(2);
    const node = activeLayout(dock.state).nodes.side as { tabGroups?: { color: string }[] };
    expect(node.tabGroups?.[0]?.color).toBe('green');
    await until(() => focused() === q('.tsl-chip'));
    await userEvent.keyboard('{Enter}');
    await frames(2);
    expect(q('.tsl-chip').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('axe on every state of the tabs', () => {
  it('pinned tabs, a tab group, vertical header and no header', async () => {
    const { dock, container } = setup();
    dock.dispatch(cmd.panel.pin({ instance: 'explorer', pinned: true }));
    dock.dispatch(cmd.tabGroup.create({ group: 'side', members: ['outline'], name: 'Docs', color: 'blue' }));
    dock.dispatch(cmd.group.header({ group: 'bottom', position: 'inline-start' }));
    dock.dispatch(cmd.group.header({ group: 'docs', position: 'none' }));
    await until(() => created.length >= 2);
    await frames(3);
    expect(q('.tsl-group[data-tsl-node="bottom"] .tsl-tablist:not(.tsl-pinned)').getAttribute('aria-orientation')).toBe('vertical');
    expect(await violations(container)).toEqual([]);
  });

  it('the failure panel, an open menu and the picker', async () => {
    const { dock, container } = setup({}, { onError: () => {} });
    dock.dispatch(cmd.panel.open({ panelType: 'broken', at: { kind: 'group', group: 'bottom' } }));
    dock.dispatch(cmd.panel.activate({ instance: 'broken' }));
    await until(() => !!document.querySelector('[data-tsl="failure"]'));
    expect(await violations(container)).toEqual([]);
    tab('terminal').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    expect(await violations(document.body)).toEqual([]);
    await userEvent.keyboard('{Escape}');
  });

  it('the tab picker', async () => {
    const { dock } = setup({}, {}, { width: 700, height: 400 });
    for (let i = 0; i < 8; i++) dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: `e${i}`, title: `Document number ${i}` }));
    await frames(4);
    const more = q<HTMLButtonElement>('.tsl-group[data-tsl-node="docs"] .tsl-more');
    await until(() => !more.hidden);
    more.focus();
    await userEvent.keyboard('{Enter}');
    await until(() => !!document.querySelector('[data-tsl="picker"]'));
    expect(await violations(document.body)).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await frames();
    expect(document.querySelector('[data-tsl="picker"]')).toBeNull();
    expect(focused()).toBe(more);
  });
});

describe('moving without moveBefore()', () => {
  it('uses the fallback, tells the panel before and after, and keeps focus', async () => {
    const protos = [Element.prototype, Document.prototype, DocumentFragment.prototype] as unknown as Record<string, unknown>[];
    const saved = protos.map((p) => Object.getOwnPropertyDescriptor(p, 'moveBefore'));
    for (const p of protos) delete p.moveBefore;
    const moves: string[] = [];
    try {
      const { dock } = setup({
        types: [
          {
            id: 'explorer',
            name: 'Explorer',
            single: true,
            create: (ctx: PanelContext) => {
              ctx.host.append(Object.assign(document.createElement('input'), { ariaLabel: 'field' }));
              return { beforeMove: () => moves.push('before'), afterMove: () => moves.push('after') };
            },
          },
          { id: 'outline', name: 'Outline', single: true },
          { id: 'terminal', name: 'Terminal', single: true },
        ] as DomPanelType[],
      });
      await until(() => !!document.querySelector('.tsl-tabpanel[data-tsl-instance="explorer"] input'));
      tab('explorer').focus();
      dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } }));
      await frames(2);
      // One pair per move (`diseno-dom.md`, 2): the panel reloads once.
      expect(moves).toEqual(['before', 'after']);
      expect(focused()).not.toBe(document.body);
    } finally {
      protos.forEach((p, i) => {
        const d = saved[i];
        if (d) Object.defineProperty(p, 'moveBefore', d);
      });
    }
  });

  it('records which path each browser takes', () => {
    const has = typeof (Element.prototype as Element & { moveBefore?: unknown }).moveBefore === 'function';
    console.info(`moveBefore: ${has} (${navigator.userAgent})`);
    expect(typeof has).toBe('boolean');
  });

  it('with moveBefore(), panels are not told about moves', async () => {
    if (typeof (Element.prototype as Element & { moveBefore?: unknown }).moveBefore !== 'function') return;
    const moves: string[] = [];
    const { dock } = setup({
      types: [
        {
          id: 'explorer',
          name: 'Explorer',
          single: true,
          create: (ctx: PanelContext) => {
            created.push(ctx.instance);
            return { beforeMove: () => moves.push('before'), afterMove: () => moves.push('after') };
          },
        },
        { id: 'outline', name: 'Outline', single: true },
        { id: 'terminal', name: 'Terminal', single: true },
      ] as DomPanelType[],
    });
    await until(() => created.includes('explorer'));
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } }));
    await frames(2);
    expect(panelNode(activeLayout(dock.state), 'explorer')?.parent).toBe('bottom');
    expect(moves).toEqual([]);
  });
});
