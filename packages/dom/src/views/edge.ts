// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Panels in the edges (`diseno-presentaciones.md`, 7, decisions 6 to 10).
 * A frame holds the main root and four areas around it, always painted, so
 * the main root never moves when an edge comes or goes (hueco 30). An area
 * shows its docked groups with a separator toward the centre, and a strip
 * (`toolbar`) with a button per group hidden in the edge. A hidden group
 * peeks in a `<dialog popover="manual">` with its own `CloseWatcher` (decision E),
 * placed in the DOM right after its button (hueco 31).
 */
import { mainRoot, rootsOf, type EdgeSide, type Id, type Layout, type RootNode, type TabsNode } from '@tessellae/core';
import { gesture } from '../drag/gesture.ts';
import { afterPaint, focusEl } from '../focus.ts';
import type { MenuItem } from '../menu/menu.ts';
import { edgeDirection, type Direction } from '../messages.ts';
import { hiddenInEdge, renderNode, shownNode, type Pass } from '../render/tree.ts';
import { writeNames, type NodeNames } from './strip.ts';
import type { Space } from '../measure.ts';
import type { DockView } from '../view.ts';

/** Reading order of the edges around the main root (`queries/view.ts`, `ROOT_ORDER`). */
export const SIDES_BEFORE: readonly EdgeSide[] = ['block-start', 'inline-start'];
export const SIDES_AFTER: readonly EdgeSide[] = ['inline-end', 'block-end'];

/** Axis of an edge's thickness. */
export const thickness = (side: EdgeSide): 'inline' | 'block' => (side.startsWith('inline') ? 'inline' : 'block');

/** What outside clicks and focus leaving do not count: what came out of the peek (decision E). */
const CAME_OUT = '.tsl-menu, .tsl-tooltip, .tsl-picker, .tsl-rename';

let uid = 0;

export interface Watcher {
  onclose: ((e: Event) => void) | null;
  oncancel: ((e: Event) => void) | null;
  destroy(): void;
}

/** A `CloseWatcher` of a window, where the browser has one. */
export function closeWatcher(win: Window): Watcher | null {
  const W = (win as Window & { CloseWatcher?: new () => Watcher }).CloseWatcher;
  if (!W) return null;
  try {
    return new W();
  } catch {
    return null;
  }
}

/**
 * Show a `<dialog popover>` leaving focus where it is: a dialog shown as a
 * popover runs the dialog focusing steps, which would take focus into it.
 * The peek keeps focus on its button (decision 7); the sheet moves it to its
 * handle itself (decision 5). Returns whether it is shown.
 */
export function showWithoutFocus(d: HTMLElement): boolean {
  const doc = d.ownerDocument;
  const had = doc.activeElement as HTMLElement | null;
  const wasInert = d.inert;
  d.inert = true;
  try {
    d.showPopover();
  } catch {
    // Not shown: it stays where it is, out of sight.
  } finally {
    d.inert = wasInert;
  }
  if (had && had !== doc.activeElement && had.isConnected && had !== doc.body) had.focus({ preventScroll: true });
  return d.matches(':popover-open');
}

export class Edges {
  private readonly v: DockView;
  /** Spaces measured for the main root and the docked edge roots, given to the core (hueco 25). */
  private readonly spaces = new Map<Id, Space>();
  /** What the core was told, for the layout it was told in: each layout keeps its own measurements. */
  private readonly reported = new Map<Id, Space>();
  private reportedFor: Id | null = null;
  private readonly observed = new Map<Element, Id>();
  private ro: ResizeObserver | null = null;
  /** Hidden groups peeked at least once: painted since, in their closed dialog (huecos 29 and 30). */
  private readonly shownOnce = new Set<Id>();
  private readonly buttons = new Map<Id, HTMLButtonElement>();
  private readonly dialogs = new Map<Id, HTMLElement>();
  private readonly sizes = new Map<Id, number>();
  private watcher: Watcher | null = null;
  private watchFor: Id | null = null;
  /** The peek opened by the pointer resting on its button, and its timers. */
  private hover: { group: Id; open: number; close: number; byHover: boolean } | null = null;
  private pressing = false;
  /** Focus is going back to a button because its peek closed. */
  private returning = false;
  private docListening: Document | null = null;
  /** Strips painted in this render, by side, for F6. */
  readonly strips = new Map<EdgeSide, HTMLElement>();
  private frameEl: HTMLElement | null = null;

  constructor(v: DockView) {
    this.v = v;
  }

  /** The measured space of a root, if any. */
  spaceOf(root: Id): Space | undefined {
    return this.spaces.get(root);
  }

