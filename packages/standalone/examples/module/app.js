// app.js
import { build, createDock, indexedDbStorage, mountDock } from './vendor/tessellae.js';

/** A panel that shows a line of text. */
const text = (words) => (ctx) => {
  const p = ctx.host.ownerDocument.createElement('p');
  p.textContent = words;
  ctx.host.append(p);
};

const dock = createDock({
  types: [
    { id: 'library', name: 'Library', single: true, create: text('Your files.') },
    { id: 'viewer', name: 'Viewer', single: true, create: text('What you opened.') },
  ],
  // A name of its own for each app on the same origin: they share one database.
  storage: indexedDbStorage({ name: 'my-app' }),
  layouts: [
    {
      id: 'main',
      name: 'Main',
      main: build.split('inline', [1, build.tabs(['library'])], [3, build.tabs(['viewer'])]),
    },
  ],
});

const mounted = mountDock(dock, document.querySelector('#dock'), { lang: 'en' });
document.querySelector('#layout').append(mounted.layoutButton());
