// SPDX-License-Identifier: GPL-3.0-or-later
// `closedWindow: 'place'` when a separate window cannot stay open: back in its place,
// and «Reopen» opens it again as it was (reported from titulus, 2026-12-25).
import { describe, expect, it } from 'vitest';
import { activeLayout, build, cmd, createDock, groupOf, type Id, type PanelType, type RootNode, type SplitNode, type StorageAdapter } from '../src/index.ts';
import { flush, memoryStorage } from './helpers.ts';

const TYPES: PanelType[] = [
  { id: 'a', name: 'A', single: true, size: { min: 240 } },
  { id: 'b', name: 'B', single: true, size: { min: 360, priority: 1 } },
  { id: 'c', name: 'C', single: true, size: { min: 280 } },
];
const SPOT = { x: 900, y: 120, width: 640, height: 400 };

function setup(storage?: StorageAdapter, closedWindow: 'float' | 'place' = 'place') {
  const dock = createDock({
    types: TYPES,
    prefs: { closedWindow },
    ...(storage ? { storage } : {}),
    layouts: [
      { id: 'm', name: 'M', main: build.split('inline', [22, build.tabs(['a'])], [48, build.tabs(['b'])], [30, build.tabs(['c'])]) },
      { id: 'n', name: 'N', main: build.tabs(['a', 'b', 'c']) },
    ],
  });
  dock.measure('r:main', { inline: 1440, block: 800 });
  return dock;
}

function row(dock: ReturnType<typeof setup>, inline = 1440): number[] {
  const l = activeLayout(dock.state);
  const main = l.nodes['r:main'] as RootNode;
  const split = l.nodes[main.children[0] as Id] as SplitNode;
  return (dock.sizes('r:main', { inline, block: 800 }).get(split.id) ?? []).map((x) => Math.round(x));
}

function roots(dock: ReturnType<typeof setup>, type: RootNode['place']['type']): RootNode[] {
  const l = activeLayout(dock.state);
  return l.roots.map((r) => l.nodes[r] as RootNode).filter((r) => r.place.type === type);
}

/** `b` in a separate window, saved as the page closing saves it, then the page loaded again. */
async function reloadWithWindow(prep?: (dock: ReturnType<typeof setup>) => void, closedWindow: 'float' | 'place' = 'place') {
  const storage = memoryStorage();
  const first = setup(storage, closedWindow);
  await first.ready;
  first.measure('r:main', { inline: 1440, block: 800 });
  expect(first.dispatch(cmd.window.detach({ what: { instance: 'b' }, rect: SPOT }), { gesture: true }).status).toBe('applied');
  prep?.(first);
  await flush();
  const dock = setup(memoryStorage(JSON.parse(JSON.stringify(storage.value))), closedWindow);
  await dock.ready;
  dock.measure('r:main', { inline: 1440, block: 800 });
  return dock;
}

