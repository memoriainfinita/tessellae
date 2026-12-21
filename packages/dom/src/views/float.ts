// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Floating windows (`diseno-presentaciones.md`, 5). Each floating root is a
 * `section` region placed with logical insets, over the main root, in a
 * stable DOM order: raising one changes only its `z-index`, so nothing is
 * moved and no iframe reloads. Its title bar is the header of its only group
 * when that header is on top, or a bar of its own. The handle moves it with
 * the arrow keys; the window menu gives position, size and docking without
 * dragging (WCAG 2.5.7).
 */
import { allows, coverOf, hostChain, holderOf, mainRoot, outerRoot, panelNode, rootsOf, type Id, type Layout, type LayoutNode, type Movable, type Rect, type RootNode, type Target, type TabsNode } from '@tessellae/core';
import { gesture } from '../drag/gesture.ts';
import { afterPaint, focusEl } from '../focus.ts';
import type { MenuItem } from '../menu/menu.ts';
import type { Space } from '../measure.ts';
import { renderNode, type Pass } from '../render/tree.ts';
import { writeNames, type NodeNames } from './strip.ts';
import type { DockView } from '../view.ts';

/** Size of a new window before its content's minimums (`diseno-presentaciones.md`, 5, 11). */
export const FLOAT_WIDTH = 480;
export const FLOAT_HEIGHT = 320;
/** Offset of each new window from the one before. */
const CASCADE = 24;
/** Arrow keys on the handle move or resize this much. */
export const KEY_STEP = 10;
/** Never smaller than this, whatever the content asks. */
const FLOOR = { inline: 120, block: 64 };

/** A resize edge in logical terms: -1 start, 1 end, 0 not that axis. */
export interface Edge {
  readonly inline: -1 | 0 | 1;
  readonly block: -1 | 0 | 1;
}

const EDGES: readonly Edge[] = [
  { inline: 0, block: -1 },
  { inline: 0, block: 1 },
  { inline: -1, block: 0 },
  { inline: 1, block: 0 },
  { inline: -1, block: -1 },
  { inline: 1, block: -1 },
  { inline: -1, block: 1 },
  { inline: 1, block: 1 },
];

const edgeName = (e: Edge): string => [e.block ? (e.block < 0 ? 'block-start' : 'block-end') : '', e.inline ? (e.inline < 0 ? 'inline-start' : 'inline-end') : ''].filter(Boolean).join(' ');

