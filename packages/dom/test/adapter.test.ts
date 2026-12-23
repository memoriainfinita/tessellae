// SPDX-License-Identifier: GPL-3.0-or-later
// What the adapters need of the DOM layer, and what they share (`docs/diseno-adaptadores.md`).
import { build, cmd, createDock, type Dock, type FactoryLayout } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createFor, createItemList, createMounter, createSelection, plain, sameContent, shallowEqual, watchDock, type AdapterOptions, type Paint, type PanelView } from '../src/adapter.ts';
import { mountDock, mounted, onMounted, type DomPanelType, type PanelContext } from '../src/index.ts';
import { events, frames, q, setup, tab, TYPES, until } from './helpers.ts';

const open = (dock: Dock, panelType: string, instance = panelType): void => {
  dock.dispatch(cmd.panel.open({ panelType, at: { kind: 'group', group: 'bottom' } }));
  dock.dispatch(cmd.panel.activate({ instance }));
};
const failure = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-tsl="failure"]');
const panelOf = (instance: string): HTMLElement => q(`.tsl-tabpanel[data-tsl-instance="${instance}"]`);

/** A type whose content the test reaches through its context. */
function late(id = 'late'): { type: DomPanelType; runs: PanelContext[]; disposed: () => number } {
  const runs: PanelContext[] = [];
  let disposed = 0;
  return {
    runs,
    disposed: () => disposed,
    type: {
      id,
      name: 'Late',
      single: true,
      create(ctx) {
        runs.push(ctx);
        const b = document.createElement('button');
        b.textContent = `Run ${runs.length}`;
        b.dataset.test = `${id}-button`;
        ctx.host.append(b);
        return { dispose: () => void disposed++ };
      },
    },
  };
}

describe('mounting', () => {
  it('mounts the same dock again with its layout, and not twice at once', async () => {
    const { dock, container, view } = setup();
    await until(() => !!document.querySelector('[data-test="explorer-button"]'));
    expect(mounted(dock)).toBe(view);
    expect(() => mountDock(dock, document.createElement('div'))).toThrow(/already mounted/);
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    view.dispose();
    expect(mounted(dock)).toBeNull();
    expect(container.childNodes).toHaveLength(0);
    expect(container.dataset.tsl).toBeUndefined();
    const again = mountDock(dock, container);
    expect(tab('outline').getAttribute('aria-selected')).toBe('true');
    // The question before closing is the new mount's, also after the old handle is disposed again.
    view.dispose();
    expect(mounted(dock)).toBe(again);
    again.dispose();
  });

  it('leaves what the page had in the container, and templates parsed later', () => {
    const { dock, container, view } = setup();
    view.dispose();
    const own = document.createElement('p');
    container.append(own);
    const m = mountDock(dock, container);
    const t = document.createElement('template');
    container.append(t);
    m.dispose();
    expect([...container.childNodes]).toEqual([own, t]);
  });

  it('tells who waits for the dock each time it is mounted, each dock its own', () => {
    const a = setup();
    a.view.dispose();
    const log: string[] = [];
    const stop = onMounted(a.dock, (m) => {
      log.push(m === mounted(a.dock) ? 'a' : 'other');
      return () => log.push('gone');
    });
    expect(log).toEqual([]);
    const m = mountDock(a.dock, a.container);
    m.dispose();
    mountDock(a.dock, a.container);
    stop();
    expect(log).toEqual(['a', 'gone', 'a', 'gone']);
    const b = setup();
    expect(mounted(b.dock)).not.toBe(mounted(a.dock));
  });

  it('keeps its styles when the class is rewritten, and takes a theme from anywhere above', () => {
    const { container, view } = setup();
    const button = view.layoutButton();
    document.body.prepend(button);
    const accent = (el: Element): string => getComputedStyle(el).getPropertyValue('--tsl-accent').trim();
    container.className = 'mine';
    expect(getComputedStyle(container).display).toBe('flex');
    expect(accent(container)).toBe('#2563eb');
    const sheet = document.createElement('style');
    document.head.append(sheet);
    try {
      for (const where of [':root', 'body', '.mine']) {
        sheet.textContent = `${where} { --tsl-accent: rgb(1, 2, 3) }`;
        expect(accent(container), where).toBe('rgb(1, 2, 3)');
        if (where !== '.mine') expect(accent(button), where).toBe('rgb(1, 2, 3)');
      }
    } finally {
      sheet.remove();
    }
  });

  it('the Layout button follows the language and the texts', async () => {
    const { view } = setup();
    const b = view.layoutButton();
    document.body.prepend(b);
    await frames();
    view.setLanguage('es', { layouts: { button: () => 'Disposición' } });
    await frames();
    expect([b.textContent, b.lang]).toEqual(['Disposición', 'es']);
    view.setMessages({ layouts: { button: () => 'Vista' } });
    expect(b.textContent).toBe('Vista');
  });

  it('hidden with its page tab, it does not turn into a phone', async () => {
    const { dock, container, notes } = setup();
    await frames();
    const before = dock.state.view.widthClass;
    container.style.display = 'none';
    await frames(5);
    expect(dock.state.view.widthClass).toBe(before);
    expect(notes).toEqual([]);
    container.style.display = '';
    await frames(5);
    expect(dock.state.view.widthClass).toBe(before);
  });
});