describe("closedWindow: 'place' when a window cannot stay open", () => {
  it('after a reload, the panel is back in its place at its size, and «Reopen» applies', async () => {
    const dock = await reloadWithWindow();
    expect(roots(dock, 'floating')).toEqual([]);
    expect(roots(dock, 'window')).toEqual([]);
    for (const width of [1440, 1920, 1100]) {
      const px = row(dock, width);
      expect(px[0]).toBeGreaterThanOrEqual(240);
      expect(px[1]).toBeGreaterThanOrEqual(360);
      expect(px[2]).toBeGreaterThanOrEqual(280);
      expect(px.reduce((a, b) => a + b, 0)).toBe(width);
    }
    expect(row(dock)).toEqual([317, 691, 432]);
    const [id] = dock.reopenable();
    expect(dock.reopenable()).toHaveLength(1);
    expect(dock.reopenSpot(id as Id)).toEqual({ rect: SPOT });
  });

  it('«Reopen» opens it as a window where it was; closed again, it goes back to its place', async () => {
    const dock = await reloadWithWindow();
    const id = dock.reopenable()[0] as Id;
    expect(dock.dispatch(cmd.window.reopen({ root: id, rect: SPOT }), { gesture: true }).status).toBe('applied');
    const [win] = roots(dock, 'window');
    expect(win?.id).toBe(id);
    expect(win?.place).toMatchObject({ type: 'window', rect: SPOT });
    expect(dock.reopenable()).toEqual([]);
    expect(dock.dispatch(cmd.window.attach({ root: id, back: 'place' })).status).toBe('applied');
    expect(roots(dock, 'window')).toEqual([]);
    expect(row(dock)).toEqual([317, 691, 432]);
  });

  it('undoing «Reopen» puts it back and offers it again; redo reopens it', async () => {
    const dock = await reloadWithWindow();
    const id = dock.reopenable()[0] as Id;
    expect(dock.dispatch(cmd.window.reopen({ root: id, rect: SPOT }), { gesture: true }).status).toBe('applied');
    dock.dispatch(cmd.history.undo(), { gesture: true });
    expect(roots(dock, 'window')).toEqual([]);
    expect(dock.reopenable()).toEqual([id]);
    expect(row(dock)).toEqual([317, 691, 432]);
    expect(dock.historyWindow('redo')).toBe(id);
    dock.dispatch(cmd.history.redo(), { gesture: true });
    expect(roots(dock, 'window').map((r) => r.id)).toEqual([id]);
  });

  it('moved elsewhere, it is no longer offered', async () => {
    const dock = await reloadWithWindow();
    expect(dock.dispatch(cmd.window.float({ what: { instance: 'b' } })).status).toBe('applied');
    expect(dock.reopenable()).toEqual([]);
  });

  it('moved to another group of the same dock, it is still offered, and «Reopen» takes it from there', async () => {
    const dock = await reloadWithWindow();
    const ga = groupOf(activeLayout(dock.state), 'a') as { id: Id };
    expect(dock.dispatch(cmd.panel.move({ instance: 'b', to: { kind: 'group', group: ga.id } })).status).toBe('applied');
    const id = dock.reopenable()[0] as Id;
    expect(dock.reopenable()).toHaveLength(1);
    expect(dock.dispatch(cmd.window.reopen({ root: id, rect: SPOT }), { gesture: true }).status).toBe('applied');
    expect(groupOf(activeLayout(dock.state), 'a')?.children).toHaveLength(1);
    expect(roots(dock, 'window').map((r) => r.id)).toEqual([id]);
  });

  it('a window with two groups comes back as one, and opens again with both side by side', async () => {
    const dock = await reloadWithWindow((first) => {
      const l = activeLayout(first.state);
      const g = groupOf(l, 'b') as { id: Id };
      expect(first.dispatch(cmd.panel.move({ instance: 'c', to: { kind: 'beside', node: g.id, axis: 'inline', side: 'end' } })).status).toBe('applied');
      expect(roots(first, 'window')).toHaveLength(1);
    });
    expect(roots(dock, 'window')).toEqual([]);
    const id = dock.reopenable()[0] as Id;
    expect(dock.dispatch(cmd.window.reopen({ root: id, rect: SPOT }), { gesture: true }).status).toBe('applied');
    const l = activeLayout(dock.state);
    const win = l.nodes[id] as RootNode;
    const split = l.nodes[win.children[0] as Id];
    expect(split?.kind).toBe('split');
    const gb = groupOf(l, 'b');
    const gc = groupOf(l, 'c');
    expect(gb && gc && gb.id !== gc.id).toBe(true);
    expect(gb?.parent).toBe(split?.id);
    expect(gc?.parent).toBe(split?.id);
    expect(groupOf(l, 'a')?.children).toHaveLength(1);
  });

  it('coming back to a layout whose window is not open puts it back in its place too', async () => {
    const dock = setup();
    expect(dock.dispatch(cmd.window.detach({ what: { instance: 'b' }, rect: SPOT }), { gesture: true }).status).toBe('applied');
    expect(dock.dispatch(cmd.layout.switch({ layout: 'n' })).status).toBe('applied');
    expect(dock.dispatch(cmd.layout.switch({ layout: 'm' })).status).toBe('applied');
    expect(roots(dock, 'floating')).toEqual([]);
    expect(roots(dock, 'window')).toEqual([]);
    expect(dock.reopenable()).toHaveLength(1);
  });

  it('locked, it comes back floating, as before', async () => {
    const dock = await reloadWithWindow((first) => {
      expect(first.dispatch(cmd.layout.lock({ locked: true })).status).toBe('applied');
    });
    expect(roots(dock, 'floating')).toHaveLength(1);
    expect(dock.reopenable()).toEqual([roots(dock, 'floating')[0]?.id]);
  });

  it("with 'float', it comes back floating, as before", async () => {
    const dock = await reloadWithWindow(undefined, 'float');
    const floating = roots(dock, 'floating');
    expect(floating).toHaveLength(1);
    expect(dock.reopenable()).toEqual([floating[0]?.id]);
    expect(activeLayout(dock.state).closed).toBeUndefined();
  });

  it('a stored record that is not one is dropped at load', async () => {
    const storage = memoryStorage();
    const first = setup(storage);
    await first.ready;
    expect(first.dispatch(cmd.window.detach({ what: { instance: 'b' }, rect: SPOT }), { gesture: true }).status).toBe('applied');
    await flush();
    const raw = JSON.parse(JSON.stringify(storage.value));
    raw.layouts.m.closed = [
      { root: 'x', nodes: { x: { id: 'y' } }, into: 'r:main' },
      // A root whose child says another parent.
      {
        root: 'w',
        into: 'r:main',
        nodes: { w: { kind: 'root', id: 'w', parent: null, children: ['g'], presentation: 'free', place: { type: 'floating', rect: SPOT, z: 0 } }, g: { kind: 'tabs', id: 'g', parent: 'q', children: [] } },
      },
    ];
    const dock = setup(memoryStorage(raw));
    await dock.ready;
    expect(dock.reopenable()).toHaveLength(1);
    expect(activeLayout(dock.state).closed?.every((r) => r.root !== 'x' && r.root !== 'w')).toBe(true);
  });
});