  /** The frame: `lead` before the edges (the mobile top bar), `afterMain` after the main root (open sheets). */
  paint(p: Pass, main: HTMLElement | null, lead: readonly HTMLElement[], afterMain: readonly HTMLElement[]): HTMLElement {
    const { v, r, l } = p;
    this.strips.clear();
    p.seen.add('tsl:frame');
    const frame = r.el('tsl:frame', () => {
      const e = v.doc.createElement('div');
      e.className = 'tsl-frame';
      e.dataset.tsl = 'frame';
      return e;
    });
    this.frameEl = frame;
    const roots = new Map<EdgeSide, RootNode>();
    for (const root of rootsOf(l)) if (root.place.type === 'edge') roots.set(root.place.side, root);
    const area = (side: EdgeSide): HTMLElement => this.area(p, side, roots.get(side));
    const kids = [...lead, ...SIDES_BEFORE.map(area), ...(main ? [main] : []), ...afterMain, ...SIDES_AFTER.map(area)];
    r.setChildren(frame, kids);
    const mr = mainRoot(l);
    if (main && mr) this.observe(main, mr.id);
    // Another layout: tell the core again what is measured, even if it did not change.
    if (l.id !== this.reportedFor) {
      this.reportedFor = l.id;
      this.reported.clear();
      for (const el of this.observed.keys()) {
        this.ro?.unobserve(el);
        this.ro?.observe(el);
      }
    }
    return frame;
  }

  /** After the pass: open and close the dialogs to match `view.peek`, and place the open one. */
  finish(): void {
    const v = this.v;
    const peek = v.dock.state.view.peek;
    for (const [g, d] of this.dialogs) {
      if (!d.isConnected) {
        this.dialogs.delete(g);
        continue;
      }
      const want = peek === g;
      const open = d.matches(':popover-open');
      if (want && !open) showWithoutFocus(d);
      else if (!want && open) d.hidePopover();
      if (want) this.place(g, d);
    }
    for (const [g, b] of this.buttons) if (!b.isConnected) this.buttons.delete(g);
    if (peek && this.dialogs.has(peek)) {
      if (this.watchFor !== peek) this.watch(peek);
      this.listenDoc(this.dialogs.get(peek)?.ownerDocument ?? null);
    } else {
      this.unwatch();
      this.listenDoc(null);
    }
    for (const [el, id] of this.observed) {
      if (el.isConnected) continue;
      this.ro?.unobserve(el);
      this.observed.delete(el);
      if (![...this.observed.values()].includes(id)) {
        this.spaces.delete(id);
        this.reported.delete(id);
      }
    }
  }

  private area(p: Pass, side: EdgeSide, root: RootNode | undefined): HTMLElement {
    const { v, r, l } = p;
    const key = `edge:${side}`;
    p.seen.add(key);
    const el = r.el(key, () => {
      const e = r.make('div', 'tsl-edge', key);
      e.dataset.tsl = 'edge';
      e.dataset.side = side;
      return e;
    });
    const dir = edgeDirection(side, v.rtl());
    const hidden = root ? this.hiddenGroups(p, root.id) : [];
    const docked = !!root && shownNode(v, l, root.id);
    const strip = hidden.length ? this.strip(p, side, hidden, dir) : null;
    const body = docked && root ? this.body(p, root, side) : null;
    const sep = docked && root ? this.separator(p, root, side, dir) : null;
    const start = side.endsWith('start');
    const list = (start ? [strip, body, sep] : [sep, body, strip]).filter((x): x is HTMLElement => !!x);
    r.setChildren(el, list);
    el.toggleAttribute('data-tsl-empty', list.length === 0);
    if (docked) {
      el.setAttribute('role', 'region');
      el.setAttribute('aria-labelledby', v.regionLabel(key, v.messages.edge.region(dir)));
      el.dataset.tslRegion = '';
      p.regions.add(el);
    }
    return el;
  }

  /** Groups hidden in an edge that have something to show (hueco 27). */
  private hiddenGroups(p: Pass, root: Id): Id[] {
    const { v, l } = p;
    const out: Id[] = [];
    const visit = (id: Id): void => {
      const n = l.nodes[id];
      if (!n) return;
      if (n.kind === 'tabs') {
        if (n.autoHide && n.children.some((c) => shownNode(v, l, c))) out.push(id);
        return;
      }
      if ('children' in n) for (const c of n.children) visit(c);
    };
    visit(root);
    return out;
  }

  /** Thickness of a docked edge: its size, or a quarter of the dock; never leaving the main root under its minimum (hueco 25). */
  private thickness(l: Layout, root: RootNode, side: EdgeSide): { size: number; min: number; max: number } {
    const v = this.v;
    const ax = thickness(side);
    const space = v.areaSpace();
    const full = ax === 'inline' ? space.inline : space.block;
    const top = root.children[0];
    const min = top !== undefined ? v.dock.minSpace(top)[ax] : 0;
    const main = mainRoot(l);
    const mainMin = main ? v.dock.minSpace(main.id)[ax] : 0;
    let other = 0;
    for (const o of rootsOf(l)) {
      if (o.id === root.id || o.place.type !== 'edge' || thickness(o.place.side) !== ax) continue;
      if (shownNode(v, l, o.id)) other += this.sizes.get(o.id) ?? o.place.size ?? Math.round(full / 4);
    }
    const max = Math.max(0, Math.floor(full - mainMin - other));
    const want = root.place.type === 'edge' && root.place.size !== undefined ? root.place.size : Math.max(min, Math.round(full / 4));
    return { size: Math.min(want, max), min: Math.min(min, max), max };
  }

