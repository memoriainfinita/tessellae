// SPDX-License-Identifier: GPL-3.0-or-later
// Nested docks (`diseno-presentaciones.md`, 10).
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  checkDocument,
  checkLayout,
  cmd,
  coverOf,
  createDock,
  groupOf,
  hostChain,
  isCovered,
  maximizedIn,
  nestedRoot,
  panelNode,
  rootOf,
  tabGroups,
  type DispatchResult,
  type Dock,
  type DockDocument,
  type DockOptions,
  type FactoryLayout,
  type Id,
  type Layout,
  type PanelType,
  type RootNode,
} from '../src/index.ts';
import { flush, memoryStorage, seqIds } from './helpers.ts';

/**
 * `project` is a document that hosts a dock; `editor` hosts one and is not a
 * document; `clip` is a document that lives anywhere.
 */
const TYPES: PanelType[] = [
  { id: 'files', name: 'Files', single: true },
  { id: 'log', name: 'Log', single: true },
  { id: 'editor', name: 'Editor', single: true, hostsDock: true },
  { id: 'tracks', name: 'Tracks', single: true, size: { min: 120 } },
  { id: 'mixer', name: 'Mixer', single: true, size: { min: 80 } },
  { id: 'tool', name: 'Tool' },
  { id: 'clip', name: 'Clip', document: true },
  {
    id: 'project',
    name: 'Project',
    document: true,
    hostsDock: true,
    nested: {
      node: build.split('inline', [1, build.tabs(['clip'], { id: 'clips', role: 'documents' })], [1, build.tabs([{ id: 'tool' }, 'mixer'], { id: 'tools' })]),
    },
  },
];

const MAIN = build.split('inline', [1, build.tabs(['files', 'editor'], { id: 'outer', active: 'editor' })], [1, build.tabs([], { id: 'docs', role: 'documents' })], [1, build.tabs(['log'], { id: 'side' })]);
const INNER = build.split('inline', [1, build.tabs(['tracks'], { id: 'in-a' })], [1, build.tabs(['mixer'], { id: 'in-b' })]);

const NESTED: FactoryLayout = { id: 'n', main: MAIN, nested: [{ host: 'editor', node: INNER }] };

function make(extra: Partial<DockOptions> = {}): Dock {
  return createDock({ types: TYPES, layouts: [NESTED], ids: seqIds(), widths: [{ id: 'all' }], ...extra });
}

function ok(r: DispatchResult): void {
  if (r.status !== 'applied') throw new Error(`expected applied, got ${JSON.stringify(r)}`);
}

const lay = (d: Dock): Layout => activeLayout(d.state);
const sound = (d: Dock): void => expect(checkDocument(d.state.doc)).toEqual([]);
const dockOf = (d: Dock, host: Id): RootNode => nestedRoot(lay(d), host) as RootNode;
const at = (d: Dock, instance: Id): Id | undefined => groupOf(lay(d), instance)?.id;
const order = (d: Dock): string[] => d.readingOrder().map((o) => `${o.group}:${o.level}`);

