// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Rehearsal app: every presentation with plain HTML panels. Saves in
 * IndexedDB, with the Layout button and menu (step 5).
 */
import { build, cmd, createDock } from '@tessellae/core';
import { en, indexedDbStorage, mountDock, type DomPanelType, type Entry, type PanelContext } from '@tessellae/dom';
import '@tessellae/dom/styles.css';

const storage = indexedDbStorage({ name: 'ensayo' });

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

/** A list of files: opening one opens a note document. */
function explorer(ctx: PanelContext) {
  const list = el('ul');
  for (const name of ['readme.txt', 'notes.txt', 'ideas.txt']) {
    const b = el('button', { type: 'button', textContent: name });
    b.addEventListener('click', () => ctx.dock.dispatch(cmd.panel.open({ panelType: 'note', instance: `note:${name}`, state: { text: '' }, title: name })));
    list.append(el('li', {}, b));
  }
  ctx.host.append(el('div', { className: 'panel' }, el('p', { textContent: 'Files' }), list));
}

/** A counter that keeps its value in the instance state. */
function counter(ctx: PanelContext) {
  let n = typeof ctx.state === 'number' ? ctx.state : 0;
  const out = el('output', { textContent: String(n) });
  const b = el('button', { type: 'button', textContent: 'Add one' });
  b.addEventListener('click', () => {
    n++;
    out.textContent = String(n);
    ctx.setState(n);
  });
  ctx.host.append(el('div', { className: 'panel' }, el('p', {}, 'Count: ', out), b));
}

/** An iframe, to see that moving keeps it loaded where moveBefore() exists. */
function frame(ctx: PanelContext) {
  const f = el('iframe', { title: 'Embedded page' });
  f.srcdoc = `<!doctype html><html lang="en"><body style="font-family:system-ui"><p>Loaded at ${new Date().toLocaleTimeString()}</p><input aria-label="Text inside the frame"></body></html>`;
  ctx.host.append(el('div', { className: 'panel' }, f));
  return {
    beforeMove: () => console.info('frame will reload'),
    afterMove: () => console.info('frame reloaded'),
  };
}

/**
 * A video that keeps playing, made locally from a canvas (nothing downloaded):
 * a move must not stop or restart it where moveBefore() exists, and hiding the
 * panel pauses it.
 */
function video(ctx: PanelContext) {
  const canvas = el('canvas', { width: 320, height: 180 });
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const started = performance.now();
  let raf = 0;
  const draw = (): void => {
    const t = (performance.now() - started) / 1000;
    g.fillStyle = '#123';
    g.fillRect(0, 0, 320, 180);
    g.fillStyle = '#9cf';
    g.beginPath();
    g.arc(160 + Math.cos(t) * 100, 90 + Math.sin(t * 1.3) * 50, 16, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '16px system-ui';
    g.fillText(`${t.toFixed(1)} s`, 12, 24);
    raf = requestAnimationFrame(draw);
  };
  draw();
  // WebKit has no captureStream on a canvas: the animation itself stands in, with a note.
  if (typeof canvas.captureStream !== 'function') {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Moving ball (the canvas, not a video)');
    ctx.host.append(el('div', { className: 'panel' }, el('p', { textContent: 'This browser cannot make a video from a canvas, so the animation is shown instead.' }), canvas));
    return { dispose: () => cancelAnimationFrame(raf) };
  }
  const v = el('video', { muted: true, autoplay: true, controls: true, playsInline: true });
  v.setAttribute('aria-label', 'Moving ball, playing');
  v.srcObject = canvas.captureStream(30);
  ctx.host.append(el('div', { className: 'panel' }, v));
  return {
    visible: (on: boolean) => void (on ? v.play().catch(() => {}) : v.pause()),
    beforeMove: () => console.info('video will restart'),
    dispose: () => cancelAnimationFrame(raf),
  };
}

/**
 * Stands for a third-party widget: it builds its own shadow DOM, listens on the
 * document, and must be torn down. Its keys (+ and -) only act while focus is
 * inside it, so they never fight the dock's.
 */
function widget(ctx: PanelContext) {
  const host = el('div', { className: 'panel' });
  const root = host.attachShadow({ mode: 'open' });
  let level = 5;
  const meter = el('meter', { min: 0, max: 10, value: level });
  meter.setAttribute('aria-label', 'Level');
  const box = el('div', { tabIndex: 0 }, el('p', { textContent: 'Third-party widget. Focus it and press + or -.' }), meter);
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Third-party widget');
  root.append(el('style', { textContent: 'div{padding:8px;border:1px dashed currentColor} div:focus-visible{outline:3px solid #2563eb}' }), box);
  const onKey = (e: KeyboardEvent): void => {
    if (!e.composedPath().includes(box)) return;
    if (e.key === '+' || e.key === '-') {
      level = Math.max(0, Math.min(10, level + (e.key === '+' ? 1 : -1)));
      meter.value = level;
    }
  };
  document.addEventListener('keydown', onKey);
  ctx.host.append(host);
  return { dispose: () => document.removeEventListener('keydown', onKey) };
}

/** A bar of the app's own over the dock it holds (`diseno-presentaciones.md`, 10, 1). */
function editor(ctx: PanelContext) {
  const out = el('output', { textContent: 'Stopped' });
  const b = el('button', { type: 'button', textContent: 'Play' });
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    out.textContent = on ? 'Playing' : 'Stopped';
  });
  ctx.host.append(el('div', { className: 'panel' }, b, ' ', out));
}

