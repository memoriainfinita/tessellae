// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Dragging a tab or a whole group with the pointer (`diseno-arrastre.md`).
 * Only the core's targets: a compass over the group under the pointer (inside
 * and its four sides) and on the edges of the layout, drawn with the valid
 * ones only; over a tab strip, insertion at that place with a line. A copy
 * follows the pointer. The drop is the same command as «Move…», announced
 * the same way. Escape cancels.
 */
import { hostAbove, mainRoot, nestedRoot, outerRoot, panelNode, rootsOf, type Id, type Movable, type Placeable, type Target } from '@tessellae/core';
import { afterPaint } from '../focus.ts';
import { edgeDirection } from '../messages.ts';
import type { DockView, Surface } from '../view.ts';
import { AutoScroll } from './autoscroll.ts';

export interface Point {
  readonly clientX: number;
  readonly clientY: number;
}

type Side = 'inline-start' | 'inline-end' | 'block-start' | 'block-end';

interface Spot {
  /** Compass button or tab strip, in client coordinates. */
  readonly rect: DOMRect;
  readonly target: Target;
  readonly el: Element;
  readonly side?: Side;
  /** Its compass cell, lit while chosen. */
  readonly cell?: HTMLElement;
  /** A tab strip: the place is worked out from the pointer. */
  readonly strip?: boolean;
}

const SIDES: readonly Side[] = ['block-start', 'inline-end', 'block-end', 'inline-start'];
const CELL = 36;
/** Thickness of the drop strips of the edges. */
const BAND = 8;

export class MoveDrag {
  private readonly v: DockView;
  private what: Placeable | null = null;
  private targets: Target[] = [];
  private ghost: HTMLElement | null = null;
  private compass: HTMLElement | null = null;
  private edges: HTMLElement | null = null;
  private line: HTMLElement | null = null;
  private over: Id | null = null;
  private edgeRoot: Id | null = null;
  /** The docks under the pointer, from the outermost in: the last one rules (`diseno-presentaciones.md`, 10, 15). */
  private docks: readonly Id[] = [];
  /** The dock its edges are drawn for. */
  private edgeDock: Id | undefined;
  private edgeSpots: Spot[] = [];
  private groupSpots: Spot[] = [];
  /** The buttons of groups hidden in the edges: a drop there goes into the group, without peeking it, whose top layer would cover the compass and the copy. */
  private buttonSpots: Spot[] = [];
  private chosen: Spot | null = null;
  /** The window the drag happens in: pointer events do not cross windows (`diseno-presentaciones.md`, 6, 6). */
  private surf: Surface;
  private readonly scroll: AutoScroll;

  constructor(v: DockView) {
    this.v = v;
    this.surf = v.main;
    this.scroll = new AutoScroll((at) => {
      if (!this.what) return;
      // The cells moved under the pointer: the compass is drawn again where they are now.
      this.over = null;
      this.drawCompass(null);
      this.edgeRoot = null;
      this.edges?.remove();
      this.edges = null;
      this.move(at);
    });
  }

  /** What scrolls under a point, the innermost first: a board or grid, or a nested dock that does not fit. */
  private boxAt(x: number, y: number): HTMLElement | null {
    const v = this.v;
    const l = v.layout();
    const root = this.rootAt(x, y);
    const docks: (Id | undefined)[] = [...this.docks].reverse();
    for (const dock of [...docks, undefined]) {
      for (const n of Object.values(l.nodes)) {
        const el = n.kind === 'mosaic' ? v.mosaics.el(n.id) : n.kind === 'grid' ? v.board.el(n.id) : undefined;
        if (!el || el.ownerDocument !== this.surf.doc || !this.isIn(n.id, root, dock)) continue;
        const r = el.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        // One inside that fits leaves the scroll to those around it.
        if (dock === undefined || el.scrollHeight > el.clientHeight) return el;
      }
      const body = dock === undefined ? null : v.nested.bodyEl(dock);
      if (body && body.scrollHeight > body.clientHeight) return body;
    }
    return null;
  }