export const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Keep a rect inside the dock: smaller if it does not fit, then moved in (`spec-dom.md`, 9). */
export function clampRect(r: Rect, space: Space): Rect {
  const width = Math.max(1, Math.min(r.width, space.inline));
  const height = Math.max(1, Math.min(r.height, space.block));
  const x = Math.min(Math.max(0, r.x), Math.max(0, space.inline - width));
  const y = Math.min(Math.max(0, r.y), Math.max(0, space.block - height));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

type Place = 'top' | 'middle' | 'bottom';
type Side = 'left' | 'center' | 'right';

export class FloatView {
  readonly el: HTMLElement;
  readonly bar: HTMLElement;
  readonly handle: HTMLButtonElement;
  private readonly title: HTMLElement;
  readonly dockBtn: HTMLButtonElement;
  readonly maxBtn: HTMLButtonElement;
  readonly menuBtn: HTMLButtonElement;
  readonly closeBtn: HTMLButtonElement;
  readonly body: HTMLElement;
  private readonly corner: HTMLElement;
  private readonly ro: ResizeObserver;
  private readonly cleanups: (() => void)[] = [];
  /** Rect painted now, logical px. */
  painted: Rect = { x: 0, y: 0, width: 0, height: 0 };
  /** While a pointer moves or resizes it: the rect to paint instead of the saved one. */
  override: Rect | null = null;
  /** Its only group, when that group's header is the title bar. */
  titled: Id | null = null;
  /** Its only group, if it has one. */
  single: Id | null = null;
  z = 0;
  maximized = false;
  private bodySpace: Space | null = null;
  /** The layout its space was told in: the core keeps each layout's measurements apart. */
  private toldIn: Id | null = null;
  private paintedIn: Id | null = null;

  private readonly v: DockView;
  readonly id: Id;

  constructor(v: DockView, id: Id, key: string) {
    this.v = v;
    this.id = id;
    const doc = v.doc;
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, tsl: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      e.dataset.tsl = tsl;
      return e;
    };
    const button = (cls: string, tsl: string, icon: Parameters<DockView['icon']>[1], fallback: string): HTMLButtonElement => {
      const b = mk('button', `tsl-winbtn ${cls}`, tsl);
      b.type = 'button';
      b.dataset.tslControl = '';
      b.dataset.tslWindow = id;
      v.icon(b, icon, fallback);
      return b;
    };
    this.el = v.make('section', 'tsl-float', key);
    this.el.dataset.tsl = 'float';
    this.el.dataset.tslWindow = id;
    this.bar = mk('div', 'tsl-titlebar', 'titlebar');
    this.handle = button('tsl-float-handle', 'float-handle', 'move', '✥');
    this.title = mk('span', 'tsl-float-title', 'float-title');
    this.dockBtn = button('tsl-float-dock', 'float-dock', 'dock', '⤓');
    this.maxBtn = button('tsl-float-max', 'float-max', 'maximize', '□');
    this.menuBtn = button('tsl-float-menu', 'float-menu', 'groupMenu', '⋯');
    this.menuBtn.setAttribute('aria-haspopup', 'menu');
    this.menuBtn.setAttribute('aria-expanded', 'false');
    this.closeBtn = button('tsl-float-close', 'float-close', 'close', '×');
    this.body = mk('div', 'tsl-float-body', 'float-body');
    this.corner = mk('div', 'tsl-float-corner', 'float-resize');
    this.corner.setAttribute('aria-hidden', 'true');
    v.icon(this.corner, 'resize', '◢');
    this.el.append(this.bar, this.body);
    for (const e of EDGES) {
      const g = mk('div', 'tsl-float-grip', 'float-grip');
      g.setAttribute('aria-hidden', 'true');
      g.dataset.edge = edgeName(e);
      this.el.append(g);
      this.cleanups.push(this.resizer(g, e));
    }
    this.el.append(this.corner);
    this.cleanups.push(this.resizer(this.corner, { inline: 1, block: 1 }));

    const f = v.floats;
    this.handle.addEventListener('keydown', (e) => f.onHandleKey(this, e));
    this.handle.addEventListener('focusout', () => v.dock.history.seal());
    this.handle.addEventListener('click', () => f.openPosition(this));
    this.dockBtn.addEventListener('click', () => f.dock(id));
    this.maxBtn.addEventListener('click', () => this.single && f.toggleMaximize(this.single));
    this.menuBtn.addEventListener('click', () => f.openMenu(this, this.menuBtn));
    this.menuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        f.openMenu(this, this.menuBtn, e.key === 'ArrowUp');
      }
    });
    this.closeBtn.addEventListener('click', () => f.closeWindow(id));
    // The handle moves at once, also with a finger; the bar after the hold, as a group header (`diseno-presentaciones.md`, 5, 18).
    this.cleanups.push(
      gesture(this.handle, { start: (e) => v.windowDrag.startMove(id, e), move: (e) => v.windowDrag.move(e), end: (e, c) => v.windowDrag.end(e, c) }, { immediate: true }),
      gesture(this.bar, { start: (e) => v.windowDrag.startMove(id, e), move: (e) => v.windowDrag.move(e), end: (e, c) => v.windowDrag.end(e, c) }, { ignore: 'button' }),
    );
    this.bar.addEventListener('dblclick', (e) => {
      if (!(e.target as Element).closest('button') && this.single) f.toggleMaximize(this.single);
    });
    // To the front on a press or on focus (`diseno-presentaciones.md`, 5, 10).
    this.el.addEventListener('pointerdown', () => f.raise(id), true);
    this.el.addEventListener('focusin', () => f.raise(id));
    this.ro = new v.win.ResizeObserver(() => {
      const r = this.body.getBoundingClientRect();
      const s = { inline: Math.round(r.width), block: Math.round(r.height) };
      const layout = v.layout().id;
      if (!this.bodySpace || s.inline !== this.bodySpace.inline || s.block !== this.bodySpace.block || this.toldIn !== layout) {
        this.bodySpace = s;
        this.toldIn = layout;
        // A grid inside works out its columns from what is seen, not from the stored rect (`diseno-presentaciones.md`, 9, hueco 36).
        if (s.inline > 0 && s.block > 0) v.dock.measure(id, s);
        v.invalidate();
      }
    });
    this.ro.observe(this.body);
  }

  private resizer(el: HTMLElement, edge: Edge): () => void {
    const v = this.v;
    return gesture(el, { start: (e) => v.windowDrag.startResize(this.id, edge, e), move: (e) => v.windowDrag.move(e), end: (e, c) => v.windowDrag.end(e, c) }, { immediate: true });
  }

  /** The space inside, for the sizes of its splits: measured, or estimated before the first measure. */
  innerSpace(): Space {
    if (this.bodySpace && this.bodySpace.inline > 0) return this.bodySpace;
    const bar = this.bar.hidden ? 0 : this.bar.offsetHeight || 32;
    return { inline: Math.max(0, this.painted.width - 2), block: Math.max(0, this.painted.height - 2 - bar) };
  }

  /** Space taken by its frame and title bars, around its panels: for its least size. */
  chrome(): Space {
    const el = this.el.getBoundingClientRect();
    const body = this.body.getBoundingClientRect();
    let header = 0;
    // Its own groups: what a dock inside a panel takes is already in that panel's least size.
    for (const h of this.body.querySelectorAll<HTMLElement>('.tsl-group > .tsl-header')) if (!h.closest('.tsl-nested')) header = Math.max(header, h.getBoundingClientRect().height);
    return { inline: Math.round(el.width - body.width), block: Math.round(el.height - body.height + header) };
  }

  /** Place it on screen: logical insets, so it mirrors by itself right to left. */
  place(r: Rect): void {
    this.painted = r;
    const s = this.el.style;
    if (this.maximized) {
      for (const p of ['insetInlineStart', 'insetBlockStart', 'inlineSize', 'blockSize'] as const) s[p] = '';
      return;
    }
    s.insetInlineStart = `${r.x}px`;
    s.insetBlockStart = `${r.y}px`;
    s.inlineSize = `${r.width}px`;
    s.blockSize = `${r.height}px`;
  }

  /** Name of the window: its visible panels, as a group's. */
  name(): string {
    return this.v.floats.windowName(this.id);
  }

  /** Paint it: frame, rect, title bar or the controls in its group's header, and its tree. */
  paint(p: Pass, root: RootNode, space: Space, covered: boolean): HTMLElement {
    const v = this.v;
    const m = v.messages.window;
    const l = p.l;
    // Another layout: its observer tells the core again, even if nothing resized.
    if (l.id !== this.paintedIn) {
      this.paintedIn = l.id;
      this.ro.unobserve(this.body);
      this.ro.observe(this.body);
    }
    const place = root.place as Extract<RootNode['place'], { type: 'floating' }>;
    this.z = place.z;
    const top = l.nodes[root.children[0] ?? ''];
    this.single = root.children.length === 1 && top?.kind === 'tabs' ? top.id : null;
    const headerOnTop = !!this.single && ((top as TabsNode).header ?? 'block-start') === 'block-start';
    this.titled = headerOnTop ? this.single : null;
    // Maximized, or in focus mode: its group covers every root, so the window fills the dock (decision 9).
    this.maximized = coverOf(p.s, root.id) !== undefined;
    this.el.toggleAttribute('data-tsl-maximized', this.maximized);
    this.el.toggleAttribute('data-tsl-covered', covered);
    this.el.toggleAttribute('inert', covered);
    this.el.style.zIndex = String(this.maximized ? 100000 : place.z + 1);
    this.el.toggleAttribute('data-tsl-front', v.floats.isFront(root.id));
    this.place(this.maximized ? { x: 0, y: 0, width: space.inline, height: space.block } : (this.override ?? clampRect(place.rect, space)));

    // Its splits are sized for what is painted, not for what is saved (decision 12).
    const sizes = p.sizes as Map<Id, number[]>;
    for (const [k, val] of v.dock.sizes(root.id, this.innerSpace())) sizes.set(k, val);
    const tree = renderNode(p, root.id);
    v.setChildren(this.body, [tree]);

    this.bar.lang = v.lang;
    const name = v.floats.writeTitle(this.title, this.id);
    this.title.dataset.tslTip = name;
    this.title.dataset.tslTipCut = '';
    const label = (b: HTMLElement, text: string): void => {
      b.setAttribute('aria-label', text);
      b.dataset.tslTip = text;
      b.lang = v.lang;
    };
    label(this.handle, m.handle(name));
    this.handle.setAttribute('aria-describedby', v.regionLabel(`${root.id}|keys`, m.handleKeys()));
    p.labels.add(this.handle.getAttribute('aria-describedby') as string);
    this.handle.setAttribute('aria-disabled', String(v.lockedOut('window.setRect')));
    label(this.dockBtn, m.dock(name));
    const why = v.dock.check({ type: 'window.dock', root: root.id });
    this.dockBtn.setAttribute('aria-disabled', String(why !== null));
    const isMax = !!this.single && l.maximized === this.single;
    label(this.maxBtn, isMax ? m.restore(name) : m.maximize(name));
    v.icon(this.maxBtn, isMax ? 'restore' : 'maximize', isMax ? '❐' : '□');
    label(this.menuBtn, m.menu(name));
    label(this.closeBtn, m.close(name));
    this.closeBtn.setAttribute('aria-disabled', String(!!l.locked));
    this.corner.dataset.tslTip = m.resize(name);

    // The header of its only group, when on top, is its title bar; else a bar of its own (decision 2; gap 5).
    const lone = !!this.titled && (v.groups.get(this.titled)?.visibleInstances().length ?? 0) === 1;
    this.bar.hidden = !!this.titled;
    if (this.titled) {
      v.floats.claim(this.titled, [this.handle], lone ? [this.dockBtn, this.maxBtn] : [], lone ? [this.closeBtn] : []);
      v.setChildren(this.bar, [], false);
    } else {
      const list: HTMLElement[] = [this.handle, this.title, this.dockBtn];
      if (this.single) list.push(this.maxBtn);
      list.push(this.menuBtn, this.closeBtn);
      v.setChildren(this.bar, list, false);
    }

    // A region named «Floating window» and its panels' visible names, each in its own language (gap 6).
    p.regions.add(this.el);
    this.el.setAttribute('role', 'region');
    this.el.dataset.tslRegion = '';
    // In the model's order: the DOM may still be settling in this pass.
    this.el.setAttribute('aria-labelledby', [v.regionLabel(root.id, m.region()), ...v.floats.nameIds(this.el, root.id)].join(' '));
    return this.el;
  }

  dispose(): void {
    for (const c of this.cleanups.splice(0)) c();
    this.ro.disconnect();
  }
}