describe('every host has its dock', () => {
  it('also when the factory layout gives none, when it opens, and when its type registers late', () => {
    const dock = make({ layouts: [{ id: 'n', main: MAIN }] });
    expect(dockOf(dock, 'editor')).toMatchObject({ children: [], presentation: 'free' });
    const late = make({ types: TYPES.filter((t) => t.id !== 'editor'), layouts: [{ id: 'n', main: MAIN }] });
    expect(nestedRoot(lay(late), 'editor')).toBeUndefined();
    late.registerType(TYPES.find((t) => t.id === 'editor') as PanelType);
    expect(dockOf(late, 'editor')).toBeDefined();
    sound(dock);
    sound(late);
  });

  it('a new host starts with what its type gives, with its own panels and groups; a single one placed is not repeated', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p1' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p2' })));
    expect(at(dock, 'p1/clip')).toBe('p1/clips');
    expect(at(dock, 'p2/clip')).toBe('p2/clips');
    expect(at(dock, 'p2/tool')).toBe('p2/tools');
    // `mixer` is single and is in the editor.
    expect(at(dock, 'mixer')).toBe('in-b');
    expect(dock.hostOf('p1/clip')).toBe('p1');
    expect(dock.hostOf('p1')).toBeNull();
    expect(dock.nestedIn('p1')).toBe(dockOf(dock, 'p1').id);
    sound(dock);
  });

  it('its presentation: what is asked, fixed inside fixed, free elsewhere', () => {
    const of = (f: Partial<FactoryLayout>): string => dockOf(make({ layouts: [{ ...NESTED, ...f }] }), 'editor').presentation;
    expect(of({})).toBe('free');
    expect(of({ presentation: 'fixed' })).toBe('fixed');
    expect(of({ presentation: 'zones' })).toBe('free');
    expect(of({ nested: [{ host: 'editor', node: INNER, presentation: 'zones' }] })).toBe('zones');
  });

  it('a type that stops hosting a dock leaves its panels unplaced', () => {
    const dock = make();
    const doc = dock.exportDocument();
    const types = TYPES.map((t) => (t.id === 'editor' ? { ...t, hostsDock: false } : t));
    const again = make({ types });
    ok(again.dispatch(cmd.layout.import({ document: JSON.parse(JSON.stringify(doc)) })));
    expect(nestedRoot(lay(again), 'editor')).toBeUndefined();
    expect(panelNode(lay(again), 'tracks')).toBeUndefined();
    expect(again.state.doc.instances.tracks).toBeDefined();
    sound(again);
  });
});

describe('reading order and neighbours', () => {
  it('goes into the dock of a host only while the host is on screen', () => {
    const dock = make();
    expect(order(dock)).toEqual(['outer:0', 'in-a:1', 'in-b:1', 'docs:0', 'side:0']);
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    expect(order(dock)).toEqual(['outer:0', 'docs:0', 'side:0']);
    expect(dock.visiblePanels()).not.toContain('tracks');
    ok(dock.dispatch(cmd.panel.activate({ instance: 'editor' })));
    ok(dock.dispatch(cmd.group.maximize({ group: 'side' })));
    expect(order(dock)).toEqual(['side:0']);
    expect(dock.visiblePanels()).toEqual(['log']);
  });

  it('goes into the dock of a host in an accordion, after its section', () => {
    const dock = make({
      layouts: [{ id: 'n', main: build.split('inline', [1, build.stack(['files', 'editor'], [true, true])], [1, build.tabs(['log'], { id: 'side' })]), nested: NESTED.nested ?? [] }],
    });
    expect(order(dock)).toEqual(['in-a:1', 'in-b:1', 'side:0']);
    expect(dock.visiblePanels()).toEqual(expect.arrayContaining(['editor', 'tracks', 'mixer', 'log']));
  });

  it('counts what is inside a collapsed host as collapsed', () => {
    const dock = make();
    ok(dock.dispatch(cmd.size.collapse({ node: 'outer' })));
    expect(dock.foldedAt('in-a')).toBe('outer');
    expect(order(dock)).toEqual(['docs:0', 'side:0']);
    expect(dock.visiblePanels()).not.toContain('tracks');
  });

  it('a neighbour past the edge of a nested dock is that of the host; from outside it lands on the host', () => {
    const dock = make();
    expect(dock.neighbor('in-a', 'inline', 'end')).toBe('in-b');
    expect(dock.neighbor('in-b', 'inline', 'end')).toBe('docs');
    expect(dock.neighbor('docs', 'inline', 'start')).toBe('outer');
    expect(dock.neighbor('in-a', 'inline', 'start')).toBeNull();
  });

  it('«Go to outer dock» goes to the host, and is refused in the main dock', () => {
    const dock = make();
    ok(dock.dispatch(cmd.focus.group({ group: 'in-b' })));
    ok(dock.dispatch(cmd.focus.parentDock()));
    expect(dock.state.view.activeGroup).toBe('outer');
    expect(dock.dispatch(cmd.focus.parentDock())).toMatchObject({ status: 'rejected', reason: 'no-change' });
    expect(dock.shortcuts()['focus.parentDock']).toBeUndefined();
  });
});

