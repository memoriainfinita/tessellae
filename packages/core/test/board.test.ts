// SPDX-License-Identifier: GPL-3.0-or-later
// Board (`diseno-presentaciones.md`, 8).
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  buildLayout,
  checkDocument,
  checkLayout,
  cmd,
  createDock,
  fitCells,
  pairCells,
  type Cell,
  type DispatchResult,
  type FactoryLayout,
  type GridNode,
  type Id,
  type Layout,
  type PanelType,
  type RootNode,
  type TabsNode,
} from '../src/index.ts';
import { seqIds } from './helpers.ts';

function applied(r: DispatchResult): void {
  expect(r.status, r.status === 'rejected' ? `${r.reason} ${r.detail ?? ''}` : '').toBe('applied');
}

const TYPES: PanelType[] = [
  { id: 'transport', name: 'Transport', single: true },
  { id: 'meters', name: 'Meters', single: true, board: { cols: 3, rows: 1, minCols: 2, maxCols: 6, maxRows: 3 } },
  { id: 'scope', name: 'Scope', single: true },
  { id: 'notes', name: 'Notes', single: true },
  { id: 'mixer', name: 'Mixer', single: true, board: { cols: 8, rows: 3 } },
  { id: 'editor', name: 'Editor', document: true },
];

const BOARD: FactoryLayout = {
  id: 'board',
  presentation: 'board',
  main: build.board(
    { columns: 12 },
    [{ col: 0, row: 0, cols: 4, rows: 1 }, 'transport'],
    [{ col: 4, row: 0, cols: 4, rows: 1 }, 'meters'],
    [{ col: 8, row: 0, cols: 4, rows: 2 }, 'scope'],
    [{ col: 8, row: 2, cols: 4, rows: 2 }, 'notes'],
  ),
};

function boardDock(layout: FactoryLayout = BOARD) {
  return createDock({ types: TYPES, layouts: [layout], ids: seqIds() });
}

function grid(l: Layout): GridNode {
  return Object.values(l.nodes).find((n): n is GridNode => n.kind === 'grid') as GridNode;
}

function widgetOf(l: Layout, instance: Id): TabsNode {
  return Object.values(l.nodes).find(
    (n): n is TabsNode => n.kind === 'tabs' && n.children.some((c) => (l.nodes[c] as { instance?: Id }).instance === instance),
  ) as TabsNode;
}

function cellOf(l: Layout, instance: Id): Cell | undefined {
  const g = grid(l);
  return g.cells[g.children.indexOf(widgetOf(l, instance)?.id)];
}

