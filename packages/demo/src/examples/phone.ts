// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * 6. The phone: one panel on screen, tabs below, sheets. Shown in a frame of
 * the demo itself (`?bare=phone`), because sheets and menus go to the top layer
 * and would cover the whole window otherwise; tessellae measures its
 * container, so the frame's width is what counts (`docs/diseno-demo.md`, 4).
 */
import { build } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { box, choices, el } from '../ui.ts';

const today = (ctx: PanelContext): void =>
  void ctx.host.append(
    box(
      el('h2', { textContent: 'Tuesday, field day' }),
      choices('Plan', ['08:30 Meet at the harbour', '10:00 Tide pools, north beach', '13:00 Lunch at the fish market', '15:30 Bird count, salt marsh'], () => {}),
    ),
  );

function map(ctx: PanelContext): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 240');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Map of the day: harbour, north beach, fish market and salt marsh');
  svg.setAttribute('class', 'map');
  svg.innerHTML =
    '<path class="sea" d="M0 0h70c-10 40 10 70 0 110s20 80 10 130H0z"/>' +
    '<path class="route" d="M60 40 C110 60 90 100 120 120 S150 190 170 210"/>' +
    '<circle cx="60" cy="40" r="6"/><circle cx="120" cy="120" r="6"/><circle cx="170" cy="210" r="6"/><circle cx="96" cy="80" r="6"/>';
  ctx.host.append(box(svg));
}

function notes(ctx: PanelContext): void {
  const area = el('textarea', { class: 'code', value: 'Oystercatchers: 14\nTurnstones: 6\nWater 15 °C at 10:20' });
  area.setAttribute('aria-label', 'Notes');
  ctx.host.append(area);
}

function photos(ctx: PanelContext): void {
  const grid = el('ul', { class: 'photos' });
  grid.setAttribute('aria-label', 'Photos');
  [195, 30, 160, 260, 90, 345].forEach((h, i) => {
    const li = el('li', { class: 'photo' });
    li.style.setProperty('--h', String(h));
    li.setAttribute('role', 'img');
    li.setAttribute('aria-label', `Photo ${i + 1}`);
    grid.append(li);
  });
  ctx.host.append(box(grid));
}

const filters = (ctx: PanelContext): void =>
  void ctx.host.append(
    box(
      el('h2', { textContent: 'Show on the map' }),
      ...['Birds', 'Tide pools', 'Food', 'Transport'].map((f, i) => el('label', {}, el('input', { type: 'checkbox', checked: i < 2 }), ` ${f}`)),
    ),
  );

const types: DomPanelType[] = [
  { id: 'today', name: 'Today', single: true, create: today },
  { id: 'map', name: 'Map', single: true, create: map },
  { id: 'notes', name: 'Notes', single: true, create: notes },
  { id: 'photos', name: 'Photos', single: true, create: photos },
  { id: 'filters', name: 'Filters', single: true, create: filters },
];

export const phone: Example = {
  id: 'phone',
  name: 'Phone',
  blurb: 'One panel fills the screen; the rest are tabs below or sheets.',
  tries: [
    'Choose a tab at the bottom to switch panels. Pull up the Filters sheet, or open it from its handle.',
    'On a real phone this example fills the screen; every other one turns into this layout too.',
  ],
  guide: { page: 'phone.md', label: 'Using the app on a phone' },
  thumb: '<rect x="42" y="3" width="36" height="69" rx="5"/><rect x="45" y="9" width="30" height="44" class="lit"/><rect class="bar" x="45" y="56" width="30" height="5"/><rect x="45" y="63" width="30" height="6"/>',
  start(stage, tools) {
    if (document.documentElement.classList.contains('bare')) {
      return standard('phone', stage, tools, {
        types,
        layouts: [
          {
            id: 'phone',
            name: 'Phone',
            version: 1,
            presentation: 'mobile',
            main: build.tabs(['today', 'map', 'notes', 'photos'], { id: 'p-main' }),
            sheets: [{ node: build.tabs(['filters'], { id: 'p-sheet' }) }],
          },
        ],
      });
    }
    const frame = el('iframe', { src: '?bare=phone', title: 'Phone example', class: 'phone' });
    stage.append(el('div', { class: 'phone-stand' }, frame));
    return { dispose: () => frame.remove() };
  },
};