  private body(p: Pass, root: RootNode, side: EdgeSide): HTMLElement {
    const { r, l } = p;
    p.seen.add(root.id);
    const el = r.el(root.id, () => r.make('div', 'tsl-root tsl-edge-root', root.id));
    const top = root.children[0];
    r.setChildren(el, top !== undefined && !hiddenInEdge(l, top) ? [renderNode(p, top)] : []);
    const t = this.thickness(l, root, side);
    this.sizes.set(root.id, t.size);
    el.style.flex = `0 0 ${t.size}px`;
    this.observe(el, root.id);
    return el;
  }

  private observe(el: HTMLElement, id: Id): void {
    if (this.observed.get(el) === id) return;
    const v = this.v;
    if (!this.ro) {
      this.ro = new v.win.ResizeObserver((entries) => {
        for (const e of entries) {
          const rid = this.observed.get(e.target);
          const box = e.contentBoxSize?.[0];
          if (!rid || !box) continue;
          const was = this.reported.get(rid);
          const now = { inline: box.inlineSize, block: box.blockSize };
          if (was && Math.abs(was.inline - now.inline) < 0.5 && Math.abs(was.block - now.block) < 0.5) continue;
          this.spaces.set(rid, now);
          this.reported.set(rid, now);
          v.dock.measure(rid, now);
          v.invalidate();
        }
      });
    }
    this.observed.set(el, id);
    this.ro.observe(el);
  }

  // ---- Separator toward the centre (hueco 22) ----

  private separator(p: Pass, root: RootNode, side: EdgeSide, dir: Direction): HTMLElement {
    const { v, r, l } = p;
    const key = `${root.id}|sep`;
    p.seen.add(key);
    let fresh = false;
    const el = r.el(key, () => {
      fresh = true;
      return r.make('div', 'tsl-separator tsl-edge-sep', key);
    });
    const t = this.thickness(l, root, side);
    // A slider for the same reason as in `separator.ts`.
    el.setAttribute('role', 'slider');
    el.tabIndex = 0;
    el.dataset.tsl = 'edge-separator';
    el.dataset.side = side;
    el.dataset.tslControl = '';
    el.lang = v.lang;
    el.setAttribute('aria-orientation', thickness(side) === 'inline' ? 'horizontal' : 'vertical');
    el.setAttribute('aria-valuemin', String(Math.round(t.min)));
    el.setAttribute('aria-valuemax', String(Math.round(t.max)));
    el.setAttribute('aria-valuenow', String(Math.round(t.size)));
    el.setAttribute('aria-valuetext', v.messages.edge.pixels(Math.round(t.size), v.lang));
    el.setAttribute('aria-label', v.messages.edge.separator(dir));
    const body = r.get(root.id);
    if (body) {
      if (!body.id) body.id = `tsl-node-${root.id.replace(/[^\w-]/g, '_')}`;
      el.setAttribute('aria-controls', body.id);
    }
    if (v.lockedOut('edge.size')) el.setAttribute('aria-disabled', 'true');
    else el.removeAttribute('aria-disabled');
    if (fresh) this.setupSeparator(el, root.id);
    return el;
  }

  private rootOfSep(el: HTMLElement): { root: RootNode; side: EdgeSide } | null {
    const id = el.dataset.tslNode?.replace(/\|sep$/, '');
    const n = id ? this.v.layout().nodes[id] : undefined;
    return n?.kind === 'root' && n.place.type === 'edge' ? { root: n, side: n.place.side } : null;
  }

  /** Larger, smaller and the reset, as a menu: size without dragging (WCAG 2.5.7). */
  sizeItems(root: Id, keepOpen: boolean): MenuItem[] {
    const v = this.v;
    const m = v.messages;
    const n = v.layout().nodes[root];
    if (n?.kind !== 'root' || n.place.type !== 'edge') return [];
    const side = n.place.side;
    const step = this.step(side, true);
    const off = v.lockedOut('edge.size');
    const locked = (): void => v.announcer.say(m.rejected('locked'));
    return [
      { label: m.edge.larger(), keepOpen, disabled: off, whyDisabled: locked, run: () => this.resize(root, (this.sizes.get(root) ?? 0) + step) },
      { label: m.edge.smaller(), keepOpen, disabled: off, whyDisabled: locked, run: () => this.resize(root, (this.sizes.get(root) ?? 0) - step) },
      { label: m.menu.resetSize(), disabled: v.lockedOut('size.reset'), whyDisabled: locked, run: () => v.act({ type: 'size.reset', node: root }) },
    ];
  }

  private step(side: EdgeSide, large: boolean): number {
    const s = this.v.areaSpace();
    const full = thickness(side) === 'inline' ? s.inline : s.block;
    return Math.max(8, Math.round(full / (large ? 10 : 50)));
  }

