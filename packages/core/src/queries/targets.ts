// SPDX-License-Identifier: GPL-3.0-or-later
import type { Env } from '../env.ts';
import { ancestors, groupOf, mainRoot, panelNode, rootOf, rootsOf, tabGroups } from '../model/nodes.ts';
import type { Axis, Cell, DockState, EdgeSide, Id, Layout, MosaicNode, PanelNode, Rect, RootNode, Side, TabsNode } from '../model/types.ts';
import { admits, type PresentationRules } from '../presentation.ts';
import { allows, tagsShare, type PanelType, type Where } from '../registry.ts';
import { dockRoot, hostChain, outerRoot, panelsInside } from './levels.ts';
import { shownGroups } from './mosaic.ts';

/** Abstract destination of a move. */
export type Target =
  | { readonly kind: 'group'; readonly group: Id; readonly index?: number }
  | { readonly kind: 'beside'; readonly node: Id; readonly axis: Axis; readonly side: Side }
  /** `root`: the nested dock whose zone it is; the main dock's without it (`diseno-presentaciones.md`, 10, 4). */
  | { readonly kind: 'zone'; readonly zone: string; readonly root?: Id }
  | { readonly kind: 'float'; readonly rect?: Rect }
  | { readonly kind: 'edge'; readonly side: EdgeSide }
  | { readonly kind: 'window' }
  | { readonly kind: 'root'; readonly root: Id }
  /** A new mobile sheet (`diseno-presentaciones.md`, 7, A). */
  | { readonly kind: 'sheet' }
  /** A new widget on a board, at `cell` or in the first spot it fits (`diseno-presentaciones.md`, 8, 2). */
  | { readonly kind: 'cell'; readonly grid: Id; readonly cell?: Cell }
  /**
   * A place of its own in a mosaic: `index` counts its other groups, hidden
   * ones too; at the end without it (`diseno-presentaciones.md`, 9, 12 and hueco 27).
   */
  | { readonly kind: 'tile'; readonly mosaic: Id; readonly index?: number };

/** What is being moved: one panel instance or a whole tab group. */
export type Movable = { readonly instance: Id } | { readonly group: Id };

/** What can be placed: something that moves, or a panel of a type not open yet («open here»; `diseno-arrastre.md`, 2). */
export type Placeable = Movable | { readonly panelType: Id };

/** Context given to a type's `canMove`. */
export interface MoveContext {
  readonly state: DockState;
  readonly instance: Id;
  readonly target: Target;
}

/** The sides of the dock where a panel can be kept. */
export const EDGE_SIDES: readonly EdgeSide[] = ['inline-start', 'inline-end', 'block-start', 'block-end'];
const AXES: readonly Axis[] = ['inline', 'block'];
const SIDES: readonly Side[] = ['start', 'end'];

/** Active layout of a state. */
export function activeLayout(state: DockState): Layout {
  const l = state.doc.layouts[state.view.layout];
  if (!l) throw new Error(`tessellae: missing active layout ${state.view.layout}`);
  return l;
}

/** Instances being moved. */
export function movingInstances(layout: Layout, what: Movable): Id[] {
  if ('instance' in what) return [what.instance];
  const g = layout.nodes[what.group];
  if (g?.kind !== 'tabs') return [];
  return g.children.flatMap((c) => {
    const p = layout.nodes[c];
    return p?.kind === 'panel' ? [p.instance] : [];
  });
}

function typeOf(state: DockState, env: Env, instance: Id): PanelType | undefined {
  const i = state.doc.instances[instance];
  return i ? env.types.get(i.type) : undefined;
}

function presentationOfRoot(layout: Layout, env: Env, root: Id | undefined): PresentationRules | undefined {
  const r = root ? layout.nodes[root] : undefined;
  return r?.kind === 'root' ? env.presentations.get(r.presentation) : undefined;
}

/** The first stack of a zone, in its own dock: the main one, or that of a nested root. */
export function zoneStack(layout: Layout, t: { readonly zone: string; readonly root?: Id }): TabsNode | undefined {
  return tabGroups(layout).find((g) => g.zone === t.zone && nestedIdOf(layout, g.id) === t.root);
}

