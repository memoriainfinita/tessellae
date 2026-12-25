# Without a build step

For pages served as they are, with no bundler and no package manager: three files to copy into your app, with nothing else to install.

| File | What it is |
|---|---|
| `tessellae.js` | An ES module with the core, the DOM layer and the custom element, without imports |
| `tessellae.global.js` | The same as a classic script: everything in the global `tessellae` |
| `tessellae.css` | The style sheet |

They are not minified: the minifier the build would use is still in alpha, and the code stays readable. Each one starts with its version and licence. `LICENSE` and `SHA256SUMS` go with them, to check what you downloaded.

## Get them

They are in this repository, in [`packages/standalone/dist/`](../../packages/standalone/dist/), always as the build makes them; take them from the tag of a release. Every [release](https://github.com/memoriainfinita/tessellae/releases) from 0.2.0 on also has them as assets. Or build them:

```sh
pnpm install
pnpm build
# packages/standalone/dist/
```

## Which one

| Your app | Use |
|---|---|
| Served over HTTP, with modules | `tessellae.js` in a folder of yours, imported by path |
| Opened from the disk (`file://`) | `tessellae.global.js` with `<script src>`: Chromium and WebKit refuse modules there (Safari, not checked yet) |
| A single HTML file | `tessellae.global.js` pasted inside a `<script>`, if your policy allows inline scripts |

Load only one of the two scripts in a page, and not with the packages: two copies are two separate docks, and `mounted(dock)` of one does not see the other.

## A module in a vendor folder

```html
<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My app</title>
    <link rel="stylesheet" href="vendor/tessellae.css">
    <link rel="stylesheet" href="app.css">
    <script type="module" src="app.js"></script>
  </head>
  <body>
    <span id="layout"></span>
    <div id="dock" class="dock"></div>
  </body>
</html>
```

```css
/* app.css */
body { margin: 0; }
.dock { height: calc(100vh - 3rem); }
```

```js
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
```

It needs nothing in your Content Security Policy beyond `script-src 'self'`: a single file, so no import map. It works whole, separate windows included, with `default-src 'self'; style-src 'self'; require-trusted-types-for 'script'`.

## A page opened from the disk

```html
<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My app</title>
    <link rel="stylesheet" href="tessellae.css">
    <style>
      body { margin: 0; }
      .dock { height: calc(100vh - 3rem); }
    </style>
    <script src="tessellae.global.js"></script>
  </head>
  <body>
    <span id="layout"></span>
    <div id="dock" class="dock"></div>
    <script>
      const { build, createDock, indexedDbStorage, mountDock } = tessellae;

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
        // Every page opened from the disk shares one database: a name of its own for each app.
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
    </script>
  </body>
</html>
```

To keep everything in one file, paste `tessellae.global.js` and `tessellae.css` in place of the `<script src>` and the `<link>`.

## From a CDN

jsDelivr serves the files of any tag of this repository from `v0.2.0` on. With the latest, `v0.2.1`:

```text
https://cdn.jsdelivr.net/gh/memoriainfinita/tessellae@v0.2.1/packages/standalone/dist/tessellae.js
https://cdn.jsdelivr.net/gh/memoriainfinita/tessellae@v0.2.1/packages/standalone/dist/tessellae.global.js
https://cdn.jsdelivr.net/gh/memoriainfinita/tessellae@v0.2.1/packages/standalone/dist/tessellae.css
```

- Name a tag, never `@main`: jsDelivr keeps each file for good the first time it is asked for
- Add `integrity` and `crossorigin="anonymous"` to the `<script>` and the `<link>`, with the SHA-384 of the file in base64. jsDelivr's page for the file shows it, or: `openssl dgst -sha384 -binary tessellae.js | openssl base64 -A`
- The CDN sees the address of everyone who opens your app; with no connection, nothing loads; and a policy of `script-src 'self'` refuses it. For an app of your own, copy the files instead

## What to know

- **One database per origin.** Apps on the same origin share IndexedDB, and pages opened from the disk can share one: they did in Chromium, Firefox and WebKit, even from different folders. Give each app its own `name` in `indexedDbStorage`, or its own `database`
- **Saving from the disk.** It saves and loads again. Chromium and WebKit do not grant `requestPersistence()` there, so they may clear it when they need room
- **A service worker** has to list the three files. Their names do not change between versions: change the name of its cache when you update them
- **Separate windows** open from the disk too, with their styles
- **Types.** There are no declarations for these files; the packages have them ([Getting started](start.md#install))
- **Frameworks.** The adapters are not inside: with a framework, install the packages
- **Spanish.** The Spanish catalog is inside, as `es`: `mountDock(dock, el, { lang: 'es', messages: tessellae.es })`
- **Browsers.** The current ones, like the packages; the code is ES2024

The rest is as in [Without a framework](html.md) and [Getting started](start.md), with `tessellae.` in front or imported from the file instead of from `@tessellae/core` and `@tessellae/dom`.
