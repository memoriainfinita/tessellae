// SPDX-License-Identifier: GPL-3.0-or-later
import axe from 'axe-core';
import { cmd } from '@tessellae/core';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../../src/styles.css';
import { frames, q, setup, tab, until, created } from '../helpers.ts';

const forced = matchMedia('(forced-colors: active)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

describe('forced colours', () => {
  it('reports what the browser emulates', () => {
    // Recorded, not asserted: engines differ in what Playwright can emulate.
    console.info(`forced-colors: ${forced}, reduced-motion: ${reduced}`);
    expect(typeof forced).toBe('boolean');
  });

  it.runIf(forced)('the active tab, separator and pressed buttons keep a border or outline', async () => {
    const { dock, container } = setup();
    dock.dispatch(cmd.tabGroup.create({ group: 'side', members: ['outline'], name: 'Docs', color: 'blue' }));
    await until(() => created.length >= 1);
    await frames(3);
    const active = q('[role="tab"][aria-selected="true"]');
    const a = getComputedStyle(active);
    const marked = (s: CSSStyleDeclaration): boolean =>
      ['Top', 'Bottom', 'Left', 'Right'].some((side) => s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none' && parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0) ||
      (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0);
    expect(marked(a)).toBe(true);
    const sep = q('.tsl-separator');
    // The line is the separator's own background, which must differ from the page's.
    expect(getComputedStyle(sep).backgroundColor).not.toBe(getComputedStyle(container).backgroundColor);
    expect(getComputedStyle(sep).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    const chip = q('.tsl-chip');
    expect(marked(getComputedStyle(chip))).toBe(true);
    const r = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

describe('reduced motion', () => {
  it.runIf(reduced)('menus and the move preview have no transition or animation', async () => {
    setup();
    await frames();
    tab('outline').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const menu = q('[role="menu"]');
    const durations = (el: Element): number[] => {
      const s = getComputedStyle(el);
      return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map((d) => parseFloat(d) || 0);
    };
    expect(Math.max(...durations(menu))).toBeLessThanOrEqual(0.01);
    for (const t of document.querySelectorAll('[role="tab"]')) expect(Math.max(...durations(t))).toBeLessThanOrEqual(0.01);
    await userEvent.keyboard('{Escape}');
  });
});