/** The floating windows of the dock, and what acts on them. */
export class Floats {
  readonly views = new Map<Id, FloatView>();
  private claims = new Map<Id, [readonly Element[], readonly Element[], readonly Element[]]>();
  /** The last group focused in the main root, for focus after a window closes (decision 13). */
  private lastMain: Id | null = null;
  private readonly v: DockView;

  constructor(v: DockView) {
    this.v = v;
  }

  /** Paint the floating roots of the layout, in a stable order. */
  paint(p: Pass, l: Layout, space: Space, shown: (id: Id) => boolean, covered: (id: Id) => boolean): HTMLElement[] {
    const v = this.v;
    // Claims are cleared after `finish`: the edges claim theirs before this paint (`views/edge.ts`).
    const out: HTMLElement[] = [];
    for (const root of rootsOf(l)) {
      if (root.place.type !== 'floating') continue;
      // With every panel hidden, it is not painted; it comes back where it was (gap 4).
      if (!shown(root.id)) continue;
      const key = `${root.id}|float`;
      p.seen.add(key);
      let fv = this.views.get(root.id);
      if (!fv) {
        fv = new FloatView(v, root.id, key);
        this.views.set(root.id, fv);
        p.r.set(key, fv.el);
      }
      out.push(fv.paint(p, root, space, covered(root.id)));
    }
    return out;
  }

