// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { activeLayout, buildLayout, checkDocument, checkLayout, cmd, loadDocument, type Layout, type LayoutNode } from '../src/index.ts';
import golden from '../fixtures/format-1.json' with { type: 'json' };
import { DESKTOP, flush, makeDock, memoryStorage } from './helpers.ts';

const base = (): Layout => buildLayout(DESKTOP).layout;
const withNodes = (l: Layout, edit: (n: Record<string, LayoutNode>) => void): Layout => {
  const nodes = { ...l.nodes } as Record<string, LayoutNode>;
  edit(nodes);
  return { ...l, nodes };
};

describe('checks catch what they must', () => {
  it('accepts a good layout', () => {
    expect(checkLayout(base())).toEqual([]);
  });

  it('finds an orphan', () => {
    const l = withNodes(base(), (n) => {
      n.lost = { kind: 'tabs', id: 'lost', parent: 'nowhere', children: [] };
    });
    expect(checkLayout(l).some((p) => p.includes('orphan node lost'))).toBe(true);
  });

  it('finds a cycle', () => {
    const l = withNodes(base(), (n) => {
      const s = n['s:main.1'] as Extract<LayoutNode, { kind: 'split' }>;
      n['s:main.1'] = { ...s, children: [...s.children, 's:main'], sizes: [...s.sizes, 1] };
    });
    expect(checkLayout(l).some((p) => p.includes('cycle') || p.includes('reached twice'))).toBe(true);
  });

  it('finds an instance placed twice', () => {
    const l = withNodes(base(), (n) => {
      const g = n.bottom as Extract<LayoutNode, { kind: 'tabs' }>;
      n['p:dup'] = { kind: 'panel', id: 'p:dup', parent: 'bottom', instance: 'explorer' };
      n.bottom = { ...g, children: [...g.children, 'p:dup'] };
    });
    expect(checkLayout(l)).toContain('instance explorer placed twice');
  });

  it('finds a child kind not admitted', () => {
    const l = withNodes(base(), (n) => {
      const g = n.bottom as Extract<LayoutNode, { kind: 'tabs' }>;
      n['x'] = { kind: 'tabs', id: 'x', parent: 'bottom', children: [] };
      n.bottom = { ...g, children: [...g.children, 'x'] };
    });
    expect(checkLayout(l).some((p) => p.includes('cannot hold tabs'))).toBe(true);
  });

  it('finds sizes that do not match the children', () => {
    const l = withNodes(base(), (n) => {
      const s = n['s:main'] as Extract<LayoutNode, { kind: 'split' }>;
      n['s:main'] = { ...s, sizes: [1] };
    });
    expect(checkLayout(l)).toContain('split s:main sizes do not match children');
  });

  it('finds an active tab outside its group', () => {
    const l = { ...base(), active: { side: 'terminal' } };
    expect(checkLayout(l)).toContain('active terminal is not in group side');
  });

  it('finds a document whose panels are not in the instance table', () => {
    const dock = makeDock();
    const doc = { ...dock.exportDocument(), instances: {} };
    expect(checkDocument(doc).some((p) => p.includes('unknown instance'))).toBe(true);
  });
});

describe('saved format 1', () => {
  it('the golden document still loads unchanged', () => {
    const raw = JSON.parse(JSON.stringify(golden));
    const dock = makeDock();
    const r = dock.dispatch(cmd.layout.import({ document: raw }));
    expect(r.status).toBe('applied');
    expect(dock.state.doc.instances.doc1).toMatchObject({ type: 'editor', state: { path: 'a.txt' } });
    expect(dock.prefs().dimUnfocused).toBe(true);
  });

  it('loadDocument refuses shapes that are not a document', () => {
    const dock = makeDock();
    const env = { types: new Map(), presentations: new Map(), factories: new Map([[DESKTOP.id, DESKTOP]]), prefDefaults: dock.prefs(), widths: [], ids: () => 'x' };
    expect(loadDocument(null, {}, env)).toEqual({ ok: false, reason: 'invalid' });
    expect(loadDocument({ format: 2, layouts: {}, instances: {} }, {}, env)).toEqual({ ok: false, reason: 'newer' });
  });
});

