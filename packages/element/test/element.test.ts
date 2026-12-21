// SPDX-License-Identifier: GPL-3.0-or-later
import { battery, control, type App, type AppProps } from '@tessellae/conformance';
import { build, createDock, type Dock } from '@tessellae/core';
import type { DomPanelType, MountOptions } from '@tessellae/dom';
import { createFor, onDockEvent, placeLayoutButton, watchDock, type PanelView } from '@tessellae/dom/adapter';
import { beforeAll, describe, expect, it } from 'vitest';
import { defineDockElement, type TessellaeDockElement } from '../src/index.ts';

const add = <K extends keyof HTMLElementTagNameMap>(to: Element, tag: K, name: string, text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.dataset.test = name;
  el.textContent = text;
  to.append(el);
  return el;
};

type Component = (p: PanelView<{ n: number }>, host: HTMLElement) => void;

const PANELS: Record<string, Component> = {
  main(p, host) {
    add(host, 'span', 'ctx');
    const count = add(host, 'span', 'count');
    add(host, 'button', 'add', 'Add').onclick = () => p.setState({ n: (p.snapshot().state?.n ?? 0) + 1 });
    const local = add(host, 'span', 'local', '0');
    add(host, 'button', 'bump', 'Bump').onclick = () => (local.textContent = String(Number(local.textContent) + 1));
    add(host, 'input', 'field').setAttribute('aria-label', 'Field');
    const visible = add(host, 'span', 'visible');
    const seen = add(host, 'span', 'seen');
    add(host, 'button', 'rename', 'Rename').onclick = () => p.setTitle('Renamed');
    add(host, 'button', 'mark', 'Mark').onclick = () => p.setDecorations({ modified: true });
    const paint = (): void => {
      count.textContent = String(p.snapshot().state?.n ?? 0);
      visible.textContent = p.snapshot().visible ? 'yes' : 'no';
      seen.textContent = p.dock.visiblePanels().join(' ');
    };
    p.subscribe(paint);
    p.signal.addEventListener('abort', watchDock(p.dock, paint));
    paint();
    p.setIcon('star');
  },
  other: (_p, host) => void add(host, 'p', 'other', 'Other'),
  doc(p, host) {
    add(host, 'p', 'doc', 'A document');
    p.onClose(() => control.mayClose);
  },
  fails(p, host) {
    if (control.failMade) throw new Error('made badly');
    add(host, 'p', 'fine', 'Fine');
    add(host, 'button', 'break', 'Break').onclick = () => p.fail(new Error('broke later'));
  },
  plug(p, host) {
    const n = add(host, 'span', 'plugged', String(p.snapshot().state?.n ?? 0));
    p.subscribe(() => (n.textContent = String(p.snapshot().state?.n ?? 0)));
    add(host, 'button', 'plug-add', 'Add').onclick = () => p.setState({ n: (p.snapshot().state?.n ?? 0) + 1 });
  },
};

/** What an app without a framework may do with the shared part of the adapters. */
const create = (type: string): NonNullable<DomPanelType['create']> =>
  createFor(type, (item) => {
    if (item.kind === 'panel') PANELS[item.component]?.(item.panel as PanelView<{ n: number }>, item.host);
    item.done();
    return () => item.host.replaceChildren();
  });

const star = (): Element => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'star');
  return s;
};

beforeAll(() => defineDockElement());

battery({
  name: 'Custom element',
  noContext: true,
  plug: create('plug'),
  mount(node, first): App {
    const header = document.createElement('header');
    const slot = document.createElement('span');
    const outside = add(header, 'span', 'outside');
    header.prepend(slot);
    const el = document.createElement('tessellae-dock');
    node.append(header);
    let props: AppProps = first;
    let off: (() => void)[] = [];
    const boom = (): never => {
      throw new Error('slot');
    };
    const options = (): MountOptions => ({
      content: (type) => (Object.hasOwn(PANELS, type.id) ? create(type.id) : null),
      icons: { star },
      onError: props.onError,
      ...(props.lang ? { lang: props.lang } : {}),
      ...(props.messages ? { messages: props.messages } : {}),
      ...(props.slots === 'fine'
        ? { headerActions: (g: string, s: HTMLElement) => void (add(s, 'button', 'header', g).onclick = () => control.pressed++), empty: (_g: string, s: HTMLElement) => void add(s, 'p', 'nothing') }
        : props.slots === 'fail'
          ? { headerActions: boom, empty: boom }
          : {}),
    });
    el.addEventListener('tessellae-mount', (e) => props.onMount(e.detail));
    const listen = (dock: Dock): void => {
      off.forEach((f) => f());
      const paint = (): void => void (outside.textContent = String(dock.visiblePanels().length));
      paint();
      off = [watchDock(dock, paint), onDockEvent(dock, 'announce', () => control.heard.push('announce')), placeLayoutButton(dock, slot)];
    };
    const paint = (before: AppProps | null): void => {
      if (before?.className !== props.className) el.className = props.className;
      el.options = options();
      el.dock = props.dock;
      if (before?.dock !== props.dock) listen(props.dock);
      if (props.show !== el.isConnected) {
        if (props.show) node.append(el);
        else el.remove();
      }
    };
    paint(null);
    return {
      set(next) {
        const before = props;
        props = { ...props, ...next };
        paint(before);
      },
      unmount() {
        off.forEach((f) => f());
        node.replaceChildren();
      },
    };
  },
});

