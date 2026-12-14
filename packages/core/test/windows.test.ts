// SPDX-License-Identifier: GPL-3.0-or-later
// Separate windows (`diseno-presentaciones.md`, 6).
import { describe, expect, it } from 'vitest';
import { activeLayout, cmd, coveredBy, type DispatchResult, type Id, type RootNode } from '../src/index.ts';
import { flush, makeDock, memoryStorage } from './helpers.ts';

function applied(r: DispatchResult): void {
  expect(r.status, r.status === 'rejected' ? `${r.reason} ${r.detail ?? ''}` : '').toBe('applied');
}

function rootOf(dock: ReturnType<typeof makeDock>, id: Id): RootNode {
  const n = activeLayout(dock.state).nodes[id];
  if (n?.kind !== 'root') throw new Error(`no root ${id}`);
  return n;
}

function windows(dock: ReturnType<typeof makeDock>): RootNode[] {
  return Object.values(activeLayout(dock.state).nodes).filter((n): n is RootNode => n.kind === 'root' && n.place.type === 'window');
}

const SCREEN = { x: 1300, y: 200, width: 500, height: 400 };

describe('two rects (A)', () => {
  it('a floating window keeps its floating rect and origin as a window, and gets them back', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.float({ what: { instance: 'outline' }, rect: { x: 50, y: 60, width: 300, height: 200 } })));
    const root = Object.values(activeLayout(dock.state).nodes).find((n) => n.kind === 'root' && n.place.type === 'floating') as RootNode;
    applied(dock.dispatch(cmd.window.detach({ what: { root: root.id }, rect: SCREEN }), { gesture: true }));
    const w = rootOf(dock, root.id).place;
    expect(w).toMatchObject({ type: 'window', rect: SCREEN, floating: { x: 50, y: 60, width: 300, height: 200 } });
    expect(w.type === 'window' && w.origin).toBeTruthy();
    applied(dock.dispatch(cmd.window.screen({ root: root.id, screen: 'Right' })));
    applied(dock.dispatch(cmd.window.attach({ root: root.id })));
    const f = rootOf(dock, root.id).place;
    expect(f).toMatchObject({ type: 'floating', rect: { x: 50, y: 60, width: 300, height: 200 }, window: { rect: SCREEN, screen: 'Right' } });
    expect(f.type === 'floating' && f.wasWindow).toBeFalsy();
    expect(f.type === 'floating' && f.origin).toBeTruthy();
    // «Dock» still knows where it came from.
    applied(dock.dispatch(cmd.window.dock({ root: root.id })));
    expect(activeLayout(dock.state).nodes.side?.kind === 'tabs' && (activeLayout(dock.state).nodes.side as { readonly children: readonly Id[] }).children.length).toBe(2);
  });

  it('a group detached from the main window remembers where it came from and where it opened', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { group: 'bottom' }, rect: SCREEN }), { gesture: true }));
    const [w] = windows(dock);
    expect(w?.place).toMatchObject({ type: 'window', rect: SCREEN });
    expect(w?.place.type === 'window' && w.place.origin?.kind).toBeTruthy();
    expect(w?.place.type === 'window' && w.place.floating).toBeUndefined();
  });

  it('reload keeps the screen spot, and «Reopen» opens there', async () => {
    const storage = memoryStorage();
    const dock = makeDock({ storage });
    await dock.ready;
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' }, rect: SCREEN }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.window.onTop({ root: id, onTop: true })));
    await flush();
    const again = makeDock({ storage });
    await again.ready;
    expect(again.reopenable()).toEqual([id]);
    const f = rootOf(again, id).place;
    expect(f).toMatchObject({ type: 'floating', wasWindow: true, window: { rect: SCREEN, onTop: true } });
    // Its floating rect is a dock rect, never the screen one.
    expect(f.type === 'floating' && f.rect).not.toEqual(SCREEN);
    applied(again.dispatch(cmd.window.reopen({ root: id }), { gesture: true }));
    expect(rootOf(again, id).place).toMatchObject({ type: 'window', rect: SCREEN, onTop: true });
  });
});