  /** The node is in the dock of that host, or in that root itself without one. */
  private isIn(node: Id, root: Id | null, dock: Id | undefined): boolean {
    const l = this.v.layout();
    return hostAbove(l, node) === dock && (root === null || outerRoot(l, node)?.id === root);
  }

  /** Instances being moved: their own docks are no target. */
  private moving(): Set<Id> {
    const l = this.v.layout();
    const what = this.what;
    if (!what || 'panelType' in what) return new Set();
    if ('instance' in what) return new Set([what.instance]);
    const g = l.nodes[what.group];
    const out = new Set<Id>();
    if (g?.kind === 'tabs')
      for (const c of g.children) {
        const p = l.nodes[c];
        if (p?.kind === 'panel') out.add(p.instance);
      }
    return out;
  }

  /** The root under a point in the drag's window: the separate window's, or the front floating one or the main. */
  private rootAt(x: number, y: number): Id | null {
    return this.surf.root ?? this.v.floats.rootAt(x, y);
  }

  get active(): boolean {
    return this.what !== null;
  }

  /**
   * Start showing targets for `what`. A panel type not open yet comes from
   * outside (native drop): the browser draws its own copy, so none here.
   */
  start(what: Placeable, at: Point): boolean {
    const v = this.v;
    const fresh = 'panelType' in what;
    if (!fresh && v.lockedOut('instance' in what ? 'panel.move' : 'group.move')) {
      // The pointer's window: a drag can start in a separate one.
      const from = (at as Partial<Event>).target as Node | null | undefined;
      v.lockedRefusal({ x: at.clientX, y: at.clientY }, from?.ownerDocument ?? v.doc);
      return false;
    }
    // Where nothing moves (fixed), a press on a tab does not start a drag.
    const node = fresh ? undefined : 'instance' in what ? panelNode(v.layout(), what.instance)?.id : what.group;
    if (!fresh && !v.dock.permits('instance' in what ? 'panel.move' : 'group.move', node)) return false;
    let targets = v.dock.targets(what).filter((t) => v.menuBuilders.paintable(t));
    // In the mobile view a dragged tab only reorders its bar; to a sheet it goes by the menu (`diseno-presentaciones.md`, 7, decision 2).
    if (v.mobile.active && !fresh) {
      const own = 'instance' in what ? v.groupOfInstance(what.instance) : null;
      targets = own ? targets.filter((t) => t.kind === 'group' && t.group === own) : [];
    }
    if (!targets.length) return false;
    // A long press may have opened the menu; moving closes it (`spec-dom.md`, 6).
    if (v.menus.isOpen) v.menus.close(false);
    const from = (at as Partial<Event>).target;
    this.surf = v.surfaceOf(from && typeof (from as Node).nodeType === 'number' ? (from as Node) : null);
    this.what = what;
    this.targets = targets;
    v.dragging(true);
    this.ghost = fresh ? null : this.makeGhost(what);
    this.move(at);
    return true;
  }

  move(at: Point): void {
    if (!this.what) return;
    const v = this.v;
    const c = this.surf.container.getBoundingClientRect();
    if (this.ghost) Object.assign(this.ghost.style, { left: `${at.clientX - c.left + 12}px`, top: `${at.clientY - c.top + 12}px` });
    // The sides of the whole layout: those of the root under the pointer, a window or the main one (gap 8), or of the innermost dock there.
    const root = this.rootAt(at.clientX, at.clientY);
    this.docks = v.nested.under(at.clientX, at.clientY, this.surf.doc, root, this.moving());
    const dock = this.docks[this.docks.length - 1];
    if (!this.edges || root !== this.edgeRoot || dock !== this.edgeDock) {
      this.edgeRoot = root;
      this.edgeDock = dock;
      this.drawEdges(root, dock);
    }
    const g = this.groupAt(at.clientX, at.clientY);
    if (g !== this.over) {
      this.over = g;
      this.drawCompass(g);
    }
    this.choose(at.clientX, at.clientY);
    this.scroll.over(this.boxAt(at.clientX, at.clientY), at);
  }