/** The nested root a node is in, or undefined in the main dock. */
function nestedIdOf(layout: Layout, id: Id): Id | undefined {
  const r = dockRoot(layout, id);
  return r?.place.type === 'nested' ? r.id : undefined;
}

/** The node a target is at, if it is in the tree already. */
export function targetNode(layout: Layout, t: Target): Id | undefined {
  switch (t.kind) {
    case 'group':
      return t.group;
    case 'beside':
      return t.node;
    case 'root':
      return t.root;
    case 'cell':
      return t.grid;
    case 'tile':
      return t.mosaic;
    case 'zone':
      return zoneStack(layout, t)?.id;
    default:
      return undefined;
  }
}

/** True if a dock lets things in and out: its presentation moves panels. */
function dockMoves(env: Env, root: RootNode | undefined, what: Movable): boolean {
  const p = root ? env.presentations.get(root.presentation) : undefined;
  return p?.commands ? p.commands('instance' in what ? 'panel.move' : 'group.move') : true;
}

/** Root and place kind a target lands in. */
function landing(layout: Layout, t: Target): { root: Id | undefined; place: Where | 'main' } {
  switch (t.kind) {
    case 'float':
      return { root: undefined, place: 'floating' };
    case 'edge':
      return { root: undefined, place: 'edge' };
    case 'window':
      return { root: undefined, place: 'window' };
    case 'sheet':
      return { root: undefined, place: 'sheet' };
    default:
      return landingOfNode(layout, targetNode(layout, t));
  }
}

function landingOfNode(layout: Layout, id: Id | undefined): { root: Id | undefined; place: Where | 'main' } {
  if (!id) return { root: undefined, place: 'main' };
  const root = rootOf(layout, id);
  const r = root ? layout.nodes[root] : undefined;
  if (r?.kind !== 'root') return { root, place: 'main' };
  const p = r.place.type;
  return { root, place: p === 'main' ? 'main' : p };
}

/** Places a target puts a panel in, to compare with a type's `containers`. */
function wheres(layout: Layout, t: Target): Where[] {
  const out: Where[] = [];
  const l = landing(layout, t);
  if (l.place !== 'main') out.push(l.place);
  const g = layout.nodes[targetNode(layout, t) ?? ''];
  // In a nested dock, also the place its outermost host is in (`diseno-presentaciones.md`, 10, hueco 6).
  if (l.place === 'nested' && g) {
    const outer = outerRoot(layout, g.id)?.place.type;
    if (outer !== undefined && outer !== 'main' && outer !== 'nested') out.push(outer);
  }
  out.push('tabs');
  if (t.kind === 'group' || t.kind === 'zone') {
    if (g?.kind === 'tabs' && g.role === 'documents') out.push('documents');
  }
  const chain = g ? [g.id, ...ancestors(layout, g.id)] : [];
  for (const a of chain) {
    const k = layout.nodes[a]?.kind;
    if (k === 'sheet' && !out.includes('sheet')) out.push('sheet');
    if (k === 'grid') out.push('grid');
  }
  return out;
}

/** True if moving would put a dock host inside its own nested dock. */
function createsCycle(layout: Layout, moving: ReadonlySet<Id>, root: Id | undefined): boolean {
  let r = root;
  let guard = 0;
  while (r && guard++ < 100) {
    const node = layout.nodes[r];
    if (node?.kind !== 'root' || node.place.type !== 'nested') return false;
    if (moving.has(node.place.host)) return true;
    const host = panelNode(layout, node.place.host);
    r = host ? rootOf(layout, host.id) : undefined;
  }
  return false;
}

