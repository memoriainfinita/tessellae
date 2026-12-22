// SPDX-License-Identifier: GPL-3.0-or-later
/** 7. Without a mouse: «Move…», F6, the separator menu and the shortcut editor, over a small mail app. */
import { build, type FactoryLayout } from '@tessellae/core';
import type { DomPanelType, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { box, choices, el } from '../ui.ts';

const MAIL = [
  ['Ana Ferreira', 'Rehearsal moved to Thursday', 'The hall is free from six. Bring the new set list.'],
  ['Studio Norte', 'Mix notes, track 4', 'Vocals a touch louder in the chorus; the rest is fine.'],
  ['Theatre office', 'Rider received', 'We have everything except the second wedge. Can you bring one?'],
  ['Kai', 'Photos from Saturday', 'Forty of them. The ones on the pier came out best.'],
] as const;

export function mailTypes(): DomPanelType[] {
  let open = 0;
  const listeners = new Set<() => void>();
  const watch = (ctx: PanelContext, fn: () => void): void => {
    listeners.add(fn);
    ctx.signal.addEventListener('abort', () => listeners.delete(fn));
    fn();
  };
  const inbox = (ctx: PanelContext): void =>
    void ctx.host.append(
      box(
        choices('Messages', MAIL.map(([from, subject]) => `${from}: ${subject}`), (item) => {
          open = MAIL.findIndex(([from, subject]) => item === `${from}: ${subject}`);
          for (const l of listeners) l();
        }),
      ),
    );
  const message = (ctx: PanelContext): void => {
    const out = el('article', { class: 'box' });
    watch(ctx, () => {
      const [from, subject, body] = MAIL[open] ?? MAIL[0];
      out.replaceChildren(el('h2', { textContent: subject }), el('p', { class: 'muted', textContent: `From ${from}` }), el('p', { textContent: body }));
    });
    ctx.host.append(out);
  };
  const contacts = (ctx: PanelContext): void => void ctx.host.append(box(choices('Contacts', ['Ana Ferreira', 'Kai', 'Studio Norte', 'Theatre office'], () => {})));
  const calendar = (ctx: PanelContext): void => {
    const t = el('table', { class: 'data' });
    for (const [d, e] of [['Thu', 'Rehearsal, 18:00'], ['Fri', 'Load-in, 14:00'], ['Sat', 'Show, 21:00']]) {
      t.append(el('tr', {}, el('th', { textContent: d as string }), el('td', { textContent: e as string })));
    }
    ctx.host.append(box(t));
  };
  return [
    { id: 'inbox', name: 'Inbox', single: true, size: { min: 160 }, create: inbox },
    { id: 'message', name: 'Message', single: true, create: message },
    { id: 'contacts', name: 'Contacts', single: true, create: contacts },
    { id: 'calendar', name: 'Calendar', single: true, create: calendar },
  ];
}

export const mailLayout: FactoryLayout = {
  id: 'mail',
  name: 'Mail',
  version: 1,
  main: build.split(
    'inline',
    [1, build.tabs(['inbox'], { id: 'm-inbox' })],
    [2, build.split('block', [2, build.tabs(['message'], { id: 'm-message' })], [1, build.tabs(['contacts', 'calendar'], { id: 'm-side' })])],
  ),
};

export const keyboard: Example = {
  id: 'keyboard',
  name: 'Without a mouse',
  blurb: 'Every move from the keyboard or a screen reader, with a preview before it happens.',
  tries: [
    'Press F6 to go from group to group. On a tab, press Alt+Shift+M (Ctrl+Shift+M on a Mac) for «Move…»: the layout shows where the panel would land.',
    'On a separator, press Shift+F10 for its menu, or the arrows to move it. Change any shortcut in «Keyboard shortcuts…» in the Layout menu.',
  ],
  guide: { page: 'keyboard.md', label: 'Keyboard' },
  thumb: '<rect x="4" y="4" width="36" height="67" class="lit"/><rect x="44" y="4" width="72" height="42"/><rect x="44" y="50" width="72" height="21"/><rect class="bar" x="10" y="12" width="24" height="4"/>',
  start: (stage, tools) => standard('keyboard', stage, tools, { types: mailTypes(), layouts: [mailLayout] }),
};