  /** The target under the pointer now, if any. */
  get target(): Target | null {
    return this.chosen?.target ?? null;
  }

  /** Stop and clear; returns where it would land, or null when cancelled or over nothing. */
  stop(cancelled: boolean): Target | null {
    const t = cancelled ? null : this.target;
    this.cleanup();
    return t;
  }

  /**
   * End of a tab or group drag: the same command as «Move…». With Shift held
   * at the drop, it floats there instead (`diseno-presentaciones.md`, 5, 14).
   */
  end(cancelled: boolean, e?: PointerEvent | null): void {
    const v = this.v;
    const what = this.what;
    const canFloat = this.targets.some((t) => t.kind === 'float');
    if (!cancelled && e?.shiftKey && what && !('panelType' in what) && canFloat) {
      this.cleanup();
      v.floats.float(what, { x: e.clientX, y: e.clientY }, true);
      return;
    }
    const to = this.stop(cancelled);
    if (!to || !what || 'panelType' in what) return;
    const r = 'instance' in what ? v.act({ type: 'panel.move', instance: what.instance, to }, { gesture: true }) : v.act({ type: 'group.move', group: what.group, to }, { gesture: true });
    if (r.status !== 'applied') return;
    // Into a group hidden in an edge: focus on its button, as when hiding one.
    const hidden = to.kind === 'group' && v.dock.state.view.peek !== to.group ? v.edges.buttonOf(to.group) : null;
    if ('instance' in what) {
      v.act({ type: 'panel.activate', instance: what.instance });
      afterPaint(v.activeWin(), () => (hidden ? v.edges.focusButton(to.kind === 'group' ? to.group : '') : v.focusTab(what.instance)));
    } else afterPaint(v.activeWin(), () => v.focusGroup(what.group));
  }

  private cleanup(): void {
    const v = this.v;
    for (const el of [this.ghost, this.compass, this.edges, this.line]) el?.remove();
    this.ghost = this.compass = this.edges = this.line = null;
    this.scroll.stop();
    this.what = null;
    this.targets = [];
    this.edgeSpots = [];
    this.groupSpots = [];
    for (const s of this.buttonSpots) s.cell?.removeAttribute('data-on');
    this.buttonSpots = [];
    this.chosen = null;
    this.over = null;
    this.edgeRoot = null;
    this.edgeDock = undefined;
    this.docks = [];
    v.preview(null);
    v.dragging(false);
    v.board.hideDrops();
  }

  /** The copy that follows the pointer: the tab, or the group with its name and tabs; marked with a border. */
  private makeGhost(what: Movable): HTMLElement {
    const v = this.v;
    const el = v.layer('tsl-ghost', this.surf.container);
    el.lang = v.lang;
    if ('instance' in what) {
      el.textContent = v.panelName(what.instance).text;
      return el;
    }
    const title = v.doc.createElement('strong');
    title.textContent = v.groupName(what.group);
    const list = v.doc.createElement('span');
    list.textContent = (v.groups.get(what.group)?.visibleInstances() ?? []).map((i) => v.panelName(i).text).join(', ');
    el.append(title, list);
    return el;
  }

  /** The group under the pointer: in the front window there, else in the main root; of the innermost dock there. */
  private groupAt(x: number, y: number): Id | null {
    const v = this.v;
    const root = this.rootAt(x, y);
    const dock = this.docks[this.docks.length - 1];
    // Over the main root, the groups docked in its edges too: they hang from roots of their own.
    const l = v.layout();
    const roots = root !== null && root === mainRoot(l)?.id ? [root, ...rootsOf(l).flatMap((r) => (r.place.type === 'edge' ? [r.id] : []))] : [root];
    for (const [id, g] of v.groups) {
      if (!g.el.isConnected || g.el.hasAttribute('inert') || g.el.ownerDocument !== this.surf.doc) continue;
      if (!roots.some((r) => this.isIn(id, r, dock))) continue;
      const r = g.el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
    }
    return null;
  }

