// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { activeLayout, build, checkDocument, cmd, hostChain, snapshotOf, tabGroups, type Command, type Dock, type DockOptions, type FactoryLayout, type PanelType } from '../src/index.ts';
import { DESKTOP, makeDock as plainDock, memoryStorage, MOBILE, TYPES } from './helpers.ts';

const MOSAIC: FactoryLayout = {
  id: 'mosaic',
  main: build.split(
    'block',
    [3, build.mosaic({}, build.tabs(['explorer'], { id: 'm1' }), build.tabs(['outline', 'host'], { id: 'm2' }), build.tabs([], { id: 'mdocs', role: 'documents' }))],
    [1, build.tabs(['terminal'], { id: 'below' })],
  ),
};
/** A host with a dock, and a document that hosts one, inside it (`diseno-presentaciones.md`, 10). */
const NESTED: FactoryLayout = {
  id: 'nested',
  main: build.split('inline', [1, build.tabs(['explorer', 'host'], { id: 'nouter', active: 'host' })], [1, build.tabs([], { id: 'ndocs', role: 'documents' })]),
  nested: [{ host: 'host', node: build.split('block', [1, build.tabs(['outline'], { id: 'nin' })], [1, build.mosaic({}, build.tabs(['terminal'], { id: 'nin2' }))]) }],
};
const ALL: PanelType[] = [
  ...TYPES,
  { id: 'project', name: 'Project', document: true, hostsDock: true, nested: { node: build.split('inline', [1, build.tabs(['editor'], { id: 'a', role: 'documents' })], [1, build.tabs(['tool'], { id: 'b' })]) } },
  { id: 'tool', name: 'Tool' },
];
const makeDock = (extra: Partial<DockOptions> = {}): Dock => plainDock({ types: ALL, layouts: [DESKTOP, MOBILE, MOSAIC, NESTED], ...extra });

const INSTANCES = ['explorer', 'outline', 'terminal', 'd1', 'd2', 'd3', 'host', 'q1', 'q2', 'q1/editor', 'q1/tool'];

/** Pick a command from the current state using random numbers, so it often applies. */
function pick(dock: Dock, r: number[]): Command {
  const l = activeLayout(dock.state);
  const groups = tabGroups(l).map((g) => g.id);
  const at = <T>(xs: readonly T[], i: number): T => xs[Math.abs(r[i] ?? 0) % xs.length] as T;
  const inst = at(INSTANCES, 1);
  const group = groups.length ? at(groups, 2) : 'none';
  const ts = dock.targets({ instance: inst });
  const mosaics = Object.values(l.nodes).filter((n) => n.kind === 'mosaic').map((n) => n.id);
  const mosaic = mosaics.length ? at(mosaics, 2) : 'none';
  const axis = at(['inline', 'block'] as const, 3);
  switch (Math.abs(r[0] ?? 0) % 28) {
    case 24:
      return cmd.panel.open({ panelType: 'project', instance: at(['q1', 'q2'], 3) });
    case 25:
      return cmd.panel.activate({ instance: inst });
    case 26:
      return cmd.group.focusMode({ on: (r[3] ?? 0) % 2 === 0 });
    case 27:
      return cmd.layout.switch({ layout: 'nested' });
    case 16:
      return cmd.mosaic.columns({ mosaic, columns: at(['auto', 1, 2, 3, 4], 3) });
    case 17:
      return cmd.mosaic.swap({ group, axis, side: at(['start', 'end'], 1) });
    case 18: {
      const root = l.nodes[l.roots[0] as string];
      const top = root && 'children' in root ? root.children[0] : undefined;
      return cmd.mosaic.arrange({ node: top ?? 'none' });
    }
    case 19:
      return cmd.mosaic.split({ mosaic });
    case 20:
      return cmd.size.collapse({ node: group, axis });
    case 21:
      return cmd.size.shrink({ node: group, by: (Math.abs(r[1] ?? 0) % 300) + 1, axis });
    case 22:
      return cmd.size.equalize({ split: mosaic });
    case 23:
      return cmd.layout.switch({ layout: 'mosaic' });
    case 0:
      return cmd.panel.open({ panelType: 'editor', instance: at(['d1', 'd2', 'd3'], 3) });
    case 1:
      return ts.length ? cmd.panel.move({ instance: inst, to: at(ts, 3) }) : cmd.panel.show({ instance: inst });
    case 2:
      return cmd.panel.hide({ instance: inst });
    case 3:
      return cmd.panel.show({ instance: inst });
    case 4:
      return cmd.panel.close({ instance: inst });
    case 5: {
      const gts = groups.length ? dock.targets({ group }) : [];
      return gts.length ? cmd.group.move({ group, to: at(gts, 3) }) : cmd.focus.nextGroup();
    }
    case 6:
      return cmd.size.grow({ node: group, by: (Math.abs(r[3] ?? 0) % 200) + 1 });
    case 7:
      return cmd.size.collapse({ node: group });
    case 8:
      return cmd.size.expand({ node: group });
    case 9:
      return cmd.panel.pin({ instance: inst, pinned: (r[3] ?? 0) % 2 === 0 });
    case 10:
      return cmd.group.maximize({ group: (r[3] ?? 0) % 3 === 0 ? null : group });
    case 11:
      return cmd.window.float({ what: { instance: inst } });
    case 12:
      return cmd.edge.dock({ group, side: at(['inline-start', 'inline-end', 'block-start', 'block-end'] as const, 3) });
    case 13:
      return cmd.history.undo();
    case 14:
      return cmd.history.redo();
    default:
      return cmd.layout.switch({ layout: at(['desktop', 'mobile'], 3) });
  }
}

