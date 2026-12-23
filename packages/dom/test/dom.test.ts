// SPDX-License-Identifier: GPL-3.0-or-later
import axe from 'axe-core';
import { activeLayout, cmd, groupOf, panelNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { created, events, frames, group, q, setup, tab, until } from './helpers.ts';

const focused = (): Element | null => document.activeElement;

describe('mounting', () => {
  it('paints groups with the APG tabs pattern and creates only what is shown', async () => {
    const { container } = setup();
    await frames();
    const lists = container.querySelectorAll('[role="tablist"]:not([hidden])');
    expect(lists.length).toBe(2);
    const t = tab('explorer');
    expect(t.getAttribute('aria-selected')).toBe('true');
    const panel = document.getElementById(t.getAttribute('aria-controls') as string) as HTMLElement;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(t.id);
    expect(tab('outline').getAttribute('aria-selected')).toBe('false');
    await until(() => created.length === 2);
    expect(created.sort()).toEqual(['explorer', 'terminal']);
    expect(tab('outline').tabIndex).toBe(-1);
    expect(t.tabIndex).toBe(0);
  });

  it('has no axe violations', async () => {
    const { container } = setup();
    await until(() => created.length === 2);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });

  it('shows the empty state with a named, focusable entry', async () => {
    const { container } = setup();
    await frames();
    const empty = q('.tsl-group[data-tsl-node="docs"] .tsl-empty', container);
    expect(empty.getAttribute('aria-label')).toBe('No panels here');
    expect(empty.tabIndex).toBe(0);
    expect(q('[data-tsl="empty-open"]', empty).textContent).toBe('Open panel…');
  });

  it('keeps the container busy while loading', async () => {
    let release: (v: unknown) => void = () => {};
    const storage = {
      load: () => new Promise((r) => (release = r)),
      save: async () => {},
      backup: async () => {},
    };
    const { container, dock } = setup({ storage });
    expect(container.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('[role="tab"]')).toBeNull();
    release(null);
    await dock.ready;
    await frames();
    expect(container.hasAttribute('aria-busy')).toBe(false);
    expect(container.querySelector('[role="tab"]')).not.toBeNull();
  });
});

describe('tabs', () => {
  it('arrows move focus without activating; Enter activates and creates once', async () => {
    const { dock } = setup();
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe(tab('outline'));
    expect(activeLayout(dock.state).active.side).toBe('explorer');
    expect(created).not.toContain('outline');
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(activeLayout(dock.state).active.side).toBe('outline');
    expect(tab('outline').getAttribute('aria-selected')).toBe('true');
    await until(() => created.includes('outline'));
    await userEvent.keyboard('{Home}');
    expect(focused()).toBe(tab('explorer'));
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(created.filter((x) => x === 'outline')).toHaveLength(1);
    expect(events).toContain('outline:hidden');
  });

  it('mirrors arrows in right-to-left', async () => {
    const { container } = setup();
    container.dir = 'rtl';
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(focused()).toBe(tab('outline'));
  });

  it('closes a document with the middle button and hides a panel with Delete', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' }));
    await frames();
    tab('e1').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }));
    await until(() => !dock.state.doc.instances.e1);
    await until(() => events.includes('e1:disposed'));
    tab('terminal').focus();
    await userEvent.keyboard('{Delete}');
    await frames();
    expect(panelNode(activeLayout(dock.state), 'terminal')?.hidden).toBe(true);
    expect(document.querySelector('[role="tab"][data-tsl-instance="terminal"]')).toBeNull();
  });

  it('renames with F2 in a field outside the tab list', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' }));
    await frames();
    tab('e1').focus();
    await userEvent.keyboard('{F2}');
    const input = q<HTMLInputElement>('[data-tsl="rename"]');
    expect(input.closest('[role="tablist"]')).toBeNull();
    await userEvent.keyboard('{Control>}a{/Control}Notes{Enter}');
    await frames();
    expect(dock.state.doc.instances.e1?.title).toBe('Notes');
    expect(q('.tsl-name', tab('e1')).textContent).toBe('Notes');
    expect(focused()).toBe(tab('e1'));
  });
});