describe('board model', () => {
  it('build.board makes one widget per panel, with its cells; the layout checks clean', () => {
    const dock = boardDock();
    const l = activeLayout(dock.state);
    const g = grid(l);
    expect(g.columns).toBe(12);
    expect(g.children).toHaveLength(4);
    expect(cellOf(l, 'scope')).toEqual({ col: 8, row: 0, cols: 4, rows: 2 });
    expect(checkLayout(l)).toEqual([]);
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('a new panel goes to the first free spot, with the size its type gives', () => {
    const dock = boardDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'mixer', instance: 'mixer' })));
    expect(cellOf(activeLayout(dock.state), 'mixer')).toEqual({ col: 0, row: 1, cols: 8, rows: 3 });
  });

  it('a cell target places the widget there and pushes what it overlaps down', () => {
    const dock = boardDock();
    const g = grid(activeLayout(dock.state));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'mixer', instance: 'mixer', at: { kind: 'cell', grid: g.id, cell: { col: 6, row: 0, cols: 6, rows: 1 } } })));
    const l = activeLayout(dock.state);
    expect(cellOf(l, 'mixer')).toEqual({ col: 6, row: 0, cols: 6, rows: 1 });
    expect(cellOf(l, 'meters')).toEqual({ col: 4, row: 1, cols: 4, rows: 1 });
    expect(cellOf(l, 'scope')).toEqual({ col: 8, row: 1, cols: 4, rows: 2 });
    expect(cellOf(l, 'notes')).toEqual({ col: 8, row: 3, cols: 4, rows: 2 });
    expect(checkLayout(l)).toEqual([]);
  });

  it('grid.resize keeps to the type limits; a step past them is refused with `limit`', () => {
    const dock = boardDock();
    const w = widgetOf(activeLayout(dock.state), 'meters').id;
    applied(dock.dispatch(cmd.grid.resize({ node: w, cols: 20, rows: 9 })));
    expect(cellOf(activeLayout(dock.state), 'meters')).toEqual({ col: 4, row: 0, cols: 6, rows: 3 });
    const r = dock.dispatch(cmd.grid.resize({ node: w, cols: 7, rows: 3 }));
    expect(r.status === 'rejected' && r.detail).toBe('limit');
    applied(dock.dispatch(cmd.grid.resize({ node: w, cols: 1, rows: 1 })));
    expect(cellOf(activeLayout(dock.state), 'meters')).toEqual({ col: 4, row: 0, cols: 2, rows: 1 });
  });

  it('grid.move against the edge is refused with `edge`', () => {
    const dock = boardDock();
    const w = widgetOf(activeLayout(dock.state), 'transport').id;
    const r = dock.dispatch(cmd.grid.move({ node: w, col: -1, row: 0 }));
    expect(r.status === 'rejected' && r.detail).toBe('edge');
  });

  it('compact: widgets rise while there is room', () => {
    const dock = boardDock({ ...BOARD, main: build.board({ compact: true }, [{ col: 0, row: 3, cols: 4, rows: 1 }, 'transport'], [{ col: 4, row: 5, cols: 4, rows: 1 }, 'meters']) });
    const l = activeLayout(dock.state);
    expect(cellOf(l, 'transport')).toEqual({ col: 0, row: 0, cols: 4, rows: 1 });
    expect(cellOf(l, 'meters')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
  });

  it('reading order and F6 go by row, then from start to end', () => {
    const dock = boardDock({
      ...BOARD,
      main: build.board(
        {},
        [{ col: 8, row: 0, cols: 4, rows: 1 }, 'scope'],
        [{ col: 0, row: 1, cols: 4, rows: 1 }, 'notes'],
        [{ col: 0, row: 0, cols: 4, rows: 1 }, 'transport'],
      ),
    });
    const l = activeLayout(dock.state);
    const order = dock.readingOrder().map((o) => o.group);
    expect(order).toEqual(['transport', 'scope', 'notes'].map((i) => widgetOf(l, i).id));
  });

  it('neighbors by cells', () => {
    const dock = boardDock();
    const l = activeLayout(dock.state);
    const w = (i: Id): Id => widgetOf(l, i).id;
    expect(dock.neighbor(w('transport'), 'inline', 'end')).toBe(w('meters'));
    expect(dock.neighbor(w('meters'), 'inline', 'end')).toBe(w('scope'));
    expect(dock.neighbor(w('scope'), 'block', 'end')).toBe(w('notes'));
    expect(dock.neighbor(w('transport'), 'block', 'end')).toBeNull();
  });

  it('a board that empties stays, and takes the next panel', () => {
    const dock = boardDock({ ...BOARD, main: build.board({}, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'transport']) });
    applied(dock.dispatch(cmd.panel.move({ instance: 'transport', to: { kind: 'float' } })));
    const l = activeLayout(dock.state);
    const main = l.nodes[l.roots[0] as Id] as RootNode;
    expect(l.nodes[main.children[0] as Id]?.kind).toBe('grid');
    expect(grid(l).children).toHaveLength(0);
    applied(dock.dispatch(cmd.panel.open({ panelType: 'scope', instance: 'scope' })));
    expect(cellOf(activeLayout(dock.state), 'scope')).toEqual({ col: 0, row: 0, cols: 4, rows: 2 });
  });

  it('a widget takes no tabs: group targets inside the board are not offered', () => {
    const dock = boardDock();
    const l = activeLayout(dock.state);
    const ts = dock.targets({ instance: 'transport' });
    expect(ts.some((t) => t.kind === 'group')).toBe(false);
    expect(ts.some((t) => t.kind === 'beside')).toBe(false);
    expect(ts.some((t) => t.kind === 'cell')).toBe(false);
    expect(ts.some((t) => t.kind === 'float')).toBe(true);
    expect(dock.checkTarget({ instance: 'transport' }, { kind: 'group', group: widgetOf(l, 'meters').id })).toBe(false);
  });

  it('widget commands without tabs are refused; in a floating window off the board they work', () => {
    const dock = boardDock();
    const w = widgetOf(activeLayout(dock.state), 'transport').id;
    const r = dock.dispatch(cmd.group.header({ group: w, position: 'none' }));
    expect(r.status === 'rejected' && r.reason).toBe('presentation');
    applied(dock.dispatch(cmd.window.float({ what: { group: w } })));
    applied(dock.dispatch(cmd.group.header({ group: w, position: 'none' })));
  });

  it('locked: widgets neither move nor resize, and no new widget opens', () => {
    const dock = boardDock();
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    const w = widgetOf(activeLayout(dock.state), 'transport').id;
    expect(dock.dispatch(cmd.grid.move({ node: w, col: 0, row: 3 })).status).toBe('rejected');
    expect(dock.dispatch(cmd.grid.resize({ node: w, cols: 5, rows: 1 })).status).toBe('rejected');
    expect(dock.dispatch(cmd.panel.open({ panelType: 'mixer', instance: 'mixer' })).status).toBe('rejected');
  });

  it('a widget floated and docked again goes back to its cell', () => {
    const dock = boardDock();
    const w = widgetOf(activeLayout(dock.state), 'meters').id;
    applied(dock.dispatch(cmd.window.float({ what: { group: w } })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'mixer', instance: 'mixer', at: { kind: 'cell', grid: grid(activeLayout(dock.state)).id, cell: { col: 4, row: 0, cols: 4, rows: 1 } } })));
    const l = activeLayout(dock.state);
    const root = Object.values(l.nodes).find((n): n is RootNode => n.kind === 'root' && n.place.type === 'floating') as RootNode;
    applied(dock.dispatch(cmd.window.dock({ root: root.id })));
    const after = activeLayout(dock.state);
    expect(cellOf(after, 'meters')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    expect(cellOf(after, 'mixer')).toEqual({ col: 4, row: 1, cols: 4, rows: 1 });
    expect(checkLayout(after)).toEqual([]);
  });

  it('checkLayout reports overlapping cells and cells out of the board', () => {
    const def: FactoryLayout = {
      ...BOARD,
      main: build.board({ columns: 6 }, [{ col: 0, row: 0, cols: 4, rows: 2 }, 'transport'], [{ col: 2, row: 1, cols: 6, rows: 1 }, 'meters']),
    };
    // The factory layout as given does not check; the dock settles it.
    const problems = checkLayout(buildLayout(def).layout);
    expect(problems.some((p) => p.includes('overlap'))).toBe(true);
    expect(problems.some((p) => p.includes('out of the board'))).toBe(true);
    const dock = boardDock(def);
    const l = activeLayout(dock.state);
    expect(checkLayout(l)).toEqual([]);
    expect(cellOf(l, 'meters')).toEqual({ col: 0, row: 2, cols: 6, rows: 1 });
  });

  it('cells that overlap in a saved document are settled on import', () => {
    const dock = boardDock();
    const doc = JSON.parse(JSON.stringify(dock.state.doc)) as typeof dock.state.doc;
    const l = doc.layouts['board'] as Layout;
    const g = grid(l);
    (l.nodes as Record<Id, GridNode>)[g.id] = { ...g, cells: g.cells.map(() => ({ col: 0, row: 0, cols: 4, rows: 1 })) };
    applied(dock.dispatch({ type: 'layout.import', document: doc } as never));
    const after = activeLayout(dock.state);
    expect(checkLayout(after)).toEqual([]);
  });

  it('a hidden widget keeps its cell under another; shown again, it is back and the other goes down', () => {
    const dock = boardDock();
    applied(dock.dispatch(cmd.panel.hide({ instance: 'meters' })));
    const l0 = activeLayout(dock.state);
    applied(dock.dispatch(cmd.grid.move({ node: widgetOf(l0, 'transport').id, col: 4, row: 0 })));
    let l = activeLayout(dock.state);
    expect(cellOf(l, 'transport')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    expect(cellOf(l, 'meters')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    expect(checkLayout(l)).toEqual([]);
    applied(dock.dispatch(cmd.panel.show({ instance: 'meters' })));
    l = activeLayout(dock.state);
    expect(cellOf(l, 'meters')).toEqual({ col: 4, row: 0, cols: 4, rows: 1 });
    expect(cellOf(l, 'transport')).toEqual({ col: 4, row: 1, cols: 4, rows: 1 });
    expect(checkLayout(l)).toEqual([]);
  });

  it("compact: nothing rises into a hidden widget's cell; shown again, it is back there", () => {
    const dock = boardDock({
      ...BOARD,
      main: build.board({ columns: 12, compact: true }, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'transport'], [{ col: 0, row: 1, cols: 4, rows: 1 }, 'notes'], [{ col: 4, row: 0, cols: 4, rows: 1 }, 'scope']),
    });
    applied(dock.dispatch(cmd.panel.hide({ instance: 'transport' })));
    applied(dock.dispatch(cmd.grid.move({ node: widgetOf(activeLayout(dock.state), 'scope').id, col: 4, row: 2 })));
    let l = activeLayout(dock.state);
    expect(cellOf(l, 'notes')).toEqual({ col: 0, row: 1, cols: 4, rows: 1 });
    expect(cellOf(l, 'transport')).toEqual({ col: 0, row: 0, cols: 4, rows: 1 });
    applied(dock.dispatch(cmd.panel.show({ instance: 'transport' })));
    l = activeLayout(dock.state);
    expect(cellOf(l, 'transport')).toEqual({ col: 0, row: 0, cols: 4, rows: 1 });
    expect(cellOf(l, 'notes')).toEqual({ col: 0, row: 1, cols: 4, rows: 1 });
    expect(checkLayout(l)).toEqual([]);
  });
});

