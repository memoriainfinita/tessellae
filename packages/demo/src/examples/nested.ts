// SPDX-License-Identifier: GPL-3.0-or-later
/** 5. Layouts inside a panel: a video editor whose timeline holds a dock, and whose tools hold another. */
import { build } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { animated, box, choices, el, scene } from '../ui.ts';

function viewer(ctx: PanelContext) {
  const a = animated(480, 270, scene(280, 'TIMELINE'));
  a.canvas.className = 'fill';
  a.canvas.setAttribute('role', 'img');
  a.canvas.setAttribute('aria-label', 'Viewer: the frame under the playhead');
  ctx.host.append(box(a.canvas));
  return { visible: (on: boolean) => a.pause(!on), dispose: a.stop };
}

/** The timeline: a bar of its own over the dock it holds. */
function timeline(ctx: PanelContext): void {
  const play = el('button', { type: 'button', textContent: 'Play' });
  play.setAttribute('aria-pressed', 'false');
  const time = el('output', { class: 'mono', textContent: '00:01:12:04' });
  time.setAttribute('aria-label', 'Timecode');
  play.addEventListener('click', () => {
    const on = play.getAttribute('aria-pressed') !== 'true';
    play.setAttribute('aria-pressed', String(on));
    play.textContent = on ? 'Pause' : 'Play';
  });
  ctx.host.append(el('div', { class: 'bar-tools' }, play, time, el('span', { class: 'muted', textContent: 'Sequence: Interview, cut 3' })));
}

const list = (label: string, items: readonly string[]) => (ctx: PanelContext) => void ctx.host.append(box(choices(label, items, () => {})));

function inspector(ctx: PanelContext): void {
  const t = el('table', { class: 'data' });
  for (const [k, v] of [['Clip', 'Interview A, take 2'], ['In', '00:00:41:10'], ['Out', '00:01:58:00'], ['Speed', '100%']]) {
    t.append(el('tr', {}, el('th', { textContent: k as string }), el('td', { textContent: v as string, class: 'mono' })));
  }
  ctx.host.append(box(t));
}

const types: DomPanelType[] = [
  { id: 'bin', name: 'Media', single: true, create: list('Clips', ['Interview A, take 1', 'Interview A, take 2', 'B-roll: harbour', 'B-roll: market', 'Music: Low tide']) },
  { id: 'timeline', name: 'Timeline', single: true, hostsDock: true, create: timeline },
  { id: 'viewer', name: 'Viewer', single: true, create: viewer },
  { id: 'tools', name: 'Tools', single: true, hostsDock: true },
  { id: 'effects', name: 'Effects', single: true, create: list('Effects', ['Colour balance', 'Crop', 'Fade in', 'Fade out', 'Stabilise']) },
  { id: 'inspector', name: 'Inspector', single: true, create: inspector },
  { id: 'scopes', name: 'Scopes', single: true, create: list('Scopes', ['Waveform', 'Vectorscope', 'Histogram']) },
];

export const nested: Example = {
  id: 'nested',
  name: 'Panels inside panels',
  blurb: 'A video editor whose timeline holds its own layout, and whose tools hold another.',
  tries: [
    'Drag a tab from the Tools into the main layout, or the other way: panels cross between levels.',
    'Press F6: it goes through the groups of every level, and says when it enters or leaves one.',
  ],
  guide: { page: 'groups.md#layouts-inside-a-panel', label: 'Layouts inside a panel' },
  thumb: '<rect x="4" y="4" width="24" height="67"/><rect x="32" y="4" width="84" height="67"/><rect x="36" y="14" width="44" height="53" class="lit"/><rect x="84" y="14" width="28" height="25"/><rect x="84" y="42" width="28" height="25"/>',
  start: (stage, tools) =>
    standard('nested', stage, tools, {
      types,
      layouts: [
        {
          id: 'nested',
          name: 'Edit',
          version: 1,
          main: build.split('inline', [1, build.tabs(['bin'], { id: 'n-side' })], [4, build.tabs(['timeline'], { id: 'n-main' })]),
          nested: [
            { host: 'timeline', node: build.split('inline', [3, build.tabs(['viewer'], { id: 'n-view' })], [2, build.tabs(['tools'], { id: 'n-tools' })]) },
            { host: 'tools', node: build.split('block', [1, build.tabs(['inspector', 'scopes'], { id: 'n-insp' })], [1, build.tabs(['effects'], { id: 'n-fx' })]) },
          ],
        },
      ],
    }),
};
