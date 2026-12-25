// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  checkDocument,
  cmd,
  fixedPresentation,
  groupOf,
  panelNode,
  rootOf,
  zonesPresentation,
  type DispatchResult,
  type DockState,
  type RootNode,
  type TabsNode,
} from '../src/index.ts';
import { DESKTOP, makeDock, memoryStorage, TYPES } from './helpers.ts';

const layoutOf = (s: DockState) => activeLayout(s);
const applied = (r: DispatchResult) => {
  if (r.status !== 'applied') throw new Error(`not applied: ${JSON.stringify(r)}`);
  return r;
};
const zoneOf = (s: DockState, id: string) => (layoutOf(s).nodes[id] as TabsNode | undefined)?.zone;

const ZONES = {
  id: 'zones',
  presentation: 'zones',
  main: build.zones({
    start: [0.2, build.tabs(['explorer', 'outline'], { id: 's' })],
    bottom: [0.25, build.tabs(['terminal'], { id: 'b' })],
    documents: build.tabs([], { id: 'docs', role: 'documents' }),
  }),
};

describe('zones', () => {
  it('builds the sides around the documents, each stack with its zone', () => {
    const dock = makeDock({ layouts: [ZONES] });
    const l = layoutOf(dock.state);
    expect(zoneOf(dock.state, 's')).toBe('start');
    expect(zoneOf(dock.state, 'b')).toBe('bottom');
    expect(zoneOf(dock.state, 'docs')).toBe('documents');
    // By default the sides span the full height: start is outermost.
    const root = l.nodes[l.roots[0] as string];
    const top = root?.kind === 'root' ? l.nodes[root.children[0] as string] : undefined;
    expect(top?.kind === 'split' && top.axis).toBe('inline');
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('lets the top zone own the corners', () => {
    const node = build.zones({
      start: [0.2, build.tabs(['explorer'])],
      top: [0.2, build.tabs(['outline'])],
      corners: { topStart: 'top' },
    });
    expect('split' in node && node.split).toBe('block');
  });

  it('refuses corners that make a pinwheel', () => {
    expect(() =>
      build.zones({
        start: [0.2, build.tabs(['a'])],
        end: [0.2, build.tabs(['b'])],
        top: [0.2, build.tabs(['c'])],
        bottom: [0.2, build.tabs(['d'])],
        corners: { topStart: 'top', topEnd: 'end', bottomEnd: 'bottom', bottomStart: 'start' },
      }),
    ).toThrow(/pinwheel/);
  });

  it('keeps an emptied zone and offers it as a target', () => {
    const dock = makeDock({ layouts: [ZONES] });
    applied(dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'group', group: 's' } })));
    const empty = layoutOf(dock.state).nodes['b'] as TabsNode;
    expect(empty.children).toEqual([]);
    expect(empty.zone).toBe('bottom');
    const ts = dock.targets({ instance: 'terminal' });
    expect(ts).toContainEqual({ kind: 'zone', zone: 'bottom' });
    // The hidden empty stack itself is not offered, nor anything beside it.
    expect(ts.some((t) => t.kind === 'group' && t.group === 'b')).toBe(false);
    expect(ts.some((t) => t.kind === 'beside' && t.node === 'b')).toBe(false);
    applied(dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'zone', zone: 'bottom' } })));
    expect(groupOf(layoutOf(dock.state), 'terminal')?.id).toBe('b');
  });

  it('gives a new stack beside a zoned one its zone', () => {
    const dock = makeDock({ layouts: [ZONES] });
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'beside', node: 's', axis: 'block', side: 'end' } })));
    const g = groupOf(layoutOf(dock.state), 'outline');
    expect(g?.id).not.toBe('s');
    expect(g?.zone).toBe('start');
  });

  it('leaves an empty stack behind when the last stack of a zone moves', () => {
    const dock = makeDock({ layouts: [ZONES] });
    applied(dock.dispatch(cmd.group.move({ group: 'b', to: { kind: 'beside', node: 's', axis: 'block', side: 'end' } })));
    const l = layoutOf(dock.state);
    const bottoms = Object.values(l.nodes).filter((n): n is TabsNode => n.kind === 'tabs' && n.zone === 'bottom');
    expect(bottoms).toHaveLength(1);
    expect(bottoms[0]?.children).toEqual([]);
    expect(groupOf(l, 'terminal')?.zone).toBe('start');
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('keeps the documents role in the documents zone', () => {
    const dock = makeDock({ layouts: [ZONES] });
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e2' })));
    applied(dock.dispatch(cmd.panel.move({ instance: 'e2', to: { kind: 'beside', node: 'docs', axis: 'inline', side: 'end' } })));
    expect(groupOf(layoutOf(dock.state), 'e2')?.zone).toBe('documents');
    applied(dock.dispatch(cmd.group.move({ group: 'docs', to: { kind: 'beside', node: 's', axis: 'block', side: 'end' } })));
    const l = layoutOf(dock.state);
    expect(groupOf(l, 'e1')?.zone).toBe('start');
    expect(groupOf(l, 'e1')?.role).toBeUndefined();
    expect(groupOf(l, 'e2')?.role).toBe('documents');
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e3' })));
    expect(groupOf(layoutOf(dock.state), 'e3')?.zone).toBe('documents');
  });

  it('offers no floating windows, edges or separate windows', () => {
    const dock = makeDock({ layouts: [ZONES] });
    const kinds = new Set(dock.targets({ instance: 'outline' }).map((t) => t.kind));
    expect(kinds.has('float') || kinds.has('edge') || kinds.has('window')).toBe(false);
  });

  it('opens new documents in the documents zone', () => {
    const dock = makeDock({ layouts: [ZONES] });
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' })));
    expect(groupOf(layoutOf(dock.state), 'e1')?.id).toBe('docs');
  });
});

