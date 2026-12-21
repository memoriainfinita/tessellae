// SPDX-License-Identifier: GPL-3.0-or-later
import { battery } from '@tessellae/conformance';
import { build, createDock } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { createRoot } from 'react-dom/client';
import { TessellaeDock, usePanel } from '../src/index.ts';
import { fixture } from './fixture.tsx';

battery(fixture(false));
battery(fixture(true));

describe('React only', () => {
  it('runs with the version it says', () => {
    const lowest = (import.meta as { env?: { LOWEST?: unknown } }).env?.LOWEST;
    expect([React.version, ReactDOM.version].map((v) => v.split('.')[0])).toEqual(lowest ? ['18', '18'] : ['19', '19']);
  });

  it('usePanel outside a panel says so', async () => {
    const errors: string[] = [];
    class Catch extends React.Component<{ readonly children: React.ReactNode }> {
      override state = { off: false };
      static getDerivedStateFromError(e: Error): { off: boolean } {
        errors.push(e.message);
        return { off: true };
      }
      override render(): React.ReactNode {
        return this.state.off ? null : this.props.children;
      }
    }
    const Out = (): React.ReactNode => {
      usePanel();
      return null;
    };
    const root = createRoot(document.createElement('div'));
    root.render(<Catch><Out /></Catch>);
    await expect.poll(() => errors[0]).toContain('usePanel() works only inside a panel');
    root.unmount();
  });

  it('StrictMode: mounts, leaves and comes back without errors', async () => {
    const node = document.createElement('div');
    document.body.append(node);
    const errors: unknown[] = [];
    const dock = createDock({ types: [{ id: 'a', name: 'A', single: true }, { id: 'b', name: 'B', single: true }], layouts: [{ id: 'one', main: build.split('inline', [1, build.tabs(['a'])], [1, build.tabs(['b'])]) }] });
    let mounts = 0;
    const root = createRoot(node);
    root.render(
      <React.StrictMode>
        <TessellaeDock dock={dock} panels={{ a: () => <p>Panel A</p> }} onError={(e) => errors.push(e)} onMount={() => mounts++} style={{ width: 600, height: 300 }} />
      </React.StrictMode>,
    );
    await expect.poll(() => mounts).toBe(2);
    await expect.poll(() => node.textContent).toContain('Panel A');
    // The map lacks this one: its failure panel says which.
    await expect.poll(() => node.querySelector('[data-tsl="failure"]')?.textContent).toContain('“b”');
    expect(errors.every((e) => String(e).includes('"b"'))).toBe(true);
    root.unmount();
  });

  const { Activity } = React as { Activity?: React.ComponentType<{ mode: 'visible' | 'hidden'; children: React.ReactNode }> };
  it.runIf(Activity)('<Activity>: hidden it unmounts, and comes back with its saved state', async () => {
    const A = Activity as NonNullable<typeof Activity>;
    const node = document.createElement('div');
    document.body.append(node);
    const dock = createDock({ types: [{ id: 'a', name: 'A', single: true }], layouts: [{ id: 'one', main: build.tabs(['a']) }] });
    const P = (): React.ReactNode => {
      const p = usePanel<number>();
      return <button onClick={() => p.setState((p.state ?? 0) + 1)}>{`n ${p.state ?? 0}`}</button>;
    };
    const root = createRoot(node);
    const render = (mode: 'visible' | 'hidden'): void => root.render(<A mode={mode}><TessellaeDock dock={dock} panels={{ a: P }} style={{ width: 600, height: 300 }} /></A>);
    const button = (): HTMLButtonElement | undefined => [...node.querySelectorAll('button')].find((b) => b.textContent?.startsWith('n '));
    render('visible');
    await expect.poll(() => button()?.textContent).toBe('n 0');
    button()?.click();
    await expect.poll(() => button()?.textContent).toBe('n 1');
    render('hidden');
    await expect.poll(() => node.querySelector('[data-tsl="dock"]')).toBeNull();
    render('visible');
    await expect.poll(() => button()?.textContent).toBe('n 1');
    root.unmount();
  });
});