describe('screen spot outside the history and the lock (B, C)', () => {
  it('moving a separate window adds no history step and works locked', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    applied(dock.dispatch(cmd.window.setRect({ root: id, rect: SCREEN })));
    applied(dock.dispatch(cmd.layout.lock({ locked: false })));
    applied(dock.dispatch(cmd.window.setRect({ root: id, rect: { ...SCREEN, x: 10 } })));
    // The only step is the detach: undoing it brings the panel back.
    applied(dock.dispatch(cmd.history.undo()));
    expect(windows(dock)).toHaveLength(0);
    expect(dock.history.canUndo()).toBe(false);
  });

  it('an undo keeps an open window where the system put it', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.panel.move({ instance: 'explorer', to: { kind: 'float' } })));
    applied(dock.dispatch(cmd.window.setRect({ root: id, rect: SCREEN })));
    applied(dock.dispatch(cmd.history.undo()));
    expect(rootOf(dock, id).place).toMatchObject({ type: 'window', rect: SCREEN });
  });

  it('«Back to main window» is allowed while locked', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.layout.lock({ locked: true })));
    applied(dock.dispatch(cmd.window.attach({ root: id })));
    expect(rootOf(dock, id).place.type).toBe('floating');
  });
});

describe('checks before opening (D, 1)', () => {
  it('check with a gesture answers like the dispatch would', () => {
    const dock = makeDock();
    const c = cmd.window.detach({ what: { instance: 'outline' } });
    expect(dock.check(c)).toBe('gesture');
    expect(dock.check(c, { gesture: true })).toBeNull();
    expect(dock.check(cmd.history.undo())).toBe('no-change');
  });
});

describe('layout switch and reset (hueco 1, 11)', () => {
  it('a layout arrives with its windows as floating windows to reopen; save as keeps them open', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' }, rect: SCREEN }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.layout.saveAs({ name: 'Mine' })));
    expect(windows(dock).map((w) => w.id)).toEqual([id]);
    const mine = dock.state.view.layout;
    applied(dock.dispatch(cmd.layout.switch({ layout: 'desktop' })));
    applied(dock.dispatch(cmd.layout.switch({ layout: mine })));
    expect(windows(dock)).toHaveLength(0);
    expect(dock.reopenable()).toEqual([id]);
  });

  it('reset closes the windows of the copy', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    applied(dock.dispatch(cmd.layout.reset()));
    expect(windows(dock)).toHaveLength(0);
  });

  it('a window root goes when its last panel moves out', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    applied(dock.dispatch(cmd.panel.move({ instance: 'outline', to: { kind: 'group', group: 'side' } })));
    expect(windows(dock)).toHaveLength(0);
  });
});

describe('windows closed without coming back (huecos 11, 12)', () => {
  it('closeWindows makes them floating windows to reopen, outside the history', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' }, rect: SCREEN }), { gesture: true }));
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'terminal' } }), { gesture: true }));
    const [a, b] = windows(dock).map((w) => w.id);
    dock.closeWindows([a as Id]);
    expect(windows(dock).map((w) => w.id)).toEqual([b]);
    expect(dock.reopenable()).toEqual([a]);
    dock.closeWindows();
    expect(windows(dock)).toHaveLength(0);
    expect(rootOf(dock, a as Id).place).toMatchObject({ window: { rect: SCREEN } });
    // The last step is still the second detach.
    applied(dock.dispatch(cmd.history.undo()));
    expect(dock.reopenable()).toEqual([a]);
  });
});

describe('maximize does not cross windows (hueco 2)', () => {
  it('a group maximized in a floating window does not cover a separate window', () => {
    const dock = makeDock();
    applied(dock.dispatch(cmd.window.detach({ what: { instance: 'outline' } }), { gesture: true }));
    const id = windows(dock)[0]?.id as Id;
    applied(dock.dispatch(cmd.window.float({ what: { group: 'bottom' } })));
    applied(dock.dispatch(cmd.group.maximize({ group: 'bottom' })));
    expect(coveredBy(activeLayout(dock.state), 'bottom', id)).toBe(false);
    expect(dock.visiblePanels()).toContain('outline');
  });
});
