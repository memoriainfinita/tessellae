// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cmd, type DockDocument, type StorageAdapter } from '../src/index.ts';
import { flush, makeDock, memoryStorage } from './helpers.ts';

type Raw = Record<string, any>;

/** A storage whose writes end when the test says. */
function slowStorage(kind: 'save' | 'update') {
  const ends: (() => void)[] = [];
  const s = { value: null as unknown, order: [] as string[][], ends };
  const write = (doc: DockDocument): void => {
    s.value = JSON.parse(JSON.stringify(doc));
    s.order.push(Object.keys(doc.instances).filter((i) => /^e\d/.test(i)));
  };
  const turn = (): Promise<void> => new Promise((r) => ends.push(r));
  const adapter: StorageAdapter = {
    load: async () => s.value,
    backup: async () => {},
    save: async (doc) => {
      await turn();
      write(doc);
    },
    ...(kind === 'update'
      ? {
          update: async (change: (stored: unknown) => DockDocument) => {
            await turn();
            write(change(s.value));
          },
        }
      : {}),
  };
  return { s, adapter };
}

const open = (instance: string) => cmd.panel.open({ panelType: 'editor', instance });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('saving', () => {
  it('a change right before dispose is saved', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    dock.dispatch(open('e1'));
    await flush();
    dock.setInstanceState('e1', { text: 'last' });
    dock.dispose();
    // Handed over before `dispose` returns: a page that closes does not wait.
    expect(storage.saved).toHaveLength(2);
    await flush();
    expect((storage.value as Raw).instances.e1.state).toEqual({ text: 'last' });
    expect(storage.saved).toHaveLength(2);
  });

  it('dispose saves what an open gesture changed, and nothing when nothing changed', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    dock.setViewport({ width: 1200, height: 800 });
    await flush();
    const n = storage.saved.length;
    dock.dispatch(cmd.size.set({ split: 's:main', sizes: [400, 800] }), { merge: 'drag' });
    dock.dispose();
    dock.dispose();
    await flush();
    expect(storage.saved).toHaveLength(n + 1);
    expect((storage.value as Raw).layouts.desktop.nodes['s:main'].sizes).toEqual([400, 800]);

    const quiet = memoryStorage();
    const other = makeDock({ storage: quiet });
    await other.ready;
    other.dispose();
    await flush();
    expect(quiet.saved).toHaveLength(0);
  });

  it('a command that is refused still ends the gesture and saves it', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    dock.setViewport({ width: 1200, height: 800 });
    await flush();
    const n = storage.saved.length;
    dock.dispatch(cmd.size.set({ split: 's:main', sizes: [400, 800] }), { merge: 'drag' });
    expect(dock.dispatch(cmd.panel.show({ instance: 'nobody' })).status).toBe('rejected');
    await flush();
    expect(storage.saved).toHaveLength(n + 1);
  });

  it('a failed save is tried again by itself, and said once', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const save = storage.save;
    let left = 2;
    storage.save = async (doc) => {
      if (left-- > 0) throw new Error('busy');
      return save(doc);
    };
    const dock = makeDock({ storage });
    const said = vi.fn();
    dock.events.on('saveFailed', said);
    await dock.ready;
    dock.dispatch(open('e1'));
    await flush();
    expect(storage.saved).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(storage.saved).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(storage.saved).toHaveLength(1);
    expect((storage.value as Raw).instances.e1).toBeDefined();
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('one that keeps failing stops after three more tries, until the next change', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const save = vi.fn(async () => {
      throw new Error('full');
    });
    storage.save = save;
    const dock = makeDock({ storage });
    const said = vi.fn();
    dock.events.on('saveFailed', said);
    await dock.ready;
    dock.dispatch(open('e1'));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(save).toHaveBeenCalledTimes(4);
    dock.dispatch(open('e2'));
    await flush();
    expect(save).toHaveBeenCalledTimes(5);
    expect(said).toHaveBeenCalledTimes(2);
    dock.dispose();
    await vi.advanceTimersByTimeAsync(600_000);
    // The last try, on dispose, and no more.
    expect(save).toHaveBeenCalledTimes(6);
  });

  it('writes one document at a time: an older one never lands over a newer one', async () => {
    const { s, adapter } = slowStorage('save');
    const dock = makeDock({ storage: adapter });
    await dock.ready;
    dock.dispatch(open('e1'));
    await flush();
    dock.dispatch(open('e2'));
    dock.dispatch(open('e3'));
    await flush();
    expect(s.ends).toHaveLength(1);
    s.ends[0]?.();
    await flush();
    expect(s.ends).toHaveLength(2);
    s.ends[1]?.();
    await flush();
    expect(s.order).toEqual([['e1'], ['e1', 'e2', 'e3']]);
  });

  it('a preference changed and put back while a save is under way stays put back', async () => {
    const { s, adapter } = slowStorage('update');
    const dock = makeDock({ storage: adapter });
    await dock.ready;
    dock.dispatch(open('e1'));
    await flush();
    s.ends[0]?.();
    await flush();
    dock.dispatch(cmd.prefs.set({ prefs: { closedWindow: 'place' } }));
    await flush();
    dock.dispatch(cmd.prefs.set({ prefs: { closedWindow: 'float' } }));
    await flush();
    for (let i = 1; i < 6; i++) {
      s.ends[i]?.();
      await flush();
    }
    expect(dock.prefs().closedWindow).toBe('float');
    expect((s.value as Raw).prefs.closedWindow ?? 'float').toBe('float');
    expect(s.order).toHaveLength(3);
  });

  it('dispose with a save under way sends the last change after it', async () => {
    const { s, adapter } = slowStorage('update');
    const dock = makeDock({ storage: adapter });
    await dock.ready;
    dock.dispatch(open('e1'));
    await flush();
    dock.dispatch(open('e2'));
    dock.dispose();
    s.ends[0]?.();
    await flush();
    s.ends[1]?.();
    await flush();
    expect(s.order).toEqual([['e1'], ['e1', 'e2']]);
  });
});