  /** After the pass: each group gets the window controls claimed for it, or none. */
  finish(): void {
    for (const [id, g] of this.v.groups) {
      const c = this.claims.get(id);
      g.setWindow(c?.[0] ?? [], c?.[1] ?? [], c?.[2] ?? []);
    }
    this.claims = new Map();
  }

  claim(group: Id, lead: readonly Element[], end: readonly Element[], last: readonly Element[]): void {
    this.claims.set(group, [lead, end, last]);
  }

  /** Remove the views of windows no longer painted. */
  sweep(key: string): void {
    const id = key.endsWith('|float') ? key.slice(0, -'|float'.length) : null;
    const fv = id ? this.views.get(id) : undefined;
    if (!fv || !id) return;
    fv.dispose();
    this.views.delete(id);
  }

  /** The window whose title bar is this group's header, if any. */
  titledBy(group: Id): Id | null {
    for (const [id, fv] of this.views) if (fv.titled === group && fv.el.isConnected) return id;
    return null;
  }

  /** The window a group is in, also from a dock inside one of its panels. */
  windowOf(group: Id): FloatView | undefined {
    const root = outerRoot(this.v.layout(), group)?.id;
    return root ? this.views.get(root) : undefined;
  }

  isFront(root: Id): boolean {
    const l = this.v.layout();
    let max = -Infinity;
    for (const r of rootsOf(l)) if (r.place.type === 'floating') max = Math.max(max, r.place.z);
    const r = l.nodes[root];
    return r?.kind === 'root' && r.place.type === 'floating' && r.place.z === max;
  }

  /** The root under a point: the front window there, or the main root. */
  rootAt(x: number, y: number): Id | null {
    let best: FloatView | null = null;
    for (const fv of this.views.values()) {
      if (!fv.el.isConnected || fv.el.hasAttribute('inert')) continue;
      const r = fv.el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const z = fv.maximized ? Infinity : fv.z;
      if (!best || z > (best.maximized ? Infinity : best.z)) best = fv;
    }
    return best?.id ?? mainRoot(this.v.layout())?.id ?? null;
  }

  windowName(root: Id): string {
    const { names, more } = this.windowNames(root);
    return this.v.messages.groupLabel(names.map((x) => x.text), more);
  }

  /** The names in a window's title, each with its language, and how many more. */
  windowNames(root: Id): NodeNames {
    const v = this.v;
    const l = v.layout();
    const names: NodeNames['names'][number][] = [];
    const visit = (id: Id): void => {
      const n = l.nodes[id];
      if (!n) return;
      if (n.kind === 'panel') {
        if (!n.hidden && v.isKnown(n.instance)) names.push(v.panelName(n.instance));
        return;
      }
      if ('children' in n) for (const c of n.children) visit(c);
    };
    visit(root);
    return { names: names.slice(0, 3), more: Math.max(0, names.length - 3) };
  }

