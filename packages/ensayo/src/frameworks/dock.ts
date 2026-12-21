// SPDX-License-Identifier: GPL-3.0-or-later
/** The same dock for the page of every framework (`framework.html?with=…`); each gives its own components. */
import { build, cmd, createDock, type Dock } from '@tessellae/core';
import { en, indexedDbStorage, type DomPanelType } from '@tessellae/dom';

export const types: DomPanelType[] = [
  { id: 'counter', name: 'Counter', single: true, size: { min: 120, default: 280 } },
  { id: 'about', name: 'About', single: true },
  { id: 'note', name: 'Note', document: true, rename: true },
];

export function makeDock(name: string): Dock {
  return createDock({
    types,
    storage: indexedDbStorage({ name: `ensayo-${name}` }),
    mobileName: en.mobile.layoutName,
    layouts: [
      {
        id: 'desktop',
        name: 'Desktop',
        widths: ['medium', 'expanded'],
        main: build.split('inline', [1, build.tabs(['counter', 'about'], { id: 'side' })], [2, build.tabs([], { id: 'docs', role: 'documents' })]),
      },
      { id: 'phone', name: 'Phone', presentation: 'mobile', widths: ['compact'], main: build.tabs(['counter', 'about'], { id: 'p-main' }) },
    ],
  });
}

export const newNote = (dock: Dock): void => void dock.dispatch(cmd.panel.open({ panelType: 'note', state: { text: '' } }));
export const onScreen = (dock: Dock): number => dock.visiblePanels().length;

export interface NoteState {
  readonly text: string;
}

/** What each page gives: paint the app into a node. */
export interface Page {
  start(node: HTMLElement, dock: Dock): void | Promise<void>;
}