describe('failures', () => {
  it('fails after mounting: focus goes to the failure panel, and «Try again» makes it anew', async () => {
    const x = late();
    const errors: unknown[] = [];
    const { dock, notes } = setup({ types: [...TYPES, x.type] }, { onError: (e) => errors.push(e) });
    open(dock, 'late');
    await until(() => !!document.querySelector('[data-test="late-button"]'));
    q('[data-test="late-button"]').focus();
    notes.length = 0;
    x.runs[0]?.fail(new Error('broke'));
    const box = failure() as HTMLElement;
    expect(box.textContent).toContain('broke');
    expect(document.activeElement).toBe(box);
    expect(x.disposed()).toBe(1);
    expect(x.runs[0]?.signal.aborted).toBe(true);
    expect(document.querySelector('[data-test="late-button"]')).toBeNull();
    expect(errors).toHaveLength(1);
    // Focus says it: no announcement on top.
    await frames();
    expect(notes).toEqual([]);
    // News from what already went change nothing.
    x.runs[0]?.fail(new Error('late news'));
    expect(errors).toHaveLength(1);

    await userEvent.click(q('[data-tsl="retry"]'));
    await until(() => !!document.querySelector('[data-test="late-button"]'));
    expect(failure()).toBeNull();
    expect(x.runs).toHaveLength(2);
    expect(x.runs[1]?.signal.aborted).toBe(false);
    expect(tab('late').hasAttribute('data-tsl-warning')).toBe(false);
    await frames(4);
    expect(panelOf('late').contains(document.activeElement)).toBe(true);
  });

  it('a framework took the failed content away first: focus still goes to the failure panel', async () => {
    const x = late();
    const { dock } = setup({ types: [...TYPES, x.type] }, { onError: () => {} });
    open(dock, 'late');
    await until(() => !!document.querySelector('[data-test="late-button"]'));
    q('[data-test="late-button"]').focus();
    q('[data-test="late-button"]').remove();
    expect(document.activeElement).toBe(document.body);
    await Promise.resolve();
    x.runs[0]?.fail(new Error('broke'));
    expect(document.activeElement).toBe(failure());
  });

  it('announces a failure when focus is elsewhere', async () => {
    const x = late();
    const { dock, notes } = setup({ types: [...TYPES, x.type] }, { onError: () => {} });
    open(dock, 'late');
    await until(() => !!document.querySelector('[data-test="late-button"]'));
    tab('explorer').focus();
    await frames();
    notes.length = 0;
    x.runs[0]?.fail(new Error('broke'));
    await frames();
    expect(notes).toEqual(['Late could not be opened']);
    expect(document.activeElement).toBe(tab('explorer'));
  });

  it('a slot that throws stays empty, and the dock goes on; the empty state gives way to the dock’s own', async () => {
    const errors: unknown[] = [];
    const boom = (): never => {
      throw new Error('slot');
    };
    setup({}, { headerActions: boom, empty: boom, onError: (e) => errors.push(e) });
    await frames();
    expect(tab('explorer')).toBeTruthy();
    expect(q('[data-tsl-node="docs"] .tsl-empty-open').textContent).toBeTruthy();
    expect(errors.length).toBeGreaterThan(1);
  });
});