  /** Write a window's title: each name in its own language, cut at its own end. Returns the whole text. */
  writeTitle(el: HTMLElement, root: Id): string {
    return writeNames(el, this.windowNames(root), (names, more) => this.v.messages.groupLabel(names, more), { said: true });
  }

  /** The last group focused in the main root. Read it before closing anything: what closes may move focus on its way. */
  get lastMainGroup(): Id | null {
    return this.lastMain;
  }

  /** Where focus goes back to: that group or, from a dock inside that no longer shows, the nearest one around it that does. */
  backTo(g: Id | null): Id | null {
    const l = this.v.layout();
    if (!g || !l.nodes[g]) return null;
    const chain = hostChain(l, g);
    if (!chain.length) return g;
    const shown = new Set(this.v.dock.readingOrder().map((o) => o.group));
    if (shown.has(g)) return g;
    return chain.map((h) => holderOf(l, h)?.id).find((h) => h !== undefined && shown.has(h)) ?? null;
  }

  noteFocus(group: Id): void {
    const l = this.v.layout();
    if (outerRoot(l, group)?.id === mainRoot(l)?.id) this.lastMain = group;
  }

  raise(root: Id): void {
    if (this.isFront(root)) return;
    this.v.dock.dispatch({ type: 'window.raise', root });
  }

  /** The logical rect of an element in the dock's area. */
  logical(r: DOMRect): Rect {
    const box = this.v.areaBox();
    const x = this.v.rtl() ? box.right - r.right : r.left - box.left;
    return { x, y: r.top - box.top, width: r.width, height: r.height };
  }

  /** The least size of a window around its content: its types' minimums, its frame and headers (decision 6). */
  minSize(root: Id): Space {
    const v = this.v;
    const fv = this.views.get(root);
    const min = v.dock.minSpace(root);
    const chrome = fv?.el.isConnected ? fv.chrome() : { inline: 2, block: 40 };
    return { inline: Math.max(FLOOR.inline, min.inline + chrome.inline), block: Math.max(FLOOR.block, min.block + chrome.block) };
  }

  /** Default size of a new window, or of «Default size»: 480 × 320, at least what its content asks (decision 11). */
  defaultSize(node: Id | null, root?: Id): Space {
    const v = this.v;
    const space = v.areaSpace();
    const min = root ? this.minSize(root) : node ? v.dock.minSpace(node) : { inline: 0, block: 0 };
    const extra = root ? { inline: 0, block: 0 } : { inline: 2, block: 40 };
    return {
      inline: Math.min(space.inline, Math.max(FLOAT_WIDTH, min.inline + extra.inline)),
      block: Math.min(space.block, Math.max(FLOAT_HEIGHT, min.block + extra.block)),
    };
  }

  /**
   * Where a new window goes when nothing says (decision 11): centred, 24 px on
   * for each window already there; to the freest corner if it would cover the
   * group it comes from. At a point: its title bar under the pointer.
   */
  initialRect(what: Movable | null, at?: { x: number; y: number }): Rect {
    const v = this.v;
    const l = v.layout();
    const space = v.areaSpace();
    const node = what ? ('group' in what ? what.group : (panelNode(l, what.instance)?.id ?? null)) : null;
    const size = this.defaultSize(node);
    const w = size.inline;
    const h = size.block;
    if (at) {
      const p = this.logical(new DOMRect(at.x, at.y, 0, 0));
      return clampRect({ x: p.x - 24, y: p.y - 12, width: w, height: h }, space);
    }
    const n = rootsOf(l).filter((r) => r.place.type === 'floating').length;
    const centred = clampRect({ x: (space.inline - w) / 2 + n * CASCADE, y: (space.block - h) / 2 + n * CASCADE, width: w, height: h }, space);
    const source = what ? ('group' in what ? what.group : v.groupOfInstance(what.instance)) : null;
    const el = source ? v.nodeEl(source) : null;
    // From a separate window, its place there says nothing about the main one (`diseno-presentaciones.md`, 6, hueco 18).
    if (!el?.isConnected || el.ownerDocument !== v.doc) return centred;
    const src = this.logical(el.getBoundingClientRect());
    const overlap = (r: Rect): number =>
      Math.max(0, Math.min(r.x + r.width, src.x + src.width) - Math.max(r.x, src.x)) * Math.max(0, Math.min(r.y + r.height, src.y + src.height) - Math.max(r.y, src.y));
    if (overlap(centred) === 0) return centred;
    const corners = [
      { x: 0, y: 0 },
      { x: space.inline - w, y: 0 },
      { x: 0, y: space.block - h },
      { x: space.inline - w, y: space.block - h },
    ].map((c) => clampRect({ ...c, width: w, height: h }, space));
    return corners.reduce((a, b) => (overlap(b) < overlap(a) ? b : a), centred);
  }

