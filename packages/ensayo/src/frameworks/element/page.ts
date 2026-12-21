// SPDX-License-Identifier: GPL-3.0-or-later
// The custom element, with plain HTML: one panel from a <template>, the rest from functions.
import type { Dock } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { defineDockElement, type TessellaeDockElement } from '@tessellae/element';
import { newNote, onScreen, type NoteState } from '../dock.ts';

const HTML = `
  <div class="bar">
    <span data-layout></span>
    <button type="button" data-new>New note</button>
    <label>Project <input value="Atlas"></label>
    <label><input type="checkbox" checked> Show the dock</label>
    <span>On screen: <output></output></span>
  </div>
  <main>
    <tessellae-dock class="dock">
      <template data-panel="about"><div class="panel"><p>A panel made with a template.</p></div></template>
    </tessellae-dock>
  </main>`;

const one = <T extends Element>(root: ParentNode, selector: string): T => root.querySelector(selector) as T;

export function start(node: HTMLElement, dock: Dock): void {
  defineDockElement();
  node.innerHTML = HTML;
  const project = one<HTMLInputElement>(node, 'label input');

  const counter = (ctx: PanelContext): { dispose(): void } => {
    ctx.host.innerHTML = `<div class="panel">
      <p>Custom element. Project: <span></span></p><p>Count: <output></output></p>
      <button type="button">Add one</button><label>Not saved <input></label></div>`;
    const out = one<HTMLOutputElement>(ctx.host, 'output');
    const name = one<HTMLElement>(ctx.host, 'p span');
    let n = 0;
    const paint = (value: unknown): void => {
      n = typeof value === 'number' ? value : 0;
      out.textContent = String(n);
    };
    paint(ctx.state);
    one<HTMLButtonElement>(ctx.host, 'button').addEventListener('click', () => {
      paint(n + 1);
      ctx.setState(n);
    });
    const rename = (): void => void (name.textContent = project.value);
    rename();
    project.addEventListener('input', rename);
    const stop = ctx.dock.subscribe((now) => paint(now.doc.instances[ctx.instance]?.state));
    return {
      dispose() {
        stop();
        project.removeEventListener('input', rename);
      },
    };
  };
  const note = (ctx: PanelContext): { close(): boolean } => {
    ctx.host.innerHTML = '<div class="panel"><textarea aria-label="Note text"></textarea><button type="button">Save</button></div>';
    const area = one<HTMLTextAreaElement>(ctx.host, 'textarea');
    let saved = (ctx.state as NoteState | undefined)?.text ?? '';
    area.value = saved;
    const mark = (): void => ctx.setDecorations({ modified: area.value !== saved });
    area.addEventListener('input', mark);
    one<HTMLButtonElement>(ctx.host, 'button').addEventListener('click', () => {
      saved = area.value;
      ctx.setState({ text: saved });
      mark();
    });
    return { close: () => area.value === saved || confirm('Close without saving?') };
  };
  const contents: Record<string, NonNullable<DomPanelType['create']>> = { counter, note };

  const el = one<TessellaeDockElement>(node, 'tessellae-dock');
  const layout = one<HTMLElement>(node, '[data-layout]');
  el.options = {
    content: (type) => contents[type.id] ?? null,
    headerActions(group, host) {
      if (group !== 'docs') return;
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Add note' });
      b.addEventListener('click', () => newNote(dock));
      host.append(b);
    },
  };
  node.addEventListener('tessellae-mount', (e) => layout.replaceChildren(e.detail.layoutButton()));
  el.dock = dock;

  one<HTMLButtonElement>(node, '[data-new]').addEventListener('click', () => newNote(dock));
  one<HTMLInputElement>(node, '[type="checkbox"]').addEventListener('change', (e) => {
    if ((e.target as HTMLInputElement).checked) one<HTMLElement>(node, 'main').append(el);
    else el.remove();
  });
  const count = (): void => void (one(node, '.bar output').textContent = String(onScreen(dock)));
  dock.subscribe(count);
  count();
}
