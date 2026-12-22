// SPDX-License-Identifier: GPL-3.0-or-later
/** 1. A code editor in the free presentation: tabs, groups, documents, separators, a floating window and edges. */
import { build, cmd, type Dock } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { box, choices, el } from '../ui.ts';

/** Made-up files of a small project. */
export const FILES: Record<string, string> = {
  'main.ts': `import { tide } from './tide.ts';\nimport { render } from './render.ts';\n\nconst table = tide({ port: 'Lisbon', days: 3 });\nrender(document.body, table);\n`,
  'tide.ts': `export interface Tide {\n  readonly time: string;\n  readonly height: number;\n}\n\nexport function tide(opts: { port: string; days: number }): Tide[] {\n  const out: Tide[] = [];\n  for (let h = 0; h < opts.days * 24; h += 6.2) {\n    out.push({ time: clock(h), height: 2 + Math.sin(h / 2) * 1.4 });\n  }\n  return out;\n}\n\nconst clock = (h: number): string =>\n  \`\${String(Math.floor(h % 24)).padStart(2, '0')}:\${String(Math.round((h % 1) * 60)).padStart(2, '0')}\`;\n`,
  'render.ts': `import type { Tide } from './tide.ts';\n\nexport function render(into: HTMLElement, rows: Tide[]): void {\n  const table = document.createElement('table');\n  for (const r of rows) table.insertRow().append(cell(r.time), cell(r.height.toFixed(1)));\n  into.append(table);\n}\n\nconst cell = (text: string) => Object.assign(document.createElement('td'), { textContent: text });\n`,
  'styles.css': `body {\n  font-family: system-ui, sans-serif;\n  margin: 2rem;\n}\n\ntd {\n  padding: 0.25rem 1rem;\n}\n`,
  'README.md': `# Tide tables\n\nHigh and low water for a port, for the next days.\n\n- \`main.ts\` builds the table\n- \`tide.ts\` works out the times\n- \`render.ts\` writes it into the page\n`,
};

const OUTLINE: Record<string, readonly string[]> = {
  'main.ts': ['table'],
  'tide.ts': ['Tide', 'tide()', 'clock()'],
  'render.ts': ['render()', 'cell()'],
  'styles.css': ['body', 'td'],
  'README.md': ['Tide tables'],
};

/** Each file is a type of its own, a single document: its tab has its name before it is first shown. */
const openFile = (dock: Dock, name: string): void => void dock.dispatch(cmd.panel.open({ panelType: name }));

function explorer(ctx: PanelContext): void {
  ctx.host.append(box(el('h2', { textContent: 'tide-tables' }), choices('Files', Object.keys(FILES), (name) => openFile(ctx.dock, name))));
}

function search(ctx: PanelContext): void {
  const input = el('input', { type: 'search', placeholder: 'Search the files' });
  input.setAttribute('aria-label', 'Search the files');
  const results = el('ul', { class: 'choices' });
  results.setAttribute('aria-label', 'Results');
  const run = (): void => {
    const q = input.value.trim().toLowerCase();
    results.replaceChildren();
    if (!q) return;
    for (const [name, text] of Object.entries(FILES)) {
      const hits = text.split('\n').filter((l) => l.toLowerCase().includes(q)).length;
      if (!hits) continue;
      const b = el('button', { type: 'button', textContent: `${name} (${hits})` });
      b.addEventListener('click', () => openFile(ctx.dock, name));
      results.append(el('li', {}, b));
    }
  };
  input.addEventListener('input', run);
  input.value = 'tide';
  run();
  ctx.host.append(box(input, results));
}

function outline(ctx: PanelContext): void {
  const list = el('ul', { class: 'choices mono' });
  const show = (): void => {
    const name = ctx.dock.visiblePanels().find((id) => id in FILES) ?? 'main.ts';
    list.replaceChildren(...(OUTLINE[name] ?? []).map((s) => el('li', { textContent: s, class: 'box' })));
    list.setAttribute('aria-label', `Symbols in ${name}`);
  };
  show();
  const off = ctx.dock.subscribe(show);
  ctx.host.append(box(list));
  ctx.signal.addEventListener('abort', off);
}

function terminal(ctx: PanelContext): void {
  ctx.host.append(el('pre', { class: 'code', dir: 'ltr', textContent: '$ pnpm dev\n\n  VITE ready in 212 ms\n\n  ➜  Local:   http://localhost:5173/\n\n$ ' }));
}

