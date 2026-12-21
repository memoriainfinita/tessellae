// SPDX-License-Identifier: GPL-3.0-or-later
/// <reference path="./env.d.ts" />
/**
 * The same tests for every adapter and for the custom element
 * (`docs/diseno-adaptadores.md`, 5). Each package writes one small app in its
 * framework, the fixture, with the parts and `data-test` names listed here.
 *
 * The app: a `<header>` with a Layout button, `outside` (how many panels are
 * visible, read from outside the dock) and, while `show`, the dock on an
 * element with `className`. It provides `ctx` as the framework provides
 * things, and hears the dock's `announce` events into `control.heard`.
 *
 * Panels, by type:
 * - `main`: `ctx`, `count` (saved state `n`, 0 at first), `add` (a button that
 *   saves n + 1), `local` and `bump` (the component's own count and its
 *   button), `field` (a text field), `visible` («yes» or «no»), `seen` (the
 *   visible panels, from the dock's state), `rename` (title «Renamed»),
 *   `mark` (modified). It sets the icon `star` when made
 * - `other`: the text «Other»
 * - `doc`: answers `control.mayClose` when asked to close
 * - `fails`: throws when made while `control.failMade`; `break` makes it fail
 *   later; `fine` while it works
 * - `lazy`: waits for `control.gate`; `loading` meanwhile, then `late`
 * - `plug`: not given to the dock's component: its `create` is
 *   `panel(Component)`. `plugged` with the saved state `n`, and `plug-add`
 *
 * Slots, when `slots` is `fine`: `header` (a button with «group ctx» that
 * adds 1 to `control.pressed`) and
 * `nothing` (the empty state, with ctx); when `fail`, both throw.
 */
import axe from 'axe-core';
import { activeLayout, build, cmd, createDock, groupOf, type Dock, type FactoryLayout, type Id } from '@tessellae/core';
import type { DeepPartial, DomPanelType, MountedDock, Messages } from '@tessellae/dom';
import '@tessellae/dom/styles.css';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

export interface AppProps {
  readonly dock: Dock;
  /** Whether the dock is on the page. */
  readonly show: boolean;
  readonly ctx: string;
  readonly className: string;
  readonly lang: string | undefined;
  readonly messages: DeepPartial<Messages> | undefined;
  readonly slots: 'none' | 'fine' | 'fail';
  /** Each change gives a new map of panels, with new components that paint the same. */
  readonly rev: number;
  readonly onError: (error: unknown) => void;
  readonly onMount: (mounted: MountedDock) => void;
}

export interface App {
  set(props: Partial<AppProps>): void;
  unmount(): void;
}

export interface Fixture {
  readonly name: string;
  mount(node: HTMLElement, props: AppProps): App;
  /** `create` of the type `plug`. */
  readonly plug: NonNullable<DomPanelType['create']>;
  /** The framework has a way to wait for a component, and the adapter a place for it. */
  readonly lazy?: boolean;
  /** The app's context does not reach the panels (the custom element). */
  readonly noContext?: boolean;
}

/** What the fixtures read and write, shared with the tests. */
export const control = {
  failMade: false,
  mayClose: true,
  heard: [] as string[],
  /** Presses of the buttons in the headers. */
  pressed: 0,
  gate: Promise.resolve(),
  open: (): void => {},
};

const TYPES = (plug: Fixture['plug']): DomPanelType[] => [
  { id: 'main', name: 'Main', single: true },
  { id: 'other', name: 'Other', single: true },
  { id: 'fails', name: 'Fails', single: true },
  { id: 'doc', name: 'Doc', document: true },
  { id: 'lazy', name: 'Lazy', single: true },
  { id: 'plug', name: 'Plug', single: true, create: plug },
];

const LAYOUT: FactoryLayout = {
  id: 'desktop',
  widths: ['compact', 'medium', 'expanded'],
  main: build.split(
    'inline',
    [1, build.tabs(['main', 'other'], { id: 'side' })],
    [1, build.split('block', [1, build.tabs([], { id: 'docs', role: 'documents' })], [1, build.tabs(['plug'], { id: 'bottom' })])],
  ),
};

type Win = Window & typeof globalThis;
const opened: Win[] = [];