  /** Set the thickness in px, within what the main root leaves (hueco 25); the core keeps the edge's own minimum. */
  resize(root: Id, want: number, opts?: { merge?: string; gesture?: boolean }): void {
    const v = this.v;
    const n = v.layout().nodes[root];
    if (n?.kind !== 'root' || n.place.type !== 'edge') return;
    const t = this.thickness(v.layout(), n, n.place.side);
    const size = Math.round(Math.max(1, Math.min(want, t.max)));
    if (opts?.gesture) v.dock.dispatch({ type: 'edge.size', root, size }, opts);
    else v.act({ type: 'edge.size', root, size }, opts);
  }

  /** Fold the edge: its docked groups hide in it (hueco 22), as one step. */
  hideAll(root: Id): void {
    const v = this.v;
    const l = v.layout();
    const groups: Id[] = [];
    const visit = (id: Id): void => {
      const n = l.nodes[id];
      if (n?.kind === 'tabs') {
        if (!n.autoHide) groups.push(id);
      } else if (n && 'children' in n) for (const c of n.children) visit(c);
    };
    visit(root);
    const merge = `edge-hide:${root}:${++uid}`;
    v.dock.history.seal();
    for (const g of groups) v.act({ type: 'edge.autoHide', group: g, autoHide: true }, { merge });
    v.dock.history.seal();
    const first = groups[0];
    if (first) afterPaint(v.activeWin(), () => focusEl(this.buttons.get(first)));
  }

  private openSepMenu(el: HTMLElement, root: Id, at?: { x: number; y: number }): void {
    const v = this.v;
    const items: MenuItem[] = [
      ...this.sizeItems(root, true),
      { label: v.messages.edge.hideInEdge(), separatorBefore: true, disabled: v.lockedOut('edge.autoHide'), whyDisabled: () => v.announcer.say(v.messages.rejected('locked')), run: () => this.hideAll(root) },
    ];
    const label = el.getAttribute('aria-label') ?? '';
    v.menus.open(el, items, at ? { label, at } : { label });
  }

