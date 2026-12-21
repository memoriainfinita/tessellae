// SPDX-License-Identifier: GPL-3.0-or-later
// Nested docks (`docs/diseno-presentaciones.md`, 10).
import axe from 'axe-core';
import { activeLayout, build, cmd, groupOf, maximizedIn, nestedRoot, panelNode, type DockOptions, type FactoryLayout, type Id } from '@tessellae/core';
import { afterEach, describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import type { DomPanelType, MountOptions, PanelContext } from '../src/index.ts';
import type { Step } from './commands.ts';
import { created, events, frames, group, q, setup, tab, until } from './helpers.ts';

const mouse = (steps: Step[]): Promise<void> => commands.mouse(steps, window.innerWidth);
const focused = (): HTMLElement | null => document.activeElement as HTMLElement | null;
const center = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const loads: Record<string, number> = {};
const moves: string[] = [];

const content =
  (label: string) =>
  (ctx: PanelContext): { visible(v: boolean): void; dispose(): void } => {
    created.push(ctx.instance);
    const b = ctx.host.ownerDocument.createElement('button');
    b.textContent = `${label} button`;
    b.dataset.test = `${ctx.instance}-button`;
    ctx.host.append(b);
    return { visible: (v) => void events.push(`${ctx.instance}:${v ? 'shown' : 'hidden'}`), dispose: () => void events.push(`${ctx.instance}:disposed`) };
  };

const page = (ctx: PanelContext): { beforeMove(): void; afterMove(): void } => {
  created.push(ctx.instance);
  const f = ctx.host.ownerDocument.createElement('iframe');
  f.title = 'Page';
  f.srcdoc = '<p>hi</p>';
  f.addEventListener('load', () => (loads[ctx.instance] = (loads[ctx.instance] ?? 0) + 1));
  ctx.host.append(f);
  return { beforeMove: () => void moves.push(`${ctx.instance}:before`), afterMove: () => void moves.push(`${ctx.instance}:after`) };
};

const NESTED_TYPES: DomPanelType[] = [
  { id: 'files', name: 'Files', single: true, create: content('Files') },
  { id: 'notes', name: 'Notes', single: true, create: content('Notes') },
  { id: 'log', name: 'Log', single: true, create: content('Log') },
  // A host with content of its own, and one without.
  { id: 'studio', name: 'Studio', rename: true, single: true, hostsDock: true, create: content('Studio') },
  { id: 'plain', name: 'Plain', single: true, hostsDock: true },
  { id: 'tracks', name: 'Tracks', single: true, size: { min: 120 }, create: content('Tracks') },
  { id: 'mixer', name: 'Mixer', single: true, size: { min: 120 }, create: content('Mixer') },
  { id: 'page', name: 'Page', single: true, create: page },
  { id: 'clip', name: 'Clip', document: true, create: content('Clip') },
  { id: 'kept', name: 'Kept', document: true, permissions: { close: false }, create: content('Kept') },
  {
    id: 'project',
    name: 'Project',
    document: true,
    hostsDock: true,
    nested: { node: build.split('inline', [1, build.tabs(['clip'], { id: 'clips', role: 'documents' })], [1, build.tabs(['mixer'], { id: 'desk' })]) },
  },
];

const MAIN = build.split(
  'inline',
  [1, build.tabs(['files'], { id: 'side' })],
  [4, build.tabs(['studio', 'notes'], { id: 'outer', active: 'studio' })],
  [1, build.tabs(['log'], { id: 'end' })],
);
const INNER = build.split('inline', [1, build.tabs(['tracks'], { id: 'in-a' })], [1, build.tabs(['mixer', 'page'], { id: 'in-b' })]);
const L: FactoryLayout = { id: 'n', main: MAIN, nested: [{ host: 'studio', node: INNER }] };
/** A second host inside the first. */
const DEEP: FactoryLayout = {
  id: 'n',
  main: MAIN,
  nested: [
    { host: 'studio', node: build.split('inline', [1, build.tabs(['tracks'], { id: 'in-a' })], [2, build.tabs(['plain'], { id: 'in-b' })]) },
    { host: 'plain', node: build.tabs(['mixer', 'page'], { id: 'deep' }) },
  ],
};

function start(layout: FactoryLayout = L, extra: Partial<DockOptions> = {}, mount: MountOptions = {}, size = { width: 1200, height: 600 }) {
  for (const k of Object.keys(loads)) delete loads[k];
  moves.length = 0;
  return setup({ types: NESTED_TYPES, layouts: [layout], widths: [{ id: 'wide' }], ...extra }, mount, size);
}

const nest = (host: Id): HTMLElement => q(`[data-tsl="nested"][data-tsl-host="${host}"]`);
const nameOf = (el: HTMLElement): string =>
  (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
const f6 = (shift = false): Promise<void> => userEvent.keyboard(shift ? '{Shift>}{F6}{/Shift}' : '{F6}');
const menuItems = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')];
const labels = (): string[] => menuItems().map((m) => (m.querySelector('.tsl-menu-label') ?? m).textContent?.trim() ?? '');
const item = (label: string): HTMLElement => {
  const m = menuItems().find((x) => x.textContent?.trim().startsWith(label));
  if (!m) throw new Error(`no item ${label} in ${labels().join(' | ')}`);
  return m;
};
async function violations(el: HTMLElement): Promise<string[]> {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const opened: Window[] = [];
const realOpen = window.open.bind(window);
window.open = ((...a: Parameters<typeof window.open>) => {
  const w = realOpen(...a);
  if (w) opened.push(w);
  return w;
}) as typeof window.open;
afterEach(() => {
  for (const w of opened.splice(0)) if (!w.closed) w.close();
});

describe('painting', () => {
  it('in another layout of the same size, the dock inside is measured again: each layout keeps its own', async () => {
    const TWIN: FactoryLayout = { ...L, id: 'n2' };
    const { dock } = setup({ types: NESTED_TYPES, layouts: [L, TWIN], widths: [{ id: 'wide' }] }, {}, { width: 1200, height: 600 });
    await until(() => created.includes('mixer'));
    const inner = (): unknown => {
      const l = activeLayout(dock.state);
      const r = nestedRoot(l, 'studio');
      const s = Object.values(l.nodes).find((n) => n.kind === 'split' && n.parent === r?.id);
      return s?.kind === 'split' ? s.basis : 'none';
    };
    await until(() => typeof inner() === 'number');
    for (const layout of ['n2', 'n']) {
      dock.dispatch({ type: 'layout.switch', layout });
      await frames(6);
      expect(inner(), layout).toBeTypeOf('number');
    }
  });

  it('a frame after the app content: region with the host name, label for the eye, level; no axe violations', async () => {
    const { container } = start();
    await until(() => created.includes('mixer'));
    await frames();
    const el = nest('studio');
    const panel = el.parentElement as HTMLElement;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.children[0]?.classList.contains('tsl-host')).toBe(true);
    expect(el.getAttribute('role')).toBe('region');
    expect(nameOf(el)).toBe('Studio layout');
    expect(el.dataset.tslLevel).toBe('1');
    const label = q('[data-tsl="nested-label"]', el);
    expect(label.textContent).toBe('Inside Studio');
    expect(label.getAttribute('aria-hidden')).toBe('true');
    // The app's bar at its own height, the dock in the rest.
    const host = q('.tsl-host', panel).getBoundingClientRect();
    expect(host.height).toBeLessThan(60);
    expect(el.getBoundingClientRect().top).toBeGreaterThanOrEqual(host.bottom - 1);
    expect(el.getBoundingClientRect().height).toBeGreaterThan(400);
    expect(group('in-a').getBoundingClientRect().width).toBeGreaterThan(200);
    expect(await violations(container)).toEqual([]);
  });

  it('without `create`, it fills the panel, which is no Tab stop; a second level says so', async () => {
    const { container } = start(DEEP);
    await until(() => created.includes('mixer'));
    await frames();
    const el = nest('plain');
    expect(el.dataset.tslLevel).toBe('2');
    const panel = el.parentElement as HTMLElement;
    expect(panel.tabIndex).toBe(-1);
    expect(q('.tsl-host', panel).getBoundingClientRect().height).toBe(0);
    expect(panel.getBoundingClientRect().height - el.getBoundingClientRect().height).toBeLessThan(16);
    expect(await violations(container)).toEqual([]);
  });

  it('follows a renamed host', async () => {
    const { dock } = start();
    await frames();
    dock.dispatch(cmd.panel.rename({ instance: 'studio', title: 'Mix' }));
    await frames();
    expect(q('[data-tsl="nested-label"]').textContent).toBe('Inside Mix');
    expect(nameOf(nest('studio'))).toBe('Mix layout');
  });

  it('is created when its host shows, stays where it is when hidden, and its panels are told', async () => {
    const { dock } = start({ ...L, main: build.tabs(['notes', 'studio'], { id: 'outer', active: 'notes' }) });
    await until(() => created.includes('notes'));
    await frames();
    expect(created).toEqual(['notes']);
    expect(document.querySelector('[data-tsl="nested"]')).toBeNull();
    dock.dispatch(cmd.panel.activate({ instance: 'studio' }));
    await until(() => created.includes('tracks') && created.includes('mixer'));
    const el = nest('studio');
    const inner = group('in-a');
    events.length = 0;
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames();
    expect(events).toEqual(expect.arrayContaining(['studio:hidden', 'tracks:hidden', 'mixer:hidden']));
    expect(el.isConnected && el.contains(inner)).toBe(true);
    dock.dispatch(cmd.panel.activate({ instance: 'studio' }));
    await frames();
    expect(events).toEqual(expect.arrayContaining(['studio:shown', 'tracks:shown', 'mixer:shown']));
    expect(group('in-a')).toBe(inner);
  });

  it('an empty one shows its own empty state, focusable, which opens inside', async () => {
    const { dock } = start({ id: 'n', main: MAIN, nested: [{ host: 'studio', node: build.tabs([], { id: 'in-a' }) }] });
    await frames();
    const empty = q('.tsl-dock-empty', nest('studio'));
    expect(empty.tabIndex).toBe(0);
    dock.dispatch(cmd.panel.hide({ instance: 'log' }));
    await frames();
    q<HTMLButtonElement>('[data-tsl="empty-open"]', empty).click();
    await frames();
    item('Log').click();
    await frames();
    expect(dock.hostOf('log')).toBe('studio');
    expect(focused()).toBe(tab('log'));
  });

  it('a host that cannot make its content leaves the dock in use', async () => {
    const types = NESTED_TYPES.map((t) =>
      t.id === 'studio'
        ? {
            ...t,
            create: () => {
              throw new Error('no bar');
            },
          }
        : t,
    );
    start(L, { types }, { onError: () => {} } as MountOptions);
    await until(() => created.includes('tracks'));
    await frames();
    const panel = nest('studio').parentElement as HTMLElement;
    // At its own height, with the rest for the dock.
    expect(nest('studio').getBoundingClientRect().height).toBeGreaterThan(q('.tsl-failure', panel).getBoundingClientRect().height);
  });

  it('a group without header keeps the tabs inside, and its menu button leaves the label free', async () => {
    const { dock } = start({ id: 'n', main: build.tabs(['plain'], { id: 'outer' }), nested: [{ host: 'plain', node: INNER }] });
    dock.dispatch(cmd.group.header({ group: 'outer', position: 'none' }));
    await until(() => created.includes('tracks'));
    await frames();
    expect(tab('tracks').getBoundingClientRect().height).toBeGreaterThan(20);
    const btn = q('.tsl-group[data-tsl-node="outer"] > .tsl-header > .tsl-groupmenu').getBoundingClientRect();
    expect(btn.height).toBeGreaterThanOrEqual(24);
    for (const el of [q('[data-tsl="nested-label"] .tsl-name'), ...document.querySelectorAll('.tsl-nested .tsl-header')]) {
      const r = el.getBoundingClientRect();
      const apart = r.right <= btn.left || r.left >= btn.right || r.bottom <= btn.top || r.top >= btn.bottom;
      expect(apart).toBe(true);
    }
  });

  it('below what is asked inside, the dock scrolls, not the page', async () => {
    start(L, {}, {}, { width: 300, height: 400 });
    await until(() => created.includes('tracks'));
    await frames(6);
    const body = q('[data-tsl="nested-body"]');
    expect(body.scrollWidth).toBeGreaterThan(body.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  });

  it('the accordion inside an accordion has its headings one level down', async () => {
    start({ id: 'n', main: build.stack(['plain', 'files'], [true, false]), nested: [{ host: 'plain', node: build.stack(['tracks', 'mixer'], [true, false]) }] });
    await frames();
    const head = (i: Id): string => q(`[data-tsl="entry"][data-tsl-instance="${i}"] > .tsl-entry-bar > .tsl-entry-head`).tagName;
    expect([head('plain'), head('tracks')]).toEqual(['H3', 'H4']);
  });
});

describe('focus', () => {
  it('F6 goes into the dock after its host and out again, both ways, and says the dock only when it changes', async () => {
    const { notes } = start();
    await until(() => created.includes('mixer'));
    await userEvent.click(tab('files'));
    notes.length = 0;
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      await f6();
      await frames();
      seen.push(focused()?.dataset.tslInstance);
    }
    expect(seen).toEqual(['studio', 'tracks', 'mixer', 'log']);
    expect(notes).toEqual(['inside Studio', 'in the main dock']);
    notes.length = 0;
    for (let i = 0; i < 3; i++) {
      await f6(true);
      await frames();
    }
    expect(focused()?.dataset.tslInstance).toBe('studio');
    expect(notes).toEqual(['inside Studio', 'in the main dock']);
  });

  it('a second level is said with its number; a hidden host is passed by', async () => {
    const { dock, notes } = start(DEEP);
    await until(() => created.includes('mixer'));
    await userEvent.click(tab('plain'));
    notes.length = 0;
    await f6();
    await frames();
    expect(focused()).toBe(tab('mixer'));
    expect(notes).toEqual(['inside Plain, level 2']);
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames();
    tab('notes').focus();
    await f6();
    await frames();
    expect(focused()).toBe(tab('log'));
  });

  it('the same walk with an accordion in the way', async () => {
    const { notes } = start({
      id: 'n',
      main: build.split('inline', [1, build.stack(['plain', 'files'], [true, false])], [1, build.tabs(['log'], { id: 'end' })]),
      nested: [{ host: 'plain', node: build.tabs(['tracks'], { id: 'in-a' }) }],
    });
    await until(() => created.includes('tracks'));
    await frames();
    q('[data-tsl="entry-toggle"][data-tsl-instance="plain"]').focus();
    notes.length = 0;
    await f6();
    await frames();
    expect(focused()).toBe(tab('tracks'));
    await f6();
    await frames();
    expect(focused()).toBe(tab('log'));
    expect(notes).toEqual(['inside Plain', 'in the main dock']);
  });

  it('«Go to outer dock», from the menu and as a command with keys of the user', async () => {
    const { dock, notes } = start(DEEP);
    dock.dispatch(cmd.prefs.set({ prefs: { shortcuts: { 'focus.parentDock': ['Alt+Shift+u'] } } } as never));
    await until(() => created.includes('mixer'));
    await userEvent.click(tab('mixer'));
    notes.length = 0;
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="deep"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    item('Go to outer dock').click();
    await frames();
    expect(focused()).toBe(tab('plain'));
    expect(notes).toEqual(['inside Studio']);
    expect(dock.dispatch(cmd.focus.parentDock()).status).toBe('applied');
    await frames();
    expect(dock.dispatch(cmd.focus.parentDock()).status).toBe('rejected');
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="side"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    expect(labels().some((x) => x.startsWith('Go to outer dock'))).toBe(false);
    await userEvent.keyboard('{Escape}');
  });

  it('goes to the tab now active around when the host goes out of sight with focus inside', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    q('[data-test="tracks-button"]').focus();
    await frames();
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames(5);
    expect(focused()).toBe(tab('notes'));
    expect(dock.state.view.activeGroup).toBe('outer');
  });

  it('activating a panel inside shows its host; the host group is marked, and not dimmed', async () => {
    const { dock } = start();
    dock.dispatch(cmd.prefs.set({ prefs: { dimUnfocused: true } }));
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames();
    dock.dispatch(cmd.panel.activate({ instance: 'tracks' }));
    await frames();
    expect(tab('studio').getAttribute('aria-selected')).toBe('true');
    expect(group('outer').hasAttribute('data-tsl-within')).toBe(true);
    expect(group('outer').hasAttribute('data-tsl-dim')).toBe(false);
    expect(group('in-b').hasAttribute('data-tsl-dim')).toBe(true);
    expect(group('side').hasAttribute('data-tsl-dim')).toBe(true);
  });
});

describe('maximize and focus mode', () => {
  it('maximize fills its own dock, with another one maximized outside', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    dock.dispatch(cmd.group.maximize({ group: 'outer' }));
    await userEvent.click(tab('tracks'));
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="in-a"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    item('Maximize').click();
    await frames();
    const l = activeLayout(dock.state);
    expect([l.maximized, maximizedIn(l, 'in-a')]).toEqual(['outer', 'in-a']);
    const body = q('[data-tsl="nested-body"]').getBoundingClientRect();
    const g = group('in-a').getBoundingClientRect();
    expect(Math.abs(g.width - body.width)).toBeLessThan(3);
    expect(Math.abs(g.height - body.height)).toBeLessThan(3);
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="in-a"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    item('Restore').click();
    await frames();
    expect(activeLayout(dock.state).maximized).toBe('outer');
    expect(maximizedIn(activeLayout(dock.state), 'in-a')).toBeUndefined();
    expect(group('in-a').getBoundingClientRect().width).toBeLessThan(body.width - 50);
  });

  it('a maximized group outside leaves the splits inside as they are', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    dock.dispatch(cmd.group.maximize({ group: 'outer' }));
    await frames(5);
    expect(getComputedStyle(q('.tsl-nested .tsl-split')).position).toBe('relative');
    expect(Math.abs(group('outer').getBoundingClientRect().width - 1200)).toBeLessThan(3);
  });

  it('focus mode from inside fills the main dock: no header, label or app content on the way', async () => {
    const { dock } = start(DEEP);
    await until(() => created.includes('mixer'));
    await userEvent.click(tab('mixer'));
    dock.dispatch(cmd.group.focusMode({ on: true }));
    await frames(5);
    const g = group('deep').getBoundingClientRect();
    expect(Math.abs(g.width - 1200)).toBeLessThan(3);
    expect(Math.abs(g.height - 600)).toBeLessThan(3);
    expect(group('deep').closest('[inert]')).toBeNull();
    expect(tab('studio').getBoundingClientRect().height).toBe(0);
    expect(q('[data-test="studio-button"]').getBoundingClientRect().height).toBe(0);
    expect(group('in-a').hasAttribute('inert')).toBe(true);
    // F6 has nowhere else to go.
    await f6();
    await frames();
    expect(focused()).toBe(tab('mixer'));
    dock.dispatch(cmd.group.focusMode({ on: false }));
    await frames(3);
    expect(tab('studio').getBoundingClientRect().height).toBeGreaterThan(20);
  });
});