  private has(t: Target): Target | undefined {
    return this.targets.find((x) => JSON.stringify(x) === JSON.stringify(t));
  }

  /** Compass over a group: inside and its four sides, the valid ones only. */
  private drawCompass(group: Id | null): void {
    const v = this.v;
    this.compass?.remove();
    this.compass = null;
    this.groupSpots = [];
    if (!group) return;
    const gel = v.groups.get(group)?.el;
    if (!gel) return;
    const r = gel.getBoundingClientRect();
    const c = this.surf.container.getBoundingClientRect();
    const box = v.layer('tsl-compass', this.surf.container);
    this.compass = box;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const add = (t: Target, dx: number, dy: number, side?: Side): void => {
      const b = v.doc.createElement('span');
      b.className = 'tsl-compass-cell';
      if (side) b.dataset.side = side;
      else b.dataset.side = 'center';
      Object.assign(b.style, { left: `${cx - c.left + dx - CELL / 2}px`, top: `${cy - c.top + dy - CELL / 2}px`, width: `${CELL}px`, height: `${CELL}px` });
      box.append(b);
      this.groupSpots.push({ rect: new DOMRect(cx + dx - CELL / 2, cy + dy - CELL / 2, CELL, CELL), target: t, el: gel, cell: b, ...(side ? { side } : {}) });
    };
    const inside = this.has({ kind: 'group', group });
    if (inside) add(inside, 0, 0);
    const rtl = v.rtl();
    // In a grid, the two sides put it before or after the cell (`diseno-presentaciones.md`, 9, 12).
    const tiles = this.what ? v.mosaics.sides(group, this.what) : [];
    for (const side of SIDES) {
      const [axis, s] = side.split('-') as ['inline' | 'block', 'start' | 'end'];
      const tile = tiles.find((x) => x.axis === axis && x.side === s)?.target;
      const t = this.has({ kind: 'beside', node: group, axis, side: s }) ?? (tile && this.has(tile));
      if (!t) continue;
      const physicalRight = (s === 'end') !== rtl;
      const dx = axis === 'inline' ? (physicalRight ? CELL + 4 : -CELL - 4) : 0;
      const dy = axis === 'block' ? (s === 'end' ? CELL + 4 : -CELL - 4) : 0;
      add(t, dx, dy, side);
    }
    this.stripSpots(group);
  }

  /** Over a tab strip: insertion at that place. */
  private stripSpots(group: Id): void {
    const v = this.v;
    const gel = v.groups.get(group)?.el;
    const list = v.groups.get(group)?.headerEl.querySelector<HTMLElement>('.tsl-tablist:not(.tsl-pinned):not([hidden])');
    if (!gel || !list || gel.hasAttribute('data-tsl-single')) return;
    const any = this.targets.some((t) => t.kind === 'group' && t.group === group);
    if (!any) return;
    this.groupSpots.push({ rect: list.getBoundingClientRect(), target: { kind: 'group', group }, el: list, strip: true });
  }

