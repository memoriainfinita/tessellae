// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One element per node id, kept across renders and moved as little as
 * possible: `moveBefore()` keeps iframes, focus and media state; without it,
 * `insertBefore` reloads, so panels hear `beforeMove` and `afterMove`
 * (`spec-dom.md`, 1). Children no longer placed wait in the parking.
 */
import { focusEl } from '../focus.ts';
import type { MoveInfo } from '../types.ts';

export interface MoveListener {
  notifyMove(el: Element, phase: 'before' | 'after', info: MoveInfo): void;
}

export class Reconciler {
  readonly parking: HTMLElement;
  /** Whether the browser has `moveBefore()`. */
  readonly moveBefore: boolean;
  private readonly els = new Map<string, HTMLElement>();
  private readonly doc: Document;
  private readonly moves: MoveListener;
  private inserting = 0;
  /** Called after each insertion: what waited for `busy` may go on. */
  onInserted: () => void = () => {};

  /**
   * Inside an insertion. Chromium sends the blur of what is moved from inside
   * it, and an app may render then: a field that saves when left, with zone.js
   * running the microtasks as the event ends. The node cannot move twice at once.
   */
  get busy(): boolean {
    return this.inserting > 0;
  }

  constructor(doc: Document, moves: MoveListener) {
    this.doc = doc;
    this.moves = moves;
    const win = doc.defaultView;
    this.moveBefore = !!win && typeof (win.Element.prototype as Element & { moveBefore?: unknown }).moveBefore === 'function';
    this.parking = doc.createElement('div');
    this.parking.className = 'tsl-parking';
    this.parking.setAttribute('inert', '');
    this.parking.dataset.tsl = 'parking';
  }

  /**
   * Move an element into place, keeping state with `moveBefore()` when
   * possible. `moveBefore()` needs both ends in the document: into a parent
   * made in this pass (a new group, a new window), the move waits for the end
   * of the pass, when it is attached. Returns false when it waits.
   */
  place(parent: Element, el: Element, before: Element | null): boolean {
    if (el.parentNode === parent && el.nextSibling === before) return true;
    const wasConnected = el.isConnected;
    // Into a parent not attached yet, the move waits for it, with or without moveBefore():
    // one move, told once, and to the right document (a new separate window's tree).
    if (wasConnected && !parent.isConnected && this.pass) return false;
    if (wasConnected && this.moveBefore && el.ownerDocument === parent.ownerDocument) {
      try {
        (parent as Element & { moveBefore(n: Node, b: Node | null): void }).moveBefore(el, before);
        return true;
      } catch {
        // Fall through to insertBefore.
      }
    }
    const from = el.ownerDocument;
    const hadFocus = wasConnected && el.contains(from.activeElement);
    const active = hadFocus ? (from.activeElement as HTMLElement) : null;
    // Into another document the node is adopted: iframes reload there too (`pruebas.md`, 6).
    const toWindow = from !== parent.ownerDocument;
    if (wasConnected) this.moves.notifyMove(el, 'before', { toWindow });
    this.inserting++;
    try {
      parent.insertBefore(el, before);
    } finally {
      this.inserting--;
    }
    if (!this.inserting) this.onInserted();
    if (wasConnected) this.moves.notifyMove(el, 'after', { toWindow });
    if (active?.isConnected) focusEl(active);
    return true;
  }

  /**
   * Start a render pass: extra children are parked only at `end()`, and only
   * if no parent took them meanwhile, so an element moving between parents
   * moves once (one `beforeMove`/`afterMove` pair without `moveBefore()`).
   */
  begin(): void {
    this.pass = { pending: new Set(), kept: new Set(), waiting: [] };
  }

  /** End the pass: the moves that waited for their parent, then park what was left over and placed nowhere. */
  end(): void {
    const p = this.pass;
    this.pass = null;
    if (!p) return;
    for (const [parent, list, park, still] of p.waiting) {
      if (still) this.setStable(parent, list, still);
      else this.setChildren(parent, list, park);
    }
    for (const el of p.pending) if (!p.kept.has(el) && el.parentNode !== this.parking) this.place(this.parking, el, null);
  }

  private pass: { pending: Set<Element>; kept: Set<Element>; waiting: [Element, readonly Element[], boolean, ((el: Element) => boolean)?][] } | null = null;

