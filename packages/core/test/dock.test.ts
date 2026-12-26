// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { activeLayout, build, checkDocument, cmd, createDock, coverOf, groupOf, panelNode, type DispatchResult, type DockState } from '../src/index.ts';
import { DESKTOP, flush, makeDock, memoryStorage, MOBILE, TYPES } from './helpers.ts';

const layoutOf = (s: DockState) => activeLayout(s);
const applied = (r: DispatchResult) => {
  if (r.status !== 'applied') throw new Error(`not applied: ${JSON.stringify(r)}`);
  return r;
};

describe('createDock', () => {
  it('starts ready with the factory layout and no DOM', () => {
    const dock = makeDock();
    expect(dock.status).toBe('ready');
    expect(dock.state.view.layout).toBe('desktop');
    expect(checkDocument(dock.state.doc)).toEqual([]);
    expect(dock.visiblePanels().sort()).toEqual(['explorer', 'terminal']);
    // The empty documents zone is in the order: its empty state offers to open panels.
    expect(dock.readingOrder().map((g) => g.group)).toEqual(['side', 'docs', 'bottom']);
  });

  it('opens documents in the documents zone and announces it', () => {
    const dock = makeDock();
    const r = applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'doc1' })));
    expect(r.announce.key).toBe('panel.open');
    expect(groupOf(layoutOf(dock.state), 'doc1')?.id).toBe('docs');
    expect(dock.state.view.activeGroup).toBe('docs');
    expect(dock.visiblePanels()).toContain('doc1');
  });

  it('rejects unknown types and missing instances', () => {
    const dock = makeDock();
    expect(dock.dispatch(cmd.panel.open({ panelType: 'nope' })).status).toBe('rejected');
    expect(dock.dispatch(cmd.panel.hide({ instance: 'nope' }))).toMatchObject({ status: 'rejected', reason: 'missing' });
  });
});

