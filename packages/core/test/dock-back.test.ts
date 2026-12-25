// SPDX-License-Identifier: GPL-3.0-or-later
// Docking a floating window back beside its neighbours: their minimums, and the size it had
// (reported from titulus, 2026-12-25).
import { describe, expect, it } from 'vitest';
import { activeLayout, build, cmd, createDock, type Id, type PanelType, type RootNode, type SplitNode, type StorageAdapter } from '../src/index.ts';
import { flush, memoryStorage } from './helpers.ts';

const TYPES: PanelType[] = [
  { id: 'a', name: 'A', single: true, size: { min: 240 } },
  { id: 'b', name: 'B', single: true, size: { min: 360, priority: 1 } },
  { id: 'c', name: 'C', single: true, size: { min: 280 } },
];

function setup(storage?: StorageAdapter) {
  const dock = createDock({
    types: TYPES,
    ...(storage ? { storage } : {}),
    layouts: [{ id: 'm', name: 'M', main: build.split('inline', [22, build.tabs(['a'])], [48, build.tabs(['b'])], [30, build.tabs(['c'])]) }],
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

function floatAndDock(dock: ReturnType<typeof setup>, instance: string): void {
  expect(dock.dispatch(cmd.window.float({ what: { instance } })).status).toBe('applied');
  const l = activeLayout(dock.state);
  const root = l.roots.find((r) => (l.nodes[r] as RootNode).place.type === 'floating') as Id;
  expect(dock.dispatch(cmd.window.dock({ root })).status).toBe('applied');
}

describe('docking back beside others', () => {
  it('leaves no neighbour under its minimum, at any width', () => {
    const dock = setup();
    expect(row(dock)).toEqual([317, 691, 432]);
    floatAndDock(dock, 'b');
    for (const width of [1440, 1920, 1100]) {
      const px = row(dock, width);
      expect(px[0]).toBeGreaterThanOrEqual(240);
      expect(px[1]).toBeGreaterThanOrEqual(360);
      expect(px[2]).toBeGreaterThanOrEqual(280);
      expect(px.reduce((a, b) => a + b, 0)).toBe(width);
    }
  });

  it('comes back at the size it had', () => {
    const dock = setup();
    floatAndDock(dock, 'b');
    expect(row(dock)).toEqual([317, 691, 432]);
    // The last one too, docking on the other side.
    floatAndDock(dock, 'c');
    expect(row(dock)).toEqual([317, 691, 432]);
  });

  it('keeps its size through undo and redo', () => {
    const dock = setup();
    floatAndDock(dock, 'b');
    dock.commands.history.undo();
    dock.commands.history.redo();
    expect(row(dock)).toEqual([317, 691, 432]);
  });

  it('a window saved with its share docks at that size; one saved without it docks as before, within the minimums', async () => {
    const storage = memoryStorage();
    const dock = setup(storage);
    await dock.ready;
    dock.measure('r:main', { inline: 1440, block: 800 });
    expect(dock.dispatch(cmd.window.float({ what: { instance: 'b' } })).status).toBe('applied');
    await flush();
    // As 0.2.0 saved it: the origin has no share.
    const saved = JSON.stringify(storage.value);
    expect(saved).toContain('"share":');
    // Saved with it, it comes back at its size after a reload.
    const kept = setup(memoryStorage(JSON.parse(saved)));
    await kept.ready;
    kept.measure('r:main', { inline: 1440, block: 800 });
    const lk = activeLayout(kept.state);
    const rk = lk.roots.find((r) => (lk.nodes[r] as RootNode).place.type === 'floating') as Id;
    expect(kept.dispatch(cmd.window.dock({ root: rk })).status).toBe('applied');
    expect(row(kept)).toEqual([317, 691, 432]);
    storage.value = JSON.parse(saved.replace(/,"share":[0-9.e-]+/g, ''));
    const again = setup(storage);
    await again.ready;
    again.measure('r:main', { inline: 1440, block: 800 });
    const l = activeLayout(again.state);
    const root = l.roots.find((r) => (l.nodes[r] as RootNode).place.type === 'floating') as Id;
    expect(again.dispatch(cmd.window.dock({ root })).status).toBe('applied');
    const px = row(again);
    expect(px[1]).toBeGreaterThanOrEqual(360);
    expect(px[2]).toBeGreaterThanOrEqual(280);
    expect(px.reduce((a, b) => a + b, 0)).toBe(1440);
  });
});