describe("board with compact: 'flow'", () => {
  const FLOW: FactoryLayout = {
    ...BOARD,
    main: build.board(
      { compact: 'flow' },
      [{ col: 0, row: 0, cols: 12, rows: 2 }, 'transport'],
      [{ col: 0, row: 2, cols: 8, rows: 4 }, 'mixer'],
      [{ col: 8, row: 2, cols: 4, rows: 3 }, 'scope'],
      [{ col: 0, row: 6, cols: 12, rows: 2 }, 'notes'],
      [{ col: 0, row: 8, cols: 4, rows: 1 }, 'meters'],
    ),
  };

  it('a hidden widget leaves no gap; shown again, it is back in its place and the others below it', () => {
    const dock = boardDock(FLOW);
    const before = activeLayout(dock.state);
    applied(dock.dispatch(cmd.panel.hide({ instance: 'mixer' })));
    applied(dock.dispatch(cmd.panel.hide({ instance: 'scope' })));
    let l = activeLayout(dock.state);
    expect(cellOf(l, 'notes')).toEqual({ col: 0, row: 2, cols: 12, rows: 2 });
    expect(cellOf(l, 'meters')).toEqual({ col: 0, row: 4, cols: 4, rows: 1 });
    expect(checkLayout(l)).toEqual([]);
    applied(dock.dispatch(cmd.panel.show({ instance: 'scope' })));
    applied(dock.dispatch(cmd.panel.show({ instance: 'mixer' })));
    l = activeLayout(dock.state);
    expect(grid(l).cells).toEqual(grid(before).cells);
  });

  it('a widget rises to the one above it, never past it into a hole further up', () => {
    const cells = (compact: true | 'flow') => {
      const dock = boardDock({
        ...BOARD,
        main: build.board({ compact }, [{ col: 0, row: 0, cols: 4, rows: 1 }, 'transport'], [{ col: 0, row: 1, cols: 12, rows: 1 }, 'notes'], [{ col: 8, row: 5, cols: 4, rows: 1 }, 'scope']),
      });
      return cellOf(activeLayout(dock.state), 'scope');
    };
    expect(cells(true)).toEqual({ col: 8, row: 0, cols: 4, rows: 1 });
    expect(cells('flow')).toEqual({ col: 8, row: 2, cols: 4, rows: 1 });
  });

  it('the widget moved rises too, once the others made room', () => {
    const dock = boardDock(FLOW);
    applied(dock.dispatch(cmd.grid.move({ node: widgetOf(activeLayout(dock.state), 'transport').id, col: 0, row: 5 })));
    const l = activeLayout(dock.state);
    expect(cellOf(l, 'mixer')?.row).toBe(0);
    expect(cellOf(l, 'transport')?.row).toBe(4);
    expect(cellOf(l, 'notes')?.row).toBe(6);
    expect(checkLayout(l)).toEqual([]);
  });

  it('a new panel goes into the room a hidden one left', () => {
    const dock = boardDock({ ...BOARD, main: build.board({ compact: 'flow' }, [{ col: 0, row: 0, cols: 8, rows: 2 }, 'transport'], [{ col: 8, row: 0, cols: 4, rows: 2 }, 'scope']) });
    applied(dock.dispatch(cmd.panel.hide({ instance: 'scope' })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'notes', instance: 'notes' })));
    expect(cellOf(activeLayout(dock.state), 'notes')).toEqual({ col: 8, row: 0, cols: 4, rows: 2 });
  });
});

