// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Nested docks (`diseno-presentaciones.md`, 10): inside the panel of an
 * instance whose type has `hostsDock`, after the app's own content, a frame
 * with a label and the tree of its nested root. The frame stays in its panel,
 * so moving the host moves its dock whole, in one move.
 */
import { hostAbove, hostChain, nestedRoot, outerRoot, panelNode, rootsOf, type Id, type Layout, type RootNode } from '@tessellae/core';
import { renderNode, type Pass } from '../render/tree.ts';
import type { DockView } from '../view.ts';
import type { HostRec } from './hosts.ts';
import type { Space } from '../measure.ts';
import { writeNames } from './strip.ts';

/** Space for the sizes before the first measure: only its proportions matter, and the measure comes before it is seen. */
const GUESS: Space = { inline: 480, block: 320 };

interface Frame {
  readonly el: HTMLElement;
  readonly label: HTMLElement;
  readonly name: HTMLElement;
  /** Scrolls when what is inside asks for more than there is. */
  readonly body: HTMLElement;
  ro: ResizeObserver;
  /** The window its observer comes from: the one it is painted in (`diseno-presentaciones.md`, 6, 5). */
  win: Window;
  /** What the core was told last: the space inside, and what there is around it in the host's panel. */
  space: Space | null;
  around: Space | null;
  /** The layout it was told in: the core keeps each layout's measurements apart. */
  layout: Id | null;
}

const same = (a: Space | null, b: Space | null): boolean => a?.inline === b?.inline && a?.block === b?.block;

const keyOf = (host: Id): string => `${host}|nested`;

export class Nested {
  private readonly v: DockView;
  private readonly frames = new Map<Id, Frame>();
  private disposed = false;

  constructor(v: DockView) {
    this.v = v;
  }

  /** The frame of a host's dock, once painted. */
  frameEl(host: Id): HTMLElement | null {
    return this.frames.get(host)?.el ?? null;
  }

  /** The label of a host's dock, once painted. */
  labelEl(host: Id): HTMLElement | null {
    return this.frames.get(host)?.label ?? null;
  }

  /**
   * Paint every nested dock, the outermost first: after the roots around them,
   * whose groups say which hosts show. One is painted the first time its host
   * shows, and then stays painted where it is, out of sight or not: its panels
   * are told, and neither move nor reload.
   */
  paint(p: Pass): void {
    const { v, r, l } = p;
    const roots = rootsOf(l)
      .flatMap((root) => (root.place.type === 'nested' ? [{ root, host: root.place.host, level: hostChain(l, root.id).length }] : []))
      .sort((a, b) => a.level - b.level);
    const painted = new Set<HostRec>();
    for (const { root, host, level } of roots) {
      const rec = v.hosts.recs.get(host);
      // Of a type not registered: kept in the layout, not painted (hueco 15).
      if (!rec || !v.isKnown(host)) continue;
      const shown = p.placed.has(host) && rec.shown;
      if (!shown && !r.get(keyOf(host))) continue;
      painted.add(rec);
      this.paintOne(p, rec, root, level, shown);
    }
    for (const rec of v.hosts.recs.values()) {
      if (painted.has(rec) || !rec.panel.hasAttribute('data-tsl-hosting')) continue;
      rec.panel.removeAttribute('data-tsl-hosting');
      rec.host.hidden = !!rec.failure;
    }
  }

  private paintOne(p: Pass, rec: HostRec, root: RootNode, level: number, shown: boolean): void {
    const { v, l } = p;
    const host = rec.instance;
    const key = keyOf(host);
    p.seen.add(key);
    const f = this.frame(p, host, key);
    rec.panel.setAttribute('data-tsl-hosting', '');
    rec.host.hidden = !v.hosts.hasOwn(host) || !!rec.failure;
    if (f.el.parentNode !== rec.panel) v.place(rec.panel, f.el, null);

    // A region with the host's name, in the name's own language; the label says it to the eye (decision 2; hueco 4).
    const m = v.messages.nested;
    const name = v.panelName(host);
    f.el.dataset.tslLevel = String(level);
    const region = v.regionSpan(key);
    writeNames(region, { names: [name], more: 0 }, (n) => m.region(n[0] as string));
    f.el.setAttribute('role', 'region');
    f.el.setAttribute('aria-labelledby', region.id);
    f.el.dataset.tslRegion = '';
    p.regions.add(f.el);
    f.label.lang = v.lang;
    // The label is hidden from readers (the region says it): parts alone, no copy.
    f.label.dataset.tslTip = writeNames(f.name, { names: [name], more: 0 }, (n) => m.label(n[0] as string), { said: false });

    if (!shown) for (const id of groupsUnder(l, root.id)) p.concealed.add(id);

    // Its splits are sized for its own box; below its least size it scrolls, not the page (decision 17).
    const min = v.dock.minSpace(root.id);
    const box = shown && f.body.isConnected ? { inline: f.body.clientWidth, block: f.body.clientHeight } : null;
    const seen = box && box.inline > 0 && box.block > 0 ? box : null;
    const base = seen ?? f.space ?? GUESS;
    const space = { inline: Math.max(base.inline, min.inline), block: Math.max(base.block, min.block) };
    const sizes = p.sizes as Map<Id, number[]>;
    for (const [k, x] of v.dock.sizes(root.id, space)) sizes.set(k, x);
    const tree = renderNode(p, root.id);
    tree.style.minInlineSize = `${Math.round(min.inline)}px`;
    tree.style.minBlockSize = `${Math.round(min.block)}px`;
    v.setChildren(f.body, [tree]);
    // Nothing is measured while it is not seen: 0 px would spoil the saved sizes (hueco 58).
    if (seen) this.tell(f, rec, root.id, space, seen);
  }