  /** Compass on the edges of the root or nested dock under the pointer, where it offers sides of its whole layout. */
  private drawEdges(root: Id | null, dock: Id | undefined): void {
    const v = this.v;
    this.edges?.remove();
    this.edgeSpots = [];
    const box = v.layer('tsl-compass tsl-compass-edges', this.surf.container);
    this.edges = box;
    const c = this.surf.container.getBoundingClientRect();
    const rtl = v.rtl();
    const l = v.layout();
    // An empty nested dock takes it whole (`diseno-presentaciones.md`, 10, 15).
    const body = dock === undefined ? null : v.nested.bodyEl(dock);
    const whole = dock === undefined ? undefined : this.has({ kind: 'root', root: nestedRoot(l, dock)?.id ?? '' });
    if (body && whole) this.edgeSpots.push({ rect: body.getBoundingClientRect(), target: whole, el: body });
    // The sides of a nested dock that scrolls: those of what is seen of it.
    const seen = body?.getBoundingClientRect();
    for (const t of this.targets) {
      if (t.kind !== 'beside' || v.groups.has(t.node)) continue;
      if (!this.isIn(t.node, root, dock)) continue;
      // Beside a whole grid that is only a part of the layout: from «Move…».
      if (l.nodes[t.node]?.kind === 'mosaic' && l.nodes[l.nodes[t.node]?.parent ?? '']?.kind !== 'root') continue;
      const el = v.nodeEl(t.node);
      if (!el) continue;
      const r = seen ?? el.getBoundingClientRect();
      const physicalRight = (t.side === 'end') !== rtl;
      const x = t.axis === 'inline' ? (physicalRight ? r.right - CELL - 4 : r.left + 4) : r.left + r.width / 2 - CELL / 2;
      const y = t.axis === 'block' ? (t.side === 'end' ? r.bottom - CELL - 4 : r.top + 4) : r.top + r.height / 2 - CELL / 2;
      const side = `${t.axis}-${t.side}` as Side;
      const b = v.doc.createElement('span');
      b.className = 'tsl-compass-cell';
      b.dataset.side = side;
      b.dataset.edge = '';
      Object.assign(b.style, { left: `${x - c.left}px`, top: `${y - c.top}px`, width: `${CELL}px`, height: `${CELL}px` });
      box.append(b);
      this.edgeSpots.push({ rect: new DOMRect(x, y, CELL, CELL), target: t, el, side, cell: b });
    }
    // An 8 px strip on each side of the dock an edge may take: dropping there docks to it (`diseno-presentaciones.md`, 7, decision 9).
    const frame = this.surf === v.main ? v.edges.frame : null;
    if (!frame?.isConnected) return;
    const f = frame.getBoundingClientRect();
    for (const t of this.targets) {
      if (t.kind !== 'edge') continue;
      const dir = edgeDirection(t.side, rtl);
      const rect =
        dir === 'left' ? new DOMRect(f.left, f.top, BAND, f.height)
        : dir === 'right' ? new DOMRect(f.right - BAND, f.top, BAND, f.height)
        : dir === 'above' ? new DOMRect(f.left, f.top, f.width, BAND)
        : new DOMRect(f.left, f.bottom - BAND, f.width, BAND);
      const b = v.doc.createElement('span');
      b.className = 'tsl-edge-drop';
      b.dataset.side = t.side;
      Object.assign(b.style, { left: `${rect.left - c.left}px`, top: `${rect.top - c.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      box.append(b);
      this.edgeSpots.push({ rect, target: t, el: b, cell: b });
    }
  }

  private choose(x: number, y: number): void {
    const v = this.v;
    const inRect = (r: DOMRect): boolean => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    // The buttons move with the strips: read where they are now.
    this.buttonSpots = v.edges.buttonsIn(this.surf.doc).flatMap(([g, b]) => {
      const t = this.has({ kind: 'group', group: g });
      return t ? [{ rect: b.getBoundingClientRect(), target: t, el: b, cell: b }] : [];
    });
    const all = [...this.buttonSpots, ...this.groupSpots, ...this.edgeSpots];
    // Compass cells first; a tab strip last, so a cell over it wins.
    const cell = all.find((s) => !s.strip && inRect(s.rect));
    const strip = cell ? undefined : all.find((s) => s.strip && inRect(s.rect));
    let spot: Spot | null = cell ?? null;
    if (strip?.target.kind === 'group') spot = this.insertion(strip.target.group, strip.el as HTMLElement, x, y);
    // Over a board: a new widget in the cell under the pointer (`diseno-presentaciones.md`, 8, 10).
    if (!spot) spot = this.boardSpot(x, y);
    else v.board.hideDrops();
    for (const s of all) s.cell?.toggleAttribute('data-on', s === spot);
    this.chosen = spot;
    if (!spot) {
      v.preview(null);
      this.showLine(null);
      return;
    }
    if (spot.strip) {
      v.preview(null);
      return;
    }
    this.showLine(null);
    v.preview(spot.side ? { el: spot.el, side: spot.side } : { el: spot.el });
  }

  /** A board under the pointer that takes a new widget: its cell there, shown as the drop spot. */
  private boardSpot(x: number, y: number): Spot | null {
    const v = this.v;
    const what = this.what;
    if (!what) return null;
    for (const t of this.targets) {
      if (t.kind !== 'cell' || hostAbove(v.layout(), t.grid) !== this.docks[this.docks.length - 1]) continue;
      const board = v.board.el(t.grid);
      if (!board || board.ownerDocument !== this.surf.doc) continue;
      const cell = v.board.dropCell(t.grid, what, { clientX: x, clientY: y });
      if (!cell) continue;
      this.showLine(null);
      return { rect: board.getBoundingClientRect(), target: { kind: 'cell', grid: t.grid, cell }, el: board, strip: true };
    }
    v.board.hideDrops();
    return null;
  }

  /**
   * Where a tab lands in a strip. In its own group the index counts the other
   * tabs, as the core's reorder targets do; in another group it is a place in
   * the group's tabs, validated by the core (`diseno-arrastre.md`, 2).
   */
  private insertion(group: Id, list: HTMLElement, x: number, y: number): Spot | null {
    const v = this.v;
    const what = this.what;
    if (!what) return null;
    const l = v.layout();
    const node = l.nodes[group];
    if (node?.kind !== 'tabs') return null;
    const vertical = list.getAttribute('aria-orientation') === 'vertical';
    const rtl = v.rtl();
    const moving = 'instance' in what ? what.instance : null;
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter((t) => t.dataset.tslInstance !== moving);
    let before: HTMLElement | null = null;
    for (const t of tabs) {
      const r = t.getBoundingClientRect();
      const mid = vertical ? r.top + r.height / 2 : r.left + r.width / 2;
      const p = vertical ? y : x;
      if (vertical || !rtl ? p < mid : p > mid) {
        before = t;
        break;
      }
    }
    const order = node.children.flatMap((c) => {
      const p = l.nodes[c];
      return p?.kind === 'panel' && p.instance !== moving ? [p.instance] : [];
    });
    const index = before ? order.indexOf(before.dataset.tslInstance as Id) : order.length;
    if (index < 0) return null;
    const t: Target = { kind: 'group', group, index };
    const own = moving && panelNode(l, moving)?.parent === group;
    const ok = own ? !!this.has(t) : !!this.has({ kind: 'group', group }) && v.dock.checkTarget(what, t);
    if (!ok) {
      this.showLine(null);
      return null;
    }
    this.showLine({ list, before, vertical, rtl, last: tabs[tabs.length - 1] ?? null });
    return { rect: list.getBoundingClientRect(), target: t, el: list, strip: true };
  }

  /** The line that marks where the tab will land (`prd.md`, Pestañas). */
  private showLine(at: { list: HTMLElement; before: HTMLElement | null; vertical: boolean; rtl: boolean; last: HTMLElement | null } | null): void {
    const v = this.v;
    if (!at) {
      this.line?.remove();
      this.line = null;
      return;
    }
    this.line ??= v.layer('tsl-insert', this.surf.container);
    const c = this.surf.container.getBoundingClientRect();
    const lr = at.list.getBoundingClientRect();
    const ref = at.before ?? at.last;
    const rr = ref?.getBoundingClientRect() ?? lr;
    this.line.dataset.axis = at.vertical ? 'block' : 'inline';
    if (at.vertical) {
      const yy = at.before ? rr.top : rr.bottom;
      Object.assign(this.line.style, { left: `${lr.left - c.left}px`, width: `${lr.width}px`, top: `${yy - c.top - 1}px`, height: '' });
    } else {
      const startEdge = at.rtl ? rr.right : rr.left;
      const endEdge = at.rtl ? rr.left : rr.right;
      const xx = at.before ? startEdge : endEdge;
      Object.assign(this.line.style, { top: `${rr.top - c.top}px`, height: `${rr.height}px`, left: `${xx - c.left - 1}px`, width: '' });
    }
  }
}