describe('showing', () => {
  it('a panel inside brings its whole chain of hosts into view, also a hidden one', () => {
    const dock = make({
      layouts: [
        {
          id: 'n',
          main: build.split('inline', [1, build.tabs(['files', 'editor'], { id: 'outer', active: 'files' })], [1, build.tabs(['log'], { id: 'side' })]),
          nested: [
            { host: 'editor', node: build.split('inline', [1, build.tabs(['tracks', { id: 'p', type: 'project' }], { id: 'in-a', active: 'tracks' })], [1, build.tabs(['tool'], { id: 'in-b' })]) },
            { host: 'p', node: build.tabs([{ id: 'c', type: 'clip' }, { id: 'c2', type: 'clip' }], { id: 'deep' }) },
          ],
        },
      ],
    });
    ok(dock.dispatch(cmd.panel.hide({ instance: 'editor' })));
    ok(dock.dispatch(cmd.panel.show({ instance: 'c2' })));
    expect(dock.visiblePanels()).toEqual(expect.arrayContaining(['editor', 'p', 'c2']));
    expect(dock.state.view.activeGroup).toBe('deep');
    expect(order(dock)).toContain('deep:2');
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    ok(dock.dispatch(cmd.size.collapse({ node: 'outer' })));
    ok(dock.dispatch(cmd.panel.activate({ instance: 'c' })));
    expect(dock.visiblePanels()).toEqual(expect.arrayContaining(['editor', 'p', 'c']));
    sound(dock);
  });

  it('opens the section and peeks the edge of a host', () => {
    const stack = make({ layouts: [{ id: 'n', main: build.stack(['files', 'editor'], [true, false]), nested: NESTED.nested ?? [] }] });
    ok(stack.dispatch(cmd.panel.activate({ instance: 'tracks' })));
    expect(stack.visiblePanels()).toContain('tracks');
    const edge = make({ layouts: [{ id: 'n', main: build.tabs(['files']), edges: [{ side: 'inline-start', node: build.tabs(['editor'], { id: 'e', autoHide: true }) }], nested: NESTED.nested ?? [] }] });
    expect(edge.visiblePanels()).not.toContain('tracks');
    ok(edge.dispatch(cmd.panel.activate({ instance: 'tracks' })));
    expect(edge.state.view.peek).toBe('e');
    expect(edge.visiblePanels()).toContain('tracks');
  });

  it('the active group leaves a dock whose host went out of sight', () => {
    const dock = make();
    const inside = (): void => ok(dock.dispatch(cmd.panel.activate({ instance: 'tracks' })));
    inside();
    ok(dock.dispatch(cmd.panel.hide({ instance: 'editor' })));
    expect(dock.state.view.activeGroup).toBe('outer');
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't' })));
    expect(dock.visiblePanels()).toContain('t');
    inside();
    ok(dock.dispatch(cmd.group.maximize({ group: 'side' })));
    expect(dock.state.view.activeGroup).toBe('outer');
    ok(dock.dispatch(cmd.group.maximize({ group: null })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.activate({ instance: 'p/clip' })));
    ok(dock.dispatch(cmd.panel.close({ instance: 'p' })));
    expect(dock.state.view.activeGroup).toBe('docs');
  });
});

describe('maximize and focus mode', () => {
  it('each dock has its own maximized group, kept in the history', () => {
    const dock = make();
    ok(dock.dispatch(cmd.group.maximize({ group: 'outer' })));
    ok(dock.dispatch(cmd.group.maximize({ group: 'in-a' })));
    expect(lay(dock).maximized).toBe('outer');
    expect(maximizedIn(lay(dock), 'in-b')).toBe('in-a');
    expect(order(dock)).toEqual(['outer:0', 'in-a:1']);
    ok(dock.dispatch(cmd.group.maximize({ group: null })));
    expect(maximizedIn(lay(dock), 'in-b')).toBe('in-a');
    expect(order(dock)).toEqual(['outer:0', 'in-a:1', 'docs:0', 'side:0']);
    ok(dock.dispatch(cmd.group.maximize({ group: null, root: dockOf(dock, 'editor').id })));
    expect(maximizedIn(lay(dock), 'in-b')).toBeUndefined();
    ok(dock.dispatch(cmd.history.undo()));
    expect(maximizedIn(lay(dock), 'in-b')).toBe('in-a');
    sound(dock);
  });

  it('a maximized group that moves to another dock fills nothing', () => {
    const dock = make();
    ok(dock.dispatch(cmd.group.maximize({ group: 'in-a' })));
    ok(dock.dispatch(cmd.group.move({ group: 'in-a', to: { kind: 'beside', node: 'side', axis: 'block', side: 'end' } })));
    expect(dockOf(dock, 'editor').maximized).toBeUndefined();
    sound(dock);
  });

  it('focus mode from inside fills the whole main dock, through the hosts', () => {
    const dock = make();
    ok(dock.dispatch(cmd.focus.group({ group: 'in-b' })));
    ok(dock.dispatch(cmd.group.focusMode({ on: true })));
    expect(coverOf(dock.state, 'r:main')).toBe('outer');
    expect(coverOf(dock.state, dockOf(dock, 'editor').id)).toBe('in-b');
    expect(isCovered(dock.state, 'in-a')).toBe(true);
    expect(isCovered(dock.state, 'side')).toBe(true);
    expect(order(dock)).toEqual(['outer:0', 'in-b:1']);
    expect(dock.visiblePanels()).toEqual(['editor', 'mixer']);
  });
});

