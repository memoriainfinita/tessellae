// SPDX-License-Identifier: GPL-3.0-or-later
import '@tessellae/dom/styles.css';
import { makeDock, type Page } from './dock.ts';

const PAGES: Record<string, [name: string, load: () => Promise<Page>]> = {
  react: ['React', () => import('./react/page.tsx')],
  preact: ['Preact', () => import('./preact/page.tsx')],
  vue: ['Vue', () => import('./vue/page.ts')],
  solid: ['Solid', () => import('./solid/page.tsx')],
  'solid-1': ['Solid 1', () => import('./solid-1/page.tsx')],
  svelte: ['Svelte', () => import('./svelte/page.ts')],
  angular: ['Angular', () => import('./angular/page.ts')],
  element: ['Custom element', () => import('./element/page.ts')],
};

const which = new URLSearchParams(location.search).get('with') ?? 'react';
const nav = document.querySelector('nav') as HTMLElement;
for (const [id, [name]] of Object.entries(PAGES)) {
  const a = document.createElement('a');
  a.href = `?with=${id}`;
  a.textContent = name;
  if (id === which) a.setAttribute('aria-current', 'page');
  nav.append(a);
}
const page = PAGES[which];
if (page) {
  document.title = `${page[0]}: tessellae ensayo`;
  const { start } = await page[1]();
  await start(document.getElementById('app') as HTMLElement, makeDock(which));
}