describe('moving', () => {
  it('moves a panel beside a group, and undo and redo restore the shape', () => {
    const dock = makeDock();
    const before = layoutOf(dock.state).nodes;
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'beside', node: 'bottom', axis: 'inline', side: 'end' } })));
    const l = layoutOf(dock.state);
    expect(checkDocument(dock.state.doc)).toEqual([]);
    const g = groupOf(l, 'outline');
    expect(g?.id).not.toBe('side');
    expect(l.nodes[g?.parent ?? '']?.kind).toBe('split');
    expect(dock.history.canUndo()).toBe(true);
    const u = applied(dock.dispatch(cmd.history.undo()));
    expect(u.announce).toEqual({ key: 'history.undone', params: { command: 'panel.move' } });
    expect(layoutOf(dock.state).nodes).toEqual(before);
    applied(dock.dispatch(cmd.history.redo()));
    expect(groupOf(layoutOf(dock.state), 'outline')?.id).toBe(g?.id);
  });

  it('only offers valid targets, never the own group', () => {
    const dock = makeDock();
    const ts = dock.targets({ instance: 'explorer' });
    expect(ts).not.toContainEqual({ kind: 'group', group: 'side' });
    expect(ts).toContainEqual({ kind: 'group', group: 'bottom' });
    expect(ts).toContainEqual({ kind: 'float' });
    for (const t of ts) expect(dock.checkTarget({ instance: 'explorer' }, t)).toBe(true);
  });

  it('a merged step that ends where it began leaves no history step', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1000, height: 600 });
    expect(dock.history.canUndo()).toBe(false);
    applied(dock.dispatch(cmd.size.grow({ node: 'side', by: 40 }), { merge: 'drag' }));
    applied(dock.dispatch(cmd.size.shrink({ node: 'side', by: 40 }), { merge: 'drag' }));
    dock.history.seal();
    expect(dock.history.canUndo()).toBe(false);
    applied(dock.dispatch(cmd.size.grow({ node: 'side', by: 40 }), { merge: 'drag2' }));
    dock.history.seal();
    expect(dock.history.canUndo()).toBe(true);
  });

  it('offers targets for a panel type not open yet, as panel.open allows them', () => {
    const dock = makeDock();
    const ts = dock.targets({ panelType: 'editor' });
    expect(ts).toContainEqual({ kind: 'group', group: 'side' });
    for (const t of ts) {
      const probe = makeDock();
      expect(probe.dispatch(cmd.panel.open({ panelType: 'editor', at: t })).status, JSON.stringify(t)).toBe('applied');
    }
    expect(dock.targets({ panelType: 'nope' })).toEqual([]);
    applied(dock.dispatch(cmd.group.lock({ group: 'side', locked: true })));
    expect(dock.targets({ panelType: 'editor' })).not.toContainEqual({ kind: 'group', group: 'side' });
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    const locked = dock.targets({ panelType: 'editor' });
    expect(locked.length).toBeGreaterThan(0);
    expect(locked.every((t) => t.kind === 'group' || t.kind === 'zone' || t.kind === 'root')).toBe(true);
  });

  it('reorders a tab within its group, keeping pinned tabs first', () => {
    const dock = makeDock();
    const ts = dock.targets({ instance: 'explorer' });
    // Index counts the other tabs: explorer is at 0, so only 1 changes the order.
    expect(ts).toContainEqual({ kind: 'group', group: 'side', index: 1 });
    expect(ts).not.toContainEqual({ kind: 'group', group: 'side', index: 0 });
    applied(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'side', index: 1 } })));
    const side = () => (layoutOf(dock.state).nodes.side as { children: readonly string[] }).children.map((c) => (layoutOf(dock.state).nodes[c] as { instance: string }).instance);
    expect(side()).toEqual(['outline', 'explorer']);
    applied(dock.dispatch(cmd.panel.pin({ instance: 'outline', pinned: true })));
    expect(dock.checkTarget({ instance: 'explorer' }, { kind: 'group', group: 'side', index: 0 })).toBe(false);
    expect(dock.targets({ instance: 'outline' }).filter((t) => t.kind === 'group' && t.group === 'side')).toEqual([]);
  });

  it('respects containers, permissions, tags and canMove', () => {
    const dock = makeDock({
      types: [
        ...TYPES.filter((t) => t.id !== 'terminal'),
        { id: 'terminal', name: 'Terminal', single: true, containers: ['tabs'], permissions: { edge: false } },
        { id: 'a', name: 'A', tags: { group: ['x'] } },
        { id: 'b', name: 'B', tags: { group: ['y'] }, canMove: ({ target }) => target.kind !== 'window' },
      ],
    });
    expect(dock.checkTarget({ instance: 'terminal' }, { kind: 'float' })).toBe(false);
    expect(dock.checkTarget({ instance: 'terminal' }, { kind: 'edge', side: 'inline-start' })).toBe(false);
    applied(dock.dispatch(cmd.panel.open({ panelType: 'a', instance: 'a1', at: { kind: 'group', group: 'bottom' } })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'b', instance: 'b1', at: { kind: 'group', group: 'side' } })));
    expect(dock.checkTarget({ instance: 'b1' }, { kind: 'group', group: 'bottom' })).toBe(false);
    expect(dock.checkTarget({ instance: 'b1' }, { kind: 'window' })).toBe(false);
    expect(dock.dispatch(cmd.panel.move({ instance: 'b1', to: { kind: 'group', group: 'bottom' } }))).toMatchObject({ reason: 'invalid-target' });
  });

  it('moves a whole group into another', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.group.move({ group: 'side', to: { kind: 'group', group: 'bottom', index: 0 } })));
    const l = layoutOf(dock.state);
    expect(l.nodes['side']).toBeUndefined();
    expect(groupOf(l, 'explorer')?.id).toBe('bottom');
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });
});