describe('content by type', () => {
  const layout: FactoryLayout = { id: 'one', main: build.tabs(['plain'], { id: 'g' }) };

  it('asks for types without `create`; a missing one fails by name until it comes', async () => {
    let give = false;
    const create: DomPanelType['create'] = (ctx) => {
      ctx.host.textContent = 'given';
    };
    const { view } = setup({ types: [{ id: 'plain', name: 'Plain' }], layouts: [layout] }, { content: () => (give ? create : null), onError: () => {} });
    await until(() => !!failure());
    expect(failure()?.textContent).toContain('No component for panels of type “plain”');
    give = true;
    view.refreshContent();
    await until(() => panelOf('plain').textContent === 'given');
    expect(failure()).toBeNull();
  });

  it('without `content`, a type with no `create` is an empty panel as before', async () => {
    setup({ types: [{ id: 'plain', name: 'Plain' }], layouts: [layout] });
    await frames();
    expect(failure()).toBeNull();
  });

  it('a panel that holds a dock may have its bar from there, or nothing', async () => {
    const host: FactoryLayout = {
      id: 'one',
      main: build.tabs(['holder'], { id: 'g' }),
      nested: [{ host: 'holder', node: build.tabs(['plain'], { id: 'in' }) }],
    };
    const types: DomPanelType[] = [{ id: 'holder', name: 'Holder', single: true, hostsDock: true }, { id: 'plain', name: 'Plain' }];
    let bar = false;
    const create: DomPanelType['create'] = (ctx) => {
      ctx.host.textContent = ctx.instance;
    };
    const { view } = setup({ types, layouts: [host] }, { content: (t) => (t.id === 'plain' || bar ? create : null) });
    await frames();
    const own = (): HTMLElement => q('.tsl-tabpanel[data-tsl-instance="holder"] > .tsl-host');
    expect(failure()).toBeNull();
    expect(own().hidden).toBe(true);
    bar = true;
    view.refreshContent();
    await frames();
    expect(own().hidden).toBe(false);
    expect(own().textContent).toBe('holder');
  });

  it('the panel takes focus itself only while nothing in it does, painted whenever', async () => {
    let host: HTMLElement | undefined;
    const create: DomPanelType['create'] = (ctx) => {
      host = ctx.host;
    };
    setup({ types: [{ id: 'plain', name: 'Plain' }], layouts: [layout] }, { content: () => create });
    await until(() => !!host);
    expect(panelOf('plain').tabIndex).toBe(0);
    const b = document.createElement('button');
    host?.append(b);
    await expect.poll(() => panelOf('plain').tabIndex).toBe(-1);
    b.disabled = true;
    await expect.poll(() => panelOf('plain').tabIndex).toBe(0);
  });
});

// A «framework» of plain functions: a component gets its panel and its node.
type Component = (panel: PanelView, host: HTMLElement) => (() => void) | void;
type Options = AdapterOptions<Component, () => Element, (group: string) => Element>;

function adapted(options: Options, types: DomPanelType[] = [{ id: 'plain', name: 'Plain' }], layout: FactoryLayout = { id: 'one', main: build.tabs(['plain'], { id: 'g' }) }) {
  document.body.replaceChildren();
  const node = document.createElement('div');
  node.style.cssText = 'width: 1000px; height: 600px';
  document.body.append(node);
  const dock = createDock({ types, layouts: [layout] });
  const current = { options };
  const paint: Paint<Component, () => Element> = (item) => {
    let undo: (() => void) | void;
    if (item.kind === 'panel') undo = item.component(item.panel, item.host);
    else if (item.kind === 'icon') item.host.append(item.icon());
    else if (item.kind === 'header') item.host.append((current.options.headerActions as (g: string) => Element)(item.group));
    item.done();
    return () => {
      undo?.();
      item.host.replaceChildren();
    };
  };
  const mounter = createMounter(dock, () => current.options, paint);
  mounter.mount(node);
  return { dock, node, mounter, set: (o: Options) => ((current.options = o), mounter.update()) };
}