describe('an app function that throws', () => {
  it('does not stop the others, the command or the save, and its error is reported', async () => {
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    const error = new Error('app');
    const other = vi.fn();
    const heard = vi.fn();
    dock.subscribe(() => {
      throw error;
    });
    dock.subscribe(other);
    dock.events.on('announce', () => {
      throw error;
    });
    dock.events.on('announce', heard);
    expect(dock.dispatch(open('e1')).status).toBe('applied');
    await flush();
    expect(other).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(reported.mock.calls).toEqual([[error], [error]]);
    expect(storage.saved).toHaveLength(1);
  });
});

/** A document with a floating window, an own layout and a preference, as it is stored. */
function stored(change: (doc: Raw) => void): Raw {
  const dock = makeDock();
  dock.dispatch(open('d1'));
  dock.dispatch(cmd.window.float({ what: { instance: 'explorer' } }));
  dock.dispatch(cmd.prefs.set({ prefs: { peekDelay: 200, shortcuts: { 'panel.move': ['Dock+KeyV'], 'panel.hide': ['Dock+KeyH'] } } }));
  const doc = JSON.parse(JSON.stringify(dock.exportDocument())) as Raw;
  change(doc);
  return doc;
}
const floating = (doc: Raw): Raw => Object.values(doc.layouts.desktop.nodes as Raw).find((n: Raw) => n.kind === 'root' && n.place.type === 'floating') as Raw;

