// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { activeLayout, build, checkDocument, cmd, fixedPresentation, groupOf, panelNode, type DispatchResult, type DockState, type TabsNode } from '../src/index.ts';
import { makeDock, TYPES } from './helpers.ts';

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