describe('Custom element only', () => {
  const types: DomPanelType[] = [{ id: 'help', name: 'Help', single: true }, { id: 'more', name: 'More', single: true }];
  const layouts = [{ id: 'one', main: build.split('inline', [1, build.tabs(['help'])], [1, build.tabs(['more'])]) }];
  const page = (html: string): HTMLElement => {
    const t = document.createElement('template');
    t.innerHTML = html;
    const box = document.createElement('div');
    box.append(document.importNode(t.content, true));
    document.body.append(box);
    return box;
  };
  const HTML = `<tessellae-dock style="width: 600px; height: 300px">
    <template data-panel="help"><p class="help">Help text</p><input class="in" aria-label="In"></template>
  </tessellae-dock>`;
  const dockIn = (box: ParentNode, tag = 'tessellae-dock'): TessellaeDockElement => box.querySelector(tag) as TessellaeDockElement;
  const settled = (el: Element): Promise<unknown> => expect.poll(() => el.querySelector('.help')?.textContent).toBe('Help text');

  it('panels written in the page; one added later arrives by itself; unmounting keeps the templates', async () => {
    const el = dockIn(page(HTML));
    expect(el.mounted).toBeNull();
    el.options = { onError: () => {} };
    el.dock = createDock({ types, layouts });
    await settled(el);
    await expect.poll(() => el.querySelector('[data-tsl="failure"]')?.textContent).toContain('“more”');
    const t = document.createElement('template');
    t.dataset.panel = 'more';
    const later = document.createElement('p');
    later.textContent = 'Came later';
    t.content.append(later);
    el.append(t);
    await expect.poll(() => el.textContent).toContain('Came later');
    el.dock = null;
    expect(el.mounted).toBeNull();
    expect([...el.children].map((c) => c.localName)).toEqual(['template', 'template']);
  });

  it('`dock` and `options` may come before the element is defined', async () => {
    const box = page(HTML.replaceAll('tessellae-dock', 'late-dock'));
    const el = dockIn(box, 'late-dock');
    let heard = 0;
    box.addEventListener('tessellae-mount', () => heard++);
    el.options = { lang: 'fr', onError: () => {} };
    el.dock = createDock({ types, layouts });
    expect(Object.hasOwn(el, 'dock')).toBe(true);
    defineDockElement('late-dock');
    defineDockElement('late-dock');
    await settled(el);
    expect(Object.hasOwn(el, 'dock')).toBe(false);
    expect([heard, !!el.mounted, !!el.querySelector('[lang="fr"]')]).toEqual([1, true, true]);
  });

  it('follows its `lang`, unless the options bring one', async () => {
    const el = dockIn(page(HTML));
    el.lang = 'es';
    el.options = { onError: () => {} };
    el.dock = createDock({ types, layouts });
    const has = (l: string): boolean => !!el.querySelector(`.tsl-header [lang="${l}"]`);
    await expect.poll(() => has('es')).toBe(true);
    el.lang = 'it';
    await expect.poll(() => has('it') && !has('es')).toBe(true);
    el.options = { lang: 'en', onError: () => {} };
    await expect.poll(() => has('en')).toBe(true);
    el.lang = 'de';
    await new Promise((r) => setTimeout(r, 50));
    expect(has('de')).toBe(false);
  });

  it('moved, it keeps its panels: with `moveBefore`, and with `append`', async () => {
    const el = dockIn(page(HTML));
    el.options = { onError: () => {} };
    el.dock = createDock({ types, layouts });
    await settled(el);
    const m = el.mounted;
    const field = el.querySelector('.in') as HTMLInputElement;
    field.value = 'kept';
    const a = document.createElement('section');
    document.body.append(a);
    a.append(el);
    await new Promise((r) => setTimeout(r, 30));
    expect([el.mounted === m, el.querySelector('.in') === field, field.value]).toEqual([true, true, 'kept']);
    const move = (a as Element & { moveBefore?: (n: Node, b: Node | null) => void }).moveBefore;
    if (move) {
      const b = document.createElement('section');
      document.body.append(b);
      field.focus();
      move.call(b, el, null);
      await new Promise((r) => setTimeout(r, 30));
      expect([el.mounted === m, el.querySelector('.in') === field, document.activeElement === field]).toEqual([true, true, true]);
    }
    el.remove();
    await expect.poll(() => el.mounted).toBeNull();
    document.body.append(el);
    await settled(el);
    expect(el.mounted).not.toBe(m);
  });
});