describe('hiding and closing', () => {
  it('hides in place and shows again in the same group', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.hide({ instance: 'explorer' })));
    expect(panelNode(layoutOf(dock.state), 'explorer')?.hidden).toBe(true);
    expect(dock.visiblePanels()).toContain('outline');
    applied(dock.dispatch(cmd.panel.show({ instance: 'explorer' })));
    expect(groupOf(layoutOf(dock.state), 'explorer')?.id).toBe('side');
    expect(dock.visiblePanels()).toContain('explorer');
  });

  it('closing a panel that is not a document hides it', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.close({ instance: 'terminal' })));
    expect(dock.state.doc.instances.terminal).toBeDefined();
    expect(panelNode(layoutOf(dock.state), 'terminal')?.hidden).toBe(true);
  });

  it('closing a document waits for the panel and removes it', async () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd' })));
    let answer: (v: boolean) => void = () => {};
    dock.setBeforeClose(() => new Promise<boolean>((r) => (answer = r)));
    const r = dock.dispatch(cmd.panel.close({ instance: 'd' }));
    expect(r.status).toBe('pending');
    expect(dock.state.doc.instances.d).toBeDefined();
    applied(dock.dispatch(cmd.panel.activate({ instance: 'explorer' })));
    answer(true);
    const final = await (r as Extract<DispatchResult, { status: 'pending' }>).result;
    expect(final.status).toBe('applied');
    expect(dock.state.doc.instances.d).toBeUndefined();
  });

  it('a second close while the app decides asks nothing and gets the same answer', async () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd' })));
    let asked = 0;
    let answer: (v: boolean) => void = () => {};
    dock.setBeforeClose(() => {
      asked++;
      return new Promise<boolean>((r) => (answer = r));
    });
    const a = dock.dispatch(cmd.panel.close({ instance: 'd' })) as Extract<DispatchResult, { status: 'pending' }>;
    const b = dock.dispatch(cmd.panel.close({ instance: 'd' })) as Extract<DispatchResult, { status: 'pending' }>;
    expect([a.status, b.status, asked]).toEqual(['pending', 'pending', 1]);
    expect(b.result).toBe(a.result);
    answer(false);
    expect((await b.result).status).toBe('rejected');
    // Once answered, a new close asks again.
    dock.dispatch(cmd.panel.close({ instance: 'd' }));
    expect(asked).toBe(2);
  });

  it('single tab header and pinned tabs preference', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.group.singleTab({ group: 'side', on: true })));
    expect((layoutOf(dock.state).nodes.side as { singleTab?: boolean }).singleTab).toBe(true);
    expect(dock.dispatch(cmd.group.singleTab({ group: 'side', on: true })).status).toBe('rejected');
    applied(dock.dispatch(cmd.history.undo()));
    expect((layoutOf(dock.state).nodes.side as { singleTab?: boolean }).singleTab).toBeUndefined();
    expect(dock.prefs().pinnedTabs).toBe('row');
    applied(dock.dispatch(cmd.prefs.set({ prefs: { pinnedTabs: 'inline' } })));
    expect(dock.prefs().pinnedTabs).toBe('inline');
  });

  it('undoing a reset brings back the mark of a changed copy; undoing the first change takes it off', () => {
    const dock = createDock({ types: [{ id: 'a', name: 'A', single: true }, { id: 'b', name: 'B', single: true }], layouts: [{ id: 'main', main: build.split('inline', [1, build.tabs(['a'])], [1, build.tabs(['b'])]) }] });
    const mark = (): boolean => !!dock.state.doc.layouts['main']?.touched;
    dock.dispatch(cmd.panel.hide({ instance: 'a' }));
    expect(mark()).toBe(true);
    dock.dispatch(cmd.layout.reset());
    expect(mark()).toBe(false);
    dock.dispatch(cmd.history.undo());
    expect(mark()).toBe(true);
    dock.dispatch(cmd.history.undo());
    expect(mark()).toBe(false);
    dock.dispatch(cmd.history.redo());
    expect(mark()).toBe(true);
  });

  it('undo after closing a document does not bring it back', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd' })));
    applied(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } })));
    applied(dock.dispatch(cmd.panel.close({ instance: 'd' })));
    applied(dock.dispatch(cmd.history.undo()));
    const l = layoutOf(dock.state);
    expect(groupOf(l, 'explorer')?.id).toBe('side');
    expect(panelNode(l, 'd')).toBeUndefined();
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });
});