const steps = fc.array(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 4, maxLength: 4 }), { minLength: 1, maxLength: 40 });

describe('properties', () => {
  it('any sequence of commands keeps the checks passing', () => {
    fc.assert(
      fc.property(steps, (seq) => {
        const dock = makeDock();
        dock.setViewport({ width: 1200, height: 800 });
        for (const r of seq) {
          dock.dispatch(pick(dock, r));
          const problems = checkDocument(dock.state.doc);
          if (problems.length) throw new Error(problems.join('; '));
          // The active group is never inside a host that is out of sight.
          const l = activeLayout(dock.state);
          const g = dock.state.view.activeGroup;
          const host = g ? hostChain(l, g)[0] : undefined;
          if (host !== undefined && !dock.visiblePanels().includes(host)) throw new Error(`active group ${g} out of sight`);
          for (const n of Object.values(l.nodes)) {
            if (n.kind === 'panel' && ALL.find((t) => t.id === dock.state.doc.instances[n.instance]?.type)?.hostsDock && !dock.nestedIn(n.instance)) throw new Error(`${n.instance} has no dock`);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('undoing every step gives back the starting shape when no document opened or closed', () => {
    fc.assert(
      fc.property(steps, fc.constantFrom('desktop', 'mosaic', 'nested'), (seq, layout) => {
        const dock = makeDock();
        dock.setViewport({ width: 1200, height: 800 });
        dock.dispatch(cmd.layout.switch({ layout }));
        const start = snapshotOf(activeLayout(dock.state));
        for (const r of seq) {
          const c = pick(dock, r);
          if (['panel.open', 'panel.close', 'layout.switch', 'history.undo', 'history.redo'].includes(c.type)) continue;
          dock.dispatch(c);
        }
        let guard = 0;
        while (dock.history.canUndo() && guard++ < 200) dock.dispatch(cmd.history.undo());
        expect(snapshotOf(activeLayout(dock.state))).toEqual(start);
      }),
      { numRuns: 200 },
    );
  });

  it('saving and loading gives back the same document', async () => {
    await fc.assert(
      fc.asyncProperty(steps, async (seq) => {
        const dock = makeDock();
        for (const r of seq) dock.dispatch(pick(dock, r));
        const doc = JSON.parse(JSON.stringify(dock.exportDocument()));
        const other = makeDock({ storage: memoryStorage(doc) });
        expect(await other.ready).toMatchObject({ ok: true });
        // Windows come back floating; everything else is the same.
        const strip = (d: unknown) => JSON.parse(JSON.stringify(d).replace(/"type":"window"/g, '"type":"floating"'));
        if (!JSON.stringify(doc).includes('"type":"window"')) expect(other.state.doc).toEqual(doc);
        else expect(strip(other.state.doc).instances).toEqual(strip(doc).instances);
      }),
      { numRuns: 200 },
    );
  });
});
