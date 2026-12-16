// SPDX-License-Identifier: GPL-3.0-or-later
// Mosaic, «grid» in the interface (`diseno-presentaciones.md`, 9).
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  checkDocument,
  cmd,
  columnCount,
  createDock,
  groupOf,
  tilesOf,
  type BuildNode,
  type Dock,
  type DockOptions,
  type FactoryLayout,
  type MosaicNode,
  type MosaicOptions,
  type PanelType,
} from '../src/index.ts';
import { seqIds } from './helpers.ts';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const type = (id: string, more: Partial<PanelType> = {}): PanelType => ({ id, name: id.toUpperCase(), single: true, ...more });

function dockOf(main: BuildNode, options: { types?: PanelType[]; layout?: Partial<FactoryLayout>; dock?: Partial<DockOptions> } = {}): Dock {
  const extra = options.types ?? [];
  const types = [...LETTERS.filter((l) => !extra.some((t) => t.id === l)).map((l) => type(l)), { id: 'doc', name: 'Doc', document: true }, ...extra];
  return createDock({ types, layouts: [{ id: 'm', main, ...options.layout }], widths: [{ id: 'all' }], ids: seqIds(), ...options.dock });
}

/** A mosaic of `n` groups of one panel each, with ids g-a, g-b… */
const tiles = (n: number): BuildNode[] => LETTERS.slice(0, n).map((l) => build.tabs([l], { id: `g-${l}` }));
const grid = (n: number, options: MosaicOptions = {}): BuildNode => build.mosaic(options, ...tiles(n));

const ID = 'm:main';
const node = (d: Dock, id = ID): MosaicNode => activeLayout(d.state).nodes[id] as MosaicNode;
const places = (d: Dock, id = ID): string => d.mosaic(id)?.tiles.map((t) => `${t.group}@${t.row},${t.col}${t.cols > 1 ? `+${t.cols}` : ''}`).join(' ') ?? '';
const px = (d: Dock, axis: 'inline' | 'block', id = ID): number[] => d.mosaic(id)?.[axis].sizes.map((x) => Math.round(x)) ?? [];
const ok = (d: Dock, c: Parameters<Dock['dispatch']>[0]): void => {
  expect(d.dispatch(c)).toMatchObject({ status: 'applied' });
  expect(checkDocument(d.state.doc)).toEqual([]);
};
const sized = (d: Dock, width = 1200, height = 900): Dock => (d.setViewport({ width, height }), d);

describe('columns', () => {
  const none = (n: number) => Array.from({ length: n }, () => ({ inline: 0, block: 0 }));
  const count = (n: number, inline: number, block: number, o: Pick<MosaicNode, 'columns' | 'minColumn'> = { columns: 'auto' }, least = none(n)): number => columnCount(o, least, { inline, block });

  it('are the ones with cells closest to 4:3, the larger count on a tie', () => {
    expect(count(6, 1200, 600)).toBe(3);
    expect(count(6, 600, 1200)).toBe(2);
    expect(count(4, 1200, 900)).toBe(2);
    expect(count(2, 1200, 400)).toBe(2);
    expect(count(1, 1200, 400)).toBe(1);
  });

  it('are never one less than the groups with four or more, and each reaches the least width', () => {
    expect(count(4, 1200, 500)).not.toBe(3);
    expect(count(5, 1200, 420)).not.toBe(4);
    expect(count(6, 470, 200)).toBe(1);
    expect(count(6, 480, 200)).toBe(2);
    expect(count(6, 480, 200, { columns: 'auto', minColumn: 160 })).toBe(3);
  });

  it('prefer a count that also fits down', () => {
    const least = Array.from({ length: 4 }, () => ({ inline: 100, block: 250 }));
    // Two columns are closer to 4:3, but two rows of 250 do not fit in 400.
    expect(count(4, 1000, 400)).toBe(2);
    expect(count(4, 1000, 400, { columns: 'auto' }, least)).toBe(4);
    // None fits down: the one that scrolls least.
    expect(count(4, 500, 400, { columns: 'auto' }, least)).toBe(2);
  });

  it('fixed, as many as fit: half the least width, and the types', () => {
    expect(count(6, 800, 600, { columns: 4 })).toBe(4);
    expect(count(6, 400, 600, { columns: 4 })).toBe(3);
    expect(count(2, 1200, 600, { columns: 4 })).toBe(2);
    expect(count(4, 800, 600, { columns: 4 }, Array.from({ length: 4 }, () => ({ inline: 300, block: 0 })))).toBe(2);
  });

  it('without a space, the square root of the groups, up', () => {
    const d = dockOf(grid(5));
    expect(d.mosaic(ID)?.inline.sizes).toHaveLength(3);
  });

  it('follow the width without touching the node or the order', () => {
    const d = sized(dockOf(grid(6, { columns: 3 })));
    expect(places(d)).toBe('g-a@0,0 g-b@0,1 g-c@0,2 g-d@1,0 g-e@1,1 g-f@1,2');
    const before = node(d);
    d.setViewport({ width: 300, height: 900 });
    expect(places(d)).toBe('g-a@0,0 g-b@0,1 g-c@1,0 g-d@1,1 g-e@2,0 g-f@2,1');
    expect(node(d)).toBe(before);
  });
});

