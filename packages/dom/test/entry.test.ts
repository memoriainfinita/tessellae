// SPDX-License-Identifier: GPL-3.0-or-later
// Bringing something from outside: native drop and «Open here» (`docs/diseno-arrastre.md`).
import { cmd } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { page, server, userEvent } from 'vitest/browser';
import type { Entry } from '../src/index.ts';
import { frames, group, q, setup, tab, until } from './helpers.ts';

const MIME = 'application/x-tessellae-test';
const order = (g: string): string[] => [...group(g).querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.dataset.tslInstance as string);

/** An entry that opens items of our own kind as editors titled with their text; anything else is refused. */
const entry = (opened: unknown[] = []): Entry => ({
  typeOf: (item) => (item instanceof DataTransfer ? (item.types.includes(MIME) ? 'editor' : null) : typeof item === 'string' ? 'editor' : null),
  open: (item, target) => {
    opened.push(target);
    const title = item instanceof DataTransfer ? item.getData(MIME) : String(item);
    return title === 'refuse' ? null : { title };
  },
});

const source = (text: string): HTMLElement => {
  const s = document.createElement('div');
  s.textContent = `drag ${text}`;
  s.draggable = true;
  s.style.cssText = 'position:fixed;left:1100px;top:20px;padding:8px';
  s.addEventListener('dragstart', (e) => {
    e.dataTransfer?.setData(MIME, text);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
  });
  document.body.append(s);
  return s;
};

/**
 * A drag from `s` to the centre of `to`. Real in Chromium and Firefox. The
 * WebKit that Playwright runs on Windows gives other data types and never
 * drops (2026-12-12), so there the browser's events are made by hand.
 */
async function dragTo(s: HTMLElement, to: HTMLElement): Promise<void> {
  if (server.browser !== 'webkit') {
    await userEvent.dragAndDrop(page.elementLocator(s), page.elementLocator(to));
    return;
  }
  const dt = new DataTransfer();
  s.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
  const r = to.getBoundingClientRect();
  const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  const fire = (type: string, el: Element): boolean => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  const under = document.elementFromPoint(at.clientX, at.clientY) ?? to;
  fire('dragenter', under);
  await frames(1);
  const over = document.elementFromPoint(at.clientX, at.clientY) ?? to;
  if (over !== under) {
    fire('dragenter', over);
    fire('dragleave', under);
  }
  const dropping = !fire('dragover', over);
  if (dropping) fire('drop', over);
  else fire('dragleave', over);
  s.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
}

const titled =(dock: ReturnType<typeof setup>['dock'], title: string): string | undefined =>
  Object.entries(dock.state.doc.instances).find(([, i]) => i.title === title)?.[0];

describe('native drop from outside', () => {
  it('dropping on a group opens a panel there, from the entry, and focuses it', async () => {
    const opened: unknown[] = [];
    const { dock } = setup({}, { entry: entry(opened) });
    await frames(2);
    const s = source('Notes');
    await dragTo(s, group('bottom'));
    await until(() => !!titled(dock, 'Notes'));
    const made = titled(dock, 'Notes') as string;
    expect(order('bottom')).toContain(made);
    expect(opened).toEqual([{ kind: 'group', group: 'bottom' }]);
    await until(() => document.activeElement === tab(made));
    expect(document.querySelector('.tsl-compass')).toBeNull();
    expect(document.querySelector('[data-tsl-dragging]')).toBeNull();
  });

  it('an item the entry refuses shows no targets and opens nothing', async () => {
    const { dock } = setup({}, { entry: { ...entry(), typeOf: () => null } });
    await frames(2);
    const before = Object.keys(dock.state.doc.instances).length;
    await dragTo(source('x'), group('bottom'));
    await frames(3);
    expect(Object.keys(dock.state.doc.instances).length).toBe(before);
    expect(document.querySelector('.tsl-compass')).toBeNull();
  });

  it('without an entry the dock takes nothing', async () => {
    const { dock } = setup();
    await frames(2);
    const before = Object.keys(dock.state.doc.instances).length;
    await dragTo(source('x'), group('bottom'));
    await frames(3);
    expect(Object.keys(dock.state.doc.instances).length).toBe(before);
  });

  it('a refusal at drop time is announced', async () => {
    const { dock, notes } = setup({}, { entry: entry() });
    await frames(2);
    const before = Object.keys(dock.state.doc.instances).length;
    await dragTo(source('refuse'), group('bottom'));
    await until(() => notes.includes('Cannot open that here'));
    expect(Object.keys(dock.state.doc.instances).length).toBe(before);
  });
});

describe('Open here (openIn)', () => {
  it('opens the Move… style menu for the type, and the choice opens it there', async () => {
    const { dock, view } = setup({}, { entry: entry() });
    await frames(2);
    const b = document.createElement('button');
    b.textContent = 'Open in…';
    document.body.append(b);
    b.focus();
    expect(view.openIn(b, 'Draft')).toBe(true);
    await until(() => !!document.querySelector('[role="menu"]'));
    expect(q('[role="menu"]').getAttribute('aria-label')).toBe('Open here');
    const toGroup = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((x) => x.querySelector('span')?.textContent === 'To group');
    toGroup?.click();
    await until(() => document.querySelectorAll('[role="menu"]').length > 1);
    const side = [...document.querySelectorAll<HTMLElement>('[role="menu"]:last-of-type [role^="menuitem"]')].find((x) => /Explorer|Outline/.test(x.textContent ?? ''));
    expect(side).toBeTruthy();
    side?.click();
    await until(() => !!titled(dock, 'Draft'));
    const made = titled(dock, 'Draft') as string;
    expect(order('side')).toContain(made);
    await until(() => document.activeElement === tab(made));
  });

  it('refused items announce and open no menu', async () => {
    const { view, notes } = setup({}, { entry: entry() });
    await frames(2);
    const b = document.createElement('button');
    document.body.append(b);
    expect(view.openIn(b, 42)).toBe(false);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await until(() => notes.includes('Cannot open that here'));
  });

  it('a locked layout still opens into existing groups', async () => {
    const { dock, view } = setup({}, { entry: entry() });
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames(2);
    const b = document.createElement('button');
    document.body.append(b);
    expect(view.openIn(b, 'Locked')).toBe(true);
    await until(() => !!document.querySelector('[role="menu"]'));
    const labels = [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].map((x) => x.querySelector('span')?.textContent);
    expect(labels).toContain('To group');
    expect(labels).not.toContain('Beside');
  });
});