  /** Give the core the space inside and around, after this render, which it may repeat. */
  private tell(f: Frame, rec: HostRec, root: Id, space: Space, seen: Space): void {
    const { panel } = rec;
    const around = { inline: Math.max(0, panel.scrollWidth - seen.inline), block: Math.max(0, panel.scrollHeight - seen.block) };
    const v = this.v;
    const layout = v.layout().id;
    if (f.layout === layout && same(f.space, space) && same(f.around, around)) return;
    f.space = space;
    f.around = around;
    f.layout = layout;
    queueMicrotask(() => {
      if (!this.disposed && v.layout().nodes[root]) v.dock.measure(root, space, around);
    });
  }

  private frame(p: Pass, host: Id, key: string): Frame {
    const { v, r } = p;
    let f = this.frames.get(host);
    if (f && r.get(key) === f.el) return f;
    const doc = v.doc;
    const el = r.el(key, () => r.make('div', 'tsl-nested', key));
    el.dataset.tsl = 'nested';
    el.dataset.tslHost = host;
    const label = doc.createElement('div');
    label.className = 'tsl-nested-label';
    label.dataset.tsl = 'nested-label';
    label.setAttribute('aria-hidden', 'true');
    label.dataset.tslTipCut = '';
    const name = doc.createElement('span');
    name.className = 'tsl-name';
    label.append(name);
    const body = doc.createElement('div');
    body.className = 'tsl-nested-body';
    body.dataset.tsl = 'nested-body';
    // It may scroll: not a Tab stop of its own in Firefox.
    body.tabIndex = -1;
    el.append(label, body);
    // The label belongs to the host: its menu (hueco 26).
    label.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!v.menus.isOpen) v.menuBuilders.openHost(host, e.button === 2 || e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined);
    });
    f?.ro.disconnect();
    f = { el, label, name, body, ro: this.observe(v.win, body, host), win: v.win, space: null, around: null, layout: null };
    this.frames.set(host, f);
    return f;
  }

  private observe(win: Window, body: HTMLElement, host: Id): ResizeObserver {
    const ro = new (win as Window & typeof globalThis).ResizeObserver(() => {
      const f = this.frames.get(host);
      if (!f || !this.v.hosts.recs.get(host)?.shown || body.clientWidth === 0 || body.clientHeight === 0) return;
      this.v.invalidate();
    });
    ro.observe(body);
    return ro;
  }

  /** After the pass: observers from the window each dock is in now, and the frames that went. */
  finish(seen: ReadonlySet<string>): void {
    const v = this.v;
    for (const [host, f] of this.frames) {
      if (!seen.has(keyOf(host))) {
        f.ro.disconnect();
        this.frames.delete(host);
        continue;
      }
      const win = v.winOf(f.el);
      if (win === f.win) continue;
      f.ro.disconnect();
      f.win = win;
      f.ro = this.observe(win, f.body, host);
    }
  }

  /** The box a host's dock is painted in, once painted. */
  bodyEl(host: Id): HTMLElement | null {
    return this.frames.get(host)?.body ?? null;
  }

  /**
   * The hosts of the docks under a point of an outer root, from the outermost
   * in. Its frame and its label belong to the host's group, not to the dock
   * (`diseno-presentaciones.md`, 10, 15). It stops at the first one of `not`:
   * what is dragged does not go into its own dock.
   */
  under(x: number, y: number, doc: Document, root: Id | null, not: ReadonlySet<Id>): Id[] {
    const l = this.v.layout();
    const out: Id[] = [];
    for (let above: Id | undefined; ; ) {
      const next = [...this.frames].find(([host, f]) => {
        const r = nestedRoot(l, host);
        const at = panelNode(l, host);
        if (!r || !at || not.has(host) || hostAbove(l, at.id) !== above) return false;
        if (above === undefined && root !== null && outerRoot(l, r.id)?.id !== root) return false;
        return f.body.ownerDocument === doc && !!this.v.hosts.recs.get(host)?.shown && !f.body.closest('[inert]') && inside(f.body, x, y);
      });
      if (!next) return out;
      above = next[0];
      out.push(above);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const f of this.frames.values()) f.ro.disconnect();
    this.frames.clear();
  }
}

/** Every group and accordion of a root. */
function groupsUnder(l: Layout, root: Id): Id[] {
  const out: Id[] = [];
  const visit = (id: Id): void => {
    const n = l.nodes[id];
    if (!n) return;
    if (n.kind === 'tabs' || n.kind === 'stack') out.push(id);
    else if ('children' in n) for (const c of n.children) visit(c);
  };
  visit(root);
  return out;
}

function inside(el: Element, x: number, y: number): boolean {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}
