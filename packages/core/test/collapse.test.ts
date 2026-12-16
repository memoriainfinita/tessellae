// SPDX-License-Identifier: GPL-3.0-or-later
// Views collapsed in a split (`diseno-presentaciones.md`, 9, «Fallos encontrados al escribirlo»).
import { describe, expect, it } from 'vitest';
import { activeLayout, build, cmd, createDock, type PanelType, type SplitNode } from '../src/index.ts';
import { makeDock, seqIds } from './helpers.ts';

const SPACE = { inline: 1200, block: 800 };

function rootSplit(dock: ReturnType<typeof makeDock>): SplitNode {
  return Object.values(activeLayout(dock.state).nodes).find((n): n is SplitNode => n.kind === 'split' && n.axis === 'inline') as SplitNode;
}

function sized() {
  const dock = makeDock();
  dock.setViewport({ width: SPACE.inline, height: SPACE.block });
  return dock;
}

describe('collapsed in a split', () => {
  it('its panels are not visible and F6 skips the group', () => {
    const dock = sized();
    expect(dock.visiblePanels()).toContain('explorer');
    expect(dock.readingOrder().map((o) => o.group)).toEqual(['side', 'docs', 'bottom']);
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    expect(dock.visiblePanels()).toEqual(['terminal']);
    expect(dock.readingOrder().map((o) => o.group)).toEqual(['docs', 'bottom']);
    expect(dock.neighbor('docs', 'inline', 'start')).toBeNull();
  });

  it('everything under a collapsed split is folded', () => {
    const dock = sized();
    const inner = rootSplit(dock).children[1] as string;
    dock.dispatch(cmd.size.collapse({ node: inner }));
    expect(dock.visiblePanels()).toEqual(['explorer']);
    expect(dock.readingOrder().map((o) => o.group)).toEqual(['side']);
  });

  it('activating or showing one of its panels expands it', () => {
    const dock = sized();
    const before = rootSplit(dock).sizes[0];
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.dispatch(cmd.panel.activate({ instance: 'outline' }));
    expect(rootSplit(dock).sizes[0]).toBe(before);
    expect(rootSplit(dock).saved).toBeUndefined();
    expect(dock.visiblePanels()).toContain('outline');
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.dispatch(cmd.panel.show({ instance: 'outline' }));
    expect(dock.visiblePanels()).toContain('outline');
  });

  it('a panel opened into a collapsed group expands it', () => {
    const dock = sized();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd1', at: { kind: 'group', group: 'side' } }));
    expect(dock.visiblePanels()).toContain('d1');
  });

  it('stays collapsed when the space changes or a sibling is resized', () => {
    const dock = sized();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.setViewport({ width: 1000, height: 800 });
    const s = rootSplit(dock);
    expect(dock.sizes('r:main', { inline: 1000, block: 800 }).get(s.id)).toEqual([0, 1000]);
    expect(dock.sizes('r:main', { inline: 1500, block: 800 }).get(s.id)).toEqual([0, 1500]);
    dock.dispatch(cmd.size.shrink({ node: s.children[1] as string, by: 200 }));
    expect(rootSplit(dock).sizes[0]).toBe(0);
  });

  it('collapsed before the first measure, it stays collapsed', () => {
    const dock = makeDock();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.setViewport({ width: 1200, height: 800 });
    expect(rootSplit(dock).sizes).toEqual([0, 1200]);
  });

  it('growing it expands it and forgets the collapse', () => {
    const dock = sized();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.dispatch(cmd.size.grow({ node: 'side', by: 24 }));
    const s = rootSplit(dock);
    expect(s.sizes[0]).toBe(100);
    expect(s.saved).toBeUndefined();
    expect(dock.dispatch(cmd.size.collapse({ node: 'side' })).status).toBe('applied');
  });
});

describe('snap: collapse on reaching the minimum', () => {
  const TYPES: PanelType[] = [
    { id: 'a', name: 'A', single: true, size: { min: 100, snap: true } },
    { id: 'b', name: 'B', single: true },
    { id: 'c', name: 'C', single: true, size: { min: 100, snap: true, collapse: false } },
  ];
  const make = () => {
    const dock = createDock({
      types: TYPES,
      layouts: [{ id: 'l', main: build.split('inline', [1, build.tabs(['a'], { id: 'ga' })], [1, build.tabs(['b'], { id: 'gb' })], [1, build.tabs(['c'], { id: 'gc' })]) }],
      ids: seqIds(),
    });
    dock.setViewport({ width: 900, height: 600 });
    return dock;
  };

  it('keeps the minimum until half of it, then collapses and remembers the size', () => {
    const dock = make();
    dock.dispatch(cmd.size.shrink({ node: 'ga', by: 240 }));
    expect(rootSplit(dock).sizes[0]).toBe(100);
    dock.dispatch(cmd.size.shrink({ node: 'ga', by: 49 }));
    expect(rootSplit(dock).sizes[0]).toBe(100);
    dock.dispatch(cmd.size.shrink({ node: 'ga', by: 50 }));
    expect(rootSplit(dock).sizes[0]).toBe(0);
    expect(rootSplit(dock).saved?.[0]).toBe(100);
    dock.dispatch(cmd.size.expand({ node: 'ga' }));
    expect(rootSplit(dock).sizes[0]).toBe(100);
  });

  it('never collapses a type that does not collapse, nor one without snap', () => {
    const dock = make();
    dock.dispatch(cmd.size.shrink({ node: 'gc', by: 300 }));
    expect(rootSplit(dock).sizes[2]).toBe(100);
    dock.dispatch(cmd.size.shrink({ node: 'gb', by: 300 }));
    expect(rootSplit(dock).saved).toBeUndefined();
  });
});
