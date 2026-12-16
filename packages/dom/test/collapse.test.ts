// SPDX-License-Identifier: GPL-3.0-or-later
// A part collapsed in a split: hidden notice, its strip, F6, focus and `snap` (`docs/diseno-presentaciones.md`, 9).
import { activeLayout, build, cmd, type FactoryLayout, type SplitNode } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DomPanelType } from '../src/index.ts';
import { events, frames, q, setup, tab, TYPES, until } from './helpers.ts';

const strips = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-tsl="strip"]')];
const rootSplit = (dock: ReturnType<typeof setup>['dock']): SplitNode =>
  Object.values(activeLayout(dock.state).nodes).find((n): n is SplitNode => n.kind === 'split' && n.axis === 'inline') as SplitNode;

describe('collapsed in a split', () => {
  it('its panel hears it is hidden, does not print, and is shown again when activated', async () => {
    const { dock, container } = setup();
    await until(() => !!container.querySelector('[data-test="explorer-button"]') && !!container.querySelector('[data-test="terminal-button"]'));
    events.length = 0;
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    await until(() => strips().length === 1);
    expect(events).toEqual(['explorer:hidden']);
    window.dispatchEvent(new Event('beforeprint'));
    expect([...container.querySelectorAll<HTMLElement>('[data-tsl-print]')].map((p) => p.querySelector('[data-test]')?.getAttribute('data-test'))).toEqual(['terminal-button']);
    window.dispatchEvent(new Event('afterprint'));
    dock.dispatch(cmd.panel.activate({ instance: 'explorer' }));
    await until(() => strips().length === 0);
    await until(() => events.includes('explorer:shown'));
  });

  it('its strip is an F6 stop, in its place in the order', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    await until(() => strips().length === 1);
    tab('terminal').focus();
    await userEvent.keyboard('{F6}');
    expect(document.activeElement).toBe(strips()[0]);
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    expect(document.activeElement).toBe(tab('terminal'));
  });

  it('focus inside goes to the strip', async () => {
    const { dock } = setup();
    await frames();
    tab('explorer').focus();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    await until(() => strips().length === 1);
    expect(document.activeElement).toBe(strips()[0]);
  });

  it('the strip writes each name apart, with its language', async () => {
    const { dock } = setup();
    await frames();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    await until(() => strips().length === 1);
    const names = [...(strips()[0] as HTMLElement).querySelectorAll<HTMLElement>('.tsl-strip-name > span')];
    expect(names.map((n) => [n.textContent, n.dir, n.lang])).toEqual([
      ['Explorer', 'auto', 'en'],
      ['Outline', 'auto', 'en'],
    ]);
    expect(strips()[0]?.textContent).toBe('Explorer, Outline');
  });
});

describe('snap', () => {
  const types: DomPanelType[] = TYPES.map((t) => (t.id === 'explorer' ? { ...t, size: { min: 100, snap: true } } : t));
  const layout: FactoryLayout = { id: 'snap', main: build.split('inline', [1, build.tabs(['explorer'], { id: 'side' })], [3, build.tabs(['terminal'], { id: 'rest' })]) };

  it('dragging past half the minimum collapses; back over it in the same drag opens, one history step', async () => {
    const { dock } = setup({ types, layouts: [layout] });
    await frames();
    const sep = q('[data-tsl="separator"]');
    const r = sep.getBoundingClientRect();
    const left = q('[data-tsl="dock"], .tsl-dock').getBoundingClientRect().left;
    const y = r.top + 100;
    const ev = (type: string, x: number): PointerEvent =>
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y });
    const before = rootSplit(dock).sizes[0];
    sep.dispatchEvent(ev('pointerdown', r.left));
    const seen: number[] = [];
    for (const x of [90, 60, 40, 30, 45, 60, 180]) {
      sep.dispatchEvent(ev('pointermove', left + x));
      await frames(2);
      seen.push(Math.round(rootSplit(dock).sizes[0] ?? -1));
    }
    sep.dispatchEvent(ev('pointerup', left + 180));
    expect(seen).toEqual([100, 100, 0, 0, 0, 100, 180]);
    dock.dispatch(cmd.history.undo());
    expect(rootSplit(dock).sizes[0]).toBe(before);
  });
});