describe('last row', () => {
  it('stretches its last group', () => {
    expect(tilesOf(['a', 'b', 'c', 'd', 'e'], 3).at(-1)).toEqual({ group: 'e', col: 1, row: 1, cols: 2 });
  });

  it('a wide group asks its columns together for its least size, and the last one gives what is missing', () => {
    const types = [type('e', { size: { min: 750 } })];
    const d = sized(dockOf(grid(5, { columns: 3, cols: [2, 1, 1] }), { types }));
    expect(px(d, 'inline')).toEqual([450, 300, 450]);
    // Enough between them: none is limited.
    expect(px(sized(dockOf(grid(5, { columns: 3, cols: [1, 3, 1] }), { types })), 'inline')).toEqual([240, 720, 240]);
  });
});

describe('hidden groups', () => {
  it('take no place, and come back to theirs', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    ok(d, cmd.panel.hide({ instance: 'b' }));
    expect(places(d)).toBe('g-a@0,0 g-c@0,1 g-d@1,0+2');
    ok(d, cmd.panel.show({ instance: 'b' }));
    expect(places(d)).toBe('g-a@0,0 g-b@0,1 g-c@1,0 g-d@1,1');
  });
});

describe('sizes', () => {
  it('the column before grows at the cost of the next ones; weights, not px', () => {
    const d = sized(dockOf(grid(6, { columns: 3 })));
    ok(d, cmd.size.grow({ node: 'g-a', by: 100 }));
    expect(px(d, 'inline')).toEqual([500, 300, 400]);
    expect(px(d, 'block')).toEqual([450, 450]);
    ok(d, cmd.size.shrink({ node: 'g-d', by: 50, axis: 'block' }));
    expect(px(d, 'block')).toEqual([500, 400]);
    d.setViewport({ width: 2400, height: 900 });
    expect(px(d, 'inline')).toEqual([1000, 600, 800]);
  });

  it('keeps the weights not in use for when they come back', () => {
    const d = sized(dockOf(grid(6, { columns: 3, cols: [1, 1, 2] })));
    d.setViewport({ width: 300, height: 900 });
    expect(px(d, 'inline')).toEqual([150, 150]);
    ok(d, cmd.size.grow({ node: 'g-a', by: 75 }));
    expect(node(d).cols).toEqual([1.5, 0.5, 2]);
    d.setViewport({ width: 1200, height: 900 });
    expect(px(d, 'inline')).toEqual([450, 150, 600]);
  });

  it('scrolls when the rows do not fit, and then there is nothing to share', () => {
    const tall = LETTERS.slice(0, 4).map((l) => type(l, { size: { min: 400 } }));
    const d = sized(dockOf(grid(4, { columns: 2 }), { types: tall }), 1200, 600);
    expect(px(d, 'block')).toEqual([400, 400]);
    expect(d.dispatch(cmd.size.grow({ node: 'g-a', by: 50, axis: 'block' }))).toMatchObject({ status: 'rejected', reason: 'no-change' });
  });

  it('not measured, px commands are refused and proportions are not', () => {
    const d = dockOf(grid(4, { columns: 2 }));
    expect(d.dispatch(cmd.size.grow({ node: 'g-a', by: 50 }))).toMatchObject({ status: 'rejected', reason: 'invalid' });
    ok(d, cmd.size.set({ split: ID, axis: 'inline', sizes: [1, 3] }));
    expect(px(sized(d), 'inline')).toEqual([300, 900]);
    expect(d.dispatch(cmd.size.set({ split: ID, sizes: [1, 3] }))).toMatchObject({ status: 'rejected', reason: 'invalid' });
  });

  it('default size and equal sizes, by axis or both', () => {
    const d = sized(dockOf(grid(4, { columns: 2, cols: [1, 3], rows: [1, 2] }), { types: [type('a', { size: { default: 500 } })] }));
    ok(d, cmd.size.reset({ node: 'g-c' }));
    expect(px(d, 'inline')).toEqual([500, 700]);
    ok(d, cmd.size.equalize({ split: ID, axis: 'block' }));
    expect(px(d, 'block')).toEqual([450, 450]);
    expect(px(d, 'inline')).toEqual([500, 700]);
    ok(d, cmd.size.equalize({ split: ID }));
    expect(px(d, 'inline')).toEqual([600, 600]);
    expect(d.dispatch(cmd.size.equalize({ split: ID }))).toMatchObject({ status: 'rejected', reason: 'no-change' });
  });

  it('inside a split, a group sizes its column and the mosaic itself the split', () => {
    const d = sized(dockOf(build.split('inline', [1, build.tabs(['e'], { id: 'side' })], [2, grid(4, { columns: 2 })])));
    const m = 'm:main.1';
    expect(d.state.view.spaces[m]).toEqual({ inline: 800, block: 900 });
    ok(d, cmd.size.grow({ node: 'g-a', by: 100 }));
    expect(px(d, 'inline', m)).toEqual([500, 300]);
    ok(d, cmd.size.shrink({ node: m, by: 200 }));
    expect(d.state.view.spaces[m]?.inline).toBe(600);
  });
});