describe('lock', () => {
  it('rejects layout changes but lets tabs activate and documents open', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    expect(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'group', group: 'bottom' } }))).toMatchObject({ reason: 'locked' });
    expect(dock.targets({ instance: 'explorer' })).toEqual([]);
    applied(dock.dispatch(cmd.panel.activate({ instance: 'outline' })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd' })));
    expect(groupOf(layoutOf(dock.state), 'd')?.id).toBe('docs');
  });

  it('a locked group gets no new instances by default, but explicit moves still work', () => {
    const dock = makeDock({ layouts: [{ id: 'one', main: build.tabs(['explorer'], { id: 'g' }) }] });
    applied(dock.dispatch(cmd.group.lock({ group: 'g', locked: true })));
    applied(dock.dispatch(cmd.panel.open({ panelType: 'outline' })));
    expect(groupOf(layoutOf(dock.state), 'outline')?.id).not.toBe('g');
    expect(dock.dispatch(cmd.panel.open({ panelType: 'terminal', at: { kind: 'group', group: 'g' } }))).toMatchObject({ reason: 'locked-group' });
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'g' } })));
  });
});

describe('sizes and history steps', () => {
  it('materializes proportions on the first measurement, outside history', () => {
    const dock = makeDock({ width: 1200 });
    dock.setViewport({ width: 1200, height: 800 });
    const s = layoutOf(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.basis).toBe(1200);
    expect(s?.kind === 'split' && s.sizes).toEqual([300, 900]);
    expect(dock.history.canUndo()).toBe(false);
  });

  describe('after a layout with docked edges', () => {
    const plain = build.split('inline', [1, build.tabs(['explorer'], { id: 'p-side' })], [3, build.tabs([], { id: 'p-docs', role: 'documents' })]);
    const edged = build.split('inline', [1, build.tabs(['outline'], { id: 'e-side' })], [3, build.tabs([], { id: 'e-docs', role: 'documents' })]);
    const layouts = [
      { id: 'a', main: build.tabs(['terminal'], { id: 'a-main' }), edges: [{ side: 'inline-end' as const, node: build.tabs(['editor'], { id: 'a-end' }) }] },
      { id: 'b', main: plain },
      { id: 'c', main: edged, edges: [{ side: 'inline-end' as const, node: build.tabs(['editor'], { id: 'c-end' }) }] },
    ];
    const split = (dock: ReturnType<typeof makeDock>) => Object.values(layoutOf(dock.state).nodes).find((n) => n.kind === 'split' && n.parent === 'r:main');

    it('a layout without them shares the whole dock, not what the edges left', () => {
      const dock = makeDock({ layouts });
      dock.setViewport({ width: 1200, height: 800 });
      // The DOM layer measures the main root's own area, smaller with the edge.
      dock.measure('r:main', { inline: 900, block: 800 });
      applied(dock.dispatch(cmd.layout.switch({ layout: 'b' })));
      const s = split(dock);
      expect(s?.kind === 'split' && [s.basis, s.sizes]).toEqual([1200, [300, 900]]);
    });

    it('another one with edges waits for its own measurement', () => {
      const dock = makeDock({ layouts });
      dock.setViewport({ width: 1000, height: 800 });
      dock.measure('r:main', { inline: 1000, block: 800 });
      applied(dock.dispatch(cmd.layout.switch({ layout: 'c' })));
      // Neither the whole dock nor what layout a measured.
      expect(split(dock)).toMatchObject({ basis: null });
      dock.measure('r:main', { inline: 800, block: 600 });
      const s = split(dock);
      expect(s?.kind === 'split' && [s.basis, s.sizes]).toEqual([800, [200, 600]]);
    });
  });

  it('keeps the minimum of a type on the first measurement', () => {
    const main = build.split('inline', [1, build.tabs(['explorer'], { id: 'side' })], [9, build.tabs([], { id: 'docs', role: 'documents' })]);
    const dock = makeDock({ layouts: [{ id: 'narrow', main }] });
    // A tenth of 800 is 80; the side holds Explorer, whose minimum is 100.
    const root = layoutOf(dock.state).roots[0] as string;
    const split = Object.values(layoutOf(dock.state).nodes).find((n) => n.kind === 'split')?.id as string;
    expect(dock.sizes(root, { inline: 800, block: 600 }).get(split)).toEqual([100, 700]);
    dock.setViewport({ width: 800, height: 600 });
    const s = layoutOf(dock.state).nodes[split];
    expect(s?.kind === 'split' && s.sizes).toEqual([100, 700]);
  });

  it('grows within the minimum of its neighbours', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1200, height: 800 });
    applied(dock.dispatch(cmd.size.shrink({ node: 'side', by: 1000 })));
    const s = layoutOf(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.sizes[0]).toBe(100);
  });

  it('merges commands with the same key into one step until sealed', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1200, height: 800 });
    for (const x of [310, 320, 330]) applied(dock.dispatch(cmd.size.set({ split: 's:main', sizes: [x, 1200 - x] }), { merge: 'sep' }));
    dock.history.seal();
    applied(dock.dispatch(cmd.history.undo()));
    const s = layoutOf(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.sizes).toEqual([300, 900]);
    expect(dock.history.canUndo()).toBe(false);
  });

  it('collapses remembering the size and expands back', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1200, height: 800 });
    applied(dock.dispatch(cmd.size.collapse({ node: 'side' })));
    let s = layoutOf(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.sizes).toEqual([0, 1200]);
    applied(dock.dispatch(cmd.size.expand({ node: 'side' })));
    s = layoutOf(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.sizes).toEqual([300, 900]);
  });
});

