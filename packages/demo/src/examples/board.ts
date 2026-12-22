// SPDX-License-Identifier: GPL-3.0-or-later
/** 3. A monitoring board: widgets with a handle, a name and a menu, on columns. 4. A grid of camera viewers. */
import { build } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { animated, box, el, reduced, scene } from '../ui.ts';

/** Run `tick` now and every `ms` while shown, never with reduced motion. */
function ticking(tick: () => void, ms: number) {
  tick();
  let timer = reduced() ? 0 : window.setInterval(tick, ms);
  return {
    visible: (on: boolean) => {
      clearInterval(timer);
      timer = on && !reduced() ? window.setInterval(tick, ms) : 0;
    },
    dispose: () => clearInterval(timer),
  };
}

function clock(ctx: PanelContext) {
  const time = el('p', { class: 'big mono' });
  const date = el('p', { class: 'muted' });
  ctx.host.append(box(time, date));
  return ticking(() => {
    const d = new Date();
    time.textContent = d.toLocaleTimeString('en-GB');
    date.textContent = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }, 1000);
}

/** A line of the last values, drawn in SVG. */
function spark(name: string, unit: string, base: number, swing: number) {
  return (ctx: PanelContext) => {
    const values: number[] = Array.from({ length: 40 }, (_, i) => base + Math.sin(i / 4) * swing);
    const now = el('p', { class: 'big mono' });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 200 60');
    svg.setAttribute('class', 'spark');
    svg.setAttribute('role', 'img');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.append(path);
    ctx.host.append(box(now, svg));
    return ticking(() => {
      values.push(Math.max(0, base + (Math.random() - 0.5) * swing * 2 + Math.sin(Date.now() / 4000) * swing));
      values.shift();
      const max = base + swing * 2;
      path.setAttribute('d', values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1)) * 200},${60 - (v / max) * 56}`).join(' '));
      const last = Math.round(values[values.length - 1] as number);
      now.textContent = `${last} ${unit}`;
      svg.setAttribute('aria-label', `${name} over the last minute, now ${last} ${unit}`);
    }, 1500);
  };
}

function alerts(ctx: PanelContext): void {
  const list = el('ul', { class: 'alerts' });
  for (const [level, text] of [['warn', 'Disk on media-02 at 86%'], ['ok', 'Backup finished, 02:14'], ['ok', 'Certificate renewed'], ['warn', 'Encoder 3 dropped 12 frames']]) {
    list.append(el('li', { class: level as string }, el('span', { class: 'sr', textContent: level === 'warn' ? 'Warning: ' : 'OK: ' }), text as string));
  }
  ctx.host.append(box(list));
}

function services(ctx: PanelContext): void {
  const t = el('table', { class: 'data' });
  t.append(el('tr', {}, el('th', { textContent: 'Service' }), el('th', { textContent: 'State' }), el('th', { textContent: 'Up' })));
  for (const [s, st, up] of [['Ingest', 'Running', '12 d'], ['Transcode', 'Running', '12 d'], ['Archive', 'Degraded', '3 h'], ['Web', 'Running', '40 d']]) {
    t.append(el('tr', {}, el('td', { textContent: s as string }), el('td', { textContent: st as string }), el('td', { textContent: up as string })));
  }
  ctx.host.append(box(t));
}

export const boardTypes: DomPanelType[] = [
  { id: 'clock', name: 'Clock', single: true, create: clock },
  { id: 'cpu', name: 'Processor', single: true, create: spark('Processor', '%', 35, 15) },
  { id: 'net', name: 'Network', single: true, create: spark('Network', 'Mb/s', 120, 60) },
  { id: 'alerts', name: 'Alerts', single: true, create: alerts },
  { id: 'services', name: 'Services', single: true, create: services },
  { id: 'viewers', name: 'Viewers', single: true, create: spark('Viewers', 'live', 820, 160) },
];

export const board: Example = {
  id: 'board',
  name: 'Monitoring board',
  blurb: 'Widgets on columns, each with a handle, a name and a menu.',
  tries: [
    'Drag a widget by its handle, or resize it from its corner: the others make room.',
    'With the keyboard, press the handle and use the arrows; Shift with the arrows resizes.',
  ],
  guide: { page: 'board-grid.md', label: 'Board and grid' },
  thumb: '<rect x="4" y="4" width="36" height="28" class="lit"/><rect x="44" y="4" width="72" height="28"/><rect x="4" y="36" width="56" height="35"/><rect x="64" y="36" width="52" height="35"/>',
  start: (stage, tools) =>
    standard('board', stage, tools, {
      types: boardTypes,
      layouts: [
        {
          id: 'board',
          name: 'Board',
          version: 1,
          presentation: 'board',
          main: build.board(
            { columns: 12 },
            [{ col: 0, row: 0, cols: 3, rows: 2 }, 'clock'],
            [{ col: 3, row: 0, cols: 5, rows: 2 }, 'cpu'],
            [{ col: 8, row: 0, cols: 4, rows: 2 }, 'alerts'],
            [{ col: 0, row: 2, cols: 4, rows: 3 }, 'services'],
            [{ col: 4, row: 2, cols: 4, rows: 3 }, 'net'],
            [{ col: 8, row: 2, cols: 4, rows: 3 }, 'viewers'],
          ),
        },
      ],
    }),
};

const CAMERAS = [
  ['cam1', 'Stage left', 200],
  ['cam2', 'Stage right', 20],
  ['cam3', 'Wide', 260],
  ['cam4', 'Drums', 320],
  ['cam5', 'Audience', 100],
  ['cam6', 'Backstage', 45],
] as const;

function camera(label: string, hue: number) {
  return (ctx: PanelContext) => {
    const a = animated(320, 180, scene(hue, label.toUpperCase()));
    a.canvas.className = 'fill';
    a.canvas.setAttribute('role', 'img');
    a.canvas.setAttribute('aria-label', `Camera: ${label}`);
    ctx.host.append(box(a.canvas));
    return { visible: (on: boolean) => a.pause(!on), dispose: a.stop };
  };
}

export const grid: Example = {
  id: 'grid',
  name: 'Camera grid',
  blurb: 'A mosaic of viewers that share columns and rows.',
  tries: [
    'Drag a line between columns or rows: every viewer on it follows.',
    'Drag a camera onto another to swap them, or into a viewer to make it a tab.',
  ],
  guide: { page: 'board-grid.md#grid', label: 'Board and grid' },
  thumb: '<rect x="4" y="4" width="35" height="32" class="lit"/><rect x="43" y="4" width="35" height="32"/><rect x="82" y="4" width="34" height="32"/><rect x="4" y="40" width="35" height="31"/><rect x="43" y="40" width="35" height="31"/><rect x="82" y="40" width="34" height="31"/>',
  start: (stage, tools) =>
    standard('grid', stage, tools, {
      types: CAMERAS.map(([id, label, hue]): DomPanelType => ({ id, name: label, single: true, create: camera(label, hue) })),
      layouts: [{ id: 'grid', name: 'Grid', version: 1, main: build.mosaic({ columns: 3 }, ...CAMERAS.map(([id]) => build.tabs([id], { id: `g-${id}` }))) }],
    }),
};
