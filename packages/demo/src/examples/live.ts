// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * 2. Control of a live show in zones: the app sets the places, the user folds
 * and resizes; the programme keeps playing when its panel moves, also to a
 * separate window for a second screen.
 */
import { build } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { animated, box, el, reduced, scene } from '../ui.ts';

const CUES = [
  ['1', 'House lights to half', 'Lights'],
  ['2', 'Walk-in music out', 'Sound'],
  ['3', 'Opening film', 'Video'],
  ['4', 'Stage wash up, 3 s', 'Lights'],
  ['5', 'Presenter mic on', 'Sound'],
  ['6', 'Lower third: name', 'Video'],
  ['7', 'Applause sting', 'Sound'],
  ['8', 'Blackout', 'Lights'],
] as const;

/** A feed: a real `<video>` from a canvas where the browser can, so a move shows it keeps playing; the canvas itself otherwise. */
function feed(ctx: PanelContext, hue: number, label: string, desc: string) {
  const a = animated(480, 270, scene(hue, label));
  a.canvas.className = 'fill';
  if (typeof a.canvas.captureStream !== 'function' || reduced()) {
    a.canvas.setAttribute('role', 'img');
    a.canvas.setAttribute('aria-label', desc);
    ctx.host.append(box(a.canvas));
    return { visible: (on: boolean) => a.pause(!on), dispose: a.stop };
  }
  const v = el('video', { muted: true, autoplay: true, playsInline: true, class: 'fill' });
  v.setAttribute('aria-label', desc);
  v.srcObject = a.canvas.captureStream(30);
  ctx.host.append(box(v));
  return {
    visible: (on: boolean) => {
      a.pause(!on);
      void (on ? v.play().catch(() => {}) : v.pause());
    },
    dispose: a.stop,
  };
}

function types(): DomPanelType[] {
  let current = 2;
  const listeners = new Set<() => void>();
  const log: string[] = ['19:58 Show file opened', '19:59 Cue 1 House lights to half', '20:00 Cue 2 Walk-in music out'];
  const go = (): void => {
    if (current >= CUES.length) return;
    const [n, what] = CUES[current] as (typeof CUES)[number];
    current++;
    const d = new Date();
    log.push(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} Cue ${n} ${what}`);
    for (const l of listeners) l();
  };
  const watch = (ctx: PanelContext, fn: () => void): void => {
    listeners.add(fn);
    ctx.signal.addEventListener('abort', () => listeners.delete(fn));
    fn();
  };

  const cues = (ctx: PanelContext): void => {
    const t = el('table', { class: 'data' });
    t.append(el('caption', { textContent: 'Cue list', class: 'muted' }));
    t.append(el('thead', {}, el('tr', {}, el('th', { textContent: 'Cue' }), el('th', { textContent: 'What' }), el('th', { textContent: 'Dept.' }))));
    const body = el('tbody');
    t.append(body);
    const b = el('button', { type: 'button', class: 'primary', textContent: 'Go' });
    b.addEventListener('click', go);
    watch(ctx, () => {
      body.replaceChildren(
        ...CUES.map(([n, what, dept], i) => {
          const row = el('tr', {}, el('td', { textContent: n }), el('td', { textContent: what }), el('td', { textContent: dept }));
          if (i === current) row.setAttribute('aria-current', 'step');
          return row;
        }),
      );
      b.disabled = current >= CUES.length;
      b.textContent = current >= CUES.length ? 'End of show' : `Go: cue ${CUES[current]?.[0]}`;
    });
    ctx.host.append(box(b, t));
  };

  const inspector = (ctx: PanelContext): void => {
    const out = el('div', { class: 'box' });
    watch(ctx, () => {
      const c = CUES[current];
      out.replaceChildren(
        el('h2', { textContent: c ? `Next: cue ${c[0]}` : 'End of show' }),
        el('p', { textContent: c ? c[1] : 'Every cue has run.' }),
        el('p', { class: 'muted', textContent: c ? `Department: ${c[2]}` : '' }),
      );
    });
    ctx.host.append(out);
  };

  const logPanel = (ctx: PanelContext): void => {
    const list = el('ol', { class: 'mono' });
    list.setAttribute('aria-label', 'Show log');
    watch(ctx, () => list.replaceChildren(...log.map((l) => el('li', { textContent: l }))));
    ctx.host.append(box(list));
  };

  const levels = (ctx: PanelContext) => {
    const rows = ['Mic 1', 'Mic 2', 'Music', 'Film'].map((name) => {
      const m = el('meter', { min: 0, max: 100, low: 70, high: 90, optimum: 50, value: 40 });
      m.setAttribute('aria-label', `${name} level`);
      const v = el('span', { class: 'mono', textContent: '' });
      return { m, v, row: el('div', { class: 'meter' }, el('span', { textContent: name }), m, v) };
    });
    let t = 0;
    const tick = (): void => {
      t++;
      rows.forEach((r, i) => {
        const value = Math.round(45 + Math.sin(t / (3 + i) + i) * 25 + Math.random() * 10);
        r.m.value = value;
        r.v.textContent = `${value}%`;
      });
    };
    tick();
    let timer = reduced() ? 0 : window.setInterval(tick, 400);
    ctx.host.append(box(...rows.map((r) => r.row)));
    return {
      visible: (on: boolean) => {
        clearInterval(timer);
        timer = on && !reduced() ? window.setInterval(tick, 400) : 0;
      },
      dispose: () => clearInterval(timer),
    };
  };

  return [
    { id: 'cues', name: 'Cues', single: true, size: { min: 260 }, create: cues },
    { id: 'program', name: 'Programme', single: true, create: (ctx) => feed(ctx, 210, 'PGM', 'Programme feed, playing') },
    { id: 'preview', name: 'Preview', single: true, create: (ctx) => feed(ctx, 150, 'PVW', 'Preview feed, playing') },
    { id: 'inspector', name: 'Next cue', single: true, create: inspector },
    { id: 'levels', name: 'Levels', single: true, create: levels },
    { id: 'log', name: 'Log', single: true, create: logPanel },
  ];
}

export const live: Example = {
  id: 'live',
  name: 'Live show control',
  blurb: 'Zones the app sets around the programme: fold, resize, take a feed to a second screen.',
  tries: [
    'Press Go and watch the log. Fold the side zones, or drag a separator: the places stay, the sizes are yours.',
    'Move the Programme to a separate window from its tab menu, «Move…»: the video keeps playing.',
  ],
  guide: { page: 'windows.md', label: 'Floating and separate windows' },
  thumb: '<rect x="4" y="4" width="30" height="46"/><rect x="38" y="4" width="50" height="46" class="lit"/><rect x="92" y="4" width="24" height="46"/><rect x="4" y="54" width="112" height="17"/>',
  start: (stage, tools) =>
    standard('live', stage, tools, {
      types: types(),
      layouts: [
        {
          id: 'live',
          name: 'Show',
          version: 1,
          presentation: 'zones',
          main: build.zones({
            start: [0.26, build.tabs(['cues'], { id: 'z-start' })],
            end: [0.2, build.tabs(['inspector'], { id: 'z-end' })],
            bottom: [0.26, build.tabs(['levels', 'log'], { id: 'z-bottom' })],
            documents: build.tabs(['program', 'preview'], { id: 'z-docs', role: 'documents' }),
            corners: { bottomEnd: 'bottom' },
          }),
        },
      ],
    }),
};