describe('windows', () => {
  it('needs a gesture to open a separate window', () => {
    const dock = makeDock();
    const seen: string[] = [];
    dock.events.on('gestureRequired', (e) => seen.push(e.command));
    expect(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }))).toMatchObject({ reason: 'gesture' });
    expect(seen).toEqual(['window.detach']);
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    const roots = Object.values(layoutOf(dock.state).nodes).filter((n) => n.kind === 'root' && n.place.type === 'window');
    expect(roots).toHaveLength(1);
  });

  it('single tab and pinned tabs survive saving and loading', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    applied(dock.dispatch(cmd.group.singleTab({ group: 'side', on: true })));
    applied(dock.dispatch(cmd.prefs.set({ prefs: { pinnedTabs: 'inline' } })));
    await flush();
    const again = makeDock({ storage });
    await again.ready;
    expect(again.status).not.toBe('failed');
    expect((layoutOf(again.state).nodes.side as { singleTab?: boolean }).singleTab).toBe(true);
    expect(again.prefs().pinnedTabs).toBe('inline');
  });

  it('separate windows come back floating after a reload, ready to reopen', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    await flush();
    const again = makeDock({ storage });
    await again.ready;
    const re = again.reopenable();
    expect(re).toHaveLength(1);
    applied(again.dispatch(cmd.window.reopen({ root: re[0] as string }), { gesture: true }));
    expect(again.reopenable()).toHaveLength(0);
  });

  it('floats, raises and docks to an edge with peek', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' } })));
    applied(dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'block-end' })));
    applied(dock.dispatch(cmd.edge.autoHide({ group: 'bottom', autoHide: true })));
    expect(dock.visiblePanels()).not.toContain('terminal');
    applied(dock.dispatch(cmd.edge.peek({ group: 'bottom' })));
    expect(dock.visiblePanels()).toContain('terminal');
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });
});