describe('where things go', () => {
  it('a new panel opens in the active group, also inside; a document looks for its zone outwards', () => {
    const dock = make();
    ok(dock.dispatch(cmd.focus.group({ group: 'in-a' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't' })));
    expect(at(dock, 't')).toBe('in-a');
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c' })));
    expect(at(dock, 'c')).toBe('docs');
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.focus.group({ group: 'p/tools' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c2' })));
    expect(at(dock, 'c2')).toBe('p/clips');
  });

  it('`within` opens in the dock of a host and shows it', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't', within: 'editor' })));
    expect(dock.hostOf('t')).toBe('editor');
    expect(dock.visiblePanels()).toContain('t');
    expect(dock.dispatch(cmd.panel.open({ panelType: 'tool', within: 'files' }))).toMatchObject({ status: 'rejected', reason: 'missing' });
  });

  it('targets: beside everything inside, none in a hidden host, all in an inactive tab, never inside itself', () => {
    const dock = make();
    const top = dockOf(dock, 'editor').children[0] as Id;
    const has = (what: Parameters<Dock['targets']>[0], node: Id): boolean =>
      dock.targets(what).some((t) => ('group' in t && t.group === node) || ('node' in t && t.node === node));
    expect(has({ instance: 'log' }, top)).toBe(true);
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    expect(has({ instance: 'log' }, 'in-a')).toBe(true);
    expect(has({ instance: 'editor' }, 'in-a')).toBe(false);
    ok(dock.dispatch(cmd.panel.hide({ instance: 'editor' })));
    expect(has({ instance: 'log' }, 'in-a')).toBe(false);
    expect(has({ instance: 'log' }, top)).toBe(false);
  });

  it('moving into a dock shows the panel there, its host too', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    ok(dock.dispatch(cmd.panel.move({ instance: 'log', to: { kind: 'group', group: 'in-a' } })));
    expect(dock.visiblePanels()).toEqual(expect.arrayContaining(['editor', 'log']));
    // One step: the host comes forward outside the history.
    ok(dock.dispatch(cmd.history.undo()));
    expect(at(dock, 'log')).toBe('side');
    expect(dock.history.canUndo()).toBe(false);
  });

  it('a fixed dock lets nothing in or out, but opens panels in its groups; its commands answer to it', () => {
    const dock = make({ layouts: [{ ...NESTED, nested: [{ host: 'editor', node: INNER, presentation: 'fixed' }] }] });
    expect(dock.permits('panel.move')).toBe(true);
    expect(dock.permits('panel.move', 'in-a')).toBe(false);
    expect(dock.checkTarget({ instance: 'log' }, { kind: 'group', group: 'in-a' })).toBe(false);
    expect(dock.dispatch(cmd.panel.move({ instance: 'tracks', to: { kind: 'group', group: 'side' } }))).toMatchObject({ reason: 'presentation' });
    expect(dock.checkTarget({ instance: 'tracks' }, { kind: 'float' })).toBe(false);
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't', at: { kind: 'group', group: 'in-a' } })));
    expect(at(dock, 't')).toBe('in-a');
    ok(dock.dispatch(cmd.panel.move({ instance: 'log', to: { kind: 'group', group: 'outer' } })));
    // And the other way round: free inside fixed.
    const free = make({ layouts: [{ ...NESTED, presentation: 'fixed', nested: [{ host: 'editor', node: INNER, presentation: 'free' }] }] });
    ok(free.dispatch(cmd.panel.move({ instance: 'tracks', to: { kind: 'group', group: 'in-b' } })));
    expect(free.checkTarget({ instance: 'tracks' }, { kind: 'group', group: 'side' })).toBe(false);
  });

  it('a panel floats out of a fixed dock where the app allows it, and docks back in its place', () => {
    const fixed = { id: 'fixed', containers: ['tabs', 'split'] as const, floating: true, commands: (t: string) => t !== 'panel.move' && t !== 'group.move' };
    const dock = make({ presentations: [fixed], layouts: [{ ...NESTED, nested: [{ host: 'editor', node: INNER, presentation: 'fixed' }] }] });
    ok(dock.dispatch(cmd.window.float({ what: { group: 'in-a' } })));
    ok(dock.dispatch(cmd.panel.activate({ instance: 'files' })));
    const root = rootOf(lay(dock), 'in-a') as Id;
    ok(dock.dispatch(cmd.window.dock({ root })));
    expect(dock.hostOf('tracks')).toBe('editor');
    expect(dock.visiblePanels()).toContain('tracks');
    sound(dock);
  });

  it('zones belong to their dock', () => {
    const zoned = build.split('inline', [1, build.tabs(['tracks'], { id: 'za', zone: 'start' })], [1, build.tabs(['mixer'], { id: 'zb', zone: 'documents', role: 'documents' })]);
    const dock = make({
      layouts: [{ id: 'n', main: build.split('inline', [1, build.tabs(['editor'], { id: 'outer' })], [1, build.tabs(['log'], { id: 'oz', zone: 'start' })]), nested: [{ host: 'editor', node: zoned, presentation: 'zones' }] }],
    });
    const inner = dockOf(dock, 'editor').id;
    const zones = dock.targets({ panelType: 'tool' }).filter((t) => t.kind === 'zone');
    expect(zones).toEqual([{ kind: 'zone', zone: 'start' }, { kind: 'zone', zone: 'start', root: inner }, { kind: 'zone', zone: 'documents', root: inner }]);
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't', at: { kind: 'zone', zone: 'start', root: inner } })));
    expect(at(dock, 't')).toBe('za');
    // The last stack of a zone leaves it empty, whatever the main dock has.
    ok(dock.dispatch(cmd.group.move({ group: 'za', to: { kind: 'group', group: 'oz' } })));
    expect(tabGroups(lay(dock)).filter((g) => g.zone === 'start' && rootOf(lay(dock), g.id) === inner)).toHaveLength(1);
    sound(dock);
  });

  it('`containers` and window affinity count the place of the host', () => {
    const types = TYPES.map((t) =>
      t.id === 'tool' ? { ...t, containers: ['tabs', 'nested'] as const } : t.id === 'log' ? { ...t, containers: ['tabs', 'documents'] as const } : t.id === 'files' ? { ...t, tags: { window: ['a'] } } : t.id === 'tracks' ? { ...t, tags: { window: ['b'] } } : t,
    );
    const dock = make({ types });
    const inner = { kind: 'group', group: 'in-a' } as const;
    expect(dock.checkTarget({ instance: 'log' }, inner)).toBe(false);
    expect(dock.checkTarget({ panelType: 'tool' }, inner)).toBe(true);
    expect(dock.checkTarget({ instance: 'files' }, inner)).toBe(true);
    ok(dock.dispatch(cmd.window.float({ what: { instance: 'editor' } })));
    expect(dock.checkTarget({ panelType: 'tool' }, inner)).toBe(false);
    // `tracks`, inside, shares the window.
    const win = at(dock, 'editor') as Id;
    expect(dock.checkTarget({ instance: 'files' }, { kind: 'group', group: win })).toBe(false);
    expect(dock.checkTarget({ instance: 'files' }, { kind: 'group', group: 'in-b' })).toBe(false);
  });
});

