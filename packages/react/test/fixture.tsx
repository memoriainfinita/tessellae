// SPDX-License-Identifier: GPL-3.0-or-later
import { control, type App, type AppProps, type Fixture } from '@tessellae/conformance';
import { createContext, lazy, StrictMode, useContext, useState, type ComponentType, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { LayoutButton, panel, TessellaeDock, useDockEvent, useDockState, usePanel } from '../src/index.ts';

const Ctx = createContext('');

function Main(): ReactNode {
  const p = usePanel<{ n: number }>();
  const [local, setLocal] = useState(0);
  const [first] = useState(() => p);
  const seen = useDockState(p.dock, (_s, d) => d.visiblePanels());
  useState(() => queueMicrotask(() => first.setIcon('star')));
  const n = p.state?.n ?? 0;
  return (
    <div>
      <span data-test="ctx">{useContext(Ctx)}</span>
      <span data-test="count">{n}</span>
      <button data-test="add" onClick={() => p.setState({ n: n + 1 })}>Add</button>
      <span data-test="local">{local}</span>
      <button data-test="bump" onClick={() => setLocal((x) => x + 1)}>Bump</button>
      <input data-test="field" aria-label="Field" />
      <span data-test="visible">{p.visible ? 'yes' : 'no'}</span>
      <span data-test="seen">{seen.join(' ')}</span>
      <button data-test="rename" onClick={() => p.setTitle('Renamed')}>Rename</button>
      <button data-test="mark" onClick={() => p.setDecorations({ modified: true })}>Mark</button>
    </div>
  );
}

function Doc(): ReactNode {
  usePanel({ onClose: () => control.mayClose });
  return <p data-test="doc">A document</p>;
}

function Fails(): ReactNode {
  const [broken, setBroken] = useState(false);
  if (control.failMade) throw new Error('made badly');
  if (broken) throw new Error('broke later');
  return (
    <div>
      <p data-test="fine">Fine</p>
      <button data-test="break" onClick={() => setBroken(true)}>Break</button>
    </div>
  );
}

function Plug(): ReactNode {
  const p = usePanel<{ n: number }>();
  const n = p.state?.n ?? 0;
  return (
    <div>
      <span data-test="plugged">{n}</span>
      <button data-test="plug-add" onClick={() => p.setState({ n: n + 1 })}>Add</button>
    </div>
  );
}

const Star = (): ReactNode => (
  <svg className="star" viewBox="0 0 8 8" width="8" height="8">
    <circle cx="4" cy="4" r="3" />
  </svg>
);

/** New components each time, as a map written inside a render. */
const panels = (): Record<string, ComponentType> => ({
  main: () => <Main />,
  other: () => <p>Other</p>,
  doc: () => <Doc />,
  fails: () => <Fails />,
  lazy: lazy(async () => {
    await control.gate;
    return { default: () => <p data-test="late">Late</p> };
  }),
});

function Header({ group }: { readonly group: string }): ReactNode {
  return <button data-test="header" onClick={() => control.pressed++}>{`${group} ${useContext(Ctx)}`}</button>;
}
function Nothing(): ReactNode {
  return <p data-test="nothing">{useContext(Ctx)}</p>;
}
const boom = (): never => {
  throw new Error('slot');
};

function Root(props: AppProps): ReactNode {
  const { dock, show, ctx, className, slots, lang, messages, onError, onMount } = props;
  const outside = useDockState(dock, (_s, d) => d.visiblePanels().length);
  useDockEvent(dock, 'announce', () => control.heard.push('announce'));
  return (
    <Ctx.Provider value={ctx}>
      <header>
        <LayoutButton dock={dock} />
        <span data-test="outside">{outside}</span>
      </header>
      {show && (
        <TessellaeDock
          dock={dock}
          className={className}
          panels={panels()}
          icons={{ star: Star }}
          lang={lang}
          messages={messages}
          onError={onError}
          onMount={onMount}
          loading={<p data-test="loading">Loading</p>}
          {...(slots === 'fine' ? { headerActions: (g: string) => <Header group={g} />, empty: () => <Nothing /> } : slots === 'fail' ? { headerActions: boom, empty: boom } : {})}
        />
      )}
    </Ctx.Provider>
  );
}

export const fixture = (strict: boolean): Fixture => ({
  name: strict ? 'React, StrictMode' : 'React',
  lazy: true,
  plug: panel(Plug),
  mount(node, first): App {
    const root = createRoot(node);
    let props = first;
    const render = (): void => flushSync(() => root.render(strict ? <StrictMode><Root {...props} /></StrictMode> : <Root {...props} />));
    render();
    return {
      set(next) {
        props = { ...props, ...next };
        render();
      },
      unmount: () => root.unmount(),
    };
  },
});