describe('saving and loading', () => {
  it('saves grouped in a microtask and loads the same document', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    expect(dock.status).toBe('loading');
    expect(dock.dispatch(cmd.panel.hide({ instance: 'outline' }))).toMatchObject({ reason: 'loading' });
    await dock.ready;
    applied(dock.dispatch(cmd.panel.hide({ instance: 'outline' })));
    applied(dock.dispatch(cmd.panel.hide({ instance: 'terminal' })));
    await flush();
    expect(storage.saved).toHaveLength(1);
    const again = makeDock({ storage });
    await again.ready;
    expect(again.state.doc).toEqual(JSON.parse(JSON.stringify(dock.state.doc)));
  });

  it('does not save while a merged gesture is open', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    dock.setViewport({ width: 1200, height: 800 });
    await flush();
    const n = storage.saved.length;
    applied(dock.dispatch(cmd.size.set({ split: 's:main', sizes: [400, 800] }), { merge: 'drag' }));
    await flush();
    expect(storage.saved.length).toBe(n);
    dock.history.seal();
    await flush();
    expect(storage.saved.length).toBe(n + 1);
  });

  it('on a newer format: backs up, announces and loads the factory layout', async () => {
    const storage = memoryStorage({ format: 99, layouts: {}, instances: {} });
    const dock = makeDock({ storage });
    const failed: string[] = [];
    dock.events.on('loadFailed', (e) => failed.push(e.reason));
    const outcome = await dock.ready;
    expect(outcome).toEqual({ ok: false, reason: 'newer' });
    expect(failed).toEqual(['newer']);
    expect(storage.kept).toHaveLength(1);
    expect(dock.state.view.layout).toBe('desktop');
    await flush();
    expect(storage.saved).toHaveLength(0);
  });

  it('runs the app migration chain', async () => {
    const storage = memoryStorage();
    const first = makeDock({ storage });
    await first.ready;
    applied(first.dispatch(cmd.panel.hide({ instance: 'outline' })));
    await flush();
    const seen: number[] = [];
    const second = makeDock({
      storage,
      appVersion: 2,
      migrations: { 1: (doc) => (seen.push(doc.appVersion), doc) },
    });
    await second.ready;
    expect(seen).toEqual([1]);
    expect(second.state.doc.appVersion).toBe(2);
  });

  it('replaces untouched factory copies of an older version and keeps touched ones', async () => {
    const storage = memoryStorage();
    const first = makeDock({ storage });
    await first.ready;
    applied(first.dispatch(cmd.layout.switch({ layout: 'mobile' })));
    applied(first.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    applied(first.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'bottom' } })));
    await flush();
    const v2 = (f: typeof DESKTOP) => ({ ...f, version: 2, main: build.tabs(['explorer', 'outline', 'terminal'], { id: 'new' }) });
    const second = makeDock({ storage, layouts: [v2(DESKTOP), v2(MOBILE)] });
    await second.ready;
    expect(second.state.doc.layouts.desktop?.nodes['new']).toBeUndefined();
    expect(second.state.doc.layouts.mobile?.nodes['new']).toBeDefined();
  });

  it('imports a layout as an own one, keeping history, through the same checks', () => {
    const dock = makeDock();
    const file = JSON.parse(JSON.stringify(dock.exportLayout()));
    applied(dock.dispatch(cmd.panel.hide({ instance: 'outline' })));
    applied(dock.dispatch(cmd.layout.import({ document: file })));
    const id = dock.state.view.layout;
    expect(id).not.toBe('desktop');
    expect(dock.state.doc.layouts[id]?.origin).toBeUndefined();
    expect(dock.layoutName(id)).toBe('Imported layout');
    expect(panelNode(layoutOf(dock.state), 'outline')?.hidden).toBeUndefined();
    // History is per layout: the new one has none, the one before keeps its own.
    expect(dock.history.canUndo()).toBe(false);
    applied(dock.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    expect(dock.history.canUndo()).toBe(true);
    expect(dock.dispatch(cmd.layout.import({ document: { nope: true } }))).toMatchObject({ status: 'rejected' });
  });
});

describe('types', () => {
  it('migrates instance state when the type registers, and marks failures unknown', async () => {
    const types = TYPES.filter((t) => t.id !== 'editor');
    // Simulate a saved instance of an unregistered type with old state.
    const doc = JSON.parse(JSON.stringify(makeDock({ types }).exportDocument()));
    doc.instances.d1 = { type: 'editor', state: { v: 1 }, stateVersion: 1 };
    doc.instances.d2 = { type: 'editor', state: 'bad', stateVersion: 1 };
    const dock = makeDock({ types, storage: memoryStorage(doc) });
    expect(await dock.ready).toMatchObject({ ok: true });
    const failures: string[] = [];
    dock.events.on('migrationFailed', (e) => failures.push(e.instance));
    dock.registerType({
      id: 'editor',
      name: 'Editor',
      document: true,
      version: 2,
      migrations: {
        1: (s) => {
          if (typeof s !== 'object') throw new Error('bad');
          return { ...(s as object), v: 2 };
        },
      },
    });
    expect(dock.state.doc.instances.d1).toMatchObject({ state: { v: 2 }, stateVersion: 2 });
    expect(failures).toEqual(['d2']);
    expect(dock.state.doc.instances.d2?.migrationFailed).toBe(true);
    // The migrated document now has a place; the failed one stays unplaced.
    expect(groupOf(layoutOf(dock.state), 'd1')?.id).toBe('docs');
    expect(panelNode(layoutOf(dock.state), 'd2')).toBeUndefined();
    applied(dock.dispatch(cmd.panel.removeUnknown({ instance: 'd2' })));
  });

  it('unknown panels are kept and hidden until registered', () => {
    const dock = makeDock({ types: TYPES.filter((t) => t.id !== 'terminal') });
    expect(dock.state.doc.instances.terminal).toBeDefined();
    expect(dock.visiblePanels()).not.toContain('terminal');
    const off = dock.registerType({ id: 'terminal', name: 'Terminal', single: true });
    expect(dock.visiblePanels()).toContain('terminal');
    off();
    expect(dock.visiblePanels()).not.toContain('terminal');
  });
});

