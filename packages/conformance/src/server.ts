// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What the programs `test/server.ts` of each package share: painting an app
 * with the dock on a server, where nothing of the dock is painted. Run by
 * `test/server.test.ts` in plain Node, with no `window`.
 */
import { build, createDock, type Dock } from '@tessellae/core';
import { indexedDbStorage, type DomPanelType } from '@tessellae/dom';

/** A dock as an app would make it, also with storage; `left()` says how many listeners it has. */
export function serverDock(): { readonly dock: Dock; left(): number } {
  if (typeof window !== 'undefined' || typeof document !== 'undefined') throw new Error('this is not a server');
  const types: DomPanelType[] = [{ id: 'main', name: 'Main', single: true }];
  const dock = createDock({
    types,
    layouts: [{ id: 'desktop', widths: ['compact', 'medium', 'expanded'], main: build.tabs(['main'], { id: 'a' }) }],
    storage: indexedDbStorage({ name: 'server' }),
  });
  let n = 0;
  const { subscribe } = dock;
  const counted = (listener: Parameters<Dock['subscribe']>[0]): (() => void) => {
    n++;
    const stop = subscribe.call(dock, listener);
    return () => {
      n--;
      stop();
    };
  };
  return { dock: Object.assign(dock, { subscribe: counted }), left: () => n };
}

/** The app's own is there, with what it reads of the dock; of the dock, only the empty element. */
export function check(html: string, left: number): void {
  const bad = (what: string): never => {
    throw new Error(`${what}: ${html}`);
  };
  if (!/class="mine ?"/.test(html)) bad('no element for the dock');
  if (!html.replaceAll(/<!--.*?-->/g, '').includes('1 visible')) bad('the state of the dock is not there');
  if (html.includes('data-tsl') || html.includes('Panel of the app')) bad('painted on the server');
  if (left) bad(`${left} listeners left`);
  console.log('server ok');
}