describe('moving', () => {
  it('«Move…» names the places inside, also of a host whose tab is not active, and says where it went', async () => {
    const { dock, notes } = start();
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames();
    await userEvent.click(tab('log'));
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    await frames();
    item('To group').click();
    await frames();
    expect(labels()).toEqual(expect.arrayContaining(['Tracks, inside Studio', 'Files']));
    notes.length = 0;
    item('Tracks, inside Studio').click();
    await frames(5);
    expect(dock.hostOf('log')).toBe('studio');
    expect(notes[0]).toMatch(/^Log moved to .*, inside Studio$/);
    expect(focused()).toBe(tab('log'));
    expect(tab('studio').getAttribute('aria-selected')).toBe('true');
  });

  it('«Inside Studio, next to everything»', async () => {
    start();
    await frames();
    await userEvent.click(tab('files'));
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    await frames();
    item('Beside').click();
    await frames();
    expect(labels()).toContain('Inside Studio, next to everything');
    await userEvent.keyboard('{Escape}{Escape}');
  });

  it('moving the host moves its dock in one go: the iframe inside is not reloaded, or its panel is told (WebKit)', async () => {
    const { dock } = start();
    dock.dispatch(cmd.panel.activate({ instance: 'page' }));
    await until(() => loads.page === 1, 120);
    const el = nest('studio');
    dock.dispatch(cmd.panel.move({ instance: 'studio', to: { kind: 'group', group: 'side' } }));
    await frames(5);
    expect(nest('studio')).toBe(el);
    expect(group('side').contains(group('in-b'))).toBe(true);
    if (typeof (Element.prototype as Element & { moveBefore?: unknown }).moveBefore === 'function') {
      expect(loads.page).toBe(1);
      expect(moves).toEqual([]);
    } else {
      expect(moves).toEqual(['page:before', 'page:after']);
      await until(() => (loads.page ?? 0) === 2, 120);
    }
  });

  it('closing a document with a dock asks inside, says what went, and takes the dock away', async () => {
    const { dock, notes } = start({ id: 'n', main: build.split('inline', [1, build.tabs(['files'], { id: 'side' })], [2, build.tabs([], { id: 'docs', role: 'documents' })]) });
    dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' }));
    await until(() => created.includes('p/clip'));
    await frames();
    await userEvent.click(tab('p'));
    events.length = 0;
    notes.length = 0;
    await userEvent.keyboard('{Delete}');
    await frames(5);
    expect(dock.state.doc.instances['p/clip']).toBeUndefined();
    expect(events.indexOf('p/clip:disposed')).toBeGreaterThanOrEqual(0);
    expect(document.querySelector('[data-tsl="nested"]')).toBeNull();
    expect(notes).toEqual(['Project closed, 1 document closed, 1 panel hidden']);
  });

  it('the menu on the label is the host one; the group inside has its own', async () => {
    start();
    await until(() => created.includes('tracks'));
    q('[data-tsl="nested-label"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 100 }));
    await frames();
    expect(q('[role="menu"]').getAttribute('aria-label')).toContain('Studio');
    await userEvent.keyboard('{Escape}');
  });

  it('a hidden panel inside is listed with its place, and comes back there', async () => {
    const { dock } = start();
    await until(() => created.includes('mixer'));
    dock.dispatch(cmd.panel.hide({ instance: 'mixer' }));
    dock.dispatch(cmd.panel.activate({ instance: 'notes' }));
    await frames();
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="side"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    item('Open panel').click();
    await frames();
    expect(labels()).toContain('Mixer, inside Studio');
    item('Mixer, inside Studio').click();
    await frames(5);
    expect(groupOf(activeLayout(dock.state), 'mixer')?.id).toBe('in-b');
    expect(focused()).toBe(tab('mixer'));
  });
});

describe('drag', () => {
  it('the innermost group under the pointer has the compass; the host header and label, its own group', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    await frames();
    const from = center(tab('log'));
    const inner = center(group('in-a'));
    await mouse([{ type: 'down', ...from }, { type: 'move', ...inner, n: 6 }]);
    await frames(2);
    const cell = q('.tsl-compass:not(.tsl-compass-edges) > [data-side="center"]');
    const c = center(cell);
    expect(Math.abs(c.x - inner.x) + Math.abs(c.y - inner.y)).toBeLessThan(4);
    const label = center(q('[data-tsl="nested-label"]'));
    await mouse([{ type: 'move', ...label, n: 4 }]);
    await frames(2);
    const o = center(group('outer'));
    const c2 = center(q('.tsl-compass:not(.tsl-compass-edges) > [data-side="center"]'));
    expect(Math.abs(c2.x - o.x) + Math.abs(c2.y - o.y)).toBeLessThan(4);
    await mouse([{ type: 'move', ...inner, n: 4 }, { type: 'up', ...inner }]);
    await frames(5);
    expect(groupOf(activeLayout(dock.state), 'log')?.id).toBe('in-a');
    expect(focused()).toBe(tab('log'));
  });

  it('beside everything inside, and out of it', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    await frames();
    const body = q('[data-tsl="nested-body"]').getBoundingClientRect();
    const spot = { x: body.left + body.width / 2, y: body.bottom - 22 };
    await mouse([{ type: 'down', ...center(tab('log')) }, { type: 'move', ...spot, n: 6 }, { type: 'up', ...spot }]);
    await frames(5);
    const l = activeLayout(dock.state);
    expect(dock.hostOf('log')).toBe('studio');
    expect(l.nodes[nestedRoot(l, 'studio')?.children[0] ?? '']).toMatchObject({ kind: 'split', axis: 'block' });
    const out = center(group('side'));
    await mouse([{ type: 'down', ...center(tab('tracks')) }, { type: 'move', ...out, n: 6 }, { type: 'up', ...out }]);
    await frames(5);
    expect(dock.hostOf('tracks')).toBeNull();
  });

  it('a host does not go into its own dock: over it, the group it is in counts', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    await frames();
    const at = center(group('in-a'));
    const before = dock.state;
    await mouse([{ type: 'down', ...center(tab('studio')) }, { type: 'move', ...at, n: 6 }]);
    await frames(2);
    const cells = [...document.querySelectorAll('.tsl-compass:not(.tsl-compass-edges) > *')];
    const o = center(group('outer'));
    for (const c of cells) expect(Math.abs(center(c).x - o.x) + Math.abs(center(c).y - o.y)).toBeLessThan(60);
    await mouse([{ type: 'up', ...at }]);
    await frames(3);
    expect(nestedRoot(activeLayout(dock.state), 'studio')).toEqual(nestedRoot(activeLayout(before), 'studio'));
  });

  it('an empty one takes it whole', async () => {
    const { dock } = start({ id: 'n', main: MAIN, nested: [] });
    await frames(4);
    const at = center(q('[data-tsl="nested-body"]'));
    await mouse([{ type: 'down', ...center(tab('log')) }, { type: 'move', ...at, n: 6 }, { type: 'up', ...at }]);
    await frames(5);
    expect(dock.hostOf('log')).toBe('studio');
  });
});