describe('layouts and widths', () => {
  it('switches layout by width and places open documents there', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd' })));
    const notes: string[] = [];
    dock.events.on('announce', (a) => notes.push(a.key));
    dock.setViewport({ width: 500 });
    expect(dock.state.view.layout).toBe('mobile');
    expect(notes).toContain('layout.byWidth');
    expect(groupOf(layoutOf(dock.state), 'd')?.id).toBe('m');
  });

  it('saves as own layout, renames it and removes it', () => {
    const dock = makeDock();
    const r = applied(dock.dispatch(cmd.layout.saveAs({ name: 'Mine' })));
    const id = dock.state.view.layout;
    expect(r.announce.key).toBe('layout.saveAs');
    expect(dock.state.doc.layouts[id]?.origin).toBeUndefined();
    applied(dock.dispatch(cmd.layout.rename({ layout: id, name: 'Mine 2' })));
    expect(dock.dispatch(cmd.layout.rename({ layout: 'desktop', name: 'x' }))).toMatchObject({ reason: 'not-allowed' });
    applied(dock.dispatch(cmd.layout.remove({ layout: id })));
    expect(dock.state.view.layout).toBe('desktop');
  });

  it('reset gives back the factory layout and can be undone', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'bottom' } })));
    expect(layoutOf(dock.state).touched).toBe(true);
    applied(dock.dispatch(cmd.layout.reset()));
    expect(groupOf(layoutOf(dock.state), 'outline')?.id).toBe('side');
    expect(layoutOf(dock.state).touched).toBeUndefined();
    applied(dock.dispatch(cmd.history.undo()));
    expect(groupOf(layoutOf(dock.state), 'outline')?.id).toBe('bottom');
  });

  it('keeps only preference differences', () => {
    const dock = makeDock({ prefs: { peekOnHover: true } });
    applied(dock.dispatch(cmd.prefs.set({ prefs: { peekOnHover: true, dimUnfocused: true } })));
    expect(dock.state.doc.prefs).toEqual({ dimUnfocused: true });
    expect(dock.prefs().peekOnHover).toBe(true);
  });
});

describe('navigation', () => {
  it('F6 walks groups in reading order and wraps', () => {
    const dock = makeDock();
    const a = applied(dock.dispatch(cmd.focus.nextGroup()));
    expect(a.announce).toMatchObject({ key: 'focus.nextGroup', params: { group: 'side', level: 0 } });
    applied(dock.dispatch(cmd.focus.nextGroup()));
    expect(dock.state.view.activeGroup).toBe('docs');
    applied(dock.dispatch(cmd.focus.nextGroup()));
    expect(dock.state.view.activeGroup).toBe('bottom');
    applied(dock.dispatch(cmd.focus.nextGroup()));
    expect(dock.state.view.activeGroup).toBe('side');
  });

  it('goes to tab N and to the next tab', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.group.tab({ group: 'side', index: 1 })));
    expect(layoutOf(dock.state).active.side).toBe('outline');
    applied(dock.dispatch(cmd.group.nextTab({ group: 'side' })));
    expect(layoutOf(dock.state).active.side).toBe('explorer');
  });

  it('finds neighbours from the model', () => {
    const dock = makeDock();
    // The empty documents zone is the first shown group on that side.
    expect(dock.neighbor('side', 'inline', 'end')).toBe('docs');
    expect(dock.neighbor('bottom', 'inline', 'start')).toBe('side');
    expect(dock.neighbor('side', 'inline', 'start')).toBe(null);
  });
});