describe('storage failures never overwrite what was saved', () => {
  it('a read error holds saving until a good import', async () => {
    const storage = memoryStorage();
    storage.load = async () => {
      throw new Error('disk');
    };
    const dock = makeDock({ storage });
    await dock.ready;
    expect(dock.status).toBe('failed');
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await flush();
    expect(storage.saved).toHaveLength(0);
    dock.dispatch(cmd.layout.import({ document: JSON.parse(JSON.stringify(dock.exportDocument())) }));
    await flush();
    expect(dock.status).toBe('ready');
    expect(storage.saved).toHaveLength(1);
  });

  it('a failed backup holds saving', async () => {
    const storage = memoryStorage({ format: 99, layouts: {}, instances: {} });
    storage.backup = async () => {
      throw new Error('full');
    };
    const dock = makeDock({ storage });
    await dock.ready;
    expect(dock.status).toBe('failed');
    dock.dispatch(cmd.panel.hide({ instance: 'outline' }));
    await flush();
    expect(storage.saved).toHaveLength(0);
  });
});

describe('proportions and px never mix', () => {
  it('an unmeasured imported layout gets px before resizing', () => {
    const fresh = JSON.parse(JSON.stringify(makeDock().exportDocument()));
    const dock = makeDock();
    dock.setViewport({ width: 1200, height: 800 });
    dock.dispatch(cmd.layout.import({ document: fresh }));
    const s = activeLayout(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.basis).toBe(1200);
    dock.dispatch(cmd.size.grow({ node: 'side', by: 50 }));
    const t = activeLayout(dock.state).nodes['s:main'];
    expect(t?.kind === 'split' && t.sizes).toEqual([350, 850]);
  });

  it('a collapse before measuring expands back to px', () => {
    const dock = makeDock();
    dock.dispatch(cmd.size.collapse({ node: 'side' }));
    dock.setViewport({ width: 1200, height: 800 });
    dock.dispatch(cmd.size.expand({ node: 'side' }));
    const s = activeLayout(dock.state).nodes['s:main'];
    expect(s?.kind === 'split' && s.sizes).toEqual([300, 900]);
  });

  it('edge roots measured by the DOM layer get px', () => {
    const dock = makeDock();
    dock.dispatch(cmd.edge.dock({ group: 'side', side: 'inline-start' }));
    dock.dispatch(cmd.edge.dock({ group: 'bottom', side: 'inline-start' }));
    const edge = Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'root' && n.place.type === 'edge');
    dock.measure(edge?.id as string, { inline: 300, block: 600 });
    const split = Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'split' && n.parent === edge?.id);
    expect(split?.kind === 'split' && split.basis).toBe(600);
  });
});

describe('undo within a gesture', () => {
  const kinds = (dock: ReturnType<typeof makeDock>): string[] =>
    Object.values(activeLayout(dock.state).nodes).flatMap((r) => (r.kind === 'root' ? [r.place.type] : []));

  it('opens one window that is not open now, and keeps open the ones that are', () => {
    const dock = makeDock();
    dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true });
    dock.dispatch(cmd.window.detach({ what: { instance: 'terminal' } }), { gesture: true });
    dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'float' } }));
    // Unrelated undo without a gesture: both windows stay open.
    dock.dispatch(cmd.history.undo());
    expect(kinds(dock).filter((k) => k === 'window')).toHaveLength(2);
    const roots = Object.values(activeLayout(dock.state).nodes).filter((n) => n.kind === 'root' && n.place.type === 'window');
    for (const r of roots) dock.dispatch(cmd.window.attach({ root: r.id }));
    expect(kinds(dock).filter((k) => k === 'window')).toHaveLength(0);
    // Undoing the last return within a gesture opens that one window again.
    const pending = dock.historyWindow('undo');
    expect(pending).toBe(roots[1]?.id);
    dock.dispatch(cmd.history.undo(), { gesture: true });
    expect(kinds(dock).filter((k) => k === 'window')).toHaveLength(1);
    // Without a gesture, the other comes back floating, ready to reopen.
    expect(dock.historyWindow('undo')).toBe(roots[0]?.id);
    dock.dispatch(cmd.history.undo());
    expect(kinds(dock).filter((k) => k === 'window')).toHaveLength(1);
    expect(dock.reopenable()).toEqual([roots[0]?.id]);
  });
});

describe('empty documents zone', () => {
  it('keeps its space when sizes are resolved', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1000, height: 600 });
    const r = dock.sizes('r:main', { inline: 1000, block: 600 });
    expect(r.get('s:main.1')).toEqual([450, 150]);
  });
});