  /** Float a tab or a group, at a point or where decision 11 says; focus follows it. */
  float(what: Movable, at?: { x: number; y: number }, fromGesture = false): boolean {
    const v = this.v;
    const rect = this.initialRect(what, at);
    // The real reason when it cannot: locked, not in this layout, or not for this panel.
    const why = v.dock.check({ type: 'window.float', what, rect });
    if (why !== null || !v.places.has('floating')) {
      // No float target: the panel's type forbids it, or else this layout does (decision 15).
      const typeSaysNo = 'instance' in what && !allows(v.dock.type(v.dock.state.doc.instances[what.instance]?.type ?? ''), 'float');
      const reason = why === 'invalid-target' || why === null ? (typeSaysNo ? 'not-allowed' : 'presentation') : why;
      v.announcer.say(v.messages.rejected(reason));
      return false;
    }
    const from = v.surfaceOf(v.nodeEl(('group' in what ? what.group : v.groupOfInstance(what.instance)) ?? ''));
    const r = v.act({ type: 'window.float', what, rect }, fromGesture ? { gesture: true } : undefined);
    if (r.status !== 'applied') return false;
    if (from.root !== null) {
      // To the main window: focus goes there, and the window it left says where it went (`diseno-presentaciones.md`, 6, huecos 16 y 18).
      if ('instance' in what) v.act({ type: 'panel.activate', instance: what.instance });
      v.separate.followTo(what, from, v.messages.separate.floatedInMain(v.separate.nameOf(what)));
      return true;
    }
    if ('instance' in what) {
      v.act({ type: 'panel.activate', instance: what.instance });
      afterPaint(v.activeWin(), () => v.focusTab(what.instance));
    } else afterPaint(v.activeWin(), () => v.focusGroup(what.group));
    return true;
  }

  /** «Dock»: back where it came from (decision 8); disabled ones say why. */
  dock(root: Id): void {
    const v = this.v;
    const why = v.dock.check({ type: 'window.dock', root });
    if (why !== null) {
      v.announcer.say(v.messages.rejected(why));
      return;
    }
    const r = v.act({ type: 'window.dock', root });
    if (r.status !== 'applied') return;
    const g = r.state.view.activeGroup;
    afterPaint(v.activeWin(), () => (g ? v.focusGroup(g) : v.focusFirst()));
  }

  /** «Dock to ▸»: the first group goes to the target; the others join the group it landed in, one history step. */
  dockTo(root: Id, t: Target): void {
    const v = this.v;
    const first = this.groupsIn(root)[0];
    const key = `dock-to:${root}`;
    let landing: Id | null;
    if (first) {
      const firstPanel = this.instancesOf(first)[0];
      const r = v.act({ type: 'group.move', group: first, to: t }, { merge: key });
      if (r.status !== 'applied') return;
      landing = (firstPanel ? v.groupOfInstance(firstPanel) : null) ?? (v.layout().nodes[first] ? first : null);
    } else {
      // Only accordions: the core moves groups, not them; their panels arrive as tabs of one group.
      const lead = this.panelsIn(root)[0];
      if (!lead) return;
      const r = v.act({ type: 'panel.move', instance: lead, to: t }, { merge: key });
      if (r.status !== 'applied') return;
      landing = v.groupOfInstance(lead);
    }
    if (landing) for (const instance of this.panelsIn(root)) v.act({ type: 'panel.move', instance, to: { kind: 'group', group: landing } }, { merge: key });
    v.dock.history.seal();
    v.preview(null);
    if (landing) afterPaint(v.activeWin(), () => v.focusGroup(landing));
  }

  toggleMaximize(group: Id): void {
    this.v.toggleMaximize(group);
  }

  /** «Close window»: each panel closes or hides as from its tab, documents asking first (decision 16). */
  closeWindow(root: Id): void {
    const v = this.v;
    // Closing a panel is allowed when locked; closing a whole window is a layout change (gap 2).
    if (v.layout().locked) {
      v.announcer.say(v.messages.rejected('locked'));
      return;
    }
    const last = this.lastMainGroup;
    for (const instance of this.panelsIn(root)) v.closePanel(instance, true);
    afterPaint(v.activeWin(), () => {
      // Still on screen (a document kept open): focus stays where it is.
      if (this.views.get(root)?.el.isConnected) return;
      const back = this.backTo(last);
      if (back) v.focusGroup(back);
      else v.focusFirst();
    });
  }

