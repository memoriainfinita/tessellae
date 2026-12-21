// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The strip a collapsed part of the layout leaves in its place: one button,
 * named by its visible text, that expands it. Vertical across an inline
 * split, a bar across a block one (`diseno-presentaciones.md`, 2). An F6 stop.
 */
import type { Axis, Id } from '@tessellae/core';
import { focusEl } from '../focus.ts';
import type { Pass } from '../render/tree.ts';

/** A name of the app's, with its language. */
export interface NamedText {
  readonly text: string;
  readonly lang: string | null;
}

/** Names to show, and how many more there are. */
export interface NodeNames {
  readonly names: readonly NamedText[];
  readonly more: number;
}

export interface StripSpec {
  readonly key: string;
  /** The axis across which it stands: `inline` makes it vertical. */
  readonly axis: Axis;
  readonly label: NodeNames;
  /** Shown when there is no name. */
  readonly fallback: string;
  /** The nodes it hides, for `aria-controls`. */
  readonly nodes: readonly Id[];
  readonly expand: () => void;
}

const actions = new WeakMap<HTMLElement, () => void>();

/**
 * Write a text of the dock made with names of the app, each name in its own
 * `<span dir="auto" lang>` (WCAG 3.1.2): the message function gets marks in
 * place of the names, which are then replaced. Returns the whole text.
 *
 * `cut`: a text that may not fit. Each name and each run of the message is a
 * part of its own, cut at its own end, so a name whose direction is not the
 * line's keeps its start in sight, and words after a name stay. Parts are
 * boxes, and boxes put spaces in an accessible name: with `said`, the parts
 * are hidden from readers and a copy out of sight gives the name.
 */
export function writeNames(el: HTMLElement, label: NodeNames, say: (names: readonly string[], more: number) => string, cut?: { said: boolean }): string {
  const whole = say(label.names.map((n) => n.text), label.more);
  const sig = JSON.stringify([whole, label.names.map((n) => n.lang), cut?.said ?? null]);
  if (el.dataset.tslNames === sig) return whole;
  el.dataset.tslNames = sig;
  const doc = el.ownerDocument;
  const marks = label.names.map((_, i) => String.fromCharCode(0xe000 + i));
  const pattern = say(marks, label.more);
  const write = (part: boolean): Node[] => {
    const nodes: Node[] = [];
    let run = '';
    const flush = (): void => {
      if (run) {
        if (part) {
          const span = doc.createElement('span');
          span.textContent = run;
          nodes.push(span);
        } else nodes.push(doc.createTextNode(run));
      }
      run = '';
    };
    for (const ch of pattern) {
      const name = label.names[marks.indexOf(ch)];
      if (!name) {
        run += ch;
        continue;
      }
      flush();
      const span = doc.createElement('span');
      span.dir = 'auto';
      if (name.lang) span.lang = name.lang;
      span.textContent = name.text;
      nodes.push(span);
    }
    flush();
    if (part) {
      for (const n of nodes) {
        const s = n as HTMLElement;
        s.classList.add('tsl-part');
        if (cut?.said) s.setAttribute('aria-hidden', 'true');
      }
    }
    return nodes;
  };
  if (!cut) {
    el.classList.remove('tsl-names');
    el.replaceChildren(...write(false));
    return whole;
  }
  el.classList.add('tsl-names');
  const nodes = write(true);
  if (cut.said) {
    const copy = doc.createElement('span');
    copy.className = 'tsl-visually-hidden';
    copy.append(...write(false));
    nodes.push(copy);
  }
  el.replaceChildren(...nodes);
  return whole;
}

export function renderStrip(p: Pass, spec: StripSpec): HTMLElement {
  const { v, r } = p;
  p.seen.add(spec.key);
  const b = r.el(spec.key, () => {
    const btn = r.make('button', 'tsl-strip', spec.key) as HTMLButtonElement;
    btn.type = 'button';
    btn.dataset.tsl = 'strip';
    btn.dataset.tslControl = '';
    const label = v.doc.createElement('span');
    label.className = 'tsl-strip-name';
    btn.append(label);
    btn.addEventListener('click', () => actions.get(btn)?.());
    return btn;
  }) as HTMLButtonElement;
  actions.set(b, spec.expand);
  b.dataset.axis = spec.axis;
  b.lang = v.lang;
  // Its name is the visible name, for voice control; cut when long, whole in the tooltip.
  const label = b.querySelector<HTMLElement>('.tsl-strip-name') as HTMLElement;
  b.dataset.tslTip = writeNames(label, spec.label, (names, more) => (names.length ? v.messages.groupLabel(names, more) : spec.fallback), { said: true });
  b.dataset.tslTipCut = '';
  b.setAttribute('aria-expanded', 'false');
  const ids: string[] = [];
  const hides: HTMLElement[] = [];
  for (const node of spec.nodes) {
    const el = v.nodeEl(node);
    if (!el) continue;
    if (!el.id) el.id = `tsl-node-${node.replace(/[^\w-]/g, '_')}`;
    ids.push(el.id);
    hides.push(el);
  }
  if (ids.length) b.setAttribute('aria-controls', ids.join(' '));
  else b.removeAttribute('aria-controls');
  v.folds.set(spec.key, { el: b, hides });
  return b;
}

/** A strip as painted in this render, with what it hides. */
export interface Fold {
  readonly el: HTMLElement;
  readonly hides: readonly HTMLElement[];
}

/** Focus that was inside what has just collapsed goes to its strip (WCAG 2.4.11). */
export function keepFocusOut(folds: ReadonlyMap<string, Fold>): void {
  for (const f of folds.values()) {
    const a = f.el.ownerDocument.activeElement;
    if (a && f.hides.some((h) => h.contains(a))) focusEl(f.el);
  }
}