/** A note document: closing with changes asks first. */
function note(ctx: PanelContext) {
  const state = (ctx.state as { text?: string } | undefined) ?? {};
  const area = el('textarea', { value: state.text ?? '' });
  area.setAttribute('aria-label', 'Note text');
  let saved = area.value;
  area.addEventListener('input', () => {
    ctx.setDecorations({ modified: area.value !== saved });
  });
  const save = el('button', { type: 'button', textContent: 'Save' });
  save.addEventListener('click', () => {
    saved = area.value;
    ctx.setState({ text: saved });
    ctx.setDecorations({ modified: false });
  });
  ctx.host.append(el('div', { className: 'panel' }, area, save));
  return {
    close: () => area.value === saved || confirm('Close without saving?'),
  };
}

const FRAMEWORKS: [id: string, name: string, load: () => Promise<{ create: NonNullable<DomPanelType['create']> }>][] = [
  ['react', 'React', () => import('./frameworks/react/panels.tsx')],
  ['preact', 'Preact', () => import('./frameworks/preact/panels.tsx')],
  ['vue', 'Vue', () => import('./frameworks/vue/panels.ts')],
  ['solid', 'Solid', () => import('./frameworks/solid/panels.tsx')],
  ['solid-1', 'Solid 1', () => import('./frameworks/solid-1/panels.tsx')],
  ['svelte', 'Svelte', () => import('./frameworks/svelte/panels.ts')],
  ['angular', 'Angular', () => import('./frameworks/angular/panels.ts')],
];

const types: DomPanelType[] = [
  { id: 'explorer', name: 'Explorer', single: true, size: { min: 120, default: 240 }, create: explorer },
  { id: 'counter', name: 'Counter', single: true, create: counter },
  { id: 'frame', name: 'Frame', single: true, create: frame },
  { id: 'terminal', name: 'Terminal', single: true, size: { min: 80 }, create: (ctx) => void ctx.host.append(el('pre', { className: 'panel', textContent: '$ ' })) },
  { id: 'video', name: 'Video', single: true, create: video },
  { id: 'widget', name: 'Widget', single: true, create: widget },
  { id: 'note', name: 'Note', document: true, rename: true, create: note },
  // One of each framework, in the same dock; its code comes the first time it is shown (`diseno-adaptadores.md`, A).
  ...FRAMEWORKS.map(([id, name, load]): DomPanelType => ({ id, name, single: true, create: async (ctx) => (await load()).create(ctx) })),
  // Two that hold a dock: one with content of its own, and one that is only its dock.
  { id: 'editor', name: 'Editor', single: true, rename: true, hostsDock: true, create: editor },
  { id: 'tools', name: 'Tools', single: true, hostsDock: true },
  // Never collapses: in a stack its header is plain (`diseno-presentaciones.md`, 2).
  { id: 'arrange', name: 'Arrange', single: true, size: { collapse: false }, create: (ctx) => void ctx.host.append(el('p', { className: 'panel', textContent: 'Always open.' })) },
  {
    id: 'slow',
    name: 'Slow panel',
    single: true,
    create: async (ctx) => {
      await new Promise((r) => setTimeout(r, 600));
      if (Math.random() < 0.5) throw new Error('The code for this panel could not be loaded (on purpose, half the time).');
      ctx.host.append(el('p', { className: 'panel', textContent: 'Loaded after a delay.' }));
    },
  },
];