  /**
   * Make `parent`'s children exactly `list`, moving as little as possible.
   * Extra children go to the parking (`park`), where panels inside them stay
   * mounted until the render moves them or removes what is stale. Within a
   * pass, they stay at the end of `parent` until `end()`.
   */
  setChildren(parent: Element, list: readonly Element[], park = true): void {
    const p = this.pass;
    let waits = false;
    for (let i = 0; i < list.length; i++) {
      const el = list[i] as Element;
      p?.kept.add(el);
      // After one waits, the order here no longer matters: the whole list is set again at the end.
      const at = waits ? null : (parent.children[i] ?? null);
      if (at !== el && !this.place(parent, el, at)) waits = true;
    }
    if (waits) p?.waiting.push([parent, list, park]);
    if (park && p) {
      for (let i = list.length; i < parent.children.length; i++) p.pending.add(parent.children[i] as Element);
      return;
    }
    while (parent.children.length > list.length) {
      const extra = parent.children[list.length] as Element;
      if (park) this.place(this.parking, extra, null);
      else extra.remove();
    }
  }

  /**
   * As `setChildren`, but the elements `still` names move only when their own
   * order changed, and then the fewest of them: the rest move around them.
   * Without `moveBefore()`, a moved group reloads its iframes
   * (`diseno-presentaciones.md`, 9, huecos 1 and 30).
   */
  setStable(parent: Element, list: readonly Element[], still: (el: Element) => boolean): void {
    const p = this.pass;
    const wanted = new Set(list);
    const fixed = unmoved(
      [...parent.children].filter((e) => wanted.has(e) && still(e)),
      list.filter((e) => e.parentNode === parent && still(e)),
    );
    let waits = false;
    let next: Element | null = null;
    for (let i = list.length - 1; i >= 0; i--) {
      const el = list[i] as Element;
      p?.kept.add(el);
      if (!fixed.has(el) && !this.place(parent, el, waits ? null : next)) waits = true;
      next = el;
    }
    if (waits) p?.waiting.push([parent, list, true, still]);
    const extra = [...parent.children].filter((e) => !wanted.has(e));
    for (const e of extra) {
      if (p) p.pending.add(e);
      else this.place(this.parking, e, null);
    }
  }

  /** The element for a key, made the first time. */
  el(key: string, make: () => HTMLElement): HTMLElement {
    let e = this.els.get(key);
    if (!e) {
      e = make();
      this.els.set(key, e);
    }
    return e;
  }

  /** The element kept for a key, if any. */
  get(key: string): HTMLElement | undefined {
    return this.els.get(key);
  }

  /** Register an element made elsewhere (a group view's). */
  set(key: string, el: HTMLElement): void {
    this.els.set(key, el);
  }

  make(tag: string, cls: string, node: string): HTMLElement {
    const el = this.doc.createElement(tag);
    el.className = cls;
    el.dataset.tslNode = node;
    return el;
  }

  /** Remove the elements this render did not reach. */
  sweep(seen: ReadonlySet<string>, onStale: (key: string) => void): void {
    for (const [key, el] of this.els) {
      if (seen.has(key)) continue;
      this.els.delete(key);
      onStale(key);
      el.remove();
    }
  }
}

/**
 * The elements that can stay while `now` becomes `next` (the same ones in
 * another order): all but two that changed places, or else the longest run
 * already in order.
 */
function unmoved(now: readonly Element[], next: readonly Element[]): Set<Element> {
  const off = next.filter((e, i) => e !== now[i]);
  if (off.length === 2) {
    const [a, b] = off.map((e) => next.indexOf(e)) as [number, number];
    // Side by side, moving one is enough.
    return new Set(next.filter((e) => e !== off[0] && (b - a === 1 || e !== off[1])));
  }
  const at = next.map((e) => now.indexOf(e));
  const best = at.map(() => 1);
  const from = at.map(() => -1);
  at.forEach((x, i) => {
    for (let k = 0; k < i; k++) if ((at[k] as number) < x && (best[k] as number) + 1 > (best[i] as number)) [best[i], from[i]] = [(best[k] as number) + 1, k];
  });
  const out = new Set<Element>();
  for (let i = best.indexOf(Math.max(...best, 0)); i >= 0; i = from[i] as number) out.add(next[i] as Element);
  return out;
}

/**
 * Set an element's text only when it changes. Rewriting it replaces the text
 * node, and WebKit drops the click whose press landed on the old one: a tab
 * repainted on focus would not activate (2026-12-12).
 */
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
