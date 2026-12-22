// SPDX-License-Identifier: GPL-3.0-or-later
/** 9. Right to left. 11. Bringing things in from outside. 12. A look of your own. */
import { build } from '@tessellae/core';
import type { DomPanelType, Entry, PanelContext } from '@tessellae/dom';
import { standard, type Example } from '../example.ts';
import { box, el } from '../ui.ts';
import { editorLayout, editorTypes } from './editor.ts';
import { mailLayout, mailTypes } from './keyboard.ts';

export const rtl: Example = {
  id: 'rtl',
  name: 'Right to left',
  blurb: 'The same editor mirrored: tabs, groups, separators, edges and windows.',
  tries: [
    'Everything starts from the right: tabs, the side group, the edge strip, the arrows on separators.',
    'The labels stay in English here; an app gives its own translation of every text.',
  ],
  guide: { page: 'README.md', label: 'The user guide' },
  thumb: '<rect x="88" y="4" width="28" height="52"/><rect x="4" y="4" width="80" height="52" class="lit"/><rect x="4" y="60" width="112" height="11"/><rect x="10" y="10" width="40" height="28"/><rect class="bar" x="4" y="4" width="80" height="6"/>',
  start(stage, tools) {
    stage.dir = 'rtl';
    return standard('rtl', stage, tools, { types: editorTypes, layouts: [editorLayout] });
  },
};

/** What can be brought in: cards of this page, and text files from the computer. */
const CARDS: Record<string, string> = {
  'Interview notes': 'Asked about the ferry timetable in 1962. Remembers the bell at the slipway.',
  'Set list': '1. Low tide\n2. Causeway\n3. Salt marsh\n4. The crossing back',
  'Shopping': 'Rope, two head torches, tide table for March, bread.',
};
const KIND = 'application/x-tessellae-card';

function note(ctx: PanelContext) {
  const area = el('textarea', { class: 'code prose', value: (ctx.state as { text?: string } | undefined)?.text ?? '' });
  area.setAttribute('aria-label', 'Note text');
  area.addEventListener('input', () => ctx.setState({ text: area.value }));
  ctx.host.append(area);
}

function tray(ctx: PanelContext): void {
  ctx.host.append(
    box(
      el('h2', { textContent: 'Drop here' }),
      el('p', { class: 'muted', textContent: 'Drag a card from the bar above, or a text file from your computer, onto any group. Each opens as a note.' }),
    ),
  );
}

export const entry: Example = {
  id: 'entry',
  name: 'Bring things in',
  blurb: 'Drop files from the computer or items from the page into the layout, or choose where they open.',
  tries: [
    'Drag a card from the bar above into the layout: the places it can go light up as you pass over them.',
    'Or press a card and choose a place from the list, without dragging. Text files from your computer work too.',
  ],
  guide: { page: 'move.md', label: 'Moving panels' },
  thumb: '<rect x="4" y="4" width="26" height="12" class="lit"/><rect x="34" y="4" width="26" height="12"/><rect x="4" y="22" width="54" height="49"/><rect x="62" y="22" width="54" height="49" class="lit"/>',
  start(stage, tools) {
    const types: DomPanelType[] = [
      { id: 'tray', name: 'Start here', single: true, create: tray },
      { id: 'note', name: 'Note', document: true, rename: true, create: note },
    ];
    const accept: Entry = {
      typeOf(item) {
        if (typeof item === 'string' && item in CARDS) return 'note';
        if (item instanceof DataTransfer) {
          if (item.types.includes(KIND)) return 'note';
          if ([...item.items].some((i) => i.kind === 'file' && (i.type.startsWith('text/') || i.type === ''))) return 'note';
        }
        return null;
      },
      async open(item) {
        if (typeof item === 'string') return { title: item, state: { text: CARDS[item] } };
        if (!(item instanceof DataTransfer)) return null;
        const card = item.getData(KIND);
        if (card) return { title: card, state: { text: CARDS[card] } };
        // Read before the first await: the DataTransfer empties after the drop.
        const file = [...item.files].find((f) => f.type.startsWith('text/') || f.type === '');
        return file ? { title: file.name, state: { text: await file.text() } } : null;
      },
    };
    const run = standard(
      'entry',
      stage,
      tools,
      { types, layouts: [{ id: 'entry', name: 'Notes', version: 1, main: build.split('inline', [1, build.tabs(['tray'], { id: 'e-a' })], [1, build.tabs([], { id: 'e-b', role: 'documents' })]) }] },
      { entry: accept },
    );
    const cards = el('div', { class: 'cards-bar' });
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', 'Cards to bring in');
    for (const name of Object.keys(CARDS)) {
      const b = el('button', { type: 'button', textContent: name, draggable: true });
      b.setAttribute('aria-haspopup', 'menu');
      b.title = 'Drag into the layout, or press to choose where';
      b.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData(KIND, name);
        e.dataTransfer?.setData('text/plain', CARDS[name] ?? '');
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
      });
      b.addEventListener('click', () => run.view.openIn(b, name));
      cards.append(b);
    }
    tools.append(cards);
    return run;
  },
};

