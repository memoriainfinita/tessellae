// SPDX-License-Identifier: GPL-3.0-or-later
import { battery, control, type App, type AppProps } from '@tessellae/conformance';
import { build, createDock, type Dock } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { createApp, defineAsyncComponent, defineComponent, h, inject, KeepAlive, nextTick, provide, reactive, ref, shallowReactive, toRef, version, type Component, type Ref, type VNode } from 'vue';
import { LayoutButton, panel, TessellaeDock, useDockEvent, useDockState, usePanel } from '../src/index.ts';

const t = (name: string, text: unknown = '', tag = 'span'): VNode => h(tag, { 'data-test': name }, String(text));
const button = (name: string, onClick: () => void): VNode => h('button', { 'data-test': name, onClick }, name);
const useCtx = (): Ref<string> => inject('ctx', ref(''));

const Main = defineComponent(() => {
  const p = usePanel<{ n: number }>();
  const local = ref(0);
  const ctx = useCtx();
  const seen = useDockState(p.dock, (_s, d) => d.visiblePanels());
  p.setIcon('star');
  // Reactive state, as an app would hold it: what is saved is a plain copy.
  return () =>
    h('div', [
      t('ctx', ctx.value),
      t('count', p.state.value?.n ?? 0),
      button('add', () => p.setState(reactive({ n: (p.state.value?.n ?? 0) + 1 }))),
      t('local', local.value),
      button('bump', () => local.value++),
      h('input', { 'data-test': 'field', 'aria-label': 'Field' }),
      t('visible', p.visible.value ? 'yes' : 'no'),
      t('seen', seen.value.join(' ')),
      button('rename', () => p.setTitle('Renamed')),
      button('mark', () => p.setDecorations({ modified: true })),
    ]);
});

const Doc = defineComponent(() => {
  usePanel().onClose(() => control.mayClose);
  return () => t('doc', 'A document', 'p');
});

const Fails = defineComponent(() => {
  const broken = ref(false);
  if (control.failMade) throw new Error('made badly');
  return () => {
    if (broken.value) throw new Error('broke later');
    return h('div', [t('fine', 'Fine', 'p'), button('break', () => (broken.value = true))]);
  };
});

const Plug = defineComponent(() => {
  const p = usePanel<{ n: number }>();
  return () => h('div', [t('plugged', p.state.value?.n ?? 0), button('plug-add', () => p.setState({ n: (p.state.value?.n ?? 0) + 1 }))]);
});

const Star = (): VNode => h('svg', { class: 'star', viewBox: '0 0 8 8', width: 8, height: 8 });

/** New components each time, as a map written inside a render. */
const panels = (): Record<string, Component> => ({
  main: defineComponent(() => () => h(Main)),
  other: defineComponent(() => () => h('p', 'Other')),
  doc: defineComponent(() => () => h(Doc)),
  fails: defineComponent(() => () => h(Fails)),
  lazy: defineAsyncComponent({
    loader: async () => {
      await control.gate;
      return defineComponent(() => () => t('late', 'Late', 'p'));
    },
    loadingComponent: defineComponent(() => () => t('loading', 'Loading', 'p')),
    delay: 0,
  }),
});

const boom = (): never => {
  throw new Error('slot');
};

const Root = (props: AppProps): Component =>
  defineComponent(() => {
    const ctx = toRef(props, 'ctx');
    provide('ctx', ctx);
    const outside = useDockState(
      () => props.dock,
      (_s, d) => d.visiblePanels().length,
    );
    useDockEvent(
      () => props.dock,
      'announce',
      () => control.heard.push('announce'),
    );
    return () => [
      h('header', [h(LayoutButton, { dock: props.dock }), t('outside', outside.value)]),
      props.show
        ? h(
            TessellaeDock,
            {
              dock: props.dock,
              class: props.className,
              panels: props.rev >= 0 ? panels() : {},
              icons: { star: Star },
              lang: props.lang,
              messages: props.messages,
              onError: props.onError,
              onMount: props.onMount,
            },
            props.slots === 'fine'
              ? {
                  'header-actions': ({ group }: { group: string }) => h('button', { 'data-test': 'header', onClick: () => control.pressed++ },`${group} ${ctx.value}`),
                  empty: () => t('nothing', ctx.value, 'p'),
                }
              : props.slots === 'fail'
                ? { 'header-actions': boom, empty: boom }
                : {},
          )
        : null,
    ];
  });

battery({
  name: 'Vue',
  lazy: true,
  plug: panel(Plug),
  mount(node, first): App {
    const props = shallowReactive({ ...first });
    const app = createApp(Root(props));
    app.mount(node);
    return { set: (next) => void Object.assign(props, next), unmount: () => app.unmount() };
  },
});

describe('Vue only', () => {
  const one = (): Dock => createDock({ types: [{ id: 'a', name: 'A', single: true }], layouts: [{ id: 'one', main: build.tabs(['a']) }] });

  it('runs with the version it says', () => {
    const lowest = (import.meta as { env?: { LOWEST?: unknown } }).env?.LOWEST;
    expect(version.startsWith(lowest ? '3.4.' : '3.5.')).toBe(true);
  });

  it('usePanel outside a panel says so', () => {
    const app = createApp(defineComponent(() => () => null as never));
    expect(() => app.runWithContext(() => usePanel())).toThrow('usePanel() works only inside a panel');
  });

  it('a dock in a ref is not wrapped, and `<KeepAlive>` unmounts and mounts it', async () => {
    const node = document.createElement('div');
    document.body.append(node);
    const dock = ref(one());
    const shown = ref(true);
    const A = defineComponent(() => {
      const p = usePanel<number>();
      return () => h('button', { class: 'a', onClick: () => p.setState((p.state.value ?? 0) + 1) }, `n ${p.state.value ?? 0}`);
    });
    const Page = defineComponent(() => () => h(TessellaeDock, { dock: dock.value as Dock, panels: { a: A }, style: 'width: 600px; height: 300px' }));
    const app = createApp(defineComponent(() => () => [h(LayoutButton, { dock: dock.value as Dock }), h(KeepAlive, null, [shown.value ? h(Page) : null])]));
    app.mount(node);
    const a = (): HTMLElement | null => node.querySelector('.a');
    await expect.poll(() => a()?.textContent).toBe('n 0');
    expect(node.querySelector('[data-tsl="layout-button"]')).not.toBeNull();
    a()?.click();
    await expect.poll(() => a()?.textContent).toBe('n 1');
    shown.value = false;
    await nextTick();
    await expect.poll(() => node.querySelector('[data-tsl]')).toBeNull();
    shown.value = true;
    await expect.poll(() => a()?.textContent).toBe('n 1');
    app.unmount();
  });
});