const FIXED_TYPES = [...TYPES, { id: 'tools', name: 'Tools', single: true, size: { collapse: false } }];

describe('fixed', () => {
  const fixed = (main = build.split('inline', [1, build.tabs(['explorer'], { id: 'a' })], [1, build.stack(['outline', 'tools'])])) =>
    makeDock({ types: FIXED_TYPES, layouts: [{ id: 'f', presentation: 'fixed', main }] });

  it('moves nothing', () => {
    const dock = fixed();
    const r = dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'float' } }));
    expect(r.status).toBe('rejected');
    expect(dock.dispatch(cmd.group.move({ group: 'a', to: { kind: 'float' } })).status).toBe('rejected');
  });

  it('opens new panels into existing stacks only', () => {
    const dock = fixed();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' })));
    expect(groupOf(layoutOf(dock.state), 'e1')?.id).toBe('a');
    const kinds = new Set(dock.targets({ panelType: 'terminal' }).map((t) => t.kind));
    expect([...kinds]).toEqual(['group']);
  });

  it('refuses to open when no stack can take it', () => {
    const dock = fixed(build.stack(['outline', 'tools']));
    expect(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1' })).status).not.toBe('applied');
  });

  it('floats when the app turns floating on', () => {
    const dock = makeDock({
      types: FIXED_TYPES,
      presentations: [{ ...fixedPresentation, floating: true }],
      layouts: [{ id: 'f', presentation: 'fixed', main: build.split('inline', [1, build.tabs(['explorer', 'outline'], { id: 'a' })], [1, build.tabs(['terminal'])]) }],
    });
    expect(dock.targets({ instance: 'outline' }).some((t) => t.kind === 'float')).toBe(true);
    expect(dock.commands.window.float({ what: { instance: 'outline' } }, { gesture: true }).status).toBe('applied');
    expect(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'a' } })).status).toBe('rejected');
  });

  it('collapses a stack entry unless its type says never', () => {
    const dock = fixed();
    const outline = panelNode(layoutOf(dock.state), 'outline');
    const tools = panelNode(layoutOf(dock.state), 'tools');
    applied(dock.dispatch(cmd.size.collapse({ node: outline?.id as string })));
    expect(dock.dispatch(cmd.size.collapse({ node: tools?.id as string })).status).toBe('rejected');
  });
});