describe('focus between groups', () => {
  it('F6 and Shift+F6 walk the groups in reading order, even from inside a panel', async () => {
    setup();
    await until(() => created.length === 2);
    q('[data-test="explorer-input"]').focus();
    await userEvent.keyboard('{F6}');
    expect(focused()).toBe(q('.tsl-group[data-tsl-node="docs"] .tsl-empty'));
    await userEvent.keyboard('{F6}');
    expect(focused()).toBe(tab('terminal'));
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    expect(focused()).toBe(q('.tsl-group[data-tsl-node="docs"] .tsl-empty'));
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    // Back to the last focused element of the first group.
    expect(focused()).toBe(q('[data-test="explorer-input"]'));
  });

  it('does not take other shortcuts from inside a panel', async () => {
    const { dock } = setup();
    await until(() => created.length === 2);
    q('[data-test="explorer-input"]').focus();
    await userEvent.keyboard('{Delete}');
    expect(panelNode(activeLayout(dock.state), 'explorer')?.hidden).toBeUndefined();
  });
});

describe('separator', () => {
  it('is a slider with the APG splitter keys: arrows resize, one history step, Enter collapses', async () => {
    const { dock } = setup();
    await frames(4);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    expect(sep.getAttribute('role')).toBe('slider');
    // The axis it moves along, not the direction of its line.
    expect(sep.getAttribute('aria-orientation')).toBe('horizontal');
    expect(sep.getAttribute('aria-valuenow')).toBe('25');
    const before = (activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0] as number;
    sep.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    const after = (activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0] as number;
    expect(after - before).toBe(40);
    await frames();
    expect(Number(sep.getAttribute('aria-valuenow'))).toBeGreaterThan(25);
    expect(sep.getAttribute('aria-valuetext')).toMatch(/Explorer, Outline \d+%/);
    tab('explorer').focus();
    dock.dispatch(cmd.history.undo());
    expect((activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0]).toBe(before);
    sep.focus();
    await userEvent.keyboard('{Enter}');
    expect((activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0]).toBe(0);
  });
});

