// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  build,
  checkDocument,
  cmd,
  conflicts,
  groupOf,
  mergeDocuments,
  mergeExternal,
  panelNode,
  type Announcement,
  type DispatchResult,
  type DockDocument,
  type PanelType,
  type StorageAdapter,
} from '../src/index.ts';
import { DESKTOP, flush, makeDock, memoryStorage, MOBILE, TYPES } from './helpers.ts';

const applied = (r: DispatchResult) => {
  if (r.status !== 'applied') throw new Error(`not applied: ${JSON.stringify(r)}`);
  return r;
};
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

// A type with many instances, to see ids that clash.
const NOTE: PanelType = { id: 'note', name: 'Note' };
const WITH_NOTE = [...TYPES, NOTE];

describe('exporting a layout', () => {
  it('holds the active layout only, as an own one, without documents', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'd1' })));
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' })));
    const file = dock.exportLayout();
    expect(file.order).toHaveLength(1);
    const l = file.layouts[file.order[0] as string];
    expect(l?.name).toBe('Podcast');
    expect(l?.origin).toBeUndefined();
    expect(file.instances.d1).toBeUndefined();
    expect(Object.values(l?.nodes ?? {}).some((n) => n.kind === 'panel' && n.instance === 'd1')).toBe(false);
    expect(file.instances.explorer).toBeDefined();
    expect(file.prefs).toEqual({});
    expect(checkDocument(file)).toEqual([]);
  });

  it('a document hosting a dock leaves with its dock, and the file passes the checks', () => {
    const types: PanelType[] = [
      ...TYPES,
      { id: 'tool', name: 'Tool', single: true },
      { id: 'project', name: 'Project', document: true, hostsDock: true, nested: { node: build.tabs(['tool'], { id: 'b' }) } },
    ];
    const dock = makeDock({ types });
    applied(dock.dispatch(cmd.panel.open({ panelType: 'project', instance: 'q1' })));
    expect(dock.hostOf('tool')).toBe('q1');
    const file = dock.exportLayout();
    expect(file.instances.q1).toBeUndefined();
    const l = file.layouts[file.order[0] as string];
    expect(Object.values(l?.nodes ?? {}).some((n) => n.kind === 'root' && n.place.type === 'nested')).toBe(false);
    expect(checkDocument(file)).toEqual([]);
  });

  it('a factory copy keeps its origin, and imports under the local factory name', () => {
    const named = [{ ...DESKTOP, name: () => lang }, MOBILE];
    let lang = 'Escritorio';
    const src = makeDock({ layouts: named });
    const file = copy(src.exportLayout());
    const l = file.layouts[file.order[0] as string];
    expect(l?.name).toBeUndefined();
    expect(l?.origin?.factory).toBe('desktop');
    lang = 'Desktop';
    const dock = makeDock({ layouts: named });
    applied(dock.dispatch(cmd.layout.import({ document: file })));
    expect(dock.state.doc.layouts[dock.state.view.layout]?.origin).toBeUndefined();
    expect(dock.layoutName(dock.state.view.layout)).toBe('Desktop (2)');
  });

  it('passes each state through exportState, which may drop it', () => {
    const dock = makeDock({ types: WITH_NOTE });
    applied(dock.dispatch(cmd.panel.open({ panelType: 'note', instance: 'k1', at: { kind: 'group', group: 'bottom' } })));
    dock.setInstanceState('k1', { secret: 'x', text: 'hi' });
    const file = dock.exportLayout((_id, _type, s) => ({ text: (s as { text: string }).text }));
    expect(file.instances.k1?.state).toEqual({ text: 'hi' });
    const dropped = dock.exportLayout(() => undefined);
    expect(dropped.instances.k1 && 'state' in dropped.instances.k1).toBe(false);
  });
});