function problems(ctx: PanelContext): void {
  const t = el('table', { class: 'data' });
  t.append(el('thead', {}, el('tr', {}, el('th', { textContent: 'File' }), el('th', { textContent: 'Line' }), el('th', { textContent: 'Problem' }))));
  const body = el('tbody');
  for (const [f, l, p] of [['tide.ts', '9', '`h` could be a whole number of hours'], ['render.ts', '6', 'Table has no heading row']]) {
    body.append(el('tr', {}, el('td', { textContent: f as string }), el('td', { textContent: l as string }), el('td', { textContent: p as string })));
  }
  t.append(body);
  ctx.host.append(box(t));
}

function preview(ctx: PanelContext): void {
  const t = el('table', { class: 'data' });
  t.append(el('caption', { textContent: 'Lisbon, next tides' }));
  t.append(el('tr', {}, el('th', { textContent: 'Time' }), el('th', { textContent: 'Height (m)' })));
  for (let h = 0; h < 30; h += 6.2) {
    t.append(el('tr', {}, el('td', { textContent: `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` }), el('td', { textContent: (2 + Math.sin(h / 2) * 1.4).toFixed(1) })));
  }
  ctx.host.append(box(t));
}

/** A file: editing marks the tab, and closing with changes asks first. */
function file(ctx: PanelContext) {
  const name = ctx.instance;
  let saved = (ctx.state as { text?: string } | undefined)?.text ?? FILES[name] ?? '';
  const area = el('textarea', { class: 'code', value: saved, spellcheck: false, dir: 'ltr' });
  area.setAttribute('aria-label', `Contents of ${name}`);
  area.addEventListener('input', () => ctx.setDecorations({ modified: area.value !== saved }));
  area.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saved = area.value;
      ctx.setState({ text: saved });
      ctx.setDecorations({ modified: false });
    }
  });
  ctx.host.append(area);
  return { close: () => area.value === saved || confirm(`Close ${name} without saving?`) };
}

export const editorTypes: DomPanelType[] = [
  { id: 'explorer', name: 'Explorer', single: true, size: { min: 140, default: 220 }, create: explorer },
  { id: 'search', name: 'Search', single: true, create: search },
  { id: 'outline', name: 'Outline', single: true, create: outline },
  { id: 'terminal', name: 'Terminal', single: true, size: { min: 80 }, create: terminal },
  { id: 'problems', name: 'Problems', single: true, create: problems },
  { id: 'preview', name: 'Preview', single: true, create: preview },
  ...Object.keys(FILES).map((name): DomPanelType => ({ id: name, name, document: true, single: true, rename: true, create: file })),
];

export const editorLayout = {
  id: 'editor',
  name: 'Editor',
  version: 1,
  main: build.split('inline', [1, build.tabs(['explorer', 'search'], { id: 'side' })], [2, build.tabs([{ id: 'main.ts', pinned: true }, 'tide.ts', 'render.ts', 'styles.css'], { id: 'docs', role: 'documents', active: 'tide.ts' })]),
  floating: [{ rect: { x: 640, y: 64, width: 340, height: 260 }, node: build.tabs(['preview'], { id: 'float' }) }],
  edges: [
    { side: 'block-end' as const, node: build.tabs(['terminal', 'problems'], { id: 'bottom' }) },
    { side: 'inline-end' as const, node: build.tabs(['outline'], { id: 'right', autoHide: true }) },
  ],
};

export const editor: Example = {
  id: 'editor',
  name: 'Code editor',
  blurb: 'Tabs, groups, documents, a floating window and edges, as in VS Code.',
  tries: [
    'Drag a tab into another group, or to the side of one to split it. Open a file from the Explorer and edit it: the tab marks the change.',
    'Fold a part by its separator, bring the Outline out of the right edge, and undo with Ctrl+Z.',
  ],
  guide: { page: 'tabs.md', label: 'Tabs, groups and moving panels' },
  thumb: '<rect x="4" y="4" width="28" height="52"/><rect x="36" y="4" width="80" height="52" class="lit"/><rect x="4" y="60" width="112" height="11"/><rect x="70" y="10" width="40" height="28"/><rect class="bar" x="36" y="4" width="80" height="6"/>',
  start: (stage, tools) => standard('editor', stage, tools, { types: editorTypes, layouts: [editorLayout] }),
};
