// SPDX-License-Identifier: GPL-3.0-or-later
import { build, createDock, type DockOptions, type FactoryLayout } from '@tessellae/core';
import { mountDock, type DomPanelType, type MountOptions, type PanelContext } from '../src/index.ts';
import '../src/styles.css';

export const created: string[] = [];
export const events: string[] = [];

/** A panel with a button and a text field, so focus and state can be checked. */
const simple =
  (label: string) =>
  (ctx: PanelContext): { visible(v: boolean): void; dispose(): void } => {
    created.push(ctx.instance);
    const b = ctx.host.ownerDocument.createElement('button');
    b.textContent = `${label} button`;
    b.dataset.test = `${ctx.instance}-button`;
    const input = ctx.host.ownerDocument.createElement('input');
    input.dataset.test = `${ctx.instance}-input`;
    input.setAttribute('aria-label', `${label} field`);
    ctx.host.append(b, input);
    return {
      visible: (v) => events.push(`${ctx.instance}:${v ? 'shown' : 'hidden'}`),
      dispose: () => events.push(`${ctx.instance}:disposed`),
    };
  };

export const TYPES: DomPanelType[] = [
  { id: 'explorer', name: 'Explorer', single: true, size: { min: 100 }, create: simple('Explorer') },
  { id: 'outline', name: 'Outline', single: true, create: simple('Outline') },
  { id: 'terminal', name: 'Terminal', single: true, size: { min: 80 }, create: simple('Terminal') },
  { id: 'editor', name: 'Editor', document: true, rename: true, create: simple('Editor') },
  {
    id: 'broken',
    name: 'Broken',
    single: true,
    create: () => {
      throw new Error('no code');
    },
  },
];

export const DESKTOP: FactoryLayout = {
  id: 'desktop',
  widths: ['compact', 'medium', 'expanded'],
  main: build.split(
    'inline',
    [1, build.tabs(['explorer', 'outline'], { id: 'side' })],
    [3, build.split('block', [3, build.tabs([], { id: 'docs', role: 'documents' })], [1, build.tabs(['terminal'], { id: 'bottom' })])],
  ),
};

/**
 * DESKTOP with a side group two fifths wide, for tests that point at its tabs: at a quarter its
 * two tabs and the empty part of its header fit Segoe UI but not DejaVu Sans, the Linux default,
 * and Outline went into the overflow menu.
 */
export const WIDE_SIDE: FactoryLayout = {
  ...DESKTOP,
  main: build.split(
    'inline',
    [2, build.tabs(['explorer', 'outline'], { id: 'side' })],
    [3, build.split('block', [3, build.tabs([], { id: 'docs', role: 'documents' })], [1, build.tabs(['terminal'], { id: 'bottom' })])],
  ),
};

let n = 0;

export function setup(extra: Partial<DockOptions> = {}, mount: MountOptions = {}, size = { width: 1000, height: 600 }) {
  created.length = 0;
  events.length = 0;
  document.body.replaceChildren();
  const container = document.createElement('div');
  container.style.width = `${size.width}px`;
  container.style.height = `${size.height}px`;
  document.body.append(container);
  let i = 0;
  const dock = createDock({ types: TYPES, layouts: [DESKTOP], ids: () => `id${n}-${i++}`, ...extra });
  n++;
  const notes: string[] = [];
  (container as HTMLElement & { ariaNotify?: (t: string) => void }).ariaNotify = (t: string) => notes.push(t);
  const view = mountDock(dock, container, mount);
  return { dock, container, view, notes };
}

export const q = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

export const tab = (instance: string): HTMLElement => q(`[role="tab"][data-tsl-instance="${instance}"]`);
export const group = (id: string): HTMLElement => q(`.tsl-group[data-tsl-node="${id}"]`);

/** Wait until a condition holds, a few frames at most. */
export async function until(cond: () => boolean, frames = 30): Promise<void> {
  for (let i = 0; i < frames; i++) {
    if (cond()) return;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }
  if (!cond()) throw new Error('condition not met');
}

export const frames = async (k = 3): Promise<void> => {
  for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
};