describe('closing a host', () => {
  it('asks from the inside out, one «no» stops everything, and closes in one step with the count', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'q', within: 'p' })));
    expect(dock.closesWith('p')).toEqual(['p/clip', 'q/clip', 'q', 'p']);
    expect(dock.closesWith('editor')).toEqual([]);
    const asked: Id[] = [];
    dock.setBeforeClose((i) => {
      asked.push(i);
      return i !== 'q';
    });
    expect(dock.dispatch(cmd.panel.close({ instance: 'p' }))).toMatchObject({ status: 'rejected', reason: 'intercepted' });
    expect(asked).toEqual(['p/clip', 'q/clip', 'q']);
    expect(Object.keys(dock.state.doc.instances)).toEqual(expect.arrayContaining(['p', 'q', 'p/clip', 'q/clip']));
    dock.setBeforeClose(null);
    const r = dock.dispatch(cmd.panel.close({ instance: 'p' }));
    expect(r).toMatchObject({ status: 'applied', announce: { key: 'panel.close', params: { instance: 'p', documents: 3, hidden: 2 } } });
    for (const i of ['p', 'q', 'p/clip', 'q/clip']) expect(dock.state.doc.instances[i]).toBeUndefined();
    expect(dock.state.doc.instances['p/tool']).toBeDefined();
    expect(panelNode(lay(dock), 'p/tool')).toBeUndefined();
    sound(dock);
  });

  it('is refused when a document inside cannot close, and says which', () => {
    const types = TYPES.map((t) => (t.id === 'clip' ? { ...t, permissions: { close: false } } : t));
    const dock = make({ types });
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    expect(dock.closeBlocker('p')).toBe('p/clip');
    expect(dock.dispatch(cmd.panel.close({ instance: 'p' }))).toMatchObject({ status: 'rejected', reason: 'not-allowed' });
    expect(dock.closeBlocker('editor')).toBeNull();
  });

  it('while the app answers, nothing changes, closing one inside joins the question, and one opened meanwhile is asked too', async () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    const answers = new Map<Id, (ok: boolean) => void>();
    dock.setBeforeClose((i) => new Promise<boolean>((res) => answers.set(i, res)));
    const first = dock.dispatch(cmd.panel.close({ instance: 'p' }));
    expect(first.status).toBe('pending');
    const joined = dock.dispatch(cmd.panel.close({ instance: 'p/clip' }));
    if (first.status !== 'pending' || joined.status !== 'pending') throw new Error('not pending');
    expect(joined.result).toBe(first.result);
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'new', within: 'p' })));
    answers.get('p/clip')?.(true);
    await flush();
    expect([...answers.keys()]).toEqual(['p/clip', 'new']);
    expect(dock.state.doc.instances['p/clip']).toBeDefined();
    answers.get('new')?.(true);
    await flush();
    answers.get('p')?.(true);
    expect((await first.result).status).toBe('applied');
    expect(dock.state.doc.instances.new).toBeUndefined();
    // Nothing is left waiting.
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'p/clip' })));
    expect(dock.dispatch(cmd.panel.close({ instance: 'p/clip' })).status).toBe('pending');
  });

  it('hiding a host leaves what is inside as it was', () => {
    const dock = make();
    const before = dockOf(dock, 'editor');
    ok(dock.dispatch(cmd.panel.close({ instance: 'editor' })));
    ok(dock.dispatch(cmd.panel.show({ instance: 'editor' })));
    expect(dockOf(dock, 'editor')).toEqual(before);
  });
});