const dock = createDock({
  types,
  storage,
  mobileName: en.mobile.layoutName,
  layouts: [
    {
      id: 'desktop',
      name: 'Desktop',
      // 2: the video and the iframe in a floating window, to see they keep playing and loaded when it floats and docks.
      // 3: a group docked at the bottom edge and one hidden in the right edge; only for medium and
      // expanded, with its own layout for compact (`diseno-presentaciones.md`, 7, decision 13).
      version: 3,
      widths: ['medium', 'expanded'],
      main: build.split('inline', [1, build.tabs(['explorer', 'counter'], { id: 'side' })], [3, build.tabs([], { id: 'docs', role: 'documents' })]),
      floating: [{ rect: { x: 520, y: 48, width: 480, height: 320 }, node: build.tabs(['video', 'frame'], { id: 'float' }) }],
      edges: [
        { side: 'block-end', node: build.tabs(['terminal', 'slow'], { id: 'bottom' }) },
        { side: 'inline-end', node: build.tabs(['widget'], { id: 'right', autoHide: true }) },
      ],
    },
    {
      // A phone: the mobile presentation, one panel on screen, a sheet below (decision 13).
      id: 'phone',
      name: 'Phone',
      presentation: 'mobile',
      widths: ['compact'],
      main: build.tabs(['explorer', 'counter', 'terminal', 'frame', 'video'], { id: 'p-main' }),
      sheets: [{ node: build.tabs(['widget', 'slow'], { id: 'p-sheet' }) }],
    },
    {
      // The app sets the places; the user collapses and resizes.
      id: 'fixed',
      name: 'Fixed',
      presentation: 'fixed',
      main: build.split(
        'inline',
        [1, build.tabs(['explorer'], { id: 'f-side' })],
        [3, build.split('block', [3, build.tabs([], { id: 'f-docs', role: 'documents' })], [1, build.tabs(['terminal', 'frame'], { id: 'f-bottom' })])],
        [1, build.stack(['arrange', 'counter', 'widget'], [true, true, false])],
      ),
    },
    {
      // Side zones around the documents; the bottom zone owns the bottom end corner.
      id: 'zones',
      name: 'Zones',
      presentation: 'zones',
      main: build.zones({
        start: [0.2, build.tabs(['explorer', 'counter'], { id: 'z-start' })],
        end: [0.2, build.tabs(['widget'], { id: 'z-end' })],
        bottom: [0.25, build.tabs(['terminal', 'frame', 'video'], { id: 'z-bottom' })],
        documents: build.tabs([], { id: 'z-docs', role: 'documents' }),
        corners: { bottomEnd: 'bottom' },
      }),
    },
    {
      // A board: widgets in a 12-column grid, one panel each (`diseno-presentaciones.md`, 8, 17).
      id: 'board',
      name: 'Board',
      presentation: 'board',
      main: build.board(
        { columns: 12 },
        [{ col: 0, row: 0, cols: 4, rows: 2 }, 'counter'],
        [{ col: 4, row: 0, cols: 4, rows: 3 }, 'video'],
        [{ col: 8, row: 0, cols: 4, rows: 2 }, 'widget'],
        [{ col: 0, row: 2, cols: 4, rows: 2 }, 'terminal'],
        [{ col: 8, row: 2, cols: 4, rows: 2 }, 'explorer'],
      ),
    },
    {
      // A grid of groups with common columns and rows, as many as fit (`diseno-presentaciones.md`, 9).
      id: 'grid',
      name: 'Grid',
      main: build.mosaic({}, ...['explorer', 'frame', 'video', 'counter', 'widget', 'terminal'].map((t) => build.tabs([t], { id: `m-${t}` }))),
    },
    {
      // Panels of every framework in one dock, each in a group and free to move.
      id: 'frameworks',
      name: 'Frameworks',
      main: build.split('inline', [1, build.tabs(['counter', 'react', 'preact'], { id: 'fw-a' })], [1, build.tabs(['vue', 'svelte', 'angular'], { id: 'fw-b' })], [1, build.tabs(['solid', 'solid-1'], { id: 'fw-c' })]),
    },
    {
      // Docks inside panels: the editor holds one, and its tools another (`diseno-presentaciones.md`, 10).
      id: 'nested',
      name: 'Nested',
      main: build.split(
        'inline',
        [1, build.tabs(['explorer'], { id: 'n-side' })],
        [4, build.tabs(['editor', 'counter'], { id: 'n-main' })],
        [1, build.tabs([], { id: 'n-docs', role: 'documents' })],
      ),
      nested: [
        { host: 'editor', node: build.split('inline', [1, build.tabs(['video', 'frame'], { id: 'n-view' })], [1, build.tabs(['tools'], { id: 'n-tools' })]) },
        { host: 'tools', node: build.split('block', [1, build.tabs(['widget'], { id: 'n-widget' })], [1, build.tabs(['terminal'], { id: 'n-term' })]) },
      ],
    },
  ],
});