describe('cells as drawn', () => {
  const G = {
    columns: 12,
    compact: 'flow' as const,
    cells: [
      { col: 0, row: 0, cols: 8, rows: 6 },
      { col: 8, row: 0, cols: 4, rows: 6 },
      { col: 0, row: 6, cols: 12, rows: 5 },
    ],
  };

  it('fitCells: fitted widgets take their rows, at least three and at most their own, and the ones below close up', () => {
    expect(fitCells(G, new Map([[0, 4], [1, 1]]))).toEqual([{ col: 0, row: 0, cols: 8, rows: 4 }, { col: 8, row: 0, cols: 4, rows: 3 }, { col: 0, row: 4, cols: 12, rows: 5 }]);
    expect(fitCells(G, new Map([[0, 9]]))).toBe(G.cells);
    // On a board that is not compact nothing else moves.
    expect(fitCells({ ...G, compact: undefined } as never, new Map([[0, 4], [1, 4]]))[2]).toEqual(G.cells[2]);
  });

  it('pairCells: narrow widgets in pairs, as tall as the taller; a wide or a lone one across', () => {
    const cells = [
      { col: 0, row: 0, cols: 7, rows: 2 },
      { col: 0, row: 2, cols: 4, rows: 3 },
      { col: 4, row: 2, cols: 4, rows: 5 },
      { col: 8, row: 2, cols: 4, rows: 4 },
    ];
    expect(pairCells({ columns: 12, cells })).toEqual([
      { col: 0, row: 0, cols: 2, rows: 2 },
      { col: 0, row: 2, cols: 1, rows: 5 },
      { col: 1, row: 2, cols: 1, rows: 5 },
      { col: 0, row: 7, cols: 2, rows: 4 },
    ]);
    expect(pairCells({ columns: 12, cells }, new Set([1]))[3]).toEqual({ col: 1, row: 2, cols: 1, rows: 5 });
  });
});