describe('other places', () => {
  it('in a separate window, with its dock; back with it', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    const el = nest('studio');
    await userEvent.click(tab('studio'));
    await userEvent.keyboard('{Alt>}{Shift>}m{/Shift}{/Alt}');
    for (let k = 0; k < 14 && focused()?.textContent?.trim() !== 'Separate window'; k++) await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    await until(() => opened.some((w) => !!w.document.querySelector('[data-tsl="window"]')), 120);
    const w = opened[0] as Window;
    await frames(5);
    expect(w.document.contains(el)).toBe(true);
    expect(el.querySelector('[role="tab"][data-tsl-instance="tracks"]')).not.toBeNull();
    const label = (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => w.document.getElementById(id)?.textContent);
    expect(label).toEqual(['Studio layout']);
    w.close();
    await until(() => document.contains(el), 120);
    await frames(3);
    expect(dock.hostOf('tracks')).toBe('studio');
    expect(el.contains(group('in-a'))).toBe(true);
  });

  it('in a floating window', async () => {
    const { dock, container } = start();
    await until(() => created.includes('tracks'));
    dock.dispatch(cmd.window.float({ what: { instance: 'studio' }, rect: { x: 40, y: 40, width: 700, height: 420 } }));
    await frames(5);
    expect(q('[data-tsl="float"]').contains(nest('studio'))).toBe(true);
    expect(group('in-a').getBoundingClientRect().width).toBeGreaterThan(150);
    expect(await violations(container)).toEqual([]);
  });

  it('on a phone: one group with its tabs on top, out of the bar below', async () => {
    const { container } = start(L, { widths: [{ id: 'compact', max: 599, mobile: true }, { id: 'wide' }] }, {}, { width: 375, height: 700 });
    await until(() => created.includes('files'));
    await frames();
    q('[role="tab"][data-tsl-instance="studio"]').click();
    await until(() => created.includes('tracks'));
    await frames(5);
    const tabs = [...nest('studio').querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.dataset.tslInstance);
    expect(tabs).toEqual(['tracks', 'mixer', 'page']);
    expect(nest('studio').querySelectorAll('.tsl-group')).toHaveLength(1);
    expect(q('.tsl-nested .tsl-group').dataset.header).toBe('block-start');
    expect(await violations(container)).toEqual([]);
  });

  it('peeking from an edge: focus inside keeps it open, and Escape closes the menu first', async () => {
    const { container } = start({
      id: 'n',
      main: build.tabs(['files'], { id: 'side' }),
      edges: [{ side: 'inline-end', node: build.tabs(['studio'], { id: 'right', autoHide: true }) }],
      nested: [{ host: 'studio', node: INNER }],
    });
    await frames();
    const peek = (): Element | null => document.querySelector('[data-tsl="peek"]:popover-open');
    await userEvent.click(q('[data-tsl="edge-button"]'));
    await until(() => created.includes('tracks'));
    await frames();
    expect(peek()?.contains(group('in-a'))).toBe(true);
    await userEvent.click(tab('tracks'));
    await frames(4);
    expect(peek()).not.toBeNull();
    expect(await violations(container)).toEqual([]);
    q<HTMLButtonElement>('.tsl-group[data-tsl-node="in-a"] > .tsl-header > .tsl-groupmenu').click();
    await frames();
    await userEvent.keyboard('{Escape}');
    await frames();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(peek()).not.toBeNull();
    // Into the panel: the tooltip of a button, or of a name cut short, would take the next Escape.
    q('[data-test="tracks-button"]').focus();
    await frames();
    await userEvent.keyboard('{Escape}');
    await frames(3);
    expect(peek()).toBeNull();
    expect(focused()).toBe(q('[data-tsl="edge-button"]'));
  });

  it('focus mode through an accordion: only the entry on the way is left, without its bar', async () => {
    const { dock } = start({ id: 'n', main: build.stack(['plain', 'files'], [true, true]), nested: [{ host: 'plain', node: INNER }] });
    await until(() => created.includes('tracks'));
    await userEvent.click(tab('tracks'));
    dock.dispatch(cmd.group.focusMode({ on: true }));
    await frames(5);
    const g = group('in-a').getBoundingClientRect();
    expect(Math.abs(g.width - 1200)).toBeLessThan(3);
    expect(Math.abs(g.height - 600)).toBeLessThan(3);
    expect(q('[data-test="files-button"]').getBoundingClientRect().height).toBe(0);
  });

  it('a document inside that cannot close keeps its host, and says why', async () => {
    const { dock, notes } = start({
      id: 'n',
      main: build.split('inline', [1, build.tabs(['files'], { id: 'side' })], [2, build.tabs([], { id: 'docs', role: 'documents' })]),
    });
    dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' }));
    await until(() => created.includes('p/clip'));
    dock.dispatch(cmd.panel.open({ panelType: 'kept', instance: 'k', at: { kind: 'group', group: 'p/clips' } }));
    await frames();
    await userEvent.click(tab('p'));
    notes.length = 0;
    await userEvent.keyboard('{Delete}');
    await frames(3);
    expect(dock.state.doc.instances.p).toBeDefined();
    expect(notes).toEqual(['Kept, inside it, cannot be closed']);
  });

  it('a change of language reaches its name, its label and its groups', async () => {
    const { view } = start();
    await until(() => created.includes('tracks'));
    view.setLanguage('es', { nested: { label: (h: string) => `Dentro de ${h}`, region: (h: string) => `Disposición de ${h}` } });
    await frames();
    expect(q('[data-tsl="nested-label"]').textContent).toBe('Dentro de Studio');
    expect(nameOf(nest('studio'))).toBe('Disposición de Studio');
  });

  describe('the label: the host name and the words, each cut at its own end', () => {
    const arabic = 'مُسْتَكْشِفُ الْمِلَفَّاتِ والمجلدات والمشاريع المفتوحة في هذا المكان الطويل، وكل ما فيه من أصوات وصور ونصوص';
    const english = 'A studio of sounds with a name far too long for any label of a nested dock';
    const named = (name: string): DomPanelType[] => NESTED_TYPES.map((t) => (t.id === 'studio' ? { ...t, name } : t));
    const parts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-tsl="nested-label"] .tsl-part')];
    const cut = (el: HTMLElement): boolean => el.scrollWidth > el.clientWidth + 1;
    const box = (el: HTMLElement): DOMRect => el.getBoundingClientRect();

    it('left to right, an Arabic name: the words whole before it, its start in sight', async () => {
      start(L, { types: named(arabic) }, {}, { width: 700, height: 500 });
      await until(() => parts().length === 2);
      const [words, name] = parts() as [HTMLElement, HTMLElement];
      expect(words.textContent).toBe('Inside ');
      expect(cut(words)).toBe(false);
      expect(name.matches(':dir(rtl)')).toBe(true);
      expect(cut(name)).toBe(true);
      expect(box(words).right).toBeLessThanOrEqual(box(name).left + 1);
      // Hidden from readers as a whole (the region says it): no copy.
      expect(document.querySelector('[data-tsl="nested-label"] .tsl-visually-hidden')).toBeNull();
    });

    it('right to left, an English name: the words whole at the right, its start in sight', async () => {
      const { view, container } = start(L, { types: named(english) }, {}, { width: 700, height: 500 });
      container.dir = 'rtl';
      view.setLanguage('ar', { nested: { label: (h: string) => `داخل ${h}` } });
      await frames(3);
      const [words, name] = parts() as [HTMLElement, HTMLElement];
      expect(words.textContent).toBe('داخل ');
      expect(cut(words)).toBe(false);
      expect(name.matches(':dir(ltr)')).toBe(true);
      expect(cut(name)).toBe(true);
      expect(box(words).left).toBeGreaterThanOrEqual(box(name).right - 1);
    });

    it('a message with the name first keeps the words after it', async () => {
      const { view } = start(L, { types: named(english) }, {}, { width: 700, height: 500 });
      view.setLanguage('ja', { nested: { label: (h: string) => `${h}の中` } });
      await frames(3);
      const [name, words] = parts() as [HTMLElement, HTMLElement];
      expect(name.textContent).toBe(english);
      expect(cut(name)).toBe(true);
      expect(words.textContent).toBe('の中');
      expect(cut(words)).toBe(false);
      expect(box(name).right).toBeLessThanOrEqual(box(words).left + 1);
    });

    it('with the text spacing of WCAG 1.4.12, the parts keep their order and the words stay whole', async () => {
      start(L, { types: named(arabic) }, {}, { width: 700, height: 500 });
      const st = document.createElement('style');
      st.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
      document.head.append(st);
      try {
        await until(() => parts().length === 2);
        await frames(2);
        const [words, name] = parts() as [HTMLElement, HTMLElement];
        expect(cut(words)).toBe(false);
        expect(cut(name)).toBe(true);
        expect(box(words).right).toBeLessThanOrEqual(box(name).left + 1);
      } finally {
        st.remove();
      }
    });
  });

  it('from right to left, the first group inside is at the right', async () => {
    const { container } = start();
    container.dir = 'rtl';
    await frames(4);
    expect(group('in-a').getBoundingClientRect().left).toBeGreaterThan(group('in-b').getBoundingClientRect().left);
  });

  it('from an undo, the dock comes back as it was', async () => {
    const { dock } = start();
    await until(() => created.includes('tracks'));
    dock.dispatch(cmd.panel.move({ instance: 'tracks', to: { kind: 'group', group: 'side' } }));
    await frames();
    dock.dispatch(cmd.history.undo());
    await frames(4);
    expect(panelNode(activeLayout(dock.state), 'tracks')?.parent).toBe('in-a');
    expect(nest('studio').contains(tab('tracks'))).toBe(true);
  });

  it('disposes the panels inside before the one that holds them', async () => {
    const { view } = start();
    await until(() => created.includes('tracks') && created.includes('mixer'));
    await frames();
    events.length = 0;
    (view as unknown as { dispose(): void }).dispose();
    expect(events.indexOf('tracks:disposed')).toBeLessThan(events.indexOf('studio:disposed'));
    expect(events).toContain('studio:disposed');
  });

  it('prints the content of the host and then each panel inside, once, without the label', async () => {
    const { view, container } = start();
    await until(() => created.includes('tracks'));
    void view;
    window.dispatchEvent(new Event('beforeprint'));
    const marked = [...container.querySelectorAll<HTMLElement>('[data-tsl-print]')].map((p) => p.querySelector<HTMLElement>(':scope > .tsl-host > [data-test]')?.dataset.test);
    expect(marked).toEqual(['files-button', 'studio-button', 'tracks-button', 'mixer-button', 'log-button']);
    window.dispatchEvent(new Event('afterprint'));
  });
});