describe('importing a layout', () => {
  it('adds it as an own layout with a free name, outside history, prefs untouched', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' })));
    const file = copy(dock.exportLayout());
    applied(dock.dispatch(cmd.prefs.set({ prefs: { dimUnfocused: true } })));
    const before = dock.state.doc.order.length;
    const seen: Announcement[] = [];
    dock.events.on('announce', (a) => seen.push(a));
    applied(dock.dispatch(cmd.layout.import({ document: file })));
    const id = dock.state.view.layout;
    expect(dock.state.doc.order).toHaveLength(before + 1);
    expect(dock.layoutName(id)).toBe('Podcast (2)');
    expect(dock.prefs().dimUnfocused).toBe(true);
    expect(seen[0]).toEqual({ key: 'layout.import', params: { layout: id, value: 'Podcast (2)' } });
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('names a layout with no name from the fallback given', () => {
    const dock = makeDock();
    const file = copy(dock.exportLayout());
    applied(dock.dispatch(cmd.layout.import({ document: file, name: 'Disposición importada' })));
    expect(dock.layoutName(dock.state.view.layout)).toBe('Disposición importada');
  });

  it('renames instances whose ids clash, everywhere; a single type keeps the one here', () => {
    const src = makeDock({ types: WITH_NOTE });
    applied(src.dispatch(cmd.panel.open({ panelType: 'note', instance: 'k1', at: { kind: 'group', group: 'bottom' } })));
    src.setInstanceState('k1', { from: 'file' });
    const file = copy(src.exportLayout());
    const dock = makeDock({ types: WITH_NOTE });
    applied(dock.dispatch(cmd.panel.open({ panelType: 'note', instance: 'k1', at: { kind: 'group', group: 'side' } })));
    dock.setInstanceState('k1', { from: 'here' });
    dock.setInstanceState('explorer', { mine: true });
    applied(dock.dispatch(cmd.layout.import({ document: file })));
    const l = activeLayout(dock.state);
    // The file's k1 came in under another id, with its state; the local k1 is as it was.
    const notes = Object.values(l.nodes).flatMap((n) => (n.kind === 'panel' && dock.state.doc.instances[n.instance]?.type === 'note' ? [n.instance] : []));
    expect(notes).toHaveLength(1);
    expect(notes[0]).not.toBe('k1');
    expect(dock.state.doc.instances[notes[0] as string]?.state).toEqual({ from: 'file' });
    expect(dock.state.doc.instances.k1?.state).toEqual({ from: 'here' });
    expect(panelNode(l, 'explorer')).toBeDefined();
    expect(dock.state.doc.instances.explorer?.state).toEqual({ mine: true });
    expect(checkDocument(dock.state.doc)).toEqual([]);
  });

  it('refuses a newer file, one that is not a layout and one with a presentation missing here', () => {
    const dock = makeDock();
    const failed: string[] = [];
    dock.events.on('importFailed', (e) => failed.push(e.reason));
    const file = copy(dock.exportLayout()) as DockDocument & { format: number };
    expect(dock.dispatch(cmd.layout.import({ document: { ...file, format: 99 } }))).toMatchObject({ status: 'rejected' });
    expect(dock.dispatch(cmd.layout.import({ document: [] }))).toMatchObject({ status: 'rejected' });
    const odd = copy(file);
    const l = odd.layouts[odd.order[0] as string] as { nodes: Record<string, { kind: string; presentation?: string }> };
    for (const n of Object.values(l.nodes)) if (n.kind === 'root') n.presentation = 'theatre';
    expect(dock.dispatch(cmd.layout.import({ document: odd }))).toMatchObject({ status: 'rejected' });
    expect(failed).toEqual(['newer', 'invalid', 'presentation']);
    expect(dock.state.view.layout).toBe('desktop');
  });

  it('moves a panel its type no longer allows where it is, and announces it', () => {
    const loose: PanelType[] = [...TYPES, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    const src = makeDock({ types: loose });
    applied(src.dispatch(cmd.panel.open({ panelType: 'a', instance: 'a1', at: { kind: 'group', group: 'bottom' } })));
    applied(src.dispatch(cmd.panel.open({ panelType: 'b', instance: 'b1', at: { kind: 'group', group: 'bottom' } })));
    const file = copy(src.exportLayout());
    const strict: PanelType[] = [...TYPES, { id: 'a', name: 'A', tags: { group: ['x'] } }, { id: 'b', name: 'B', tags: { group: ['y'] } }];
    const dock = makeDock({ types: strict });
    const placed: Announcement[] = [];
    dock.events.on('announce', (a) => a.key === 'restore.placed' && placed.push(a));
    applied(dock.dispatch(cmd.layout.import({ document: file })));
    const l = activeLayout(dock.state);
    expect(groupOf(l, 'a1')?.id).not.toBe(groupOf(l, 'b1')?.id);
    expect(placed).toHaveLength(1);
  });
});

describe('loading applies the type rules too', () => {
  it('a panel saved where its type now refuses goes where new panels go', async () => {
    const loose: PanelType[] = [...TYPES, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    const src = makeDock({ types: loose });
    applied(src.dispatch(cmd.panel.open({ panelType: 'a', instance: 'a1', at: { kind: 'group', group: 'bottom' } })));
    applied(src.dispatch(cmd.panel.open({ panelType: 'b', instance: 'b1', at: { kind: 'group', group: 'bottom' } })));
    const strict: PanelType[] = [...TYPES, { id: 'a', name: 'A', tags: { group: ['x'] } }, { id: 'b', name: 'B', tags: { group: ['y'] } }];
    const dock = makeDock({ types: strict, storage: memoryStorage(copy(src.exportDocument())) });
    const placed: Announcement[] = [];
    dock.events.on('announce', (a) => a.key === 'restore.placed' && placed.push(a));
    expect(await dock.ready).toMatchObject({ ok: true });
    const l = activeLayout(dock.state);
    expect(groupOf(l, 'a1')?.id).not.toBe(groupOf(l, 'b1')?.id);
    expect(placed).toHaveLength(1);
  });

  it('and so does a layout when it comes on screen', async () => {
    const loose: PanelType[] = [...TYPES, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    const src = makeDock({ types: loose });
    applied(src.dispatch(cmd.layout.switch({ layout: 'mobile' })));
    applied(src.dispatch(cmd.panel.open({ panelType: 'a', instance: 'a1', at: { kind: 'group', group: 'm' } })));
    applied(src.dispatch(cmd.panel.open({ panelType: 'b', instance: 'b1', at: { kind: 'group', group: 'm' } })));
    applied(src.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    const strict: PanelType[] = [...TYPES, { id: 'a', name: 'A', tags: { group: ['x'] } }, { id: 'b', name: 'B', tags: { group: ['y'] } }];
    const dock = makeDock({ types: strict, storage: memoryStorage(copy(src.exportDocument())) });
    await dock.ready;
    const placed: Announcement[] = [];
    dock.events.on('announce', (a) => a.key === 'restore.placed' && placed.push(a));
    applied(dock.dispatch(cmd.layout.switch({ layout: 'mobile' })));
    const l = activeLayout(dock.state);
    expect(groupOf(l, 'a1')?.id).not.toBe(groupOf(l, 'b1')?.id);
    expect(placed).toHaveLength(1);
  });
});

describe('save as, replacing', () => {
  it('keeps the id of the own layout it replaces', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' })));
    const id = dock.state.view.layout;
    applied(dock.dispatch(cmd.panel.hide({ instance: 'terminal' })));
    applied(dock.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Podcast', replace: id })));
    expect(dock.state.view.layout).toBe(id);
    expect(dock.state.doc.order.filter((x) => x === id)).toHaveLength(1);
    expect(panelNode(activeLayout(dock.state), 'terminal')?.hidden).toBeUndefined();
  });

  it('never replaces a factory layout', () => {
    const dock = makeDock();
    expect(dock.dispatch(cmd.layout.saveAs({ name: 'X', replace: 'desktop' }))).toMatchObject({ status: 'rejected', reason: 'not-allowed' });
  });

  it('refuses a factory name and a taken own name, without case or outer spaces', () => {
    const dock = makeDock({ layouts: [{ ...DESKTOP, name: 'Mixing' }, MOBILE] });
    expect(dock.dispatch(cmd.layout.saveAs({ name: ' mixing ' }))).toMatchObject({ status: 'rejected', reason: 'invalid', detail: 'factory-name' });
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Podcast' })));
    const id = dock.state.view.layout;
    expect(dock.dispatch(cmd.layout.saveAs({ name: 'PODCAST' }))).toMatchObject({ status: 'rejected', detail: 'name-taken' });
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'PODCAST', replace: id })));
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Live' })));
    expect(dock.dispatch(cmd.layout.rename({ layout: dock.state.view.layout, name: 'podcast' }))).toMatchObject({ detail: 'name-taken' });
    expect(dock.dispatch(cmd.layout.rename({ layout: dock.state.view.layout, name: 'Mixing' }))).toMatchObject({ detail: 'factory-name' });
  });
});

describe('persistent storage', () => {
  const asking = () => {
    const s = memoryStorage();
    const calls: string[] = [];
    const st: StorageAdapter = {
      ...s,
      async persisted() {
        calls.push('persisted');
        return false;
      },
      async persist() {
        calls.push('persist');
        return true;
      },
    };
    return { st, calls };
  };

  it('is asked the first time an own layout is saved, not at load, and once', async () => {
    const { st, calls } = asking();
    const dock = makeDock({ storage: st });
    await dock.ready;
    const answers: boolean[] = [];
    dock.events.on('persisted', (e) => answers.push(e.granted));
    expect(calls).not.toContain('persist');
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'A' })));
    await flush();
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'B' })));
    await flush();
    expect(calls.filter((c) => c === 'persist')).toHaveLength(1);
    expect(answers).toEqual([true]);
  });

  it('is asked on import, and on request', async () => {
    const { st, calls } = asking();
    const dock = makeDock({ storage: st });
    await dock.ready;
    applied(dock.dispatch(cmd.layout.import({ document: copy(dock.exportLayout()) })));
    await flush();
    expect(await dock.requestPersistence()).toBe(true);
    expect(calls.filter((c) => c === 'persist')).toHaveLength(2);
  });
});