export const at = (name: string, root: ParentNode = document): HTMLElement => {
  const el = root.querySelector<HTMLElement>(`[data-test="${name}"]`);
  if (!el) throw new Error(`missing ${name}`);
  return el;
};
export const has = (name: string, root: ParentNode = document): boolean => !!root.querySelector(`[data-test="${name}"]`);
const text = (name: string, root: ParentNode = document): string => at(name, root).textContent?.trim() ?? '';
const tab = (instance: Id, root: ParentNode = document): HTMLElement => {
  const el = root.querySelector<HTMLElement>(`[role="tab"][data-tsl-instance="${instance}"]`);
  if (!el) throw new Error(`missing tab ${instance}`);
  return el;
};
const dockEl = (): HTMLElement => {
  const el = document.querySelector<HTMLElement>('[data-tsl="dock"]');
  if (!el) throw new Error('missing dock');
  return el;
};
const failure = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-tsl="failure"]');
const frames = async (k = 3): Promise<void> => {
  for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
};
const soon = (cond: () => boolean, what: string): Promise<void> =>
  expect.poll(() => {
    try {
      return cond();
    } catch {
      return false;
    }
  }, { message: what, timeout: 4000 }).toBe(true);

async function violations(root: Element = document.body): Promise<string[]> {
  const r = await axe.run(root, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Run every test for a fixture. */
export function battery(fixture: Fixture): void {
  const apps: App[] = [];
  let n = 0;

  const start = async (props: Partial<AppProps> = {}, layout: FactoryLayout = LAYOUT) => {
    let i = 0;
    const run = n++;
    const dock = props.dock ?? createDock({ types: TYPES(fixture.plug), layouts: [layout], ids: () => `i${run}-${i++}` });
    const node = document.createElement('div');
    document.body.append(node);
    const errors: unknown[] = [];
    const mounts: MountedDock[] = [];
    const app = fixture.mount(node, {
      dock,
      show: true,
      ctx: 'one',
      className: 'mine',
      lang: 'en',
      messages: undefined,
      slots: 'none',
      rev: 0,
      onError: (e) => errors.push(e),
      onMount: (m) => mounts.push(m),
      ...props,
    });
    apps.push(app);
    if (props.show !== false) await soon(() => !!node.querySelector('[data-tsl="dock"]'), 'dock mounted');
    return { dock, node, app, errors, mounts };
  };
  const ready = (): Promise<void> => soon(() => has('add') && has('plugged'), 'panels painted');
  const open = (dock: Dock, panelType: string): void => {
    dock.dispatch(cmd.panel.open({ panelType, at: { kind: 'group', group: 'side' } }));
  };

  /** «Move…», «Separate window» from a tab: the key press lets the window open. */
  const toWindow = async (instance: Id): Promise<Win> => {
    await userEvent.click(tab(instance));
    tab(instance).focus();
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    const label = (): string | undefined => document.activeElement?.textContent?.trim();
    for (let k = 0; k < 12 && label() !== 'Separate window'; k++) await userEvent.keyboard('{ArrowDown}');
    expect(label()).toBe('Separate window');
    await userEvent.keyboard('{Enter}');
    await soon(() => opened.some((w) => !w.closed && !!w.document.querySelector('[data-tsl="window"]')), 'window opened');
    return opened.at(-1) as Win;
  };

  const realOpen = window.open;
  beforeEach(() => {
    document.body.replaceChildren();
    const style = document.createElement('style');
    style.textContent = '.mine, .yours { width: 1000px; height: 560px } button { min-width: 24px; min-height: 24px }';
    document.body.append(style);
    Object.assign(control, { failMade: false, mayClose: true, pressed: 0, gate: Promise.resolve(), open: () => {} });
    control.heard.length = 0;
    window.open = ((...a: Parameters<typeof window.open>) => {
      const w = realOpen.apply(window, a) as Win | null;
      if (w && !opened.includes(w)) opened.push(w);
      return w;
    }) as typeof window.open;
  });
  afterEach(() => {
    for (const a of apps.splice(0)) a.unmount();
    for (const w of opened.splice(0)) if (!w.closed) w.close();
    window.open = realOpen;
    document.documentElement.dir = '';
  });

  describe(fixture.name, () => {
    it('paints the dock and its panels, with no axe violations', async () => {
      const { mounts, errors } = await start({ slots: 'fine' });
      await ready();
      expect(mounts).toHaveLength(1);
      await soon(() => has('header') && has('nothing'), 'slots');
      expect(await violations()).toEqual([]);
      expect(errors).toEqual([]);
    });

    it('mounts on the app’s own element: class, styles and theme', async () => {
      const { app } = await start();
      await ready();
      const el = dockEl();
      expect(el.classList.contains('mine')).toBe(true);
      app.set({ className: 'yours' });
      await soon(() => dockEl().classList.contains('yours'), 'new class');
      expect(dockEl()).toBe(el);
      expect(getComputedStyle(el).display).toBe('flex');
      const accent = (e: Element): string => getComputedStyle(e).getPropertyValue('--tsl-accent').trim();
      const sheet = document.createElement('style');
      document.body.append(sheet);
      const button = document.querySelector('[data-tsl="layout-button"]') as Element;
      for (const where of [':root', 'body', '.yours']) {
        sheet.textContent = `${where} { --tsl-accent: rgb(1, 2, 3) }`;
        expect(accent(el), where).toBe('rgb(1, 2, 3)');
        if (where !== '.yours') expect(accent(button), where).toBe('rgb(1, 2, 3)');
      }
    });

    it('the app’s context reaches the panels, and changes', async () => {
      const { app } = await start();
      await ready();
      expect(text('ctx')).toBe(fixture.noContext ? '' : 'one');
      app.set({ ctx: 'two' });
      if (!fixture.noContext) await soon(() => text('ctx') === 'two', 'new context');
    });

    it('saved state, both ways; own state and what is visible are live', async () => {
      const { dock } = await start();
      await ready();
      at('add').click();
      await soon(() => text('count') === '1', 'count');
      expect(dock.state.doc.instances.main?.state).toEqual({ n: 1 });
      dock.setInstanceState('main', { n: 7 });
      await soon(() => text('count') === '7', 'state from outside');
      at('bump').click();
      await soon(() => text('local') === '1', 'own state');
      expect(text('visible')).toBe('yes');
      expect(text('seen')).toContain('main');
      dock.dispatch(cmd.panel.activate({ instance: 'other' }));
      await soon(() => text('visible') === 'no', 'hidden');
      await soon(() => text('seen').includes('other') && !text('seen').includes('main'), 'state of the dock');
      dock.dispatch(cmd.panel.activate({ instance: 'main' }));
      await soon(() => text('visible') === 'yes', 'shown');
      expect(text('local')).toBe('1');
    });

    it('what the app reads outside the dock, and its events', async () => {
      const { dock } = await start();
      await ready();
      expect(text('outside')).toBe('2');
      dock.dispatch(cmd.panel.hide({ instance: 'plug' }));
      await soon(() => text('outside') === '1', 'outside');
      await soon(() => control.heard.length > 0, 'event heard');
    });

    it('title, mark and icon', async () => {
      await start();
      await ready();
      await soon(() => !!tab('main').querySelector('.star'), 'icon');
      at('rename').click();
      at('mark').click();
      await soon(() => !!tab('main').textContent?.includes('Renamed'), 'title');
      await soon(() => tab('main').hasAttribute('data-tsl-modified'), 'mark');
    });

    it('a move keeps state, text and focus', async () => {
      const { dock } = await start();
      await ready();
      at('bump').click();
      const field = at('field') as HTMLInputElement;
      field.focus();
      await userEvent.keyboard('abc');
      dock.dispatch(cmd.panel.move({ instance: 'main', to: { kind: 'group', group: 'bottom' } }));
      await frames();
      expect(at('field')).toBe(field);
      expect(field.value).toBe('abc');
      expect(text('local')).toBe('1');
      await soon(() => document.activeElement === field, 'focus');
    });

    it('new components in `panels` leave the panels there are as they are', async () => {
      const { app } = await start();
      await ready();
      at('bump').click();
      await soon(() => text('local') === '1', 'own state');
      const field = at('field');
      for (const rev of [1, 2, 3]) app.set({ rev });
      await frames(6);
      expect(at('field')).toBe(field);
      expect(text('local')).toBe('1');
    });

    it('a separate window: buttons work there, and so does closing it', async () => {
      const { dock } = await start({ slots: 'fine' });
      await ready();
      at('bump').click();
      await soon(() => text('local') === '1', 'own state');
      const w = await toWindow('main');
      await soon(() => has('bump', w.document), 'panel in the window');
      at('bump', w.document).click();
      await soon(() => text('local', w.document) === '2', 'click in the window');
      at('add', w.document).click();
      await soon(() => text('count', w.document) === '1', 'saved from the window');
      await soon(() => has('header', w.document), 'header in the window');
      at('header', w.document).click();
      await soon(() => control.pressed === 1, 'click in the header of the window');
      // One made there.
      open(dock, 'fails');
      dock.dispatch(cmd.panel.move({ instance: 'fails', to: { kind: 'group', group: groupOf(activeLayout(dock.state), 'main')?.id as Id } }));
      dock.dispatch(cmd.panel.activate({ instance: 'fails' }));
      await soon(() => has('break', w.document), 'made in the window');
      at('break', w.document).click();
      await soon(() => !!w.document.querySelector('[data-tsl="failure"]'), 'failed in the window');
      (w.document.querySelector('[data-tsl="retry"]') as HTMLElement).click();
      await soon(() => has('fine', w.document), 'made again in the window');
      w.close();
      await soon(() => has('bump'), 'back in the page');
      at('bump').click();
      await soon(() => text('local') === '3', 'click back in the page');
      // The plug-in, with a root of its own, too.
      const w2 = await toWindow('plug');
      await soon(() => has('plug-add', w2.document), 'plug-in in the window');
      at('plug-add', w2.document).click();
      await soon(() => text('plugged', w2.document) === '1', 'click in the plug-in');
    });

    it('a separate window for a panel painted once the dock was on the page: buttons work there too', async () => {
      // With saving, the panels come after the dock is mounted, in hosts that already hang from the app.
      const storage = { load: () => new Promise<unknown>((r) => setTimeout(() => r(null), 60)), save: async () => {}, backup: async () => {} };
      await start({ dock: createDock({ types: TYPES(fixture.plug), layouts: [LAYOUT], storage }) });
      await ready();
      at('bump').click();
      await soon(() => text('local') === '1', 'click in the page');
      const w = await toWindow('main');
      await soon(() => has('bump', w.document), 'panel in the window');
      at('bump', w.document).click();
      await soon(() => text('local', w.document) === '2', 'click in the window');
      w.close();
      await soon(() => has('bump'), 'back in the page');
      at('bump').click();
      await soon(() => text('local') === '3', 'click back in the page');
    });

    it('a panel that fails when made: the rest goes on, and «Try again» makes it', async () => {
      control.failMade = true;
      const { dock, errors } = await start();
      await ready();
      open(dock, 'fails');
      await soon(() => !!failure(), 'failure panel');
      expect(failure()?.textContent).toContain('made badly');
      expect(errors.length).toBeGreaterThan(0);
      expect(has('plugged')).toBe(true);
      expect(await violations()).toEqual([]);
      control.failMade = false;
      (document.querySelector('[data-tsl="retry"]') as HTMLElement).click();
      await soon(() => has('fine'), 'made again');
      expect(failure()).toBeNull();
    });

    it('a panel that fails later: focus goes to the failure panel', async () => {
      const { dock } = await start();
      await ready();
      open(dock, 'fails');
      await soon(() => has('break'), 'made');
      at('break').focus();
      at('break').click();
      await soon(() => !!failure(), 'failure panel');
      await soon(() => document.activeElement === failure(), 'focus');
      expect(failure()?.textContent).toContain('broke later');
      expect(has('break')).toBe(false);
      at('bump');
      (document.querySelector('[data-tsl="retry"]') as HTMLElement).click();
      await soon(() => has('fine'), 'made again');
      await frames(4);
      expect(document.activeElement).not.toBe(document.body);
    });

    it.runIf(fixture.lazy)('a component that waits shows `loading`, and nothing else waits', async () => {
      control.gate = new Promise((r) => (control.open = r));
      const { dock } = await start();
      await ready();
      open(dock, 'lazy');
      await soon(() => has('loading'), 'loading');
      expect(has('bump')).toBe(true);
      expect(has('late')).toBe(false);
      control.open();
      await soon(() => has('late'), 'arrived');
      expect(has('loading')).toBe(false);
    });

    it('asks the component before closing a document', async () => {
      const { dock } = await start();
      await ready();
      open(dock, 'doc');
      await soon(() => has('doc'), 'document');
      const instance = Object.entries(dock.state.doc.instances).find(([, x]) => x?.type === 'doc')?.[0] as Id;
      control.mayClose = false;
      dock.dispatch(cmd.panel.close({ instance }));
      await frames();
      expect(has('doc')).toBe(true);
      control.mayClose = true;
      dock.dispatch(cmd.panel.close({ instance }));
      await soon(() => !has('doc'), 'closed');
    });

    it('slots of the headers and the empty state are the framework’s, with context', async () => {
      const { app } = await start({ slots: 'fine' });
      await ready();
      await soon(() => has('header') && has('nothing'), 'slots');
      const ctx = (v: string): string => (fixture.noContext ? '' : v);
      const headers = (): string[] => [...document.querySelectorAll('[data-test="header"]')].map((e) => e.textContent?.trim() ?? '');
      expect(headers()).toContain(`side ${ctx('one')}`.trim());
      expect(text('nothing')).toBe(ctx('one'));
      app.set({ ctx: 'two' });
      if (!fixture.noContext) await soon(() => headers().includes('side two') && text('nothing') === 'two', 'new context');
    });

    it('a slot that fails leaves the dock standing, with its own empty state', async () => {
      const { errors } = await start({ slots: 'fail' });
      await ready();
      await soon(() => !!document.querySelector('[data-tsl="empty-open"]'), 'own empty state');
      expect(errors.length).toBeGreaterThan(1);
      at('bump').click();
      await soon(() => text('local') === '1', 'panels work');
    });

    it('language and texts change while mounted', async () => {
      const { app } = await start();
      await ready();
      at('bump').click();
      const button = (): HTMLElement => document.querySelector('[data-tsl="layout-button"]') as HTMLElement;
      expect(button().textContent?.trim()).toBe('Layout');
      app.set({ lang: 'es', messages: { layouts: { button: () => 'Disposición' } } });
      await soon(() => button().textContent?.trim() === 'Disposición', 'texts');
      await soon(() => !!dockEl().querySelector('[lang="es"]'), 'language');
      expect(text('local')).toBe('1');
    });

    it('leaves and comes back with its layout and saved state; then the Layout button too', async () => {
      const { app, dock, mounts } = await start();
      await ready();
      at('add').click();
      await soon(() => text('count') === '1', 'count');
      dock.dispatch(cmd.panel.move({ instance: 'main', to: { kind: 'group', group: 'bottom' } }));
      app.set({ show: false });
      await soon(() => !document.querySelector('[data-tsl="dock"]'), 'gone');
      expect(has('add')).toBe(false);
      expect(document.querySelector('[data-tsl="layout-button"]')).toBeNull();
      app.set({ show: true });
      await soon(() => has('add') && text('count') === '1', 'back');
      expect(tab('main').closest('.tsl-group')?.getAttribute('data-tsl-node')).toBe('bottom');
      await soon(() => !!document.querySelector('[data-tsl="layout-button"]'), 'button back');
      expect(mounts).toHaveLength(2);
      (document.querySelector('[data-tsl="layout-button"]') as HTMLElement).click();
      await soon(() => !!document.querySelector('[role="menu"]'), 'menu');
    });

    it('another dock in its place; two docks in a page', async () => {
      const a = await start();
      await ready();
      const other = createDock({ types: TYPES(fixture.plug), layouts: [{ id: 'one', main: build.tabs(['other'], { id: 'only' }) }] });
      a.app.set({ dock: other });
      await soon(() => !has('add') && document.querySelectorAll('[role="tab"]').length === 1, 'the other dock');
      await start({ dock: a.dock });
      await ready();
      expect(document.querySelectorAll('[data-tsl="layout-button"]')).toHaveLength(2);
      a.dock.dispatch(cmd.panel.hide({ instance: 'plug' }));
      await frames();
      expect(text('outside')).toBe('1');
    });

    it('right to left and at 320 px', async () => {
      document.documentElement.dir = 'rtl';
      const { node } = await start();
      await ready();
      expect(await violations()).toEqual([]);
      node.style.width = '320px';
      dockEl().style.width = '320px';
      await frames(6);
      expect(dockEl().scrollWidth).toBeLessThanOrEqual(320);
      at('bump').click();
      await soon(() => text('local') === '1', 'works');
    });

    it('forced colours and reduced motion', async () => {
      await start({ slots: 'fine' });
      await ready();
      expect(await violations()).toEqual([]);
      at('bump').click();
      await soon(() => text('local') === '1', 'works');
    });

    it('unmounts without leaving anything', async () => {
      const { app, node, dock } = await start({ slots: 'fine' });
      await ready();
      app.unmount();
      apps.splice(0);
      await soon(() => !node.querySelector('[data-tsl]') && !has('add'), 'nothing left');
      expect(dock.status).toBe('ready');
    });
  });
}
