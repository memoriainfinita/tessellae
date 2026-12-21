// SPDX-License-Identifier: GPL-3.0-or-later
import { battery, control, type App, type AppProps } from '@tessellae/conformance';
import { build, createDock } from '@tessellae/core';
import { render, type JSX } from '@solidjs/web';
import { createContext, createSignal, createStore, flush, lazy, Show, useContext, type Accessor, type Component } from 'solid-js';
import { expect, it } from 'vitest';
import { LayoutButton, panel, TessellaeDock, useDockEvent, useDockState, usePanel } from '../src/index.ts';

const Ctx = createContext<Accessor<string>>(() => '');

const Main: Component = () => {
  const p = usePanel<{ n: number }>();
  const [local, setLocal] = createSignal(0);
  const seen = useDockState(p.dock, (_s, d) => d.visiblePanels());
  const ctx = useContext(Ctx);
  // A store, as an app would hold it: what is saved is a plain copy.
  const [held, setHeld] = createStore({ n: 0 });
  const addOne = (): void => {
    const n = (p.state()?.n ?? 0) + 1;
    setHeld((h) => void (h.n = n));
    flush();
    p.setState(held);
  };
  p.setIcon('star');
  return (
    <div>
      <span data-test="ctx">{ctx()}</span>
      <span data-test="count">{p.state()?.n ?? 0}</span>
      <button data-test="add" onClick={addOne}>Add</button>
      <span data-test="local">{local()}</span>
      <button data-test="bump" onClick={() => setLocal((x) => x + 1)}>Bump</button>
      <input data-test="field" aria-label="Field" />
      <span data-test="visible">{p.visible() ? 'yes' : 'no'}</span>
      <span data-test="seen">{seen().join(' ')}</span>
      <button data-test="rename" onClick={() => p.setTitle('Renamed')}>Rename</button>
      <button data-test="mark" onClick={() => p.setDecorations({ modified: true })}>Mark</button>
    </div>
  );
};

const Doc: Component = () => {
  usePanel().onClose(() => control.mayClose);
  return <p data-test="doc">A document</p>;
};

const Fails: Component = () => {
  const [broken, setBroken] = createSignal(false);
  if (control.failMade) throw new Error('made badly');
  const fine = (): string => {
    if (broken()) throw new Error('broke later');
    return 'Fine';
  };
  return (
    <div>
      <p data-test="fine">{fine()}</p>
      <button data-test="break" onClick={() => setBroken(true)}>Break</button>
    </div>
  );
};

const Plug: Component = () => {
  const p = usePanel<{ n: number }>();
  return (
    <div>
      <span data-test="plugged">{p.state()?.n ?? 0}</span>
      <button data-test="plug-add" onClick={() => p.setState({ n: (p.state()?.n ?? 0) + 1 })}>Add</button>
    </div>
  );
};

const Star: Component = () => (
  <svg class="star" viewBox="0 0 8 8" width="8" height="8">
    <circle cx="4" cy="4" r="3" />
  </svg>
);

/** New components each time, as a map written inside a component. */
const panels = (): Record<string, Component> => ({
  main: () => <Main />,
  other: () => <p>Other</p>,
  doc: () => <Doc />,
  fails: () => <Fails />,
  lazy: lazy(async () => {
    await control.gate;
    return { default: () => <p data-test="late">Late</p> };
  }),
});

const Header: Component<{ readonly group: string }> = (props) => {
  const ctx = useContext(Ctx);
  return <button data-test="header" onClick={() => control.pressed++}>{`${props.group} ${ctx()}`}</button>;
};
const Nothing: Component = () => {
  const ctx = useContext(Ctx);
  return <p data-test="nothing">{ctx()}</p>;
};
const boom = (): never => {
  throw new Error('slot');
};

function Root(props: { readonly at: Accessor<AppProps> }): JSX.Element {
  const outside = useDockState(() => props.at().dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(() => props.at().dock, 'announce', () => control.heard.push('announce'));
  const map = (): Record<string, Component> => (props.at().rev >= 0 ? panels() : {});
  const slots = { fine: { headerActions: (g: string) => <Header group={g} />, empty: () => <Nothing /> }, fail: { headerActions: boom, empty: boom }, none: {} };
  return (
    <Ctx value={() => props.at().ctx}>
      <header>
        <LayoutButton dock={props.at().dock} />
        <span data-test="outside">{outside()}</span>
      </header>
      <Show when={props.at().show}>
        <TessellaeDock
          dock={props.at().dock}
          class={props.at().className}
          panels={map()}
          icons={{ star: Star }}
          lang={props.at().lang}
          messages={props.at().messages}
          onError={props.at().onError}
          onMount={props.at().onMount}
          loading={<p data-test="loading">Loading</p>}
          {...slots[props.at().slots]}
        />
      </Show>
    </Ctx>
  );
}

battery({
  name: 'Solid 2',
  lazy: true,
  plug: panel(Plug),
  mount(node, first): App {
    const [at, setAt] = createSignal(first);
    const dispose = render(() => <Root at={at} />, node);
    return {
      set(next) {
        setAt((p) => ({ ...p, ...next }));
        flush();
      },
      unmount: dispose,
    };
  },
});

it('the events of a panel are heard once in the page, and also once its host has left it', async () => {
  const Count: Component = () => {
    const p = usePanel<number>();
    return <button onClick={() => p.setState((p.state() ?? 0) + 1)}>Add</button>;
  };
  const dock = createDock({ types: [{ id: 'count', name: 'Count', single: true }], layouts: [{ id: 'one', widths: ['compact', 'medium', 'expanded'], main: build.tabs(['count']) }] });
  const node = document.createElement('div');
  const frame = document.createElement('iframe');
  document.body.append(node, frame);
  const dispose = render(() => <TessellaeDock dock={dock} panels={{ count: Count }} style={{ width: '600px', height: '300px' }} />, node);
  await expect.poll(() => !!node.querySelector('[data-tsl="panel"] button')).toBe(true);
  const button = node.querySelector('[data-tsl="panel"] button') as HTMLElement;
  // Painted in a host that already hung from the app, where `Portal` does not listen.
  await new Promise((r) => setTimeout(r, 50));
  button.click();
  expect(dock.state.doc.instances.count?.state).toBe(1);
  flush();
  frame.contentDocument?.body.append(button.parentElement as HTMLElement);
  button.click();
  expect(dock.state.doc.instances.count?.state).toBe(2);
  dispose();
  node.remove();
  frame.remove();
});

it('a dock kept in a store is the dock itself, not a proxy', () => {
  const dock = createDock({ types: [{ id: 'a', name: 'A', single: true }], layouts: [{ id: 'one', main: build.tabs(['a']) }] });
  const plain = { n: 1 };
  const [held] = createStore({ dock, plain });
  expect(held.plain === plain).toBe(false);
  expect(held.dock === dock).toBe(true);
});

it('usePanel outside a panel says so', () => {
  expect(() => render(() => { usePanel(); return null; }, document.createElement('div'))).toThrow('usePanel() works only inside a panel');
});