describe('another tab saved', () => {
  it('takes its layouts, names and prefs, and keeps the layout shown here', () => {
    const a = makeDock();
    applied(a.dispatch(cmd.layout.saveAs({ name: 'Mine' })));
    const shown = a.state.view.layout;
    applied(a.dispatch(cmd.panel.hide({ instance: 'terminal' })));
    const b = makeDock({ ids: () => `b${Math.random()}` });
    applied(b.dispatch(cmd.layout.saveAs({ name: 'Theirs' })));
    applied(b.dispatch(cmd.prefs.set({ prefs: { peekDelay: 900 } })));
    const merged = mergeExternal(a.state, b.state.doc);
    expect(merged.view.layout).toBe(shown);
    expect(merged.doc.layouts[shown]).toBe(a.state.doc.layouts[shown]);
    expect(Object.values(merged.doc.layouts).some((l) => l.name === 'Theirs')).toBe(true);
    expect(merged.doc.prefs).toEqual(b.state.doc.prefs);
    expect(checkDocument(merged.doc)).toEqual([]);
  });

  it('through the adapter: merged outside history; a layout removed there goes once this tab switches away', async () => {
    let changed: (() => void) | undefined;
    const store = memoryStorage();
    const st: StorageAdapter = { ...store, load: () => store.load(), save: (d) => store.save(d), watch: (fn) => ((changed = fn), () => (changed = undefined)) };
    const dock = makeDock({ storage: st });
    await dock.ready;
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Mine' })));
    await flush();
    const mine = dock.state.view.layout;
    // The other tab removes it and saves.
    const other = copy(store.value) as DockDocument & { layouts: Record<string, unknown>; order: string[]; byWidth: Record<string, string> };
    delete other.layouts[mine];
    other.order = other.order.filter((x) => x !== mine);
    for (const [w, id] of Object.entries(other.byWidth)) if (id === mine) delete other.byWidth[w];
    (other as { prefs: object }).prefs = { peekDelay: 900 };
    store.value = other;
    const reasons: string[] = [];
    dock.subscribe((_s, _p, c) => reasons.push('reason' in c ? c.reason : c.type));
    changed?.();
    await flush();
    expect(reasons).toContain('external');
    expect(dock.prefs().peekDelay).toBe(900);
    expect(dock.history.canUndo()).toBe(false);
    expect(dock.state.doc.layouts[mine]).toBeDefined();
    applied(dock.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    expect(dock.state.doc.layouts[mine]).toBeUndefined();
    expect(checkDocument(dock.state.doc)).toEqual([]);
    dock.dispose();
    expect(changed).toBeUndefined();
  });

  it('three-way: what each side changed since the last read is kept, mine too', () => {
    const a = makeDock();
    const base = a.state.doc;
    applied(a.dispatch(cmd.prefs.set({ prefs: { tabOverflow: 'wrap' } })));
    const b = makeDock();
    applied(b.dispatch(cmd.prefs.set({ prefs: { peekDelay: 900 } })));
    applied(b.dispatch(cmd.layout.saveAs({ name: 'Theirs' })));
    const merged = mergeDocuments(base, a.state.doc, b.state.doc, a.state.view.layout, a.state.view.widthClass);
    expect(merged.prefs).toEqual({ tabOverflow: 'wrap', peekDelay: 900 });
    expect(Object.values(merged.layouts).some((l) => l.name === 'Theirs')).toBe(true);
    expect(checkDocument(merged)).toEqual([]);
  });

  it('a new layout of mine, not saved yet, is not taken for one the other tab removed', async () => {
    let changed: (() => void) | undefined;
    const store = memoryStorage();
    const st: StorageAdapter = { ...store, load: () => store.load(), save: (d) => store.save(d), watch: (fn) => ((changed = fn), () => (changed = undefined)) };
    const dock = makeDock({ storage: st });
    await dock.ready;
    // Saved here, but the stored copy is still the old one when the other tab's message comes.
    const old = copy(store.value);
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Mine' })));
    const mine = dock.state.view.layout;
    await flush();
    store.value = old;
    changed?.();
    await flush();
    applied(dock.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    expect(dock.state.doc.layouts[mine]?.name).toBe('Mine');
  });

  it('with update, two docks saving at once lose nothing of each other', async () => {
    const store = memoryStorage();
    const listeners = new Set<() => void>();
    const adapter = (): StorageAdapter => {
      let mineFn: (() => void) | undefined;
      return {
        ...store,
        load: () => store.load(),
        save: (d) => store.save(d),
        async update(change) {
          // Read and write with nothing in between, as one IndexedDB transaction.
          const next = change(copy(store.value));
          store.value = copy(next);
          for (const l of listeners) if (l !== mineFn) void Promise.resolve().then(l);
        },
        watch: (fn) => {
          mineFn = fn;
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
      };
    };
    const one = makeDock({ storage: adapter() });
    const two = makeDock({ storage: adapter() });
    await one.ready;
    await two.ready;
    applied(one.dispatch(cmd.prefs.set({ prefs: { tabOverflow: 'scroll' } })));
    applied(two.dispatch(cmd.layout.saveAs({ name: 'Two' })));
    await flush();
    await flush();
    const stored = store.value as DockDocument;
    expect(stored.prefs).toEqual({ tabOverflow: 'scroll' });
    expect(Object.values(stored.layouts).some((l) => l.name === 'Two')).toBe(true);
    expect(two.prefs().tabOverflow).toBe('scroll');
    expect(Object.values(one.state.doc.layouts).some((l) => l.name === 'Two')).toBe(true);
    one.dispose();
    two.dispose();
  });
});

describe('shortcut conflicts', () => {
  it('counts a sequence that starts with another shortcut', () => {
    const map = {
      'panel.move': { keys: ['Dock+KeyM'], scope: 'controls' as const },
      'layout.menu': { keys: ['Dock+KeyM KeyL'], scope: 'dock' as const },
    };
    expect(conflicts(map, 'other')).toEqual([{ chord: 'Alt+Shift+KeyM', ids: ['panel.move', 'layout.menu'], prefix: true }]);
  });

  it('the layout menu actions are in the map, without chords', () => {
    const dock = makeDock();
    const ids = ['layout.menu', 'layout.saveAs', 'layout.lock', 'prefs.open', 'shortcuts.help'];
    // Without chords they are left out of the effective map, and can be given one.
    for (const id of ids) expect(dock.shortcuts()[id]).toBeUndefined();
    applied(dock.dispatch(cmd.prefs.set({ prefs: { shortcuts: { 'layout.menu': ['Dock+KeyL'] } } })));
    expect(dock.shortcuts()['layout.menu']).toEqual({ keys: ['Dock+KeyL'], scope: 'dock' });
    expect(dock.defaultShortcuts()['layout.menu']).toEqual({ keys: [], scope: 'dock' });
  });

  it('saves only what differs from the app: back to the default or removed again leaves nothing', () => {
    const dock = makeDock({ shortcuts: { 'panel.pin': null } });
    applied(dock.dispatch(cmd.prefs.set({ prefs: { shortcuts: { 'panel.move': ['Dock+KeyJ'], 'panel.pin': ['Dock+KeyQ'] } } })));
    expect(dock.state.doc.prefs.shortcuts).toEqual({ 'panel.move': ['Dock+KeyJ'], 'panel.pin': ['Dock+KeyQ'] });
    applied(dock.dispatch(cmd.prefs.set({ prefs: { shortcuts: { 'panel.move': ['Dock+KeyM'], 'panel.pin': null } } })));
    expect(dock.state.doc.prefs.shortcuts).toBeUndefined();
    expect(dock.shortcuts()['panel.move']?.keys).toEqual(['Dock+KeyM']);
  });
});

describe('mobile layout name', () => {
  it('comes from the option, as text that may change with the language', () => {
    let lang = 'en';
    const dock = makeDock({ layouts: [DESKTOP], mobileName: () => (lang === 'en' ? 'Mobile' : 'Móvil') });
    expect(dock.layoutName('tsl:mobile')).toBe('Mobile');
    lang = 'es';
    expect(dock.layoutName('tsl:mobile')).toBe('Móvil');
    void MOBILE;
  });
});