/** Instances already in the group, zone or window a target lands in, for affinity checks. */
function neighbours(layout: Layout, t: Target, landingRoot: Id | undefined): { group: Id[]; window: Id[]; zone: Id[] } {
  const instOf = (gid: Id): Id[] => {
    const g = layout.nodes[gid];
    return g?.kind === 'tabs'
      ? g.children.flatMap((c) => {
          const p = layout.nodes[c];
          return p?.kind === 'panel' ? [p.instance] : [];
        })
      : [];
  };
  const groupId = t.kind === 'group' ? t.group : t.kind === 'zone' ? zoneStack(layout, t)?.id : undefined;
  const group = groupId ? instOf(groupId) : [];
  let window: Id[] = [];
  // Sharing a window counts every level; sharing a zone, only its own dock (`diseno-presentaciones.md`, 10, hueco 7).
  const r = landingRoot ? outerRoot(layout, landingRoot) : undefined;
  if (r && (r.place.type === 'floating' || r.place.type === 'window')) {
    window = tabGroups(layout)
      .filter((g) => outerRoot(layout, g.id)?.id === r.id)
      .flatMap((g) => instOf(g.id));
  }
  const zoneName = groupId ? (layout.nodes[groupId] as { zone?: string } | undefined)?.zone : undefined;
  const zone =
    zoneName !== undefined && groupId !== undefined
      ? tabGroups(layout)
          .filter((g) => g.zone === zoneName && nestedIdOf(layout, g.id) === nestedIdOf(layout, groupId))
          .flatMap((g) => instOf(g.id))
      : [];
  return { group, window, zone };
}

/**
 * The group that moves as it is, with its id, when something goes to a place
 * of the mosaic it is already in: the group, or that of a panel alone in it.
 */
export function ownTile(layout: Layout, what: Placeable, mosaic: Id): Id | undefined {
  if ('panelType' in what) return undefined;
  const g = 'group' in what ? layout.nodes[what.group] : groupOf(layout, what.instance);
  if (g?.kind !== 'tabs' || g.parent !== mosaic) return undefined;
  return 'group' in what || g.children.length === 1 ? g.id : undefined;
}

/** True if a group put at `index` of its mosaic is seen elsewhere than now. */
function movesTile(state: DockState, env: Env, layout: Layout, m: MosaicNode, group: Id, index: number): boolean {
  const rest = m.children.filter((c) => c !== group);
  const next = [...rest.slice(0, index), group, ...rest.slice(index)];
  const shown = new Set(shownGroups(layout, state.doc, env, m));
  const seen = (ids: readonly Id[]): readonly Id[] => (shown.has(group) ? ids.filter((c) => shown.has(c)) : ids);
  const now = seen(m.children);
  return seen(next).some((c, i) => c !== now[i]);
}