describe('history', () => {
  it('undoing something else keeps the dock of a host opened since, as it is', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.move({ instance: 'log', to: { kind: 'group', group: 'outer' } })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c', within: 'p' })));
    const groups = (): [string, Id[]][] =>
      tabGroups(lay(dock)).filter((g) => hostChain(lay(dock), g.id)[0] === 'p').map((g) => [g.id, g.children.map((x) => (lay(dock).nodes[x] as { instance: Id }).instance)]);
    const was = groups();
    ok(dock.dispatch(cmd.history.undo()));
    expect(at(dock, 'log')).toBe('side');
    expect(groups()).toEqual(was);
    expect(dock.visiblePanels()).toContain('c');
    sound(dock);
    ok(dock.dispatch(cmd.history.redo()));
    expect(groups()).toEqual(was);
    sound(dock);
  });

  it('a document opened since inside a host of the step goes back to that dock', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.move({ instance: 'log', to: { kind: 'group', group: 'outer' } })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c', at: { kind: 'group', group: 'in-b' } })));
    ok(dock.dispatch(cmd.history.undo()));
    expect(at(dock, 'c')).toBe('in-b');
  });

  it('a panel saved inside a host that closed stays where it is now', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.move({ instance: 'log', to: { kind: 'group', group: 'outer' } })));
    ok(dock.dispatch(cmd.panel.close({ instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 'p/tool', at: { kind: 'group', group: 'in-b' } })));
    ok(dock.dispatch(cmd.history.undo()));
    expect(at(dock, 'p/tool')).toBe('in-b');
    sound(dock);
  });

  it('a reset keeps the docks of the documents that stay open', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c', within: 'p' })));
    ok(dock.dispatch(cmd.layout.reset()));
    expect(dock.hostOf('c')).toBe('p');
    expect(dock.hostOf('p/tool')).toBe('p');
    sound(dock);
  });
});

