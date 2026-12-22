// SPDX-License-Identifier: GPL-3.0-or-later
/** 8. Layouts: factory ones to choose from, saving your own, going back, locking, export and import, preferences. */
import { build } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { box, choices, el } from '../ui.ts';

const DRAFT = `The tide came in faster than the tables said. By four the causeway was gone, and the island had become what the old maps called it: a place you reach once a day.

We waited in the chapel with the flask and the last of the bread, listening to the water work at the stones.`;

function types(): DomPanelType[] {
  let words = DRAFT.split(/\s+/).length;
  const listeners = new Set<() => void>();
  const draft = (ctx: PanelContext): void => {
    const area = el('textarea', { class: 'code prose', value: (ctx.state as string | undefined) ?? DRAFT });
    area.setAttribute('aria-label', 'Draft');
    area.addEventListener('input', () => {
      ctx.setState(area.value);
      words = area.value.trim() ? area.value.trim().split(/\s+/).length : 0;
      for (const l of listeners) l();
    });
    ctx.host.append(area);
  };
  const stats = (ctx: PanelContext): void => {
    const out = el('p', { class: 'big mono' });
    const show = (): void => void (out.textContent = `${words} words`);
    listeners.add(show);
    ctx.signal.addEventListener('abort', () => listeners.delete(show));
    show();
    ctx.host.append(box(out, el('p', { class: 'muted', textContent: 'Goal for today: 600' })));
  };
  const outline = (ctx: PanelContext): void => void ctx.host.append(box(choices('Chapters', ['1. The causeway', '2. The chapel', '3. Low water', '4. The crossing back'], () => {})));
  const sources = (ctx: PanelContext): void => void ctx.host.append(box(choices('Sources', ['Tide tables, 1958', 'Parish records', 'Interview: the ferryman', 'Admiralty chart 1123'], () => {})));
  const comments = (ctx: PanelContext): void => {
    const list = el('ul', { class: 'tries' });
    for (const c of ['Maya: «faster than the tables said» — say which tables?', 'Jon: love the last line.']) list.append(el('li', { textContent: c }));
    ctx.host.append(box(list));
  };
  return [
    { id: 'draft', name: 'Draft', single: true, version: 1, create: draft },
    { id: 'outline', name: 'Outline', single: true, create: outline },
    { id: 'sources', name: 'Sources', single: true, create: sources },
    { id: 'comments', name: 'Comments', single: true, create: comments },
    { id: 'stats', name: 'Word count', single: true, create: stats },
  ];
}

export const layouts: Example = {
  id: 'layouts',
  name: 'Layouts',
  blurb: 'Factory layouts to choose from, your own saved ones, lock, export and import.',
  tries: [
    'Open the Layout menu: switch between Write, Review and Research, or arrange one and save it as your own.',
    'Lock the layout so nothing moves, export it to a file, or go back to the factory one. Preferences change how tabs and edges behave.',
  ],
  guide: { page: 'layouts.md', label: 'Layouts and preferences' },
  thumb: '<rect x="4" y="4" width="70" height="67" class="lit"/><rect x="78" y="4" width="38" height="32"/><rect x="78" y="40" width="38" height="31"/><rect class="bar" x="10" y="12" width="50" height="3"/><rect class="bar" x="10" y="19" width="56" height="3"/><rect class="bar" x="10" y="26" width="44" height="3"/>',
  start: (stage, tools) =>
    standard('layouts', stage, tools, {
      types: types(),
      layouts: [
        { id: 'write', name: 'Write', version: 1, main: build.split('inline', [1, build.tabs(['outline'], { id: 'w-side' })], [3, build.tabs(['draft'], { id: 'w-main' })]) },
        {
          id: 'review',
          name: 'Review',
          version: 1,
          main: build.split('inline', [3, build.tabs(['draft'], { id: 'r-main' })], [1, build.split('block', [3, build.tabs(['comments'], { id: 'r-comments' })], [1, build.tabs(['stats'], { id: 'r-stats' })])]),
        },
        {
          id: 'research',
          name: 'Research',
          version: 1,
          main: build.split('inline', [1, build.tabs(['sources', 'outline'], { id: 's-side' })], [2, build.tabs(['draft'], { id: 's-main' })], [1, build.tabs(['comments'], { id: 's-notes' })]),
        },
      ],
    }),
};