/** Whether one target is valid for what is moved. */
export function checkTarget(
  state: DockState,
  env: Env,
  what: Placeable,
  t: Target,
  /** `ignoreFilter`: skip the presentation's target filter, for «Dock» back to where the app had it. */
  options: { readonly ignoreLock?: boolean; readonly ignoreFilter?: boolean } = {},
): boolean {
  const layout = activeLayout(state);
  // A new panel follows `panel.open`: allowed with the layout locked, never into a locked group.
  const fresh = 'panelType' in what ? env.types.get(what.panelType) ?? null : undefined;
  if (fresh === null) return false;
  const ignoreLock = options.ignoreLock || fresh !== undefined;
  // A locked layout only lets new or shown instances into existing groups, an empty root or an empty mosaic.
  const mosaic = t.kind === 'tile' ? layout.nodes[t.mosaic] : undefined;
  const firstTile = mosaic?.kind === 'mosaic' && mosaic.children.length === 0;
  if (layout.locked && !(ignoreLock && (t.kind === 'group' || t.kind === 'zone' || t.kind === 'root' || firstTile))) return false;
  if (fresh && t.kind === 'group' && (layout.nodes[t.group] as TabsNode | undefined)?.locked) return false;
  const moving = 'panelType' in what ? [] : movingInstances(layout, what);
  if (!fresh && moving.length === 0) return false;
  const movingSet = new Set(moving);
  const sourceGroup = 'panelType' in what ? undefined : 'group' in what ? what.group : groupOf(layout, what.instance)?.id;

  // The target must exist and not be the thing itself.
  switch (t.kind) {
    case 'group': {
      const g = layout.nodes[t.group];
      if (g?.kind !== 'tabs') return false;
      if ('group' in what && t.group === what.group) return false;
      if ('instance' in what && t.group === sourceGroup && !reorders(layout, g, what.instance, t.index)) return false;
      break;
    }
    case 'beside': {
      const n = layout.nodes[t.node];
      if (!n || n.kind === 'panel' || n.kind === 'root') return false;
      if ('group' in what && (t.node === what.group || ancestors(layout, t.node).includes(what.group))) return false;
      if ('instance' in what && t.node === sourceGroup) {
        const g = layout.nodes[t.node];
        if (g?.kind === 'tabs' && g.children.length <= 1) return false;
      }
      // Beside a mosaic left with nothing there is nothing to be beside.
      if (n.kind === 'mosaic') {
        const own = ownTile(layout, what, n.id);
        if (!n.children.some((c) => c !== own)) return false;
      }
      break;
    }
    case 'tile': {
      if (mosaic?.kind !== 'mosaic' || !admits(presentationOfRoot(layout, env, rootOf(layout, t.mosaic)), 'mosaic', 'tabs')) return false;
      const own = ownTile(layout, what, mosaic.id);
      const others = mosaic.children.length - (own !== undefined ? 1 : 0);
      if (t.index !== undefined && (!Number.isInteger(t.index) || t.index < 0 || t.index > others)) return false;
      if (own !== undefined && !movesTile(state, env, layout, mosaic, own, t.index ?? others)) return false;
      break;
    }
    case 'zone': {
      // It lands in the zone's first stack: never the thing itself, nor where it already is.
      const g = zoneStack(layout, t);
      if (!g) return false;
      if ('group' in what && g.id === what.group) return false;
      if ('instance' in what && g.id === sourceGroup) return false;
      break;
    }
    case 'root': {
      const r = layout.nodes[t.root];
      if (r?.kind !== 'root' || r.children.length > 0) return false;
      break;
    }
    case 'cell': {
      const g = layout.nodes[t.grid];
      if (g?.kind !== 'grid' || !admits(presentationOfRoot(layout, env, rootOf(layout, t.grid)), 'grid', 'tabs')) return false;
      // A widget of this board moves with `grid.move`, not as a new widget.
      if (sourceGroup !== undefined && g.children.includes(sourceGroup)) {
        const own = layout.nodes[sourceGroup];
        if ('group' in what || (own?.kind === 'tabs' && own.children.length <= 1)) return false;
      }
      break;
    }
    default:
      break;
  }

  const land = landing(layout, t);
  const pres = presentationOfRoot(layout, env, land.root ?? mainRoot(layout)?.id);
  if (t.kind === 'float' && !pres?.floating) return false;
  if (t.kind === 'edge' && !pres?.edges) return false;
  if (t.kind === 'window' && !pres?.windows) return false;
  if (t.kind === 'sheet' && !pres?.sheets) return false;
  // Between docks, both have a say: the one it leaves and the one it goes to (`diseno-presentaciones.md`, 10, 4).
  const sourceAt = 'panelType' in what ? undefined : 'group' in what ? what.group : panelNode(layout, what.instance)?.id;
  if (sourceAt !== undefined && !('panelType' in what)) {
    const from = dockRoot(layout, sourceAt);
    const fromRules = presentationOfRoot(layout, env, from?.id);
    if (t.kind === 'float' && !fromRules?.floating) return false;
    if (t.kind === 'edge' && !fromRules?.edges) return false;
    if (t.kind === 'window' && !fromRules?.windows) return false;
    if (t.kind === 'sheet' && !fromRules?.sheets) return false;
    const to = land.root !== undefined ? dockRoot(layout, land.root) : undefined;
    if (to && to.id !== from?.id && !options.ignoreFilter && !(dockMoves(env, from, what) && dockMoves(env, to, what))) return false;
  }
  // Inside a host of an unknown type nothing is painted (`diseno-presentaciones.md`, 10, hueco 15).
  if (land.root !== undefined && hostChain(layout, land.root).some((h) => !typeOf(state, env, h))) return false;
  // A group in a sheet going to a new sheet changes nothing.
  if (t.kind === 'sheet' && 'group' in what) {
    const r = layout.nodes[rootOf(layout, what.group) ?? ''];
    if (r?.kind === 'root' && r.place.type === 'sheet') return false;
  }
  if (t.kind === 'beside') {
    const n = layout.nodes[t.node];
    const parent = n?.parent ? layout.nodes[n.parent] : undefined;
    const reuse = parent?.kind === 'split' && parent.axis === t.axis;
    if (!reuse && !admits(pres, parent?.kind ?? 'root', 'split')) return false;
    if (!admits(pres, 'split', 'tabs')) return false;
  }
  if (createsCycle(layout, movingSet, land.root)) return false;

  const places = wheres(layout, t);
  const near = neighbours(layout, t, land.root);
  const subjects: { inst: Id | undefined; type: PanelType | undefined }[] = fresh
    ? [{ inst: undefined, type: fresh }]
    : moving.map((inst) => ({ inst, type: typeOf(state, env, inst) }));
  for (const { inst, type } of subjects) {
    if (type?.containers && !places.every((w) => type.containers?.includes(w))) return false;
    if ((t.kind === 'float' || t.kind === 'window') && !allows(type, 'float')) return false;
    if (t.kind === 'edge' && !allows(type, 'edge')) return false;
    for (const other of near.group) {
      if (movingSet.has(other)) continue;
      if (!tagsShare(type?.tags?.group, typeOf(state, env, other)?.tags?.group)) return false;
    }
    for (const other of near.window) {
      if (movingSet.has(other)) continue;
      if (!tagsShare(type?.tags?.window, typeOf(state, env, other)?.tags?.window)) return false;
    }
    for (const other of near.zone) {
      if (movingSet.has(other)) continue;
      if (!tagsShare(type?.tags?.zone, typeOf(state, env, other)?.tags?.zone)) return false;
    }
    // A panel not open yet has no instance to ask about.
    if (inst !== undefined && type?.canMove && !type.canMove({ state, instance: inst, target: t })) return false;
  }
  // What a host carries in its dock goes to the window with it (`diseno-presentaciones.md`, 10, hueco 7).
  if (near.window.length) {
    const inside = new Set(moving.flatMap((i) => panelsInside(layout, i).map((p) => p.instance)));
    for (const i of inside)
      for (const other of near.window) {
        if (movingSet.has(other) || inside.has(other)) continue;
        if (!tagsShare(typeOf(state, env, i)?.tags?.window, typeOf(state, env, other)?.tags?.window)) return false;
      }
  }
  if (!options.ignoreFilter && pres?.filterTargets && !pres.filterTargets(state, what, [t]).length) return false;
  return true;
}