describe('nested docks', () => {
  it('reads nested groups after their host and refuses a host inside its own dock', () => {
    const dock = makeDock({
      layouts: [
        {
          id: 'n',
          main: build.split('inline', [1, build.tabs(['host'], { id: 'outer' })], [1, build.tabs(['explorer'], { id: 'other' })]),
          nested: [{ host: 'host', node: build.tabs(['outline'], { id: 'inner' }) }],
        },
      ],
    });
    expect(dock.readingOrder()).toEqual([
      { group: 'outer', level: 0 },
      { group: 'inner', level: 1 },
      { group: 'other', level: 0 },
    ]);
    expect(dock.checkTarget({ instance: 'host' }, { kind: 'group', group: 'inner' })).toBe(false);
    expect(dock.checkTarget({ instance: 'explorer' }, { kind: 'group', group: 'inner' })).toBe(true);
  });
});

describe('board', () => {
  it('moves a widget and pushes the overlapping one down', () => {
    const dock = makeDock({
      layouts: [
        {
          id: 'b',
          main: build.grid(
            12,
            [{ col: 0, row: 0, cols: 6, rows: 2 }, build.tabs(['explorer'], { id: 'w1' })],
            [{ col: 6, row: 0, cols: 6, rows: 2 }, build.tabs(['outline'], { id: 'w2' })],
          ),
        },
      ],
      presentations: [{ id: 'board', containers: ['grid', 'tabs'] }],
    });
    applied(dock.dispatch(cmd.grid.move({ node: 'w1', col: 4, row: 0 })));
    const g = layoutOf(dock.state).nodes['x:main'];
    expect(g?.kind === 'grid' && g.cells).toEqual([
      { col: 4, row: 0, cols: 6, rows: 2 },
      { col: 6, row: 2, cols: 6, rows: 2 },
    ]);
  });
});

describe('partial save', () => {
  it('restores into the nearest surviving ancestor and announces where', () => {
    const dock = makeDock();
    const part = dock.exportPanels(['terminal']);
    applied(dock.dispatch(cmd.panel.move({ instance: 'terminal', to: { kind: 'group', group: 'side' } })));
    const notes: unknown[] = [];
    dock.events.on('announce', (a) => a.key === 'restore.placed' && notes.push(a.params));
    const placed = dock.restorePanels(part);
    expect(placed).toHaveLength(1);
    expect(notes).toHaveLength(1);
    expect(checkDocument(dock.state.doc)).toEqual([]);
    expect(groupOf(layoutOf(dock.state), 'terminal')?.id).not.toBe('side');
  });
});

describe('methods and instance state', () => {
  it('has a method per catalog entry that dispatches it', () => {
    const dock = makeDock();
    applied(dock.commands.panel.hide({ instance: 'outline' }));
    expect(panelNode(layoutOf(dock.state), 'outline')?.hidden).toBe(true);
    expect(dock.commands.history.undo().status).toBe('applied');
    expect(dock.commands.window.detach({ what: { instance: 'outline' } }, { gesture: true }).status).toBe('applied');
  });

  it('updates instance state outside history, also when locked, and saves it', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    await flush();
    const n = storage.saved.length;
    const couldUndo = dock.history.canUndo();
    expect(dock.setInstanceState('terminal', { cwd: '/' })).toBe(true);
    expect(dock.state.doc.instances.terminal?.state).toEqual({ cwd: '/' });
    expect(dock.history.canUndo()).toBe(couldUndo);
    await flush();
    expect(storage.saved.length).toBe(n + 1);
    expect(dock.setInstanceState('nope', 1)).toBe(false);
  });
});

describe('maximized group', () => {
  it('F6 walks only the maximized group of its root', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.group.maximize({ group: 'bottom' })));
    expect(dock.readingOrder().map((g) => g.group)).toEqual(['bottom']);
  });

  it('focus mode covers like maximizing the active group: F6 and visible panels', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.focus.group({ group: 'bottom' })));
    applied(dock.dispatch(cmd.group.focusMode({ on: true })));
    expect(coverOf(dock.state, 'r:main')).toBe('bottom');
    expect(dock.readingOrder().map((g) => g.group)).toEqual(['bottom']);
    const bottom = activeLayout(dock.state).active.bottom;
    expect(dock.visiblePanels()).toEqual(bottom === undefined ? [] : [bottom]);
    applied(dock.dispatch(cmd.group.focusMode({ on: false })));
    expect(coverOf(dock.state, 'r:main')).toBeUndefined();
    expect(dock.readingOrder().length).toBeGreaterThan(1);
  });
});