describe('menus', () => {
  it('Shift+F10 opens the tab menu; Escape gives focus back', async () => {
    setup();
    await frames();
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const menu = q('[role="menu"]');
    expect(menu.getAttribute('aria-label')).toBe('Outline menu');
    expect(focused()?.getAttribute('role')).toBe('menuitem');
    await userEvent.keyboard('{Escape}');
    await until(() => focused() === tab('outline'));
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('Move… by keyboard previews targets and moves keeping the host node', async () => {
    const { dock } = setup();
    await until(() => created.includes('explorer'));
    const host = q('[data-tsl-instance="explorer"] .tsl-host');
    const field = q<HTMLInputElement>('[data-test="explorer-input"]');
    field.value = 'kept';
    tab('explorer').focus();
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    expect(q('[role="menu"]').getAttribute('aria-label')).toBe('Move…');
    expect(focused()?.textContent).toBe('To group');
    await userEvent.keyboard('{ArrowRight}');
    const preview = q('[data-tsl="preview"]');
    expect(preview.hidden).toBe(false);
    // Pick the bottom group.
    for (let k = 0; k < 6 && !focused()?.textContent?.includes('Terminal'); k++) await userEvent.keyboard('{ArrowDown}');
    expect(focused()?.textContent).toContain('Terminal');
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(groupOf(activeLayout(dock.state), 'explorer')?.id).toBe('bottom');
    expect(preview.hidden).toBe(true);
    expect(q('[data-tsl-instance="explorer"] .tsl-host')).toBe(host);
    expect(q<HTMLInputElement>('[data-test="explorer-input"]').value).toBe('kept');
    await until(() => focused() === tab('explorer'));
  });

  it('locked layout: move is disabled but focusable', async () => {
    const { dock } = setup();
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const move = [...document.querySelectorAll('[role="menuitem"]')].find((m) => m.firstElementChild?.textContent === 'Move…') as HTMLElement;
    expect(move.getAttribute('aria-disabled')).toBe('true');
    await userEvent.keyboard('{Escape}');
  });
});

describe('panels', () => {
  it('shows the failure panel with retry and close when create throws', async () => {
    const { dock } = setup({}, { onError: () => {} });
    dock.dispatch(cmd.panel.open({ panelType: 'broken', at: { kind: 'group', group: 'bottom' } }));
    dock.dispatch(cmd.panel.activate({ instance: 'broken' }));
    await until(() => !!document.querySelector('[data-tsl="failure"]'));
    const box = q('[data-tsl="failure"]');
    expect(box.tabIndex).toBe(0);
    expect(document.getElementById(box.getAttribute('aria-labelledby') as string)?.textContent).toBe('Broken could not be opened');
    await frames();
    expect(tab('broken').hasAttribute('data-tsl-warning')).toBe(true);
    q('[data-tsl="failure-close"]', box).click();
    await frames();
    expect(panelNode(activeLayout(dock.state), 'broken')?.hidden).toBe(true);
  });

  it('announces commands with names, through ariaNotify', async () => {
    const { dock, notes } = setup();
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await Promise.resolve();
    await Promise.resolve();
    expect(notes).toContain('Outline hidden');
  });

  it("the app's announcement goes in the dock's queue: with the dock's own in the same microtask, one", async () => {
    const { dock, view, notes } = setup();
    await frames();
    notes.length = 0;
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    view.announce('Draft saved');
    view.announce('');
    await Promise.resolve();
    await Promise.resolve();
    expect(notes).toEqual(['Outline hidden. Draft saved']);
  });

  it('onAnnounce hears what the commands say, what the DOM layer says by itself and what the app says', async () => {
    const heard: string[] = [];
    const { dock, view, notes } = setup({}, { onAnnounce: (t) => heard.push(t) });
    await frames();
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await until(() => heard.includes('Outline hidden'));
    // A refusal the DOM layer says by itself: a locked layout, from the tab menu.
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    tab('explorer').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const move = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((e) => e.textContent?.includes('Move…'));
    move?.focus();
    await userEvent.keyboard('{Enter}');
    await until(() => heard.includes('The layout is locked'));
    await userEvent.keyboard('{Escape}');
    view.announce('Draft saved');
    await until(() => heard.includes('Draft saved'));
    // What it hears is what was said.
    expect(heard).toEqual(notes);
  });

  it('an onAnnounce that throws goes to onError, and the dock still says it', async () => {
    const errors: unknown[] = [];
    const { view, notes } = setup(
      {},
      {
        onAnnounce: () => {
          throw new Error('caption failed');
        },
        onError: (e) => errors.push(e),
      },
    );
    await frames();
    view.announce('Draft saved');
    await until(() => notes.includes('Draft saved'));
    expect(errors).toEqual([new Error('caption failed')]);
  });

  it('keeps a panel mounted in the parking when it leaves the layout', async () => {
    const { dock } = setup();
    await until(() => created.includes('explorer'));
    const host = q('[data-tsl-instance="explorer"] .tsl-host');
    dock.dispatch(cmd.panel.hide({ instance: 'explorer' }));
    await frames();
    expect(host.isConnected).toBe(true);
    expect(events).not.toContain('explorer:disposed');
  });

  it('marks the panels to print', async () => {
    setup({}, { print: (v) => v.filter((x) => x !== 'terminal') });
    await until(() => created.length === 2);
    window.dispatchEvent(new Event('beforeprint'));
    expect(q('.tsl-tabpanel[data-tsl-instance="explorer"]').hasAttribute('data-tsl-print')).toBe(true);
    expect(q('.tsl-tabpanel[data-tsl-instance="terminal"]').hasAttribute('data-tsl-print')).toBe(false);
    window.dispatchEvent(new Event('afterprint'));
  });

  it('maximize makes the other groups inert', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.group.maximize({ group: 'bottom' }));
    await frames();
    expect(group('side').hasAttribute('inert')).toBe(true);
    expect(group('bottom').hasAttribute('inert')).toBe(false);
  });
});

describe('passes', () => {
  const violations = async (el: Element): Promise<string[]> => {
    const r = await axe.run(el, { rules: { region: { enabled: false } } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  };

  it('right-to-left has no axe violations and mirrors the separator arrows', async () => {
    const { container, dock } = setup();
    container.dir = 'rtl';
    await until(() => created.length === 2);
    await frames(3);
    expect(await violations(container)).toEqual([]);
    const sep = q('.tsl-split[data-tsl-node="s:main"] > .tsl-separator');
    const before = (activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0] as number;
    sep.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect((activeLayout(dock.state).nodes['s:main'] as unknown as { sizes: number[] }).sizes[0]).toBeGreaterThan(before);
  });

  it('text spacing and a narrow container (400 % zoom) keep tabs and menus usable', async () => {
    const style = document.createElement('style');
    style.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
    document.head.append(style);
    try {
      const { container } = setup({}, {}, { width: 320, height: 256 });
      await until(() => created.length >= 1);
      await frames(3);
      expect(await violations(container)).toEqual([]);
      tab('outline').focus();
      await userEvent.keyboard('{Shift>}{F10}{/Shift}');
      const menu = q('[role="menu"]');
      const r = menu.getBoundingClientRect();
      expect(r.right).toBeLessThanOrEqual(window.innerWidth + 1);
      await userEvent.keyboard('{Escape}');
    } finally {
      style.remove();
    }
  });
});