describe('floating windows', () => {
  const floats = (s: DockState): RootNode[] =>
    layoutOf(s)
      .roots.map((r) => layoutOf(s).nodes[r])
      .filter((r): r is RootNode => r?.kind === 'root' && r.place.type === 'floating');
  const theFloat = (s: DockState): RootNode => floats(s)[0] as RootNode;

  it('docks a panel back into its group, at its place', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'explorer' } })));
    const root = theFloat(dock.state);
    expect(root.place.type === 'floating' && root.place.origin).toEqual({ kind: 'group', group: 'side', index: 0 });
    applied(dock.dispatch(cmd.window.dock({ root: root.id })));
    expect(floats(dock.state)).toEqual([]);
    expect((layoutOf(dock.state).nodes.side as TabsNode).children.map((c) => (layoutOf(dock.state).nodes[c] as { instance: string }).instance)).toEqual(['explorer', 'outline']);
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('docks a whole group back beside its old neighbour', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { group: 'bottom' } })));
    const root = theFloat(dock.state);
    expect(root.place.type === 'floating' && root.place.origin).toEqual({ kind: 'beside', node: 'docs', axis: 'block', side: 'end', share: 0.25 });
    const r = applied(dock.dispatch(cmd.window.dock({ root: root.id })));
    expect(r.announce).toMatchObject({ key: 'window.dock', params: { target: 'beside' } });
    const parent = layoutOf(dock.state).nodes[layoutOf(dock.state).nodes.bottom?.parent ?? ''];
    expect(parent?.kind === 'split' && parent.axis === 'block' && parent.children).toEqual(['docs', 'bottom']);
  });

  it('goes where new panels go when its origin is gone, never back into the window', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' } })));
    const root = theFloat(dock.state);
    // The group it came from goes away.
    applied(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } })));
    expect(layoutOf(dock.state).nodes.side).toBeUndefined();
    applied(dock.dispatch(cmd.window.dock({ root: root.id })));
    expect(floats(dock.state)).toEqual([]);
    expect(rootOf(layoutOf(dock.state), groupOf(layoutOf(dock.state), 'outline')?.id as string)).toBe(layoutOf(dock.state).roots[0]);
  });

  it('joins the groups of a window into one when it docks', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' } })));
    const root = theFloat(dock.state);
    const g = groupOf(layoutOf(dock.state), 'outline')?.id as string;
    applied(dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'beside', node: g, axis: 'inline', side: 'end' } })));
    expect(dock.dispatch(cmd.window.dock({ root: root.id })).status).toBe('applied');
    expect(groupOf(layoutOf(dock.state), 'terminal')?.id).toBe(groupOf(layoutOf(dock.state), 'outline')?.id);
    expect(groupOf(layoutOf(dock.state), 'outline')?.id).toBe('side');
  });

  it('in fixed with floating on, docks back into the accordion stack it came from', () => {
    const dock = makeDock({
      types: FIXED_TYPES,
      presentations: [{ ...fixedPresentation, floating: true }],
      layouts: [{ id: 'f', presentation: 'fixed', main: build.split('inline', [1, build.tabs(['explorer'], { id: 'a' })], [1, build.stack(['outline', 'tools'])]) }],
    });
    const stack = panelNode(layoutOf(dock.state), 'outline')?.parent as string;
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'tools' } })));
    expect(dock.dispatch(cmd.panel.move({ instance: 'tools', to: { kind: 'group', group: 'a' } })).status).toBe('rejected');
    applied(dock.dispatch(cmd.window.dock({ root: theFloat(dock.state).id })));
    const st = layoutOf(dock.state).nodes[stack];
    expect(st?.kind === 'stack' && st.children.map((c) => (layoutOf(dock.state).nodes[c] as { instance: string }).instance)).toEqual(['outline', 'tools']);
    expect(floats(dock.state)).toEqual([]);
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('in fixed, a whole group floated docks back beside where it was', () => {
    const dock = makeDock({
      types: FIXED_TYPES,
      presentations: [{ ...fixedPresentation, floating: true }],
      layouts: [{ id: 'f', presentation: 'fixed', main: build.split('inline', [1, build.tabs(['explorer'], { id: 'a' })], [1, build.stack(['outline', 'tools'])]) }],
    });
    applied(dock.dispatch(cmd.window.float({ what: { group: 'a' } })));
    const root = theFloat(dock.state).id;
    expect(dock.check(cmd.window.dock({ root }))).toBeNull();
    // A query: nothing changed.
    expect(floats(dock.state)).toHaveLength(1);
    applied(dock.dispatch(cmd.window.dock({ root })));
    expect(rootOf(layoutOf(dock.state), 'a')).toBe(layoutOf(dock.state).roots[0]);
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('keeps where a window came from across export and load', async () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'explorer' } })));
    const again = makeDock({ storage: memoryStorage(JSON.parse(JSON.stringify(dock.exportDocument()))) });
    await again.ready;
    const root = theFloat(again.state);
    expect(root.place.type === 'floating' && root.place.origin).toEqual({ kind: 'group', group: 'side', index: 0 });
  });

  it('gives the least space a node asks for in both axes', () => {
    const dock = makeDock();
    const m = dock.minSpace('side');
    expect(m.inline).toBeGreaterThanOrEqual(0);
    expect(m.block).toBeGreaterThanOrEqual(0);
    expect(dock.check(cmd.window.dock({ root: 'nope' }))).toBe('missing');
  });

  it('a zoned stack floats without its zone, which stays, and docks back to it', () => {
    const dock = makeDock({ presentations: [{ ...zonesPresentation, floating: true }], layouts: [ZONES] });
    applied(dock.dispatch(cmd.window.float({ what: { group: 'b' } })));
    expect(zoneOf(dock.state, 'b')).toBeUndefined();
    expect(Object.values(layoutOf(dock.state).nodes).some((n) => n.kind === 'tabs' && n.zone === 'bottom')).toBe(true);
    applied(dock.dispatch(cmd.window.dock({ root: theFloat(dock.state).id })));
    expect(groupOf(layoutOf(dock.state), 'terminal')?.zone).toBe('bottom');
  });

  it('a group maximized in a window covers every root', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' } })));
    const g = groupOf(layoutOf(dock.state), 'outline')?.id as string;
    applied(dock.dispatch(cmd.group.maximize({ group: g })));
    expect(dock.readingOrder().map((o) => o.group)).toEqual([g]);
    expect(dock.visiblePanels()).toEqual(['outline']);
  });

  it('raising is no history step and works with the layout locked; docking does not', () => {
    const dock = makeDock({ layouts: [DESKTOP] });
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' } })));
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'terminal' } })));
    const [back] = floats(dock.state);
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    applied(dock.dispatch(cmd.window.raise({ root: (back as RootNode).id })));
    expect(dock.dispatch(cmd.window.dock({ root: (back as RootNode).id }))).toMatchObject({ reason: 'locked' });
    applied(dock.dispatch(cmd.layout.lock({ locked: false })));
    applied(dock.dispatch(cmd.history.undo()));
    // The undo took back the second float, not the raise.
    expect(floats(dock.state)).toHaveLength(1);
  });
});