describe('switching layouts', () => {
  const TWO: FactoryLayout[] = [NESTED, { id: 'two', main: build.split('inline', [1, build.tabs(['editor'], { id: 'o2' })], [1, build.tabs(['tool'], { id: 's2' })]), nested: [{ host: 'editor', node: build.tabs(['mixer'], { id: 'in2' }) }] }];

  it('a document inside a host goes to its dock there; a document host brings a copy of its dock, then each layout has its own', () => {
    const dock = make({ layouts: TWO });
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c', at: { kind: 'group', group: 'in-a' } })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'd', within: 'p' })));
    ok(dock.dispatch(cmd.layout.switch({ layout: 'two' })));
    expect(dock.hostOf('c')).toBe('editor');
    expect(dock.hostOf('d')).toBe('p');
    expect(at(dock, 'p/tool')).toBe('p/tools');
    expect(dockOf(dock, 'p').children).toHaveLength(1);
    sound(dock);
    ok(dock.dispatch(cmd.panel.move({ instance: 'd', to: { kind: 'group', group: 'p/tools' } })));
    ok(dock.dispatch(cmd.layout.switch({ layout: 'n' })));
    expect(at(dock, 'd')).toBe('p/clips');
    sound(dock);
  });

  it('in the mobile view the dock stays in its panel as one group with every panel', () => {
    const dock = make({ widths: [{ id: 'compact', max: 599, mobile: true }, { id: 'wide' }], width: 1000 });
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    dock.setViewport({ width: 400, height: 700 });
    for (const [host, all] of [['editor', ['tracks', 'mixer']], ['p', ['p/clip', 'p/tool']]] as const) {
      const r = dockOf(dock, host);
      expect(r.presentation).toBe('mobile');
      const g = lay(dock).nodes[r.children[0] as Id];
      expect(g?.kind === 'tabs' && g.children.map((c) => (lay(dock).nodes[c] as { instance: Id }).instance)).toEqual(all);
    }
    // Its panels are not in the bar of the main dock.
    const main = groupOf(lay(dock), 'files');
    expect(main?.children).toHaveLength(4);
    expect(dock.targets({ instance: 'tracks' }).some((t) => t.kind === 'beside')).toBe(false);
    sound(dock);
  });
});