const container = document.getElementById('dock') as HTMLElement;

/**
 * Bringing things in from outside (`diseno-arrastre.md`): the Snippet button,
 * dragged or pressed, and text files dropped from the system. Each opens as a
 * note; anything else is refused.
 */
const SNIPPET = 'application/x-ensayo-snippet';
const snippetText = (): string => `Snippet made at ${new Date().toLocaleTimeString()}`;
const entry: Entry = {
  typeOf(item) {
    if (item === 'snippet') return 'note';
    if (item instanceof DataTransfer) {
      if (item.types.includes(SNIPPET)) return 'note';
      // Only kinds can be read while it passes over; the file itself at the drop.
      if ([...item.items].some((i) => i.kind === 'file' && (i.type.startsWith('text/') || i.type === ''))) return 'note';
    }
    return null;
  },
  async open(item) {
    if (item === 'snippet') return { title: 'Snippet', state: { text: snippetText() } };
    if (!(item instanceof DataTransfer)) return null;
    const snippet = item.getData(SNIPPET);
    if (snippet) return { title: 'Snippet', state: { text: snippet } };
    // Read before the first await: the DataTransfer empties after the drop event.
    const file = [...item.files].find((f) => f.type.startsWith('text/') || f.type === '');
    if (!file) return null;
    return { title: file.name, state: { text: await file.text() } };
  },
};
const view = mountDock(dock, container, { entry, exportName: 'ensayo-layouts' });
document.getElementById('layout-slot')?.replaceWith(view.layoutButton());

const snippet = document.getElementById('snippet') as HTMLButtonElement;
snippet.addEventListener('dragstart', (e) => {
  e.dataTransfer?.setData(SNIPPET, snippetText());
  e.dataTransfer?.setData('text/plain', snippetText());
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
});
snippet.addEventListener('click', () => view.openIn(snippet, 'snippet'));
const resize = document.getElementById('resize') as HTMLSelectElement;
resize.addEventListener('change', () => dock.dispatch(cmd.prefs.set({ prefs: { resize: resize.value as 'live' | 'release' } })));

document.getElementById('new-note')?.addEventListener('click', () => {
  dock.dispatch(cmd.panel.open({ panelType: 'note', state: { text: '' } }));
});
const dir = document.getElementById('dir') as HTMLSelectElement;
dir.addEventListener('change', () => (container.dir = dir.value));
const overflow = document.getElementById('overflow') as HTMLSelectElement;
overflow.addEventListener('change', () => dock.dispatch(cmd.prefs.set({ prefs: { tabOverflow: overflow.value as 'menu' | 'wrap' | 'scroll' } })));
const pinned = document.getElementById('pinned') as HTMLSelectElement;
pinned.addEventListener('change', () => dock.dispatch(cmd.prefs.set({ prefs: { pinnedTabs: pinned.value as 'row' | 'inline' } })));
// The header's quick controls follow the preferences, also when changed in the Layout preferences window.
const syncPrefs = (): void => {
  overflow.value = dock.prefs().tabOverflow;
  pinned.value = dock.prefs().pinnedTabs;
  resize.value = dock.prefs().resize;
};
dock.subscribe((now, before) => {
  if (now.doc.prefs !== before.doc.prefs) syncPrefs();
});
void dock.ready.then(syncPrefs);
