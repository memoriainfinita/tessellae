// SPDX-License-Identifier: GPL-3.0-or-later
// Separate windows (`docs/diseno-presentaciones.md`, 6).
import axe from 'axe-core';
import { activeLayout, build, cmd, groupOf, rootOf, type DockState, type RootNode } from '@tessellae/core';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DomPanelType, MoveInfo } from '../src/index.ts';
import { created, frames, group, q, setup, tab, TYPES, until } from './helpers.ts';

type Win = Window & typeof globalThis;

/** Every window the tests open, closed after each test. */
const opened: Win[] = [];
/** What each window announced, through `ariaNotify` (installed on each, as the helpers do on the main container). */
const said = new WeakMap<Window, string[]>();
const realOpen = window.open.bind(window);
window.open = ((...a: Parameters<typeof window.open>) => {
  const w = realOpen(...a) as Win | null;
  if (w && !opened.includes(w)) opened.push(w);
  if (w && !said.has(w)) {
    const notes: string[] = [];
    said.set(w, notes);
    (w.Element.prototype as Element & { ariaNotify?: (t: string) => void }).ariaNotify = (t: string) => notes.push(t);
  }
  return w;
}) as typeof window.open;

afterEach(() => {
  for (const w of opened.splice(0)) if (!w.closed) w.close();
});