describe('saving', () => {
  it('a host inside its own dock, through another too, fails to load: factory layout and a copy of the original', async () => {
    const doc = JSON.parse(JSON.stringify(make().exportDocument())) as DockDocument;
    const l = doc.layouts.n as unknown as { nodes: Record<Id, { children: Id[]; parent: Id; instance?: Id }>; active: Record<Id, Id> };
    // The host's panel goes into its own dock.
    const p = Object.entries(l.nodes).find(([, n]) => n.instance === 'editor')?.[0] as Id;
    (l.nodes.outer as { children: Id[] }).children = l.nodes.outer?.children.filter((c) => c !== p) as Id[];
    l.active.outer = 'files';
    (l.nodes['in-a'] as { children: Id[] }).children.push(p);
    (l.nodes[p] as { parent: Id }).parent = 'in-a';
    expect(checkLayout(l as unknown as Layout)).toEqual(['the dock of editor is inside itself']);
    const storage = memoryStorage(doc);
    const dock = make({ storage });
    expect(await dock.ready).toEqual({ ok: false, reason: 'checks' });
    expect(storage.backups).toHaveLength(1);
    expect(dock.hostOf('tracks')).toBe('editor');
  });

  it('two docks for a host, or one without it: the first stays, the panels of the others are unplaced', async () => {
    const doc = JSON.parse(JSON.stringify(make().exportDocument())) as DockDocument;
    const l = doc.layouts.n as unknown as { nodes: Record<Id, unknown>; roots: Id[] };
    const extra = (id: Id, host: Id, inst: Id): void => {
      l.nodes[id] = { kind: 'root', id, parent: null, children: [`${id}g`], place: { type: 'nested', host }, presentation: 'free' };
      l.nodes[`${id}g`] = { kind: 'tabs', id: `${id}g`, parent: id, children: [`${id}p`] };
      l.nodes[`${id}p`] = { kind: 'panel', id: `${id}p`, parent: `${id}g`, instance: inst };
      (doc.instances as Record<Id, unknown>)[inst] = { type: 'tool', stateVersion: 1 };
      l.roots.push(id);
    };
    extra('r2', 'editor', 't1');
    extra('r3', 'gone', 't2');
    const dock = make({ storage: memoryStorage(doc) });
    expect(await dock.ready).toEqual({ ok: true });
    expect(dock.hostOf('tracks')).toBe('editor');
    for (const i of ['t1', 't2']) {
      expect(panelNode(lay(dock), i)).toBeUndefined();
      expect(dock.state.doc.instances[i]).toBeDefined();
    }
    sound(dock);
  });

  it('the dock of an unknown host is kept; showing a panel of it takes it out, and removing the host leaves the rest unplaced', () => {
    const dock = make();
    const off = dock.registerType({ id: 'late', name: 'Late', hostsDock: true });
    ok(dock.dispatch(cmd.panel.open({ panelType: 'late', instance: 'h' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't1', within: 'h' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 't2', within: 'h' })));
    off();
    expect(dock.hostOf('t1')).toBe('h');
    expect(dock.visiblePanels()).not.toContain('t1');
    ok(dock.dispatch(cmd.panel.show({ instance: 't1' })));
    expect(dock.hostOf('t1')).toBeNull();
    expect(dock.visiblePanels()).toContain('t1');
    ok(dock.dispatch(cmd.panel.removeUnknown({ instance: 'h' })));
    expect(panelNode(lay(dock), 't2')).toBeUndefined();
    expect(dock.state.doc.instances.t2).toBeDefined();
    sound(dock);
  });

  it('partial save: a host that is not placed brings its dock whole; a placed one keeps its own', () => {
    const dock = make();
    ok(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'clip', instance: 'c', within: 'p' })));
    const part = JSON.parse(JSON.stringify(dock.exportPanels(['p']))) as ReturnType<Dock['exportPanels']>;
    expect(Object.keys(part.instances).sort()).toEqual(['c', 'p', 'p/clip', 'p/tool']);
    expect(Object.keys(dock.exportPanels(['p'], { inside: 'listed' }).instances)).toEqual(['p']);
    ok(dock.dispatch(cmd.panel.close({ instance: 'p' })));
    ok(dock.dispatch(cmd.panel.open({ panelType: 'tool', instance: 'p/tool', at: { kind: 'group', group: 'side' } })));
    const placed = dock.restorePanels(part);
    expect(placed.map((x) => x.instance).sort()).toEqual(['c', 'p', 'p/clip', 'p/tool']);
    expect(at(dock, 'c')).toBe('p/clips');
    // It was elsewhere: it comes to the place restored, once.
    expect(at(dock, 'p/tool')).toBe('p/tools');
    sound(dock);
    ok(dock.dispatch(cmd.panel.move({ instance: 'c', to: { kind: 'group', group: 'side' } })));
    const shape = dockOf(dock, 'p').id;
    dock.restorePanels(part);
    expect(dockOf(dock, 'p').id).toBe(shape);
    expect(at(dock, 'c')).toBe('p/clips');
    sound(dock);
  });
});

describe('sizes', () => {
  it('a host asks for what its dock does, with what is around it', () => {
    const dock = make();
    expect(dock.minSpace('outer')).toEqual({ inline: 200, block: 120 });
    dock.measure(dockOf(dock, 'editor').id, { inline: 400, block: 300 }, { inline: 2, block: 40 });
    expect(dock.minSpace('outer')).toEqual({ inline: 202, block: 160 });
    const top = lay(dock).nodes[dockOf(dock, 'editor').children[0] as Id];
    expect(top?.kind === 'split' && top.basis).toBe(400);
  });
});
