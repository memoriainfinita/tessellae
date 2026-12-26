// SPDX-License-Identifier: GPL-3.0-or-later
import { nestedPresentation } from '../queries/levels.ts';
import type { Text } from '../registry.ts';
import { oneGroup } from './mobile.ts';
import { zones, type ZonesOptions } from './zones.ts';
import type {
  Axis,
  Cell,
  EdgeSide,
  HeaderPosition,
  Id,
  Layout,
  LayoutNode,
  Rect,
  RootNode,
  SheetHeight,
} from './types.ts';

/** Panel in a factory layout: an instance id (its type defaults to the same id, for single types) or a full ref. */
export type PanelRef =
  | string
  | { readonly id: Id; readonly type?: Id; readonly hidden?: boolean; readonly pinned?: boolean };

/** What `build.tabs` takes besides its panels. */
export interface TabsOptions {
  /** Stable group id; derived from the position when omitted. */
  readonly id?: Id;
  readonly role?: 'documents';
  readonly zone?: string;
  readonly active?: Id;
  readonly header?: HeaderPosition;
  readonly locked?: boolean;
  readonly autoHide?: boolean;
}

/** Nested description of a tree, by proportions. */
export type BuildNode =
  | { readonly split: Axis; readonly children: readonly (readonly [weight: number, node: BuildNode])[] }
  | ({ readonly tabs: readonly PanelRef[] } & TabsOptions)
  | { readonly stack: readonly PanelRef[]; readonly expanded?: readonly boolean[] }
  | {
      readonly grid: readonly (readonly [cell: Cell, node: BuildNode])[];
      readonly columns: number;
      readonly rowHeight?: number;
      readonly compact?: boolean | 'flow';
    }
  | ({ readonly mosaic: readonly BuildNode[] } & MosaicOptions)
  | { readonly sheet: BuildNode; readonly height?: SheetHeight };

/** A mosaic: automatic columns, at least 240 px each, and equal weights when omitted (`diseno-presentaciones.md`, 9). */
export interface MosaicOptions {
  readonly columns?: number | 'auto';
  /** Least column width for the automatic count, in CSS px. */
  readonly minColumn?: number;
  /** Weight of each column and of each row. */
  readonly cols?: readonly number[];
  readonly rows?: readonly number[];
}

/** Factory layout given by the app in its code. */
export interface FactoryLayout {
  readonly id: Id;
  /** Version of this factory layout; 1 when omitted. */
  readonly version?: number;
  /** Shown name; not saved. */
  readonly name?: Text;
  /** Presentation of the main root; `free` when omitted. */
  readonly presentation?: string;
  readonly main: BuildNode | null;
  readonly floating?: readonly { readonly rect: Rect; readonly node: BuildNode }[];
  readonly edges?: readonly { readonly side: EdgeSide; readonly node: BuildNode }[];
  /**
   * Mobile sheets, each a root holding one sheet node around its group; closed when
   * `height` is omitted, and only the first one given open stays open (`diseno-presentaciones.md`, 7, A).
   */
  readonly sheets?: readonly { readonly node: BuildNode; readonly height?: SheetHeight }[];
  /**
   * Nested docks, each hosted by the panel of an instance whose type `hostsDock`.
   * `presentation`: any but `mobile`; fixed inside a fixed dock and free
   * elsewhere when omitted (`diseno-presentaciones.md`, 10, 3).
   */
  readonly nested?: readonly { readonly host: Id; readonly node: BuildNode | null; readonly presentation?: string }[];
  /** Width classes for which this is the default layout. */
  readonly widths?: readonly string[];
}

/** Helpers to write factory layouts. */
export const build = {
  split: (axis: Axis, ...children: (readonly [number, BuildNode])[]): BuildNode => ({ split: axis, children }),
  tabs: (panels: readonly PanelRef[], options: TabsOptions = {}): BuildNode => ({ tabs: panels, ...options }),
  stack: (panels: readonly PanelRef[], expanded?: readonly boolean[]): BuildNode =>
    expanded ? { stack: panels, expanded } : { stack: panels },
  grid: (columns: number, ...cells: (readonly [Cell, BuildNode])[]): BuildNode => ({ grid: cells, columns }),
  /** A board: widgets in cells, one panel each (`diseno-presentaciones.md`, 8, 4). 12 columns when omitted. */
  board: (options: { readonly columns?: number; readonly rowHeight?: number; readonly compact?: boolean | 'flow' }, ...widgets: (readonly [Cell, PanelRef])[]): BuildNode => ({
    grid: widgets.map(([cell, ref]) => [cell, { tabs: [ref] }] as const),
    columns: options.columns ?? 12,
    ...(options.rowHeight !== undefined ? { rowHeight: options.rowHeight } : {}),
    ...(options.compact !== undefined ? { compact: options.compact } : {}),
  }),
  /** A mosaic: groups by rows, in columns and rows common to all (`diseno-presentaciones.md`, 9). */
  mosaic: (options: MosaicOptions, ...groups: BuildNode[]): BuildNode => ({ ...options, mosaic: groups }),
  sheet: (node: BuildNode, height?: SheetHeight): BuildNode => (height ? { sheet: node, height } : { sheet: node }),
  /** Side zones around the documents zone, by corners (`diseno-presentaciones.md`, 2). */
  zones: (options: ZonesOptions): BuildNode => zones(options),
};

/** Result of building a factory layout. */
export interface Built {
  readonly layout: Layout;
  /** Instances it places, with their types. */
  readonly instances: Readonly<Record<Id, Id>>;
}