  /** Move or resize from the keyboard, with the arrow keys on the handle (decision 3). */
  onHandleKey(fv: FloatView, e: KeyboardEvent): void {
    const v = this.v;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.openPosition(fv);
      return;
    }
    if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      this.openMenu(fv, fv.handle);
      return;
    }
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!arrows.includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (v.lockedOut('window.setRect')) {
      v.announcer.say(v.messages.rejected('locked'));
      return;
    }
    const rtl = v.rtl();
    const endKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const startKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    const di = e.key === endKey ? KEY_STEP : e.key === startKey ? -KEY_STEP : 0;
    const db = e.key === 'ArrowDown' ? KEY_STEP : e.key === 'ArrowUp' ? -KEY_STEP : 0;
    const space = v.areaSpace();
    const from = fv.painted;
    let next: Rect;
    if (e.shiftKey) {
      const min = this.minSize(fv.id);
      const width = Math.min(space.inline - from.x, Math.max(min.inline, from.width + di));
      const height = Math.min(space.block - from.y, Math.max(min.block, from.height + db));
      next = { ...from, width, height };
    } else next = clampRect({ ...from, x: from.x + di, y: from.y + db }, space);
    if (sameRect(next, from)) {
      v.announcer.say(v.messages.window.atEdge());
      return;
    }
    v.act({ type: 'window.setRect', root: fv.id, rect: next }, { merge: `window-key:${fv.id}` });
  }

  /** The nine named places of «Position» (decision 7). */
  private positions(fv: FloatView): MenuItem[] {
    const v = this.v;
    const m = v.messages.window;
    const out: MenuItem[] = [];
    for (const b of ['top', 'middle', 'bottom'] as Place[])
      for (const i of ['left', 'center', 'right'] as Side[])
        out.push({
          label: m.place(b, i),
          disabled: v.lockedOut('window.setRect'),
          whyDisabled: () => v.announcer.say(v.messages.rejected('locked')),
          run: () => {
            const space = v.areaSpace();
            const { width: w, height: h } = fv.painted;
            const left = i === 'left' ? 0 : i === 'right' ? space.inline - w : (space.inline - w) / 2;
            const x = v.rtl() ? space.inline - w - left : left;
            const y = b === 'top' ? 0 : b === 'bottom' ? space.block - h : (space.block - h) / 2;
            this.setRect(fv, clampRect({ x, y, width: w, height: h }, space), m.placed(fv.name(), m.place(b, i)));
          },
        });
    return out;
  }

  private sizes(fv: FloatView): MenuItem[] {
    const v = this.v;
    const m = v.messages.window;
    const locked = { disabled: v.lockedOut('window.setRect'), whyDisabled: () => v.announcer.say(v.messages.rejected('locked')) };
    const resize = (w: number, h: number): void => {
      const space = v.areaSpace();
      const min = this.minSize(fv.id);
      const from = fv.painted;
      const width = Math.round(Math.min(space.inline, Math.max(min.inline, w)));
      const height = Math.round(Math.min(space.block, Math.max(min.block, h)));
      // Grows and shrinks around its centre, kept in the dock.
      const r = clampRect({ x: from.x + (from.width - width) / 2, y: from.y + (from.height - height) / 2, width, height }, space);
      const n = new Intl.NumberFormat(v.lang);
      this.setRect(fv, r, m.sized(fv.name(), n.format(r.width), n.format(r.height)));
    };
    return [
      { label: m.smaller(), keepOpen: true, ...locked, run: () => resize(fv.painted.width * 0.8, fv.painted.height * 0.8) },
      { label: m.larger(), keepOpen: true, ...locked, run: () => resize(fv.painted.width * 1.25, fv.painted.height * 1.25) },
      {
        label: m.defaultSize(),
        ...locked,
        run: () => {
          const s = this.defaultSize(null, fv.id);
          resize(s.inline, s.block);
        },
      },
    ];
  }

  private setRect(fv: FloatView, rect: Rect, say: string): void {
    const v = this.v;
    if (sameRect(rect, fv.painted)) {
      v.announcer.say(say);
      return;
    }
    const r = v.act({ type: 'window.setRect', root: fv.id, rect });
    if (r.status === 'applied') v.announcer.say(say);
  }

  openPosition(fv: FloatView): void {
    const v = this.v;
    v.menus.open(fv.handle, this.positions(fv), { label: v.messages.window.position() });
  }

  /** The window's own items: Position, Size, Dock, Dock to, Maximize when it has one group, Close window. */
  windowItems(fv: FloatView, withMaximize: boolean): MenuItem[] {
    const v = this.v;
    const m = v.messages.window;
    const items: MenuItem[] = [
      { label: m.position(), submenu: () => this.positions(fv) },
      { label: m.size(), submenu: () => this.sizes(fv) },
    ];
    const why = v.dock.check({ type: 'window.dock', root: fv.id });
    items.push({ label: m.dockItem(), disabled: why !== null, whyDisabled: () => why && v.announcer.say(v.messages.rejected(why)), run: () => this.dock(fv.id) });
    // Where nothing moves (fixed), only «Dock» (decision A).
    const first = this.groupsIn(fv.id)[0];
    // A window of accordions only: where its first panel can go.
    const lead = first ? undefined : this.panelsIn(fv.id)[0];
    const what = first ? { group: first } : lead ? { instance: lead } : null;
    const kind = first ? 'group.move' : 'panel.move';
    const node = first ?? (lead ? panelNode(v.layout(), lead)?.id : undefined);
    if (what && node && v.dock.permits(kind, node)) {
      const l = v.layout();
      const all = v.dock.targets(what).filter((t) => t.kind !== 'float' && v.menuBuilders.paintable(t) && !this.inRoot(l, t, fv.id));
      if (all.length)
        items.push({
          label: m.dockTo(),
          disabled: v.lockedOut(kind),
          whyDisabled: () => v.announcer.say(v.messages.rejected('locked')),
          submenu: () => v.menuBuilders.targetItems(what, all, (t) => () => this.dockTo(fv.id, t)),
        });
    }
    // The whole window to a window of the system (`diseno-presentaciones.md`, 6, 7).
    if (v.places.has('window')) {
      const whyNot = v.dock.check({ type: 'window.detach', what: { root: fv.id } }, { gesture: true });
      items.push({
        label: v.messages.separate.openInNew(),
        disabled: whyNot !== null,
        whyDisabled: () => whyNot && v.announcer.say(v.messages.rejected(whyNot)),
        ...v.menuBuilders.keysOf('window.detach'),
        run: () => v.separate.detach({ root: fv.id }),
      });
    }
    if (withMaximize && fv.single) {
      const isMax = v.layout().maximized === fv.single;
      const single = fv.single;
      items.push({ label: isMax ? v.messages.menu.restore() : v.messages.menu.maximize(), run: () => this.toggleMaximize(single) });
    }
    items.push({
      label: m.closeWindow(),
      separatorBefore: true,
      disabled: !!v.layout().locked,
      whyDisabled: () => v.announcer.say(v.messages.rejected('locked')),
      run: () => this.closeWindow(fv.id),
    });
    return items;
  }

  openMenu(fv: FloatView, anchor: HTMLElement, last = false): void {
    const v = this.v;
    v.menus.open(anchor, this.windowItems(fv, true), { label: v.messages.window.menu(fv.name()), last });
  }

  private inRoot(l: Layout, t: Target, root: Id): boolean {
    const id = t.kind === 'group' ? t.group : t.kind === 'beside' ? t.node : t.kind === 'root' ? t.root : t.kind === 'tile' ? t.mosaic : t.kind === 'cell' ? t.grid : t.kind === 'zone' ? (t.root ?? null) : null;
    return id !== null && outerRoot(l, id)?.id === root;
  }

  groupsIn(root: Id): Id[] {
    const l = this.v.layout();
    const out: Id[] = [];
    const visit = (id: Id): void => {
      const n: LayoutNode | undefined = l.nodes[id];
      if (!n) return;
      if (n.kind === 'tabs') out.push(id);
      else if ('children' in n) for (const c of n.children) visit(c);
    };
    visit(root);
    return out;
  }

  /** The visible panels of a window, in order: in its groups and in its accordions alike. */
  panelsIn(root: Id): Id[] {
    const l = this.v.layout();
    const out: Id[] = [];
    const visit = (id: Id): void => {
      const n: LayoutNode | undefined = l.nodes[id];
      if (n?.kind === 'panel') {
        if (!n.hidden) out.push(n.instance);
      } else if (n && 'children' in n) for (const c of n.children) visit(c);
    };
    visit(root);
    return out;
  }

  /** Ids of the visible names of a window's first three panels, on their tabs or accordion headers, for the window's name (gap 6). */
  nameIds(el: HTMLElement, root: Id): string[] {
    // In the model's order: the DOM may still be settling in this pass.
    return this.panelsIn(root)
      .flatMap((i) => {
        const at = CSS.escape(i);
        const n = el.querySelector<HTMLElement>(`[role="tab"][data-tsl-instance="${at}"] .tsl-name, [data-tsl="entry"][data-tsl-instance="${at}"] > .tsl-entry-bar .tsl-name`);
        return n ? [n.id] : [];
      })
      .slice(0, 3);
  }

  instancesOf(group: Id): Id[] {
    const l = this.v.layout();
    const g = l.nodes[group];
    if (g?.kind !== 'tabs') return [];
    return g.children.flatMap((c) => {
      const p = l.nodes[c];
      return p?.kind === 'panel' && !p.hidden ? [p.instance] : [];
    });
  }

  /** Focus the handle of a window, if painted. */
  focusHandle(root: Id): boolean {
    return focusEl(this.views.get(root)?.handle ?? null);
  }

  dispose(): void {
    for (const fv of this.views.values()) fv.dispose();
    this.views.clear();
  }
}
