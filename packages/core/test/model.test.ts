// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { build, buildLayout, checkLayout, cleanup, freePresentation, type Env, type Layout } from '../src/index.ts';
import { LIBRARY_PREFS } from '../src/prefs.ts';
import { DESKTOP, seqIds, TYPES } from './helpers.ts';

const env: Env = {
  types: new Map(TYPES.map((t) => [t.id, t])),
  presentations: new Map([[freePresentation.id, freePresentation]]),
  factories: new Map([[DESKTOP.id, DESKTOP]]),
  prefDefaults: LIBRARY_PREFS,
  widths: [{ id: 'expanded' }],
  ids: seqIds(),
};

describe('factory layouts', () => {
  it('builds a valid table with deterministic ids and proportions', () => {
    const a = buildLayout(DESKTOP);
    const b = buildLayout(DESKTOP);
    expect(a).toEqual(b);
    expect(checkLayout(a.layout)).toEqual([]);
    expect(a.instances).toEqual({ explorer: 'explorer', outline: 'outline', terminal: 'terminal' });
    const split = a.layout.nodes['s:main'];
    expect(split?.kind === 'split' && split.basis).toBe(null);
    expect(split?.kind === 'split' && split.sizes).toEqual([1, 3]);
    expect(a.layout.active).toEqual({ side: 'explorer', bottom: 'terminal' });
  });

  it('refuses an instance placed twice', () => {
    expect(() => buildLayout({ id: 'x', main: build.split('inline', [1, build.tabs(['a'])], [1, build.tabs(['a'])]) })).toThrow();
  });
});

describe('cleanup', () => {
  it('collapses a split left with one child and drops empty groups, keeping the documents zone', () => {
    const { layout } = buildLayout(DESKTOP);
    const nodes = { ...layout.nodes };
    // Empty the bottom group by hand.
    nodes['bottom'] = { ...(nodes['bottom'] as Extract<Layout['nodes'][string], { kind: 'tabs' }>), children: [] };
    delete nodes['p:terminal'];
    const out = cleanup({ ...layout, nodes, active: { side: 'explorer' } }, env);
    expect(checkLayout(out)).toEqual([]);
    expect(out.nodes['bottom']).toBeUndefined();
    expect(out.nodes['s:main.1']).toBeUndefined();
    expect(out.nodes['docs']?.parent).toBe('s:main');
  });

  it('puts pinned tabs first', () => {
    const { layout } = buildLayout({ id: 'p', main: build.tabs(['a', 'b', { id: 'c', pinned: true }], { id: 'g' }) });
    const out = cleanup(layout, env);
    const g = out.nodes['g'];
    expect(g?.kind === 'tabs' && g.children).toEqual(['p:c', 'p:a', 'p:b']);
  });
});