/** Three looks, all made with the `--tsl-*` variables over the same dock. */
const THEMES = {
  studio: { name: 'Studio (this site)', vars: {} as Record<string, string>, scheme: '' },
  paper: {
    name: 'Paper',
    scheme: 'light',
    vars: { '--tsl-bg': '#fbf8f1', '--tsl-fg': '#2b2622', '--tsl-header-bg': '#efe8d8', '--tsl-tab-active-bg': '#fbf8f1', '--tsl-border': '#d8ccb4', '--tsl-muted': '#6b6156', '--tsl-accent': '#9a3412', '--tsl-focus-color': '#9a3412', '--tsl-menu-bg': '#fbf8f1', '--tsl-font': 'Georgia, serif' },
  },
  console: {
    name: 'Console',
    scheme: 'dark',
    vars: { '--tsl-bg': '#050806', '--tsl-fg': '#c8f7d4', '--tsl-header-bg': '#0c140f', '--tsl-tab-active-bg': '#050806', '--tsl-border': '#1f3a2a', '--tsl-muted': '#7fbf95', '--tsl-accent': '#4ade80', '--tsl-focus-color': '#4ade80', '--tsl-menu-bg': '#0c140f', '--tsl-font': 'ui-monospace, Consolas, monospace' },
  },
} as const;

export const theme: Example = {
  id: 'theme',
  name: 'A look of your own',
  blurb: 'The same layout in three looks, each a handful of CSS variables.',
  tries: [
    'Choose a look above. Colours, font and borders come from the app; the layout and how it works stay the same.',
    'Every look keeps visible focus and works in high contrast mode, where the system colours take over.',
  ],
  guide: { page: '../guias/start.md', label: 'Styling, in the developer guide' },
  thumb: '<rect x="4" y="4" width="34" height="67"/><rect x="42" y="4" width="34" height="67" class="lit"/><rect x="80" y="4" width="36" height="67"/>',
  start(stage, tools) {
    const run = standard('theme', stage, tools, { types: mailTypes(), layouts: [mailLayout] });
    const pick = el('select');
    for (const [id, t] of Object.entries(THEMES)) pick.append(el('option', { value: id, textContent: t.name }));
    const apply = (): void => {
      const t = THEMES[pick.value as keyof typeof THEMES];
      for (const k of Object.keys(THEMES.paper.vars)) stage.style.removeProperty(k);
      for (const [k, v] of Object.entries(t.vars)) stage.style.setProperty(k, v);
      stage.style.colorScheme = t.scheme;
    };
    pick.addEventListener('change', apply);
    tools.append(el('label', {}, 'Look', pick));
    return run;
  },
};