function refOf(r: PanelRef): { id: Id; type: Id; hidden: boolean; pinned: boolean } {
  return typeof r === 'string'
    ? { id: r, type: r, hidden: false, pinned: false }
    : { id: r.id, type: r.type ?? r.id, hidden: r.hidden ?? false, pinned: r.pinned ?? false };
}

/**
 * Build the node table of a factory layout. Ids are deterministic (from the
 * position in the description), so «Reset» gives back the same group ids.
 */
export function buildLayout(def: FactoryLayout): Built {
  const nodes: Record<Id, LayoutNode> = {};
  const active: Record<Id, Id> = {};
  const instances: Record<Id, Id> = {};
  const roots: Id[] = [];
  const presentation = def.presentation ?? 'free';

  const add = (n: LayoutNode): void => {
    if (n.id in nodes) throw new Error(`tessellae: duplicate id ${n.id} in factory layout ${def.id}`);
    nodes[n.id] = n;
  };

  const panel = (r: PanelRef, parent: Id): Id => {
    const ref = refOf(r);
    if (ref.id in instances) throw new Error(`tessellae: instance ${ref.id} placed twice in factory layout ${def.id}`);
    instances[ref.id] = ref.type;
    const id = `p:${ref.id}`;
    add({
      kind: 'panel',
      id,
      parent,
      instance: ref.id,
      ...(ref.hidden ? { hidden: true } : {}),
      ...(ref.pinned ? { pinned: true } : {}),
    });
    return id;
  };

  const node = (b: BuildNode, parent: Id, path: string): Id => {
    if ('split' in b) {
      const id = `s:${path}`;
      const children = b.children.map(([, c], i) => node(c, id, `${path}.${i}`));
      add({ kind: 'split', id, parent, axis: b.split, children, sizes: b.children.map(([w]) => w), basis: null });
      return id;
    }
    if ('tabs' in b) {
      const id = b.id ?? `g:${path}`;
      const children = b.tabs.map((r) => panel(r, id));
      add({
        kind: 'tabs',
        id,
        parent,
        children,
        ...(b.role ? { role: b.role } : {}),
        ...(b.zone ? { zone: b.zone } : {}),
        ...(b.header ? { header: b.header } : {}),
        ...(b.locked ? { locked: true } : {}),
        ...(b.autoHide ? { autoHide: true } : {}),
      });
      const visible = b.tabs.map(refOf).filter((r) => !r.hidden);
      const act = b.active ?? visible[0]?.id;
      if (act !== undefined) active[id] = act;
      return id;
    }
    if ('stack' in b) {
      const id = `k:${path}`;
      const children = b.stack.map((r) => panel(r, id));
      add({ kind: 'stack', id, parent, children, expanded: b.stack.map((_, i) => b.expanded?.[i] ?? true) });
      return id;
    }
    if ('grid' in b) {
      const id = `x:${path}`;
      const children = b.grid.map(([, c], i) => node(c, id, `${path}.${i}`));
      add({
        kind: 'grid',
        id,
        parent,
        children,
        columns: b.columns,
        cells: b.grid.map(([cell]) => cell),
        ...(b.rowHeight !== undefined ? { rowHeight: b.rowHeight } : {}),
        ...(b.compact !== undefined ? { compact: b.compact } : {}),
      });
      return id;
    }
    if ('mosaic' in b) {
      const id = `m:${path}`;
      const children = b.mosaic.map((c, i) => node(c, id, `${path}.${i}`));
      add({
        kind: 'mosaic',
        id,
        parent,
        children,
        columns: b.columns ?? 'auto',
        ...(b.minColumn !== undefined ? { minColumn: b.minColumn } : {}),
        cols: b.cols ?? [],
        rows: b.rows ?? [],
      });
      return id;
    }
    const id = `h:${path}`;
    const child = node(b.sheet, id, `${path}.0`);
    add({ kind: 'sheet', id, parent, children: [child], height: b.height ?? 'peek' });
    return id;
  };

  const root = (rid: Id, place: RootNode['place'], b: BuildNode | null, path: string, rules = presentation): void => {
    const children = b ? [node(b, rid, path)] : [];
    add({ kind: 'root', id: rid, parent: null, children, place, presentation: rules });
    roots.push(rid);
  };

  root('r:main', { type: 'main' }, def.main, 'main');
  def.floating?.forEach((f, i) => root(`r:float.${i}`, { type: 'floating', rect: f.rect, z: i }, f.node, `float.${i}`));
  def.edges?.forEach((e) => root(`r:edge.${e.side}`, { type: 'edge', side: e.side }, e.node, `edge.${e.side}`));
  let open = false;
  def.sheets?.forEach((sh, i) => {
    const want = sh.height ?? 'closed';
    const height: SheetHeight = want !== 'closed' && !open ? want : 'closed';
    if (height !== 'closed') open = true;
    root(`r:sheet.${i}`, { type: 'sheet' }, { sheet: sh.node, height }, `sheet.${i}`);
  });
  def.nested?.forEach((n) =>
    // In the mobile view, one group with every panel (`diseno-presentaciones.md`, 10, 18).
    root(`r:nested.${n.host}`, { type: 'nested', host: n.host }, presentation === 'mobile' ? oneGroup(n.node) : n.node, `nested.${n.host}`, nestedPresentation(presentation, n.presentation)),
  );

  const layout: Layout = {
    id: def.id,
    origin: { factory: def.id, version: def.version ?? 1 },
    nodes,
    roots,
    active,
  };
  return { layout, instances };
}