describe('the shared part of the adapters', () => {
  it('a panel keeps its component when the map changes; «Try again» takes the new one', async () => {
    const made: string[] = [];
    let view: PanelView | undefined;
    const comp =
      (name: string): Component =>
      (panel, host) => {
        made.push(name);
        view = panel;
        host.textContent = name;
      };
    const a = adapted({ panels: { plain: comp('one') }, onError: () => {} });
    await until(() => made.length === 1);
    a.set({ panels: { plain: comp('two') }, onError: () => {} });
    await frames();
    expect(made).toEqual(['one']);
    view?.fail(new Error('x'));
    await userEvent.click(q('[data-tsl="retry"]'));
    expect(made).toEqual(['one', 'two']);
  });

  it('onAnnounce reaches the dock, and a new one counts from then on; announce() through the handle', async () => {
    const first: string[] = [];
    const second: string[] = [];
    const a = adapted({ onAnnounce: (t) => first.push(t) });
    await frames();
    const handle = mounted(a.dock);
    handle?.announce('One');
    await until(() => first.includes('One'));
    a.set({ onAnnounce: (t) => second.push(t) });
    handle?.announce('Two');
    await until(() => second.includes('Two'));
    expect(first).toEqual(['One']);
  });

  it('saves plain data from a proxy, and nothing when it says the same', async () => {
    let view: PanelView | undefined;
    const a = adapted({ panels: { plain: (p) => void (view = p) } });
    await until(() => !!view);
    const instance = view?.instance as string;
    let changes = 0;
    a.dock.subscribe(() => changes++);
    view?.setState(new Proxy({ list: new Proxy([1, 2], {}), at: new Map([['k', { v: 1 }]]) }, {}));
    const saved = a.dock.state.doc.instances[instance]?.state;
    expect(structuredClone(saved)).toEqual({ list: [1, 2], at: new Map([['k', { v: 1 }]]) });
    expect(changes).toBe(1);
    expect(view?.snapshot().state).toBe(saved);
    view?.setState({ n: 1 });
    view?.setState({ n: 1 });
    expect(changes).toBe(2);
    // What changes from outside reaches the panel too.
    let told = 0;
    const stop = view?.subscribe(() => told++);
    a.dock.setInstanceState(instance, { n: 2 });
    expect([told, view?.snapshot().state]).toEqual([1, { n: 2 }]);
    stop?.();
  });

  it('asks everyone before closing; one «no» keeps it', async () => {
    let view: PanelView | undefined;
    const a = adapted({ panels: { doc: (p) => void (view = p) } }, [{ id: 'doc', name: 'Doc', document: true, single: true }], { id: 'one', main: build.tabs(['doc'], { id: 'g' }) });
    await until(() => !!view);
    const no = view?.onClose(async () => false);
    view?.onClose(() => true);
    const r = a.dock.dispatch(cmd.panel.close({ instance: 'doc' }));
    expect(r.status).toBe('pending');
    if (r.status === 'pending') expect((await r.result).status).toBe('rejected');
    no?.();
    expect(a.dock.dispatch(cmd.panel.close({ instance: 'doc' })).status).toBe('applied');
  });

  it('paints icons once, gives copies, and waits for them', async () => {
    let drawn = 0;
    const icon = (): Element => {
      drawn++;
      const s = document.createElement('i');
      s.className = 'star';
      return s;
    };
    const a = adapted({ panels: { plain: (p) => p.setIcon('star') }, icons: { star: icon }, dockIcons: { close: icon } }, [{ id: 'plain', name: 'Plain', document: true, single: true }]);
    await until(() => !!document.querySelector('.tsl-icon .star'));
    expect(drawn).toBe(1);
    expect(a.node.querySelectorAll('.star').length).toBeGreaterThan(1);
  });

  it('language and texts change while mounted, by what they say', async () => {
    const texts = (loading: string): Options['messages'] => ({ failure: {}, ...(loading ? {} : {}) });
    const a = adapted({ panels: { plain: () => {} }, lang: 'en', messages: texts('a') });
    await frames();
    const before = mounted(a.dock);
    let set = 0;
    const real = before?.setMessages;
    if (before) before.setMessages = (m) => (set++, real?.(m));
    a.set({ panels: { plain: () => {} }, lang: 'en', messages: texts('b') });
    expect(set).toBe(0);
    a.set({ panels: { plain: () => {} }, lang: 'es' });
    await frames();
    expect(q('.tsl-header').closest('[lang]')?.getAttribute('lang') ?? q('.tsl-header [lang]').lang).toBe('es');
  });

  it('unmounted before painting or after, nothing is left', async () => {
    const list = createItemList<string>();
    const ac = new AbortController();
    const dock = createDock({ types: [{ id: 'plain', name: 'Plain' }], layouts: [{ id: 'one', main: build.tabs(['plain']) }] });
    const ctx = { host: document.createElement('div'), instance: 'plain', state: undefined, signal: ac.signal, dock } as unknown as PanelContext;
    void createFor('c', list.paint)(ctx);
    expect(list.get()).toHaveLength(1);
    ac.abort();
    expect(list.get()).toHaveLength(0);
  });

  it('selections keep their identity, and hear the status too', async () => {
    const { dock } = setup();
    const select = createSelection<string[]>();
    const first = select(dock, (_s, d) => d.visiblePanels());
    expect(select(dock, (_s, d) => d.visiblePanels())).toBe(first);
    const slow = createDock({ types: TYPES, layouts: [{ id: 'one', main: build.tabs(['explorer']) }], storage: { load: async () => null, save: async () => {}, backup: async () => {} } });
    const seen: string[] = [];
    watchDock(slow, () => seen.push(slow.status));
    await slow.ready;
    expect(seen.at(-1)).toBe('ready');
    expect([shallowEqual([1], [1]), shallowEqual([{}], [{}]), sameContent([{ a: [1] }], [{ a: [1] }]), sameContent({ a: 1 }, { b: 1 })]).toEqual([true, false, true, false]);
    const loop: { self?: unknown } = {};
    loop.self = loop;
    expect(plain(loop).self).not.toBe(loop);
  });
});

void events;