describe('collapsed columns and rows', () => {
  it('share their space by weight, and open as they were', () => {
    const d = sized(dockOf(grid(6, { columns: 3, cols: [1, 1, 2] })));
    ok(d, cmd.size.collapse({ node: 'g-a' }));
    expect(px(d, 'inline')).toEqual([0, 400, 800]);
    expect(d.visiblePanels()).toEqual(['b', 'c', 'e', 'f']);
    expect(d.readingOrder().map((o) => o.group)).toEqual(['g-b', 'g-c', 'g-e', 'g-f']);
    expect(d.foldedAt('g-d')).toBe('g-d');
    ok(d, cmd.size.expand({ node: 'g-d' }));
    expect(px(d, 'inline')).toEqual([300, 300, 600]);
  });

  it('not the last one open, nor with a type that never collapses', () => {
    const d = sized(dockOf(grid(4, { columns: 2 }), { types: [type('d', { size: { collapse: false } })] }));
    expect(d.dispatch(cmd.size.collapse({ node: 'g-b' }))).toMatchObject({ status: 'rejected', detail: 'does not collapse' });
    ok(d, cmd.size.collapse({ node: 'g-a' }));
    expect(d.dispatch(cmd.size.collapse({ node: 'g-b' }))).toMatchObject({ status: 'rejected', detail: 'the last one open' });
  });

  it('hold for the columns they were made with', () => {
    const d = sized(dockOf(grid(6, { columns: 3 })));
    ok(d, cmd.size.collapse({ node: 'g-c' }));
    d.setViewport({ width: 300, height: 900 });
    expect(d.mosaic(ID)?.inline.folded).toEqual([]);
    d.setViewport({ width: 1200, height: 900 });
    expect(d.mosaic(ID)?.inline.folded).toEqual([2]);
  });

  it('open with any change of groups', () => {
    for (const c of [cmd.panel.hide({ instance: 'f' }), cmd.mosaic.swap({ group: 'g-b', axis: 'inline', side: 'start' }), cmd.window.float({ what: { group: 'g-f' } })]) {
      const d = sized(dockOf(grid(6, { columns: 3 })));
      ok(d, cmd.size.collapse({ node: 'g-a', axis: 'block' }));
      expect(node(d).folded?.rows).toEqual([0]);
      ok(d, c);
      expect(node(d).folded).toBeUndefined();
    }
  });

  it('open when one of their panels is activated', () => {
    const d = sized(dockOf(grid(6, { columns: 3 })));
    ok(d, cmd.size.collapse({ node: 'g-a' }));
    ok(d, cmd.size.collapse({ node: 'g-a', axis: 'block' }));
    expect(d.visiblePanels()).toEqual(['e', 'f']);
    ok(d, cmd.panel.activate({ instance: 'd' }));
    expect(d.visiblePanels()).toEqual(['d', 'e', 'f']);
    ok(d, cmd.panel.activate({ instance: 'b' }));
    expect(d.visiblePanels()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('a wide group stays until every column it takes is collapsed', () => {
    const d = sized(dockOf(grid(5, { columns: 3 })));
    ok(d, cmd.size.collapse({ node: 'g-b' }));
    expect(d.visiblePanels()).toEqual(['a', 'c', 'd', 'e']);
    ok(d, cmd.size.collapse({ node: 'g-c' }));
    expect(d.visiblePanels()).toEqual(['a', 'd']);
    ok(d, cmd.panel.activate({ instance: 'e' }));
    expect(d.mosaic(ID)?.inline.folded).toEqual([2]);
  });

  it('growing opens one; a type with `snap` collapses at half the least size', () => {
    const d = sized(dockOf(grid(4, { columns: 2 }), { types: [type('a', { size: { min: 200, snap: true } })] }));
    ok(d, cmd.size.shrink({ node: 'g-a', by: 450 }));
    expect(px(d, 'inline')).toEqual([200, 1000]);
    ok(d, cmd.size.shrink({ node: 'g-a', by: 100 }));
    expect(d.mosaic(ID)?.inline.folded).toEqual([0]);
    ok(d, cmd.size.grow({ node: 'g-a', by: 10 }));
    expect(px(d, 'inline')).toEqual([200, 1000]);
  });
});

describe('neighbours', () => {
  it('go by cells; a wide one counts in every column it takes', () => {
    const d = sized(dockOf(grid(5, { columns: 3 })));
    expect(d.neighbor('g-a', 'inline', 'end')).toBe('g-b');
    expect(d.neighbor('g-a', 'inline', 'start')).toBeNull();
    expect(d.neighbor('g-c', 'block', 'end')).toBe('g-e');
    expect(d.neighbor('g-e', 'block', 'start')).toBe('g-b');
    expect(d.neighbor('g-e', 'inline', 'start')).toBe('g-d');
  });

  it('come in by the side they come from, and skip what is collapsed', () => {
    const d = sized(dockOf(build.split('inline', [1, grid(4, { columns: 2 })], [1, build.tabs(['e'], { id: 'side' })])));
    expect(d.neighbor('side', 'inline', 'start')).toBe('g-b');
    ok(d, cmd.size.collapse({ node: 'g-b' }));
    expect(d.neighbor('side', 'inline', 'start')).toBe('g-a');
    expect(d.neighbor('g-a', 'inline', 'end')).toBe('side');
  });
});

describe('targets', () => {
  it('one per result that looks different', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    ok(d, cmd.panel.hide({ instance: 'c' }));
    const own = d.targets({ group: 'g-b' }).filter((t) => t.kind === 'tile');
    // Before a, or at the end; before d leaves it where it is.
    expect(own).toEqual([{ kind: 'tile', mosaic: ID, index: 0 }, { kind: 'tile', mosaic: ID }]);
  });

  it('moving a group inserts it, and a panel alone in its group moves the group', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    const r = d.dispatch(cmd.panel.move({ instance: 'd', to: { kind: 'tile', mosaic: ID, index: 0 } }));
    expect(r).toMatchObject({ status: 'applied', announce: { key: 'panel.move', params: { instance: 'd', row: 1, column: 1 } } });
    expect(node(d).children).toEqual(['g-d', 'g-a', 'g-b', 'g-c']);
  });

  it('beside a group in it there is no split, beside the mosaic there is', () => {
    const d = sized(dockOf(grid(2)));
    expect(d.checkTarget({ group: 'g-a' }, { kind: 'beside', node: 'g-b', axis: 'block', side: 'end' })).toBe(false);
    ok(d, cmd.group.move({ group: 'g-a', to: { kind: 'beside', node: ID, axis: 'inline', side: 'start' } }));
    expect(activeLayout(d.state).nodes[node(d).parent]).toMatchObject({ kind: 'split', children: ['g-a', ID] });
    // With one group left it is still a mosaic, and beside it there is nothing.
    expect(d.checkTarget({ group: 'g-b' }, { kind: 'beside', node: ID, axis: 'inline', side: 'end' })).toBe(false);
  });

  it('a type that does not want to move keeps its place, also in a swap', () => {
    const d = sized(dockOf(grid(4, { columns: 2 }), { types: [type('b', { canMove: ({ target }) => target.kind !== 'tile' })] }));
    expect(d.dispatch(cmd.mosaic.swap({ group: 'g-a', axis: 'inline', side: 'end' }))).toMatchObject({ status: 'rejected', reason: 'not-allowed' });
    expect(d.checkTarget({ instance: 'b' }, { kind: 'tile', mosaic: ID, index: 0 })).toBe(false);
  });
});

describe('new panels', () => {
  it('take a place at the end when the active group is in a mosaic', () => {
    const d = sized(dockOf(grid(3)));
    ok(d, cmd.focus.group({ group: 'g-a' }));
    ok(d, cmd.panel.open({ panelType: 'd' }));
    expect(node(d).children).toHaveLength(4);
    expect(groupOf(activeLayout(d.state), 'd')?.parent).toBe(ID);
  });

  it('locked, they join the active group; in an empty mosaic they take the first place', () => {
    const d = sized(dockOf(grid(2)));
    ok(d, cmd.focus.group({ group: 'g-b' }));
    ok(d, cmd.layout.lock({ locked: true }));
    ok(d, cmd.panel.open({ panelType: 'c' }));
    expect(groupOf(activeLayout(d.state), 'c')?.id).toBe('g-b');
    const empty = sized(dockOf(build.mosaic({})));
    ok(empty, cmd.layout.lock({ locked: true }));
    ok(empty, cmd.panel.open({ panelType: 'c' }));
    expect(node(empty).children).toHaveLength(1);
  });

  it('in the fixed presentation they never make a place, unless the mosaic is empty', () => {
    const d = sized(dockOf(grid(2), { layout: { presentation: 'fixed' } }));
    ok(d, cmd.focus.group({ group: 'g-a' }));
    ok(d, cmd.panel.open({ panelType: 'c' }));
    expect(groupOf(activeLayout(d.state), 'c')?.id).toBe('g-a');
    for (const c of [cmd.mosaic.columns({ mosaic: ID, columns: 1 }), cmd.mosaic.swap({ group: 'g-a', axis: 'inline', side: 'end' }), cmd.mosaic.split({ mosaic: ID })]) {
      expect(d.dispatch(c)).toMatchObject({ status: 'rejected', reason: 'presentation' });
    }
    ok(d, cmd.size.grow({ node: 'g-a', by: 20 }));
    const empty = sized(dockOf(build.mosaic({}), { layout: { presentation: 'fixed' } }));
    ok(empty, cmd.panel.open({ panelType: 'c' }));
    expect(node(empty).children).toHaveLength(1);
  });

  it('share a new row as their type asks', () => {
    const open = (insert: PanelType['insert']): number[] => {
      const d = sized(dockOf(grid(4, { columns: 2, rows: [1, 3] }), { types: [type('e', insert ? { insert } : {})] }));
      ok(d, cmd.focus.group({ group: 'g-a' }));
      ok(d, cmd.panel.open({ panelType: 'e' }));
      return node(d).rows.length ? [...node(d).rows] : [];
    };
    expect(open('take')).toEqual([0.5, 3, 0.5]);
    expect(open('auto')).toEqual([1, 1.5, 1.5]);
    expect(open('distribute')).toEqual([2, 2, 2]);
    // Its own weight, the mean, which is not written down.
    expect(open(undefined)).toEqual([1, 3]);
  });
});

describe('commands', () => {
  it('columns say how many are seen', () => {
    const d = sized(dockOf(grid(6)), 400, 900);
    expect(d.dispatch(cmd.mosaic.columns({ mosaic: ID, columns: 4 }))).toMatchObject({ status: 'applied', announce: { params: { value: 4, count: 3 } } });
    expect(d.dispatch(cmd.mosaic.columns({ mosaic: ID, columns: 4 }))).toMatchObject({ reason: 'no-change' });
    expect(d.dispatch(cmd.mosaic.columns({ mosaic: ID, columns: 0 }))).toMatchObject({ reason: 'invalid' });
  });

  it('swap changes two places and no other', () => {
    const d = sized(dockOf(grid(5, { columns: 3 })));
    ok(d, cmd.mosaic.swap({ group: 'g-e', axis: 'block', side: 'start' }));
    expect(node(d).children).toEqual(['g-a', 'g-e', 'g-c', 'g-d', 'g-b']);
    expect(d.dispatch(cmd.mosaic.swap({ group: 'g-a', axis: 'inline', side: 'start' }))).toMatchObject({ reason: 'no-change' });
    ok(d, cmd.history.undo());
    expect(node(d).children).toEqual(['g-a', 'g-b', 'g-c', 'g-d', 'g-e']);
  });

  it('a split becomes a mosaic and back, with the same groups', () => {
    const [a, b, c, e] = tiles(4) as [BuildNode, BuildNode, BuildNode, BuildNode];
    const d = sized(dockOf(build.split('inline', [1, a], [2, build.split('block', [1, b], [1, c], [1, e])])));
    ok(d, cmd.size.collapse({ node: 'g-a' }));
    ok(d, cmd.mosaic.arrange({ node: 's:main' }));
    const m = Object.values(activeLayout(d.state).nodes).find((n) => n.kind === 'mosaic') as MosaicNode;
    expect(m.children).toEqual(['g-a', 'g-b', 'g-c', 'g-d']);
    expect(d.visiblePanels()).toEqual(['a', 'b', 'c', 'd']);
    expect(Object.values(activeLayout(d.state).nodes).some((n) => n.kind === 'split')).toBe(false);
    ok(d, cmd.size.grow({ node: 'g-a', by: 200 }));
    ok(d, cmd.mosaic.split({ mosaic: m.id }));
    const root = activeLayout(d.state).nodes['r:main'];
    const top = activeLayout(d.state).nodes[root && 'children' in root ? (root.children[0] as string) : ''];
    expect(top).toMatchObject({ kind: 'split', axis: 'block', sizes: [450, 450] });
    const first = activeLayout(d.state).nodes[top && 'children' in top ? (top.children[0] as string) : ''];
    expect(first).toMatchObject({ kind: 'split', axis: 'inline', children: ['g-a', 'g-b'], sizes: [expect.closeTo(800), expect.closeTo(400)] });
  });

  it('`arrangeable` says where it can be asked, whatever is locked', () => {
    const [a, b] = tiles(2) as [BuildNode, BuildNode];
    const d = sized(dockOf(build.split('inline', [1, a], [1, b])));
    expect([d.arrangeable('s:main'), d.arrangeable('g-a'), d.arrangeable('nothing')]).toEqual([true, true, false]);
    ok(d, cmd.layout.lock({ locked: true }));
    expect(d.arrangeable('s:main')).toBe(true);
    const m = sized(dockOf(build.mosaic({}, ...tiles(2))));
    expect(m.arrangeable(node(m).id)).toBe(false);
    expect(m.arrangeable('g-a')).toBe(false);
  });

  it('one group alone makes a mosaic too, and stays one', () => {
    const d = sized(dockOf(build.tabs(['a'], { id: 'g-a' })));
    ok(d, cmd.mosaic.arrange({ node: 'g-a' }));
    ok(d, cmd.focus.group({ group: 'g-a' }));
    ok(d, cmd.panel.open({ panelType: 'b' }));
    expect(Object.values(activeLayout(d.state).nodes).find((n) => n.kind === 'mosaic')).toMatchObject({ children: ['g-a', expect.any(String)] });
  });
});

describe('cleanup, history, saving', () => {
  it('empty, it stays at the top of the main root and goes anywhere else', () => {
    const d = sized(dockOf(grid(1)));
    ok(d, cmd.window.float({ what: { group: 'g-a' } }));
    expect(node(d).children).toEqual([]);
    const s = sized(dockOf(build.split('inline', [1, build.tabs(['b'], { id: 'side' })], [1, grid(1)])));
    ok(s, cmd.window.float({ what: { group: 'g-a' } }));
    expect(node(s, 'm:main.1')).toBeUndefined();
  });

  it('«Dock» goes back to the place, or beside who was next to it when the mosaic is gone', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    ok(d, cmd.window.float({ what: { group: 'g-b' } }));
    const root = (): string => activeLayout(d.state).roots.find((r) => r !== 'r:main') as string;
    ok(d, cmd.window.dock({ root: root() }));
    expect(node(d).children).toEqual(['g-a', 'g-b', 'g-c', 'g-d']);
    ok(d, cmd.window.float({ what: { group: 'g-b' } }));
    ok(d, cmd.mosaic.split({ mosaic: ID }));
    ok(d, cmd.window.dock({ root: root() }));
    const p = activeLayout(d.state).nodes[activeLayout(d.state).nodes['g-b']?.parent ?? ''];
    expect(p && 'children' in p && p.children.indexOf('g-c') - p.children.indexOf('g-b')).toBe(1);
  });

  it('a window that came from beside a group goes back beside it in the mosaic', () => {
    const [a, b, c] = tiles(3) as [BuildNode, BuildNode, BuildNode];
    const d = sized(dockOf(build.split('inline', [1, a], [1, b], [1, c])));
    ok(d, cmd.window.float({ what: { group: 'g-b' } }));
    ok(d, cmd.mosaic.arrange({ node: 's:main' }));
    ok(d, cmd.window.dock({ root: activeLayout(d.state).roots.find((r) => r !== 'r:main') as string }));
    expect(Object.values(activeLayout(d.state).nodes).find((n) => n.kind === 'mosaic')).toMatchObject({ children: ['g-a', 'g-b', 'g-c'] });
  });

  it('undo and redo give back sizes and what was collapsed', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    ok(d, cmd.size.grow({ node: 'g-a', by: 100 }));
    ok(d, cmd.size.collapse({ node: 'g-b' }));
    ok(d, cmd.history.undo());
    expect(px(d, 'inline')).toEqual([700, 500]);
    ok(d, cmd.history.undo());
    expect(px(d, 'inline')).toEqual([600, 600]);
    ok(d, cmd.history.redo());
    ok(d, cmd.history.redo());
    expect(px(d, 'inline')).toEqual([1200, 0]);
  });

  it('what does not fit in a saved mosaic is corrected, not refused', () => {
    const d = sized(dockOf(grid(4, { columns: 2 })));
    const doc = JSON.parse(JSON.stringify(d.exportDocument()));
    Object.assign(doc.layouts.m.nodes[ID], { columns: 2.5, minColumn: -1, cols: [1, -3, null], rows: 'x', folded: { columns: 2, children: ['g-a'], groups: ['g-a'], cols: [7], rows: [] } });
    ok(d, cmd.layout.import({ document: doc }));
    expect(node(d)).toEqual({ kind: 'mosaic', id: ID, parent: 'r:main', children: ['g-a', 'g-b', 'g-c', 'g-d'], columns: 'auto', cols: [1, 1, 1], rows: [] });
  });

  it('a panel restored after its group is gone takes a new place', () => {
    const d = sized(dockOf(build.mosaic({}, build.tabs(['a'], { id: 'g-a' }), build.tabs(['doc'], { id: 'g-doc' }))));
    const saved = d.exportPanels(['doc']);
    ok(d, cmd.panel.close({ instance: 'doc' }));
    d.restorePanels(saved);
    expect(node(d).children).toHaveLength(2);
    expect(groupOf(activeLayout(d.state), 'doc')?.parent).toBe(ID);
  });

  it('the mobile view takes its panels in order', () => {
    const d = dockOf(grid(3), { dock: { widths: [{ id: 'small', max: 599, mobile: true }, { id: 'all' }] } });
    d.setViewport({ width: 400, height: 700 });
    expect(d.state.view.layout).toBe('tsl:mobile');
    const g = Object.values(activeLayout(d.state).nodes).find((n) => n.kind === 'tabs');
    expect(g && 'children' in g && g.children).toEqual(['p:a', 'p:b', 'p:c']);
  });
});