/**
 * Whether a placed panel is where its type's rules let it be: its containers,
 * floating and edge permissions, and the affinity tags of its group, window
 * and zone. Unknown types and panels not placed always fit. `canMove` is not
 * asked: it judges moves, not places (`diseno-ajustes.md`, R).
 */
export function placeFits(state: DockState, env: Env, instance: Id): boolean {
  const layout = activeLayout(state);
  const g = groupOf(layout, instance);
  const type = typeOf(state, env, instance);
  if (!g || !type) return true;
  const t: Target = { kind: 'group', group: g.id };
  const places = wheres(layout, t);
  if (type.containers && !places.every((w) => type.containers?.includes(w))) return false;
  const land = landing(layout, t);
  if ((land.place === 'floating' || land.place === 'window') && !allows(type, 'float')) return false;
  if (land.place === 'edge' && !allows(type, 'edge')) return false;
  const near = neighbours(layout, t, land.root);
  for (const [scope, list] of [['group', near.group], ['window', near.window], ['zone', near.zone]] as const) {
    for (const other of list) {
      if (other === instance) continue;
      if (!tagsShare(type.tags?.[scope], typeOf(state, env, other)?.tags?.[scope])) return false;
    }
  }
  return true;
}

/**
 * A panel moved within its own group: `index` counts the other tabs. It must
 * change the order and keep pinned tabs first.
 */