describe('damaged documents', () => {
  const refused: [string, (doc: Raw) => void][] = [
    ['an instance that is null', (d) => (d.instances.d1 = null)],
    ['an instance without type', (d) => delete d.instances.d1.type],
    ['a node that is null', (d) => (d.layouts.desktop.nodes.side = null)],
    ['a node under another id', (d) => (d.layouts.desktop.nodes.side.id = 'other')],
    ['a node of no known kind', (d) => (d.layouts.desktop.nodes.side.kind = 'constructor')],
    ['a layout that is a text', (d) => (d.layouts.desktop = 'x')],
    ['a layout without roots', (d) => delete d.layouts.desktop.roots],
    ['children that are not a list', (d) => (d.layouts.desktop.nodes.side.children = 'x')],
    ['a split without its axis', (d) => delete d.layouts.desktop.nodes['s:main'].axis],
    ['an order that lists what every object has', (d) => d.order.push('toString')],
  ];

  it.each(refused)('%s: backed up, and the dock works on the factory layout', async (_name, change) => {
    const raw = stored(change);
    const storage = memoryStorage(raw);
    const dock = makeDock({ storage });
    expect(await dock.ready).toEqual({ ok: false, reason: 'checks' });
    expect(dock.status).toBe('ready');
    expect(storage.kept).toEqual([{ original: raw, reason: 'checks' }]);
    expect(dock.visiblePanels()).toEqual(['explorer', 'terminal']);
    expect(dock.dispatch(open('d2')).status).toBe('applied');
    await flush();
    expect((storage.value as Raw).instances.d2).toBeDefined();
  });

  it.each(refused.slice(0, 9))('%s: importing it says so and changes nothing', (_name, change) => {
    const dock = makeDock();
    const failed = vi.fn();
    dock.events.on('importFailed', failed);
    const before = dock.state;
    expect(dock.dispatch(cmd.layout.import({ document: stored(change) }))).toMatchObject({ status: 'rejected', reason: 'invalid', detail: 'checks' });
    expect(failed).toHaveBeenCalledTimes(1);
    expect(dock.state).toBe(before);
  });

  it('a floating window without a usable rect opens where new ones do', async () => {
    const dock = makeDock({ storage: memoryStorage(stored((d) => (floating(d).place.rect = { x: null, y: 0, width: 10, height: 10 }))) });
    expect(await dock.ready).toEqual({ ok: true });
    expect(floating(dock.state.doc as Raw).place.rect).toEqual({ x: 32, y: 32, width: 480, height: 320 });
  });

  it('preferences and optional fields that are not ones are dropped, and the rest stays', async () => {
    const storage = memoryStorage(
      stored((d) => {
        d.prefs.resize = 'sometimes';
        d.prefs.shortcuts['panel.hide'] = 7;
        d.layouts.desktop.nodes.side.header = 'bottom';
      }),
    );
    const dock = makeDock({ storage });
    expect(await dock.ready).toEqual({ ok: true });
    expect(dock.prefs()).toMatchObject({ resize: 'live', peekDelay: 200 });
    expect(dock.state.doc.prefs.shortcuts).toEqual({ 'panel.move': ['Dock+KeyV'] });
    expect(dock.state.doc.layouts.desktop?.nodes.side).not.toHaveProperty('header');

    const flat = makeDock({ storage: memoryStorage(stored((d) => (d.prefs.shortcuts = 'x'))) });
    await flat.ready;
    expect(Object.keys(flat.shortcuts()).length).toBeGreaterThan(5);
  });
});

describe('numbers that are not one', () => {
  it('are refused, and an endless step still goes to the limit', () => {
    const dock = makeDock();
    dock.setViewport({ width: 1200, height: 800 });
    dock.dispatch(cmd.window.float({ what: { instance: 'outline' } }));
    const root = floating(dock.state.doc as Raw).id as string;
    const before = dock.state;
    const rect = { x: 0, y: 0, width: 100, height: 100 };
    for (const c of [
      cmd.size.grow({ node: 'side', by: Number.NaN }),
      cmd.size.shrink({ node: 'side', by: Number.NaN }),
      cmd.window.setRect({ root, rect: { ...rect, x: Number.NaN } }),
      cmd.window.setRect({ root, rect: { ...rect, width: Infinity } }),
      cmd.window.float({ what: { instance: 'terminal' }, rect: { ...rect, y: Number.NaN } }),
      cmd.prefs.set({ prefs: { peekDelay: Number.NaN } }),
    ]) {
      expect(dock.dispatch(c)).toMatchObject({ status: 'rejected', reason: 'invalid' });
    }
    expect(dock.state).toBe(before);
    expect(dock.dispatch(cmd.size.grow({ node: 'side', by: Infinity })).status).toBe('applied');
    // The state of a panel is its app's.
    expect(dock.dispatch(cmd.panel.open({ panelType: 'editor', instance: 'e1', state: { v: Number.NaN } })).status).toBe('applied');
  });
});