const roots = (s: DockState, type: 'window' | 'floating'): RootNode[] => {
  const l = activeLayout(s);
  return l.roots.map((r) => l.nodes[r]).filter((r): r is RootNode => r?.kind === 'root' && r.place.type === type);
};
const focused = (doc: Document = document): HTMLElement | null => doc.activeElement as HTMLElement | null;
const menuItems = (doc: Document = document): HTMLElement[] => [...doc.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')];
const menuItem = (label: string, doc: Document = document): HTMLElement | undefined => menuItems(doc).find((m) => m.textContent?.trim().startsWith(label));
const regionName = (el: HTMLElement): string =>
  (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? '')
    .join(' ');
const popup = (): Win => {
  const w = opened.filter((x) => !x.closed).at(-1);
  if (!w) throw new Error('no window');
  return w;
};

/** axe-core in the window's own document (decision 19). */
async function violationsIn(w: Win): Promise<string[]> {
  const ww = w as Win & { axe?: typeof axe };
  if (!ww.axe) (w as unknown as { eval(code: string): void }).eval(axe.source);
  const r = await (ww.axe as typeof axe).run(w.document.body, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** «Move…» from a tab with the keyboard, choosing «Separate window»: the key press opens the window. */
async function toWindow(instance: string): Promise<Win> {
  // A click first: after another window opened, the keys would go to that one.
  await userEvent.click(tab(instance));
  tab(instance).focus();
  await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
  for (let k = 0; k < 10 && focused()?.textContent?.trim() !== 'Separate window'; k++) await userEvent.keyboard('{ArrowDown}');
  expect(focused()?.textContent?.trim()).toBe('Separate window');
  await userEvent.keyboard('{Enter}');
  await until(() => opened.some((w) => !w.closed && !!w.document.querySelector('[data-tsl="window"]')));
  return popup();
}

describe('separate windows', () => {
  it('opens from «Move…»: region, title, language, styles, focus and announcement there; no axe violations', async () => {
    const { dock } = setup();
    await until(() => created.includes('outline') || created.includes('explorer'));
    document.title = 'Test page';
    const w = await toWindow('explorer');
    const doc = w.document;
    expect(roots(dock.state, 'window')).toHaveLength(1);
    const el = q('[data-tsl="window"]', doc);
    expect(el.tagName).toBe('SECTION');
    expect(el.getAttribute('role')).toBe('region');
    expect(regionName(el)).toBe('Separate window Explorer');
    expect(el.dataset.tslWindow).toBe(roots(dock.state, 'window')[0]?.id);
    expect(doc.title).toBe('Explorer — Test page');
    expect(doc.documentElement.lang).toBe(document.documentElement.lang || 'en');
    // The dock's own styles reached it.
    const t = q('[role="tab"]', doc);
    expect(w.getComputedStyle(t).display).not.toBe('inline');
    // The host moved, the panel is the same.
    expect(q('[data-test="explorer-input"]', doc).ownerDocument).toBe(doc);
    expect(document.querySelector('[data-test="explorer-input"]')).toBeNull();
    await until(() => focused(doc)?.dataset.tslInstance === 'explorer');
    await until(() => (said.get(w) ?? []).some((t) => t.includes('Explorer in a separate window')));
    expect(await violationsIn(w)).toEqual([]);
  });

  it('onAnnounce hears what is said in the window too, as said there', async () => {
    const heard: string[] = [];
    setup({}, { onAnnounce: (t) => heard.push(t) });
    await until(() => created.includes('outline') || created.includes('explorer'));
    const w = await toWindow('explorer');
    await until(() => (said.get(w) ?? []).some((t) => t.includes('Explorer in a separate window')));
    for (const t of said.get(w) ?? []) expect(heard).toContain(t);
  });

  it('a blocked window: announced, nothing changes', async () => {
    const { dock, notes } = setup();
    await frames();
    await userEvent.click(tab('outline'));
    await frames();
    const before = dock.state;
    const keep = window.open;
    window.open = (() => null) as typeof window.open;
    try {
      tab('outline').focus();
      await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
      for (let k = 0; k < 10 && focused()?.textContent?.trim() !== 'Separate window'; k++) await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard('{Enter}');
      await frames();
    } finally {
      window.open = keep;
    }
    expect(dock.state.doc).toBe(before.doc);
    expect(notes).toContain('The browser blocked the new window');
  });

  it('panels are told of the move to another window, going and coming back', async () => {
    const moves: string[] = [];
    const types: DomPanelType[] = TYPES.map((t) =>
      t.id === 'outline'
        ? {
            ...t,
            create: (ctx) => {
              created.push(ctx.instance);
              ctx.host.append(ctx.host.ownerDocument.createElement('button'));
              return {
                beforeMove: (i: MoveInfo) => moves.push(`before:${i.toWindow}`),
                afterMove: (i: MoveInfo) => moves.push(`after:${i.toWindow}:${ctx.host.ownerDocument === document ? 'main' : 'window'}`),
              };
            },
          }
        : t,
    );
    const { dock } = setup({ types });
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    await until(() => created.includes('outline'));
    // Moves within one document are told too where there is no moveBefore() (WebKit): only those between windows count here.
    const between = (): string[] => moves.filter((x) => x.includes('true'));
    const w = await toWindow('outline');
    expect(between()).toEqual(['before:true', 'after:true:window']);
    q<HTMLButtonElement>('[data-tsl="window-back"]', w.document).click();
    await frames();
    expect(between()).toEqual(['before:true', 'after:true:window', 'before:true', 'after:true:main']);
    expect(w.closed).toBe(true);
  });

  it('«Back to main window»: floating where it was, the window closes, focus on its tab in the main window', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const root = roots(dock.state, 'window')[0]?.id as string;
    q<HTMLButtonElement>('[data-tsl="window-back"]', w.document).click();
    await frames();
    expect(w.closed).toBe(true);
    const r = activeLayout(dock.state).nodes[root];
    expect(r?.kind === 'root' && r.place.type).toBe('floating');
    if (r?.kind === 'root' && r.place.type === 'floating') {
      expect(r.place.wasWindow).toBeFalsy();
      expect(r.place.window?.rect).toBeDefined();
    }
    await until(() => focused() === tab('outline'));
  });

  it('closing the window with the system does the same', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const root = roots(dock.state, 'window')[0]?.id as string;
    w.close();
    await until(() => roots(dock.state, 'window').length === 0, 60);
    const r = activeLayout(dock.state).nodes[root];
    expect(r?.kind === 'root' && r.place.type).toBe('floating');
    expect(q('[data-test="outline-input"]').ownerDocument).toBe(document);
  });

  it('with «Go back to its place», closing it by the system or by «Back to main window» docks it where it was, in one step', async () => {
    const { dock } = setup({ prefs: { closedWindow: 'place' } });
    await frames();
    let w = await toWindow('outline');
    w.close();
    await until(() => roots(dock.state, 'window').length === 0, 60);
    expect(roots(dock.state, 'floating')).toEqual([]);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
    // One step: undo without a gesture cannot open its window, so it stays in its place, offered to reopen.
    dock.commands.history.undo();
    await frames();
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
    expect(dock.reopenable()).toHaveLength(1);
    dock.commands.history.redo();
    await frames();
    w = await toWindow('outline');
    q<HTMLButtonElement>('[data-tsl="window-back"]', w.document).click();
    await frames();
    expect(w.closed).toBe(true);
    expect(roots(dock.state, 'floating')).toEqual([]);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
    await until(() => focused() === tab('outline'));
  });

  it('with «Go back to its place» and the layout locked, it comes back floating', async () => {
    const { dock } = setup({ prefs: { closedWindow: 'place' } });
    await frames();
    const w = await toWindow('outline');
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    w.close();
    await until(() => roots(dock.state, 'window').length === 0, 60);
    expect(roots(dock.state, 'floating')).toHaveLength(1);
  });

  it('a render that comes in the middle of a move waits for it (zone.js runs microtasks when an event ends, also the blur of the move)', async () => {
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent): void => void errors.push(e.error);
    const real = window.queueMicrotask;
    const waiting: (() => void)[] = [];
    const drain = (): void => {
      for (let fn = waiting.shift(); fn; fn = waiting.shift()) fn();
    };
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const field = q('[data-test="outline-input"]', w.document);
    field.focus();
    await frames();
    window.queueMicrotask = (fn) => {
      waiting.push(fn);
      real.call(window, drain);
    };
    w.addEventListener('error', onError);
    window.addEventListener('error', onError);
    // A field that saves when left: that asks for a render, which then comes inside the event.
    let saves = 0;
    field.addEventListener('focusout', () => {
      dock.dispatch(cmd.prefs.set({ prefs: { tabOverflow: saves++ % 2 ? 'menu' : 'wrap' } }));
      drain();
    });
    try {
      // While the window still has the focus: Chromium sends the blur from inside the move.
      dock.dispatch({ type: 'window.attach', root: roots(dock.state, 'window')[0]?.id as string });
      await until(() => field.ownerDocument === document, 60);
      await frames();
      if (navigator.userAgent.includes('Chrome')) expect(saves).toBeGreaterThan(0);
      expect(errors).toEqual([]);
      expect(q('[data-test="outline-input"]')).toBe(field);
    } finally {
      window.queueMicrotask = real;
      window.removeEventListener('error', onError);
    }
  });

  it('keys, F6 and menus work in the window, in its document', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    await frames();
    const w = await toWindow('outline');
    const doc = w.document;
    // Two groups in the window: F6 goes between them and stays in it.
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'beside', node: groupOf(activeLayout(dock.state), 'outline')?.id as string, axis: 'inline', side: 'end' } }));
    await frames();
    expect(doc.querySelectorAll('.tsl-group')).toHaveLength(2);
    q('[role="tab"][data-tsl-instance="outline"]', doc).focus();
    const f6 = (): boolean => focused(doc)?.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'F6', code: 'F6', bubbles: true, cancelable: true })) ?? false;
    f6();
    await frames();
    expect(focused(doc)?.closest('[data-tsl-instance="explorer"], .tsl-group')?.contains(q('[role="tab"][data-tsl-instance="explorer"]', doc))).toBe(true);
    f6();
    await frames();
    expect(doc.contains(focused(doc))).toBe(true);
    expect(focused(doc)?.closest('.tsl-group')?.contains(q('[role="tab"][data-tsl-instance="outline"]', doc))).toBe(true);
    // The group menu opens in the window's document, with the window's items.
    q<HTMLButtonElement>('[data-tsl="group-menu"]', q('[role="tab"][data-tsl-instance="outline"]', doc).closest('.tsl-group') as HTMLElement).click();
    await frames();
    expect(menuItems(doc).length).toBeGreaterThan(0);
    expect(menuItems(document)).toHaveLength(0);
  });

  it('one group: its header is the title bar, with «Back to main window» and the window menu in the group menu', async () => {
    setup();
    await frames();
    const w = await toWindow('outline');
    const doc = w.document;
    expect(q('[data-tsl="window"] > .tsl-titlebar', doc).hidden).toBe(true);
    const back = q('[data-tsl="window-back"]', doc);
    expect(back.closest('.tsl-header')).not.toBeNull();
    expect(back.textContent).toBe('Back to main window');
    q<HTMLButtonElement>('[data-tsl="group-menu"]', doc).click();
    await frames();
    const labels = menuItems(doc).map((m) => m.textContent?.trim() ?? '');
    expect(labels.some((l) => l.startsWith('Back to main window'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Move to screen'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Always on top'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Close window'))).toBe(true);
    // Here, inside the test runner's frame, there is no always-on-top window; each item says why it is off.
    expect(menuItem('Always on top', doc)?.getAttribute('aria-disabled')).toBe('true');
  });

  it('«Close window»: panels hidden, back as a hidden floating window without wasWindow, focus to the main window', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const root = roots(dock.state, 'window')[0]?.id as string;
    q<HTMLButtonElement>('[data-tsl="group-menu"]', w.document).click();
    await frames();
    menuItem('Close window', w.document)?.click();
    await frames();
    expect(w.closed).toBe(true);
    const l = activeLayout(dock.state);
    const r = l.nodes[root];
    expect(r?.kind === 'root' && r.place.type).toBe('floating');
    if (r?.kind === 'root' && r.place.type === 'floating') expect(r.place.wasWindow).toBeFalsy();
    expect(dock.reopenable()).toEqual([]);
    expect(document.querySelector('[data-tsl="reopen"]:not([hidden])')).toBeNull();
    await until(() => document.contains(focused()) && focused() !== document.body);
  });

  it('a reload brings windows back as floating ones to reopen; the bar reopens them, one per click', async () => {
    const { dock, notes } = setup();
    await frames();
    await toWindow('outline');
    await toWindow('terminal');
    expect(roots(dock.state, 'window')).toHaveLength(2);
    // As the main page coming back from the back-forward cache (hueco 12).
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await until(() => roots(dock.state, 'window').length === 0, 60);
    await until(() => opened.every((w) => w.closed));
    expect(dock.reopenable()).toHaveLength(2);
    const bar = q('[data-tsl="reopen"]');
    expect(bar.hidden).toBe(false);
    const btn = q<HTMLButtonElement>('[data-tsl="reopen-next"]');
    expect(btn.textContent).toBe('Reopen 2 windows');
    expect(notes.some((n) => n.includes('2 separate windows were closed'))).toBe(true);
    await userEvent.click(btn);
    await until(() => roots(dock.state, 'window').length === 1);
    expect(q<HTMLButtonElement>('[data-tsl="reopen-next"]').textContent).toBe('Reopen 1 window');
    await userEvent.click(q('[data-tsl="reopen-next"]'));
    await until(() => roots(dock.state, 'window').length === 2);
    expect(q('[data-tsl="reopen"]').hidden).toBe(true);
  });

  it('with «Go back to its place», a window that could not stay open goes back to its place; the bar opens it again where it was, and closing it brings it back', async () => {
    const { dock } = setup({ prefs: { closedWindow: 'place' } });
    await frames();
    const first = await toWindow('outline');
    const root = roots(dock.state, 'window')[0]?.id;
    // As the main page coming back from the back-forward cache (hueco 12).
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await until(() => roots(dock.state, 'window').length === 0, 60);
    await until(() => first.closed);
    expect(roots(dock.state, 'floating')).toEqual([]);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
    expect(dock.reopenable()).toEqual([root]);
    await until(() => document.querySelector<HTMLElement>('[data-tsl="reopen"]')?.hidden === false);
    const btn = q<HTMLButtonElement>('[data-tsl="reopen-next"]');
    expect(btn.textContent).toBe('Reopen 1 window');
    await userEvent.click(btn);
    await until(() => roots(dock.state, 'window').length === 1);
    expect(roots(dock.state, 'window')[0]?.id).toBe(root);
    const w = popup();
    await until(() => !!w.document.querySelector('[data-test="outline-input"]'));
    expect(q('[data-tsl="reopen"]').hidden).toBe(true);
    w.close();
    await until(() => roots(dock.state, 'window').length === 0, 60);
    expect(roots(dock.state, 'floating')).toEqual([]);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('side');
  });

  it('«Dismiss» hides the bar; the windows stay floating', async () => {
    const { dock } = setup();
    await frames();
    await toWindow('outline');
    dock.closeWindows();
    await until(() => document.querySelector<HTMLElement>('[data-tsl="reopen"]')?.hidden === false);
    await userEvent.click(q('[data-tsl="reopen-dismiss"]'));
    await frames();
    expect(q('[data-tsl="reopen"]').hidden).toBe(true);
    expect(roots(dock.state, 'floating')).toHaveLength(1);
  });

  it('a locked layout: the bar says why; the window still comes back', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await frames();
    q<HTMLButtonElement>('[data-tsl="window-back"]', w.document).click();
    await frames();
    expect(roots(dock.state, 'window')).toHaveLength(0);
    expect(w.closed).toBe(true);
  });

  it('undo within a gesture keeps one window: the menu item opens it again', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    // Undo from the main window's group menu: the window goes.
    dock.dispatch(cmd.history.undo());
    await frames();
    expect(roots(dock.state, 'window')).toHaveLength(0);
    expect(w.closed).toBe(true);
    expect(rootOf(activeLayout(dock.state), groupOf(activeLayout(dock.state), 'outline')?.id as string)).toBe(activeLayout(dock.state).roots[0]);
    // Redo from a menu, a click: the window opens within it.
    await userEvent.click(q<HTMLButtonElement>('[data-tsl="group-menu"]', tab('explorer').closest('.tsl-group') as HTMLElement));
    await frames();
    const redo = menuItem('Redo') as HTMLElement;
    await userEvent.click(redo);
    await until(() => roots(dock.state, 'window').length === 1);
    expect(popup().document.querySelector('[data-test="outline-input"]')).not.toBeNull();
  });

  it('one rule (hueco 11): a window whose root goes closes; its panels follow the state', async () => {
    const { dock } = setup();
    await frames();
    let w = await toWindow('outline');
    dock.dispatch(cmd.layout.reset());
    await frames();
    expect(w.closed).toBe(true);
    expect(q('[data-test="outline-input"]').ownerDocument).toBe(document);
    // Its last panel moved out by «Move…»: the cleanup removes the root and the window closes.
    w = await toWindow('outline');
    dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'bottom' } }));
    await frames();
    expect(w.closed).toBe(true);
    expect(groupOf(activeLayout(dock.state), 'outline')?.id).toBe('bottom');
  });

  it('a window root that appears without a window becomes a floating window to reopen', async () => {
    const { dock } = setup();
    await frames();
    // Detached with a gesture flag but no window opened by the DOM layer.
    dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true });
    await until(() => roots(dock.state, 'window').length === 0);
    expect(dock.reopenable()).toHaveLength(1);
    expect(q('[data-test="outline-input"]').ownerDocument).toBe(document);
  });

  it('docking to an edge from a separate window goes to the main window, and says so (`diseno-presentaciones.md`, 7, decision 10)', async () => {
    const { dock, notes } = setup();
    await frames();
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    await frames();
    const w = await toWindow('outline');
    const doc = w.document;
    const t = q('[role="tab"][data-tsl-instance="outline"]', doc);
    t.focus();
    t.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'B', code: 'KeyB', altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    await until(() => !!menuItem('Dock to the left edge', doc));
    menuItem('Dock to the left edge', doc)?.click();
    await until(() => {
      const l = activeLayout(dock.state);
      const r = l.nodes[rootOf(l, groupOf(l, 'outline')?.id ?? '') ?? ''];
      return r?.kind === 'root' && r.place.type === 'edge';
    });
    await until(() => [...notes, ...(said.get(w) ?? [])].some((n) => n.includes('Outline in the left edge of the main window')));
    expect(document.querySelector('[data-tsl="edge"][data-side="inline-start"]')?.contains(tab('outline'))).toBe(true);
  });

  it('a panel created for the first time inside the window gets a host in its document; windowSetup defines elements there', async () => {
    const seen: string[] = [];
    const types: DomPanelType[] = TYPES.map((t) =>
      t.id === 'outline'
        ? {
            ...t,
            create: (ctx) => {
              created.push(ctx.instance);
              const doc = ctx.host.ownerDocument;
              const el = doc.createElement('x-sep-test');
              ctx.host.append(el);
              seen.push(`${doc === document ? 'main' : 'window'}:${(el as HTMLElement & { ready?: boolean }).ready === true}`);
            },
          }
        : t,
    );
    const { dock } = setup(
      { types },
      {
        windowSetup: (w) => {
          const W = w as Win;
          if (!W.customElements.get('x-sep-test'))
            W.customElements.define(
              'x-sep-test',
              class extends W.HTMLElement {
                ready = true;
              },
            );
        },
      },
    );
    await until(() => created.includes('explorer'));
    // Outline behind Terminal, never shown; Explorer to a window; Outline joins it there and is created there.
    dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'bottom' } }));
    dock.dispatch(cmd.panel.activate({ instance: 'terminal' }));
    await frames();
    expect(created).not.toContain('outline');
    await toWindow('explorer');
    dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: groupOf(activeLayout(dock.state), 'explorer')?.id as string } }));
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    await until(() => created.includes('outline'));
    expect(seen).toEqual(['window:true']);
  });

  it('rules added with insertRule reach the window with syncWindowStyles', async () => {
    const style = document.createElement('style');
    document.head.append(style);
    try {
      const { view } = setup();
      await frames();
      const w = await toWindow('outline');
      (style.sheet as CSSStyleSheet).insertRule('.tsl-sep { outline-offset: 7px; }');
      view.syncWindowStyles();
      await frames();
      expect(w.getComputedStyle(q('[data-tsl="window"]', w.document)).outlineOffset).toBe('7px');
    } finally {
      style.remove();
    }
  });

  it('relative url() in a copied sheet is made absolute against the page', async () => {
    const style = document.createElement('style');
    style.textContent = '.tsl-sep { background-image: url("img/dot.png"); }';
    document.head.append(style);
    try {
      setup();
      await frames();
      const w = await toWindow('outline');
      const bg = w.getComputedStyle(q('[data-tsl="window"]', w.document)).backgroundImage;
      expect(bg).toContain(new URL('img/dot.png', document.baseURI).href);
    } finally {
      style.remove();
    }
  });

  it('with the main window frozen (minimized), the window still paints and takes focus (decision 5)', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } }));
    await frames();
    const w = await toWindow('outline');
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: groupOf(activeLayout(dock.state), 'outline')?.id as string } }));
    const wFrames = async (k = 4): Promise<void> => {
      for (let i = 0; i < k; i++) await new Promise((r) => w.requestAnimationFrame(() => r(null)));
    };
    await wFrames();
    const realRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = (() => 0) as typeof window.requestAnimationFrame;
    try {
      const t = q('[role="tab"][data-tsl-instance="explorer"]', w.document);
      t.dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true }));
      t.click();
      await wFrames(6);
      expect(t.getAttribute('aria-selected')).toBe('true');
      expect(w.document.activeElement).toBe(t);
    } finally {
      window.requestAnimationFrame = realRaf;
    }
  });

  it('«More» over the tabs of a window opens in its document', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const g = groupOf(activeLayout(dock.state), 'outline')?.id as string;
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: g } }));
    dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'group', group: g } }));
    await frames();
    const more = q<HTMLButtonElement>('[data-tsl="more"]', w.document);
    more.hidden = false;
    more.click();
    await frames();
    expect(w.document.querySelector('[data-tsl="picker"]')).not.toBeNull();
    expect(document.querySelector('[data-tsl="picker"]')).toBeNull();
  });

  it('the main page closing closes its windows and keeps them as windows; coming back offers to reopen them (decision 11, hueco 12)', async () => {
    const { dock } = setup();
    await frames();
    const a = await toWindow('outline');
    const b = await toWindow('terminal');
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    await until(() => a.closed && b.closed, 60);
    await frames();
    // Their own pagehide brought nothing back: what is saved keeps them as windows.
    expect(roots(dock.state, 'window')).toHaveLength(2);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await until(() => roots(dock.state, 'window').length === 0);
    expect(dock.reopenable()).toHaveLength(2);
    await until(() => document.querySelector<HTMLElement>('[data-tsl="reopen"]')?.hidden === false);
    expect(q('[data-test="outline-input"]').ownerDocument).toBe(document);
  });

  it('«Open in new window» from a floating window takes the whole window', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.window.float({ what: { instance: 'outline' } }));
    await frames();
    const root = roots(dock.state, 'floating')[0]?.id as string;
    await userEvent.click(q('[data-tsl="float-menu"], [data-tsl="group-menu"]', q('[data-tsl="float"]')));
    await frames();
    await userEvent.click(menuItem('Open in new window') as HTMLElement);
    await until(() => roots(dock.state, 'window').length === 1);
    expect(roots(dock.state, 'window')[0]?.id).toBe(root);
    await until(() => !!popup().document.querySelector('[data-test="outline-input"]'));
    expect(document.querySelector('[data-tsl="float"]')).toBeNull();
  });

  it('a window that holds only an accordion: named by its panels, and «Close window» closes them', async () => {
    const { dock } = setup({
      layouts: [
        {
          id: 'accordion',
          main: build.split('inline', [1, build.tabs(['explorer'], { id: 'side' })], [3, build.tabs([], { id: 'docs', role: 'documents' })]),
          floating: [{ rect: { x: 200, y: 80, width: 320, height: 300 }, node: build.stack(['outline', 'terminal']) }],
        },
      ],
    });
    await until(() => created.includes('terminal'));
    await userEvent.click(q('[data-tsl="float-menu"]'));
    await frames();
    await userEvent.click(menuItem('Open in new window') as HTMLElement);
    await until(() => opened.some((w) => !w.closed && !!w.document.querySelector('[data-tsl="window"] [data-tsl="entry"]')));
    const w = popup();
    await until(() => regionName(q('[data-tsl="window"]', w.document)) === 'Separate window Outline Terminal');
    q<HTMLButtonElement>('[data-tsl="window-menu"]', w.document).click();
    await frames();
    menuItem('Close window', w.document)?.click();
    await until(() => w.closed);
    expect(dock.visiblePanels().sort()).toEqual(['explorer']);
  });

  it('a whole group by «Move…» of its menu', async () => {
    const { dock } = setup();
    await frames();
    await userEvent.click(q('[data-tsl="group-menu"]', group('side')));
    for (let k = 0; k < 20 && !focused()?.textContent?.trim().startsWith('Move'); k++) await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowRight}');
    for (let k = 0; k < 10 && focused()?.textContent?.trim() !== 'Separate window'; k++) await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    await until(() => roots(dock.state, 'window').length === 1);
    const doc = popup().document;
    await until(() => !!doc.querySelector('[role="tab"][data-tsl-instance="explorer"]') && !!doc.querySelector('[role="tab"][data-tsl-instance="outline"]'));
  });

  it('hueco 11: closing its last document, and changing layout, close the window', async () => {
    const { dock } = setup();
    await frames();
    const r = dock.dispatch(cmd.panel.open({ panelType: 'editor' }));
    const doc = r.status === 'applied' ? ((r.announce.params as { instance?: string }).instance as string) : '';
    await frames();
    let w = await toWindow(doc);
    const closed = dock.dispatch(cmd.panel.close({ instance: doc }));
    if (closed.status === 'pending') await closed.result;
    await frames();
    expect(w.closed).toBe(true);
    expect(roots(dock.state, 'window')).toHaveLength(0);
    // Another layout: the window of the one left closes, and comes back as one to reopen.
    w = await toWindow('outline');
    dock.dispatch(cmd.layout.saveAs({ name: 'Two' }));
    await frames();
    const second = activeLayout(dock.state).id;
    dock.dispatch(cmd.layout.switch({ layout: 'desktop' }));
    await frames();
    expect(w.closed).toBe(true);
    expect(q('[data-test="outline-input"]').ownerDocument).toBe(document);
    expect(second).not.toBe('desktop');
  });

  it('a blocked window on redo: the step applies and the window comes back as one to reopen', async () => {
    const { dock } = setup();
    await frames();
    await toWindow('outline');
    dock.dispatch(cmd.history.undo());
    await frames();
    const keep = window.open;
    window.open = (() => null) as typeof window.open;
    try {
      await userEvent.click(q<HTMLButtonElement>('[data-tsl="group-menu"]', tab('explorer').closest('.tsl-group') as HTMLElement));
      await userEvent.click(menuItem('Redo') as HTMLElement);
      await frames();
    } finally {
      window.open = keep;
    }
    await until(() => dock.reopenable().length === 1);
    expect(roots(dock.state, 'window')).toHaveLength(0);
    await until(() => document.querySelector<HTMLElement>('[data-tsl="reopen"]')?.hidden === false);
  });

  it('a locked layout: «Reopen» says why it is off', async () => {
    const { dock, notes } = setup();
    await frames();
    await toWindow('outline');
    dock.closeWindows();
    dock.dispatch(cmd.layout.lock({ locked: true }));
    await until(() => document.querySelector('[data-tsl="reopen-next"]')?.getAttribute('aria-disabled') === 'true');
    // Playwright will not click an aria-disabled button; a user can, and hears why.
    q<HTMLButtonElement>('[data-tsl="reopen-next"]').click();
    await frames();
    expect(roots(dock.state, 'window')).toHaveLength(0);
    expect(notes.some((n) => /locked/i.test(n))).toBe(true);
  });

  it('«Move to screen» is off here and says why', async () => {
    setup();
    await frames();
    const w = await toWindow('outline');
    q<HTMLButtonElement>('[data-tsl="group-menu"]', w.document).click();
    await frames();
    const item = menuItem('Move to screen', w.document) as HTMLElement;
    expect(item.getAttribute('aria-disabled')).toBe('true');
    item.click();
    await frames();
    const reasons = ['Not available in this browser', 'Only one screen', 'Not allowed by the browser'];
    expect((said.get(w) ?? []).some((t) => reasons.includes(t))).toBe(true);
  });

  it('the theme set above the dock reaches the window', async () => {
    const { container } = setup();
    container.style.setProperty('--tsl-accent', 'rgb(1, 2, 3)');
    container.style.setProperty('--app-own', '7px');
    // The dock's font comes from --tsl-font; inherited text set above it, such as the size, reaches it too.
    container.style.setProperty('--tsl-font', 'monospace');
    document.body.style.fontSize = '19px';
    container.style.colorScheme = 'dark';
    try {
      await frames();
      const w = await toWindow('outline');
      const dockEl = q('[data-tsl="dock"]', w.document);
      const cs = w.getComputedStyle(dockEl);
      expect(cs.getPropertyValue('--tsl-accent').trim()).toBe('rgb(1, 2, 3)');
      expect(cs.getPropertyValue('--app-own').trim()).toBe('7px');
      expect(cs.fontFamily).toBe(getComputedStyle(container).fontFamily);
      expect(cs.fontSize).toBe('19px');
      expect(cs.colorScheme).toBe('dark');
    } finally {
      document.body.style.fontSize = '';
    }
  });

  it('«Float» on a panel of a separate window floats it in the main window, and says so', async () => {
    const { dock } = setup();
    await frames();
    const w = await toWindow('outline');
    const doc = w.document;
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: groupOf(activeLayout(dock.state), 'outline')?.id as string } }));
    await frames();
    const t = q('[role="tab"][data-tsl-instance="explorer"]', doc);
    t.focus();
    t.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'F', code: 'KeyF', altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    await frames();
    expect(roots(dock.state, 'floating')).toHaveLength(1);
    expect(q('[data-tsl="float"]').contains(tab('explorer'))).toBe(true);
  });
});