  private setupSeparator(el: HTMLElement, rootKey: Id): void {
    const v = this.v;
    el.addEventListener('keydown', (e) => {
      const w = this.rootOfSep(el);
      if (!w) return;
      const { root, side } = w;
      const ax = thickness(side);
      const rtl = v.rtl();
      const startSide = side.endsWith('start');
      const grow = ax === 'inline' ? (startSide !== rtl ? 'ArrowRight' : 'ArrowLeft') : startSide ? 'ArrowDown' : 'ArrowUp';
      const shrink = ax === 'inline' ? (startSide !== rtl ? 'ArrowLeft' : 'ArrowRight') : startSide ? 'ArrowUp' : 'ArrowDown';
      const now = this.sizes.get(root.id) ?? 0;
      const merge = `edge-key:${root.id}`;
      const t = this.thickness(v.layout(), root, side);
      let handled = true;
      if (e.key === grow) this.resize(root.id, now + this.step(side, e.shiftKey), { merge });
      else if (e.key === shrink) this.resize(root.id, now - this.step(side, e.shiftKey), { merge });
      else if (e.key === 'Home') this.resize(root.id, t.min, { merge });
      else if (e.key === 'End') this.resize(root.id, t.max, { merge });
      else if (e.key === 'Enter') this.hideAll(root.id);
      else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') this.openSepMenu(el, root.id);
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
    el.addEventListener('focusout', () => v.dock.history.seal());
    el.addEventListener('dblclick', () => {
      const w = this.rootOfSep(el);
      if (w) v.act({ type: 'size.reset', node: w.root.id });
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const w = this.rootOfSep(el);
      if (w && !v.menus.isOpen) this.openSepMenu(el, w.root.id, { x: e.clientX, y: e.clientY });
    });
    let d: { root: Id; side: EdgeSide; origin: number; from: number; last: number; sign: number; live: boolean; key: string; line: HTMLElement | null; frame: number } | null = null;
    const pos = (e: PointerEvent, side: EdgeSide): number => (thickness(side) === 'inline' ? e.clientX : e.clientY);
    const placeLine = (): void => {
      if (!d?.line) return;
      const c = v.surfaceOf(el).container.getBoundingClientRect();
      if (thickness(d.side) === 'inline') d.line.style.left = `${d.last - c.left}px`;
      else d.line.style.top = `${d.last - c.top}px`;
    };
    gesture(
      el,
      {
        start: (e) => {
          const w = this.rootOfSep(el);
          if (!w) return false;
          if (v.lockedOut('edge.size')) {
            v.lockedRefusal({ x: e.clientX, y: e.clientY }, el.ownerDocument);
            return false;
          }
          const ax = thickness(w.side);
          const startSide = w.side.endsWith('start');
          const sign = (startSide ? 1 : -1) * (ax === 'inline' && v.rtl() ? -1 : 1);
          const live = v.dock.prefs().resize !== 'release';
          let line: HTMLElement | null = null;
          if (!live) {
            line = v.layer('tsl-resize-line', el);
            line.dataset.axis = ax;
            const sr = el.getBoundingClientRect();
            const c = v.surfaceOf(el).container.getBoundingClientRect();
            Object.assign(line.style, ax === 'inline' ? { top: `${sr.top - c.top}px`, height: `${sr.height}px` } : { left: `${sr.left - c.left}px`, width: `${sr.width}px` });
          }
          v.dragging(true);
          v.dock.history.seal();
          d = { root: w.root.id, side: w.side, origin: pos(e, w.side), from: this.sizes.get(w.root.id) ?? 0, last: pos(e, w.side), sign, live, key: `edge-drag:${w.root.id}:${++uid}`, line, frame: 0 };
          placeLine();
          return true;
        },
        move: (e) => {
          if (!d) return;
          d.last = pos(e, d.side);
          if (!d.live) {
            placeLine();
            return;
          }
          if (d.frame) return;
          d.frame = v.winOf(el).requestAnimationFrame(() => {
            if (!d) return;
            d.frame = 0;
            this.resize(d.root, d.from + (d.last - d.origin) * d.sign, { merge: d.key, gesture: true });
          });
        },
        end: (_e, cancelled) => {
          const x = d;
          if (!x) return;
          d = null;
          if (x.frame) v.winOf(el).cancelAnimationFrame(x.frame);
          x.line?.remove();
          v.dragging(false);
          const want = cancelled ? x.from : x.from + (x.last - x.origin) * x.sign;
          if (x.live || !cancelled) this.resize(x.root, want, x.live ? { merge: x.key, gesture: true } : { gesture: true });
          v.dock.history.seal();
        },
      },
      { immediate: true },
    );
    void rootKey;
  }

  // ---- Strip and peek (decision 7) ----

  private strip(p: Pass, side: EdgeSide, groups: readonly Id[], dir: Direction): HTMLElement {
    const { v, r, s } = p;
    const key = `edge:${side}|strip`;
    p.seen.add(key);
    let fresh = false;
    const el = r.el(key, () => {
      fresh = true;
      const e = r.make('div', 'tsl-edge-strip', key);
      e.setAttribute('role', 'toolbar');
      e.dataset.tsl = 'edge-strip';
      e.dataset.side = side;
      return e;
    });
    el.lang = v.lang;
    el.setAttribute('aria-label', v.messages.edge.region(dir));
    if (thickness(side) === 'inline') el.setAttribute('aria-orientation', 'vertical');
    else el.removeAttribute('aria-orientation');
    const kids: HTMLElement[] = [];
    const peek = s.view.peek;
    const roving = groups.includes(peek ?? '') ? peek : groups.find((g) => this.buttons.get(g)?.tabIndex === 0) ?? groups[0];
    for (const g of groups) {
      const b = this.button(p, g, side);
      b.tabIndex = g === roving ? 0 : -1;
      kids.push(b);
      if (this.shownOnce.has(g) || peek === g) {
        this.shownOnce.add(g);
        const d = this.dialog(p, g);
        b.setAttribute('aria-controls', d.id);
        kids.push(d);
      } else b.removeAttribute('aria-controls');
    }
    r.setChildren(el, kids);
    if (fresh) el.addEventListener('keydown', (e) => this.onStripKey(e, el));
    this.strips.set(side, el);
    return el;
  }

  private onStripKey(e: KeyboardEvent, strip: HTMLElement): void {
    const t = e.target as HTMLElement;
    if (!t.matches('.tsl-edge-btn')) return;
    const vertical = strip.getAttribute('aria-orientation') === 'vertical';
    const rtl = this.v.rtl();
    const next = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
    const prev = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
    const btns = [...strip.querySelectorAll<HTMLElement>(':scope > .tsl-edge-btn')];
    const i = btns.indexOf(t);
    let to = -1;
    if (e.key === next) to = (i + 1) % btns.length;
    else if (e.key === prev) to = (i - 1 + btns.length) % btns.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = btns.length - 1;
    else return;
    e.preventDefault();
    const b = btns[to];
    if (!b) return;
    for (const x of btns) x.tabIndex = x === b ? 0 : -1;
    focusEl(b);
  }

  /** Its visible text is its name (hueco 12): the active panel, and how many more. */
  /** The button's text: the active panel's name, how many more, or the group's own name. */
  private buttonName(g: Id): { label: NodeNames; say: (names: readonly string[], more: number) => string; text: string } {
    const v = this.v;
    const l = v.layout();
    const n = l.nodes[g] as TabsNode | undefined;
    const visible = (n?.children ?? []).map((c) => l.nodes[c]).filter((x): x is Extract<typeof x, { kind: 'panel' }> => x?.kind === 'panel' && !x.hidden && v.isKnown(x.instance));
    const act = l.active[g];
    const first = visible.find((x) => x.instance === act) ?? visible[0];
    const group = v.groupName(g);
    const label: NodeNames = { names: first ? [v.panelName(first.instance)] : [], more: Math.max(0, visible.length - 1) };
    const say = (names: readonly string[], more: number): string => (!names[0] ? group : more ? v.messages.groupLabel(names, more) : names[0]);
    return { label, say, text: say(label.names.map((x) => x.text), label.more) };
  }

  private button(p: Pass, g: Id, side: EdgeSide): HTMLButtonElement {
    const { v, r, s } = p;
    const key = `${g}|edge-button`;
    p.seen.add(key);
    let fresh = false;
    const b = r.el(key, () => {
      fresh = true;
      const e = r.make('button', 'tsl-edge-btn', key) as HTMLButtonElement;
      e.type = 'button';
      e.dataset.tsl = 'edge-button';
      e.dataset.tslControl = '';
      const span = v.doc.createElement('span');
      span.className = 'tsl-edge-name';
      e.append(span);
      return e;
    }) as HTMLButtonElement;
    b.dataset.tslGroup = g;
    b.dataset.side = side;
    const name = this.buttonName(g);
    // Its name is the visible text, for voice control: each name in its own language, cut at its own end.
    b.lang = v.lang;
    b.dataset.tslTip = writeNames(b.firstElementChild as HTMLElement, name.label, name.say, { said: true });
    b.dataset.tslTipCut = '';
    b.setAttribute('aria-expanded', String(s.view.peek === g));
    // A mark for a modified panel in the group, said in the description (hueco 33).
    const l = p.l;
    const node = l.nodes[g];
    const modified = node?.kind === 'tabs' && node.children.some((c) => {
      const pn = l.nodes[c];
      return pn?.kind === 'panel' && !pn.hidden && v.hosts.recs.get(pn.instance)?.deco.modified;
    });
    if (modified) b.setAttribute('aria-description', v.messages.modified());
    else b.removeAttribute('aria-description');
    b.toggleAttribute('data-tsl-modified', !!modified);
    this.buttons.set(g, b);
    if (fresh) this.setupButton(b, g);
    return b;
  }

  private setupButton(b: HTMLButtonElement, g: Id): void {
    const v = this.v;
    b.addEventListener('pointerdown', () => {
      this.pressing = true;
      v.winOf(b).setTimeout(() => (this.pressing = false), 0);
    });
    b.addEventListener('focus', () => {
      // A pointer press opens it with its click; only focus by keyboard opens it here.
      if (this.pressing || this.returning) return;
      if (v.dock.state.view.peek !== g) this.open(g, false);
    });
    b.addEventListener('click', () => {
      this.pressing = false;
      if (v.dock.state.view.peek === g && !this.hover?.byHover) this.close(g, true);
      else this.open(g, false);
      if (this.hover?.group === g) this.hover.byHover = false;
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        // Enter goes into the panel (`spec-dom.md`).
        e.preventDefault();
        if (v.dock.state.view.peek !== g) this.open(g, false);
        afterPaint(v.activeWin(), () => v.focusGroup(g));
      } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
        e.preventDefault();
        v.menuBuilders.openGroup(b, g);
      }
    });
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!v.menus.isOpen) v.menuBuilders.openGroup(b, g);
    });
    b.addEventListener('focusout', () => this.leftLater(g));
    b.addEventListener('pointerenter', () => this.hoverIn(g));
    b.addEventListener('pointerleave', () => this.hoverOut(g));
    // Dragging the button moves the whole group, as its header (hueco 32).
    gesture(b, {
      start: (e) => v.moveDrag.start({ group: g }, e),
      move: (e) => v.moveDrag.move(e),
      end: (e, cancelled) => v.moveDrag.end(cancelled, e),
    });
  }

  private dialog(p: Pass, g: Id): HTMLElement {
    const { v, r, s } = p;
    const key = `${g}|peek`;
    p.seen.add(key);
    let fresh = false;
    const d = r.el(key, () => {
      fresh = true;
      const e = r.make('dialog', 'tsl-peek', key);
      e.setAttribute('popover', 'manual');
      e.dataset.tsl = 'peek';
      e.id = `tsl-peek-${++uid}`;
      return e;
    });
    d.lang = v.lang;
    const name = v.groupName(g);
    d.setAttribute('aria-labelledby', v.regionLabel(key, name));
    if (s.view.peek !== g) p.concealed.add(g);
    r.setChildren(d, [renderNode(p, g)]);
    const panelName = this.buttonName(g).text;
    const keep = this.peekButton(p, `${g}|keep`, 'keep', '⇥', v.messages.edge.keep(panelName), () => {
      v.act({ type: 'edge.autoHide', group: g, autoHide: false });
      afterPaint(v.activeWin(), () => v.focusGroup(g));
    });
    const hide = this.peekButton(p, `${g}|hide`, 'hide', '–', v.messages.edge.hide(panelName), () => this.close(g, true));
    v.floats.claim(g, [], [keep, hide], []);
    this.dialogs.set(g, d);
    if (fresh) {
      d.addEventListener('focusout', () => this.leftLater(g));
      d.addEventListener('pointerenter', () => this.hoverIn(g, true));
      d.addEventListener('pointerleave', () => this.hoverOut(g));
    }
    return d;
  }

  private peekButton(p: Pass, key: string, icon: 'keep' | 'hide', fallback: string, label: string, run: () => void): HTMLElement {
    const { v, r } = p;
    p.seen.add(key);
    const b = r.el(key, () => {
      const e = r.make('button', `tsl-winbtn tsl-peek-${icon}`, key) as HTMLButtonElement;
      e.type = 'button';
      e.dataset.tsl = `peek-${icon}`;
      e.addEventListener('click', () => (e as HTMLElement & { run?: () => void }).run?.());
      return e;
    }) as HTMLButtonElement & { run?: () => void };
    b.run = run;
    v.icon(b, icon, fallback);
    b.setAttribute('aria-label', label);
    b.dataset.tslTip = label;
    b.lang = v.lang;
    return b;
  }

  /** Place the open peek against its strip, over the main root, as thick as the docked edge would be (decision B). */
  private place(g: Id, d: HTMLElement): void {
    const v = this.v;
    const b = this.buttons.get(g);
    const strip = b?.parentElement;
    const side = b?.dataset.side as EdgeSide | undefined;
    if (!strip || !side) return;
    const l = v.layout();
    const root = rootsOf(l).find((x) => x.place.type === 'edge' && x.place.side === side);
    if (!root) return;
    const size = this.thickness(l, root, side).size || this.step(side, true) * 2;
    const sr = strip.getBoundingClientRect();
    const dir = edgeDirection(side, v.rtl());
    const st: Partial<CSSStyleDeclaration> = { position: 'fixed', margin: '0', inset: 'auto' };
    if (dir === 'left' || dir === 'right') {
      Object.assign(st, { top: `${sr.top}px`, height: `${sr.height}px`, width: `${size}px`, left: `${dir === 'left' ? sr.right : sr.left - size}px` });
    } else {
      Object.assign(st, { left: `${sr.left}px`, width: `${sr.width}px`, height: `${size}px`, top: `${dir === 'above' ? sr.bottom : sr.top - size}px` });
    }
    Object.assign(d.style, st);
  }

  /** Peek a hidden group. Made here, inside the user's click or key press, its `CloseWatcher` takes the next Escape or back (hueco 15). */
  open(g: Id, byHover: boolean): void {
    const v = this.v;
    this.shownOnce.add(g);
    if (v.dock.state.view.peek !== g) v.act({ type: 'edge.peek', group: g });
    if (!byHover) this.watch(g);
    if (this.hover && this.hover.group === g) this.hover.byHover = byHover;
    v.flush();
  }

  /** Close the peek; focus back on its button when asked. */
  close(g: Id, refocus: boolean): void {
    const v = this.v;
    if (v.dock.state.view.peek !== g) return;
    const r = v.act({ type: 'edge.peek', group: null });
    if (r.status === 'rejected' && r.reason !== 'no-change') return;
    this.unwatch();
    v.flush();
    if (refocus) this.backToButton(g);
  }

  /** Focus back on the button of a peek that just closed: coming back does not open it again. */
  private backToButton(g: Id): void {
    this.returning = true;
    try {
      focusEl(this.buttons.get(g));
    } finally {
      this.returning = false;
    }
  }

  private watch(g: Id): void {
    this.unwatch();
    const v = this.v;
    const w = closeWatcher(v.winOf(this.dialogs.get(g) ?? this.buttons.get(g) ?? v.container));
    if (!w) return;
    this.watcher = w;
    this.watchFor = g;
    w.oncancel = (e) => {
      if (e.cancelable && v.dock.check({ type: 'edge.peek', group: null })) e.preventDefault();
    };
    w.onclose = () => {
      if (this.watcher !== w) return;
      this.watcher = null;
      this.watchFor = null;
      if (v.dock.state.view.peek !== g) return;
      const back = this.dialogs.get(g)?.contains(this.dialogs.get(g)?.ownerDocument.activeElement ?? null) || this.buttons.get(g) === this.buttons.get(g)?.ownerDocument.activeElement;
      const r = v.act({ type: 'edge.peek', group: null });
      // Refused and not cancelable: it stays open, with a new watcher (hueco 15).
      if (r.status === 'rejected' && r.reason !== 'no-change') this.watch(g);
      else if (back) {
        v.flush();
        this.backToButton(g);
      }
    };
  }

  private unwatch(): void {
    const w = this.watcher;
    this.watcher = null;
    this.watchFor = null;
    w?.destroy();
  }

  /** Outside clicks close the peek; what came out of it (menus, tooltips) is not outside (decision E). */
  private readonly onDocPointer = (e: PointerEvent): void => {
    const g = this.v.dock.state.view.peek;
    if (!g) return;
    const t = e.target as Element | null;
    if (!t || this.dialogs.get(g)?.contains(t) || this.buttons.get(g)?.contains(t) || t.closest?.(CAME_OUT)) return;
    this.close(g, false);
  };

  /**
   * Escape by keyboard closes the peek wherever focus is in its document,
   * unless something under it took the key (a menu); focus goes back to its
   * button if it was in the peek. A watcher made without a user's gesture may
   * not get Escape (hueco 15), and without `CloseWatcher` this is all there is
   * (hueco 46). The watcher stays for the back gesture.
   */
  private readonly onDocKey = (e: KeyboardEvent): void => {
    const g = this.v.dock.state.view.peek;
    if (e.key !== 'Escape' || e.defaultPrevented || !g || this.v.menus.isOpen) return;
    const a = (e.target as Node | null)?.ownerDocument?.activeElement ?? null;
    const inside = !!a && (this.dialogs.get(g)?.contains(a) || this.buttons.get(g) === a);
    e.preventDefault();
    this.close(g, inside);
  };

  private listenDoc(doc: Document | null): void {
    if (this.docListening === doc) return;
    this.docListening?.removeEventListener('pointerdown', this.onDocPointer, true);
    this.docListening?.removeEventListener('keydown', this.onDocKey);
    this.docListening = doc;
    doc?.addEventListener('pointerdown', this.onDocPointer, true);
    doc?.addEventListener('keydown', this.onDocKey);
  }

  /** Focus left the button or the panel: it closes, unless it went into the other, a menu out of it, or another button of the strip. */
  private leftLater(g: Id): void {
    const v = this.v;
    const b = this.buttons.get(g);
    if (!b) return;
    afterPaint(v.winOf(b), () => {
      if (v.dock.state.view.peek !== g) return;
      const a = b.ownerDocument.activeElement;
      if (!a || a === b.ownerDocument.body) return;
      if (a === b || this.dialogs.get(g)?.contains(a) || a.closest(CAME_OUT) || v.menus.isOpen) return;
      if (a.matches('.tsl-edge-btn')) return;
      if (this.hover?.group === g && this.hover.byHover) return;
      this.close(g, false);
    });
  }

  // ---- Hover (decision 7; WCAG 1.4.13) ----

  private hoverIn(g: Id, fromPanel = false): void {
    const v = this.v;
    const h = this.hover;
    if (h && h.group === g) {
      v.win.clearTimeout(h.close);
      h.close = 0;
      return;
    }
    if (fromPanel || !v.dock.prefs().peekOnHover) return;
    if (h) {
      v.win.clearTimeout(h.open);
      v.win.clearTimeout(h.close);
    }
    const open = v.win.setTimeout(() => {
      if (v.dock.state.view.peek !== g) this.open(g, true);
    }, v.dock.prefs().peekDelay);
    this.hover = { group: g, open, close: 0, byHover: true };
  }

  private hoverOut(g: Id): void {
    const v = this.v;
    const h = this.hover;
    if (!h || h.group !== g) return;
    v.win.clearTimeout(h.open);
    if (!h.byHover) {
      this.hover = null;
      return;
    }
    // The pointer may cross the gap into the panel: it stays open while over either (1.4.13).
    h.close = v.win.setTimeout(() => {
      if (this.hover !== h) return;
      this.hover = null;
      const a = this.buttons.get(g)?.ownerDocument.activeElement;
      if (a && (this.dialogs.get(g)?.contains(a) || v.menus.isOpen)) return;
      this.close(g, false);
    }, 300);
  }

  /** F6 to a strip: its roving button, which peeks its group (hueco 5). */
  focusStrip(side: EdgeSide): boolean {
    const strip = this.strips.get(side);
    const b = strip?.querySelector<HTMLElement>(':scope > .tsl-edge-btn[tabindex="0"]') ?? strip?.querySelector<HTMLElement>(':scope > .tsl-edge-btn');
    return focusEl(b);
  }

  /** The button of a hidden group on a strip, if painted: a drop there goes into its group. */
  buttonOf(g: Id): HTMLButtonElement | null {
    const b = this.buttons.get(g);
    return b?.isConnected ? b : null;
  }

  /** The buttons painted in a document, by group, for dropping on them. */
  buttonsIn(doc: Document): [Id, HTMLButtonElement][] {
    return [...this.buttons].filter(([, b]) => b.isConnected && b.ownerDocument === doc);
  }

  /** The strip with a button for a group, for focus after hiding. */
  focusButton(g: Id): boolean {
    this.v.flush();
    return focusEl(this.buttons.get(g));
  }

  get frame(): HTMLElement | null {
    return this.frameEl;
  }

  dispose(): void {
    this.unwatch();
    this.listenDoc(null);
    this.ro?.disconnect();
    if (this.hover) {
      this.v.win.clearTimeout(this.hover.open);
      this.v.win.clearTimeout(this.hover.close);
    }
  }
}
