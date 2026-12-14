// SPDX-License-Identifier: GPL-3.0-or-later
// Edges, sheets and the mobile view (`diseno-presentaciones.md`, 7).
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  checkDocument,
  checkLayout,
  cmd,
  MOBILE_LAYOUT,
  type DispatchResult,
  type Id,
  type Layout,
  type RootNode,
  type SheetNode,
  type TabsNode,
} from '../src/index.ts';
import { DESKTOP, makeDock, seqIds, TYPES } from './helpers.ts';
import { createDock } from '../src/index.ts';

function applied(r: DispatchResult): void {
  expect(r.status, r.status === 'rejected' ? `${r.reason} ${r.detail ?? ''}` : '').toBe('applied');
}

function rejected(r: DispatchResult): void {
  expect(r.status).toBe('rejected');
}

function roots(l: Layout, type: string): RootNode[] {
  return l.roots.map((r) => l.nodes[r]).filter((n): n is RootNode => n?.kind === 'root' && n.place.type === type);
}

function sheets(l: Layout): SheetNode[] {
  return Object.values(l.nodes).filter((n): n is SheetNode => n.kind === 'sheet');
}

/** A dock whose app gives no layout for the mobile width: the dock makes it (decision D). */
function mobileDock() {
  const dock = createDock({ types: TYPES, layouts: [DESKTOP], ids: seqIds(), width: 400 });
  dock.setViewport({ width: 400, height: 800 });
  return dock;
}

describe('mobile layout made by the dock (D)', () => {
  it('takes every panel of the next width in reading order, with the mobile presentation', () => {
    const dock = mobileDock();
    expect(dock.state.view.layout).toBe(MOBILE_LAYOUT);
    const l = activeLayout(dock.state);
    const main = roots(l, 'main')[0] as RootNode;
    expect(main.presentation).toBe('mobile');
    const g = l.nodes[main.children[0] as Id] as TabsNode;
    expect(g.kind).toBe('tabs');
    expect(g.children.map((c) => (l.nodes[c] as { instance: Id }).instance)).toEqual(['explorer', 'outline', 'terminal']);
    expect(l.origin).toEqual({ factory: MOBILE_LAYOUT, version: 1 });
    expect(dock.layoutName(MOBILE_LAYOUT)).toBe('Mobile');
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('is not made when the app gives a layout for the mobile width', () => {
    const dock = makeDock({ width: 400 });
    expect(dock.state.doc.layouts[MOBILE_LAYOUT]).toBeUndefined();
    expect(dock.state.view.layout).toBe('mobile');
  });

  it('leaves out types that never live in tabs', () => {
    const types = [...TYPES, { id: 'meter', name: 'Meter', single: true, containers: ['stack' as const] }];
    const layouts = [{ ...DESKTOP, edges: [{ side: 'block-end' as const, node: build.stack(['meter']) }] }];
    const dock = createDock({ types, layouts, ids: seqIds(), width: 400 });
    const l = dock.state.doc.layouts[MOBILE_LAYOUT] as Layout;
    expect(Object.values(l.nodes).some((n) => n.kind === 'panel' && n.instance === 'meter')).toBe(false);
  });

  it('refuses what the mobile view has no room for', () => {
    const dock = mobileDock();
    const g = roots(activeLayout(dock.state), 'main')[0]?.children[0] as Id;
    rejected(dock.dispatch(cmd.group.maximize({ group: g })));
    rejected(dock.dispatch(cmd.group.header({ group: g, position: 'block-start' })));
    expect(dock.targets({ instance: 'outline' }).some((t) => t.kind === 'beside')).toBe(false);
    expect(dock.targets({ instance: 'outline' }).some((t) => t.kind === 'edge' || t.kind === 'float')).toBe(false);
  });
});

describe('sheets (A)', () => {
  it('a panel moves to a new sheet, open at half height; only one sheet is open', () => {
    const dock = mobileDock();
    expect(dock.targets({ instance: 'outline' })).toContainEqual({ kind: 'sheet' });
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'sheet' } })));
    let l = activeLayout(dock.state);
    expect(roots(l, 'sheet')).toHaveLength(1);
    expect(sheets(l).map((s) => s.height)).toEqual(['half']);
    applied(dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'sheet' } })));
    l = activeLayout(dock.state);
    expect(sheets(l).map((s) => s.height).sort()).toEqual(['closed', 'half']);
    const closed = sheets(l).find((s) => s.height === 'closed') as SheetNode;
    applied(dock.dispatch(cmd.sheet.height({ sheet: closed.id, height: 'full' })));
    l = activeLayout(dock.state);
    expect(sheets(l).map((s) => s.height).sort()).toEqual(['closed', 'full']);
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('a closed sheet is out of the reading order; showing one of its panels opens it', () => {
    const dock = mobileDock();
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'sheet' } })));
    const s = sheets(activeLayout(dock.state))[0] as SheetNode;
    const group = s.children[0] as Id;
    expect(dock.readingOrder().map((o) => o.group)).toContain(group);
    applied(dock.dispatch(cmd.sheet.height({ sheet: s.id, height: 'closed' })));
    expect(dock.readingOrder().map((o) => o.group)).not.toContain(group);
    expect(dock.visiblePanels()).not.toContain('outline');
    applied(dock.dispatch(cmd.panel.show({ instance: 'outline' })));
    expect((activeLayout(dock.state).nodes[s.id] as SheetNode).height).toBe('half');
    expect(dock.visiblePanels()).toContain('outline');
  });

  it('heights change with the layout locked, and the sheet goes when its last panel leaves', () => {
    const dock = mobileDock();
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'sheet' } })));
    const s = sheets(activeLayout(dock.state))[0] as SheetNode;
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    applied(dock.dispatch(cmd.sheet.height({ sheet: s.id, height: 'peek' })));
    applied(dock.dispatch(cmd.layout.lock({ locked: false })));
    const main = roots(activeLayout(dock.state), 'main')[0]?.children[0] as Id;
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: main } })));
    expect(roots(activeLayout(dock.state), 'sheet')).toHaveLength(0);
  });

  it('a type whose containers lack sheet is not offered a sheet', () => {
    const types = TYPES.map((t) => (t.id === 'outline' ? { ...t, containers: ['tabs' as const] } : t));
    const dock = createDock({ types, layouts: [DESKTOP], ids: seqIds(), width: 400 });
    expect(dock.targets({ instance: 'outline' })).not.toContainEqual({ kind: 'sheet' });
    expect(dock.targets({ instance: 'explorer' })).toContainEqual({ kind: 'sheet' });
  });

  it('the free presentation has no sheets', () => {
    const dock = makeDock({ width: 1200 });
    expect(dock.targets({ instance: 'outline' })).not.toContainEqual({ kind: 'sheet' });
  });

  it('checks refuse a sheet outside a sheet root', () => {
    const dock = mobileDock();
    const l = activeLayout(dock.state);
    const main = roots(l, 'main')[0] as RootNode;
    const g = main.children[0] as Id;
    const bad: Layout = {
      ...l,
      nodes: {
        ...l.nodes,
        [main.id]: { ...main, children: ['h'] },
        h: { kind: 'sheet', id: 'h', parent: main.id, children: [g], height: 'half' },
        [g]: { ...(l.nodes[g] as TabsNode), parent: 'h' },
      },
    };
    expect(checkLayout(bad).some((p) => p.includes('cannot hold sheet'))).toBe(true);
  });
});