function reorders(layout: Layout, g: TabsNode, instance: Id, index: number | undefined): boolean {
  if (index === undefined) return false;
  const p = panelNode(layout, instance);
  if (!p) return false;
  const rest = g.children.filter((c) => c !== p.id);
  if (index < 0 || index > rest.length || index === g.children.indexOf(p.id)) return false;
  const pinned = rest.filter((c) => (layout.nodes[c] as PanelNode | undefined)?.pinned).length;
  return p.pinned ? index <= pinned : index >= pinned;
}

/**
 * Valid targets for what is moved: used by the move menu, the keyboard drag and
 * the drop compass. Pointer drops accept only these.
 */
export function targets(state: DockState, env: Env, what: Placeable): Target[] {
  const layout = activeLayout(state);
  // A locked layout still takes new panels into its groups (`panel.open`); nothing moves.
  if (layout.locked && !('panelType' in what)) return [];
  const out: Target[] = [];
  const own = 'instance' in what ? groupOf(layout, what.instance)?.id : undefined;
  // The dock of a hidden host is not offered; that of an inactive tab is (`diseno-presentaciones.md`, 10, 16).
  const reachable = (id: Id): boolean => hostChain(layout, id).every((h) => panelNode(layout, h)?.hidden !== true);
  const groups = tabGroups(layout).filter((g) => reachable(g.id));
  for (const g of groups) {
    if (g.id !== own) out.push({ kind: 'group', group: g.id });
    // Order within its own group, without dragging (`prd.md`, Principios: alternative to every drag).
    else for (let i = 0; i < g.children.length; i++) out.push({ kind: 'group', group: g.id, index: i });
    for (const axis of AXES) for (const side of SIDES) out.push({ kind: 'beside', node: g.id, axis, side });
  }
  // Each zone, also an empty one (`diseno-presentaciones.md`, 2).
  const zones = new Set<string>();
  for (const g of groups) {
    if (g.zone === undefined) continue;
    const root = nestedIdOf(layout, g.id);
    const key = `${root ?? ''}|${g.zone}`;
    if (zones.has(key)) continue;
    zones.add(key);
    out.push({ kind: 'zone', zone: g.zone, ...(root !== undefined ? { root } : {}) });
  }
  for (const r of rootsOf(layout)) {
    if (!reachable(r.id)) continue;
    const top = r.children[0];
    if (top === undefined) {
      if (r.place.type === 'main' || r.place.type === 'nested') out.push({ kind: 'root', root: r.id });
      continue;
    }
    // Beside everything in its dock, nested ones too.
    if (layout.nodes[top]?.kind === 'split' && (r.place.type === 'main' || r.place.type === 'nested')) {
      for (const axis of AXES) for (const side of SIDES) out.push({ kind: 'beside', node: top, axis, side });
    }
  }
  // Each board, as a new widget in its first free spot (`diseno-presentaciones.md`, 8, 2).
  for (const n of Object.values(layout.nodes)) if (n.kind === 'grid' && reachable(n.id)) out.push({ kind: 'cell', grid: n.id });
  // Each mosaic: before each group shown, at the end, and beside it whole (`diseno-presentaciones.md`, 9, 12).
  for (const m of Object.values(layout.nodes)) {
    if (m.kind !== 'mosaic' || !reachable(m.id)) continue;
    const self = ownTile(layout, what, m.id);
    const rest = m.children.filter((c) => c !== self);
    const shown = shownGroups(layout, state.doc, env, m);
    rest.forEach((c, index) => shown.includes(c) && out.push({ kind: 'tile', mosaic: m.id, index }));
    out.push({ kind: 'tile', mosaic: m.id });
    for (const axis of AXES) for (const side of SIDES) out.push({ kind: 'beside', node: m.id, axis, side });
  }
  out.push({ kind: 'float' });
  for (const side of EDGE_SIDES) out.push({ kind: 'edge', side });
  out.push({ kind: 'window' });
  out.push({ kind: 'sheet' });
  return out.filter((t) => checkTarget(state, env, what, t));
}