describe('edges (B, C)', () => {
  it('docks hidden in one step, peeks on show, and leaves the reading order unpeeked', () => {
    const dock = makeDock({ width: 1200 });
    applied(dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'block-end', autoHide: true })));
    const g = activeLayout(dock.state).nodes.bottom as TabsNode;
    expect(g.autoHide).toBe(true);
    expect(dock.readingOrder().map((o) => o.group)).not.toContain('bottom');
    applied(dock.dispatch(cmd.panel.activate({ instance: 'terminal' })));
    expect(dock.state.view.peek).toBe('bottom');
    expect(dock.readingOrder().map((o) => o.group)).toContain('bottom');
    // Docked open again: no peek.
    applied(dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'block-end' })));
    expect((activeLayout(dock.state).nodes.bottom as TabsNode).autoHide).toBeUndefined();
    expect(dock.state.view.peek).toBeNull();
  });

  it('edge thickness: never below its content, grows and resets', () => {
    const dock = makeDock({ width: 1200 });
    applied(dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'block-end' })));
    const edge = roots(activeLayout(dock.state), 'edge')[0] as RootNode;
    // Terminal asks for 80 px at least.
    applied(dock.dispatch(cmd.edge.size({ root: edge.id, size: 20 })));
    expect(roots(activeLayout(dock.state), 'edge')[0]?.place).toMatchObject({ size: 80 });
    applied(dock.dispatch(cmd.size.grow({ node: edge.id, by: 40 })));
    expect(roots(activeLayout(dock.state), 'edge')[0]?.place).toMatchObject({ size: 120 });
    applied(dock.dispatch(cmd.size.reset({ node: edge.id })));
    expect(roots(activeLayout(dock.state), 'edge')[0]?.place).not.toHaveProperty('size');
    expect(dock.history.canUndo()).toBe(true);
  });

  it('an edge not sized yet does not grow: the DOM layer sends what it painted', () => {
    const dock = makeDock({ width: 1200 });
    applied(dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'block-end' })));
    const edge = roots(activeLayout(dock.state), 'edge')[0] as RootNode;
    rejected(dock.dispatch(cmd.size.grow({ node: edge.id, by: 40 })));
  });
});

describe('factory sheets', () => {
  it('builds each sheet as a root around its group, closed unless given; only the first open stays open', () => {
    const dock = createDock({
      types: TYPES,
      layouts: [{ id: 'phone', presentation: 'mobile', widths: ['compact'], main: build.tabs(['explorer'], { id: 'main' }), sheets: [{ node: build.tabs(['outline'], { id: 'a' }), height: 'half' }, { node: build.tabs(['terminal'], { id: 'b' }), height: 'full' }, { node: build.tabs([], { id: 'c' }) }] }, DESKTOP],
      ids: seqIds(),
      width: 400,
    });
    const l = activeLayout(dock.state);
    expect(roots(l, 'sheet').map((r) => r.id)).toEqual(['r:sheet.0', 'r:sheet.1', 'r:sheet.2']);
    expect(sheets(l).map((s) => s.height)).toEqual(['half', 'closed', 'closed']);
    expect(checkLayout(l)).toEqual([]);
  });
});
