// 17: the dock's separate window, the PENDIENTE items of `docs/diseno-presentaciones.md`, 6,
// and what the Vitest battery cannot reach (it runs inside an iframe, with one window in front):
//   - CSP with style-src without 'unsafe-inline': do the constructed sheets style the window? (point 2)
//   - A font with a relative url() in a linked sheet: does it load in the window? (point 2)
//   - opener.focus() from the window and popup.focus() from the main page (hueco 16)
//   - Screens: what «Move to screen» finds here (point 14; the permission prompt needs two screens)
//   - The six frameworks of test 05 created for the first time inside the window (hueco 13)
//   - «Always on top» for real, headed (point 15)
//   - The ensayo: «Open in new window» on the video and iframe window (points 18, 19)
// Headed Chrome and Firefox (Picture-in-Picture and focus need a visible browser), muted;
// WebKit headless (WebKit on Windows is not Safari). Every step is recorded on its own.
// Usage: node 17-ventana-dock/prueba.mjs
import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'vite';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { saveResults } from '../lib/navegadores.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const TMP = new URL('../resultados/tmp/17/', import.meta.url);

// A font for the relative url(): the icon font that ships with Playwright, copied out of node_modules.
await mkdir(TMP, { recursive: true });
await copyFile(new URL('../node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/lib/vite/dashboard/assets/codicon-DCmgc-ay.ttf', import.meta.url), new URL('fuente.ttf', TMP));
await writeFile(new URL('fuente.css', TMP), '@font-face { font-family: Prueba17; src: url("fuente.ttf"); }\n');

const quiet = { logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false } };
const repo = await createServer({ ...quiet, root: REPO, configFile: false, appType: 'mpa', resolve: { conditions: ['tessellae-source'] } });
await repo.listen();
const ensayo = await createServer({ ...quiet, root: fileURLToPath(new URL('../../packages/ensayo/', import.meta.url)) });
await ensayo.listen();
const BASE = repo.resolvedUrls.local[0].replace(/\/$/, '');
const ENSAYO = ensayo.resolvedUrls.local[0];

const ENGINES = {
  chromium: () => chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio'] }),
  firefox: () => firefox.launch({ headless: false, firefoxUserPrefs: { 'media.volume_scale': '0.0' } }),
  webkit: () => webkit.launch(),
};

const wait = (ms) => new Promise((res) => setTimeout(res, ms));
// Its window to the front first: Firefox slows the frames of a window behind, and Playwright waits on them.
// A visible window behind others may never count as "stable": one retry with the real mouse
// at the element's place, skipping that wait. Every retry is counted in the results.
let retries = 0;
const click = async (loc) => {
  await loc.page().bringToFront().catch(() => {});
  try {
    return await loc.click({ noWaitAfter: true, timeout: 5000 });
  } catch (e) {
    if (!/Timeout/.test(String(e))) throw e;
    retries++;
    await loc.page().bringToFront().catch(() => {});
    return loc.click({ noWaitAfter: true, timeout: 5000, force: true });
  }
};
// A click that closes its own window: Playwright may report the page closed under it.
const clickClosing = (loc) => click(loc).catch((e) => { if (!/closed/.test(String(e))) throw e; });
const focusedText = (page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

/** Arrow down in an open menu until the focused item starts with `label`. */
async function choose(page, label) {
  for (let k = 0; k < 25; k++) {
    if ((await focusedText(page)).startsWith(label)) return;
    await page.keyboard.press('ArrowDown');
  }
  throw new Error(`no menu item ${label}`);
}

async function run(name) {
  const browser = await ENGINES[name]();
  const version = browser.version();
  const out = { version, fallos: {} };
  retries = 0;
  const paso = async (id, fn) => {
    console.error(`${name}: ${id}`);
    let timer;
    const limite = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('step timed out (20 s)')), 20000); });
    try { out[id] = await Promise.race([fn(), limite]); } catch (e) { out.fallos[id] = String(e?.message ?? e).split('\n').slice(0, 12).join(' | '); } finally { clearTimeout(timer); }
  };
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(m.text()));
    await page.goto(`${BASE}/pruebas/17-ventana-dock/index.html`);
    await page.waitForFunction(() => !!window.t);

    // The text panel to a separate window, by «Move…» with the keyboard (a real key press).
    let ventana = null;
    await paso('abrir', async () => {
      await click(page.locator('[role="tab"][data-tsl-instance="texto"]'));
      await page.keyboard.press('Alt+Shift+KeyM');
      await choose(page, 'Separate window');
      const espera = context.waitForEvent('page', { timeout: 5000 });
      await page.keyboard.press('Enter');
      ventana = await espera;
      await ventana.waitForFunction(() => !!document.querySelector('[data-tsl="window"]'));
      return { titulo: await ventana.title() };
    });
    if (!ventana) return out;

    await paso('csp', async () => ({
      ventana: await ventana.evaluate(() => ({
        hojas: document.adoptedStyleSheets.length,
        enlaces: document.querySelectorAll('link[data-tsl-copied]').length,
        // Control: unstyled, a tab would be an inline <button>.
        pestaña: getComputedStyle(document.querySelector('[role="tab"]')).display,
        raices: getComputedStyle(document.querySelector('.tsl-roots')).display,
      })),
      violacionesPrincipal: await page.evaluate(() => window.r.violaciones),
      violacionesVentana: await page.evaluate(() => window.r.violacionesVentana),
      // Control: an inline <style> in the window must be blocked by the inherited policy.
      controlInline: await ventana.evaluate(async () => {
        const st = document.createElement('style');
        st.textContent = '.control-csp { display: grid }';
        const d = document.createElement('div');
        d.className = 'control-csp';
        document.head.append(st);
        document.body.append(d);
        await new Promise((res) => setTimeout(res, 200));
        const out = getComputedStyle(d).display;
        st.remove();
        d.remove();
        return out;
      }),
      violacionesTrasControl: await page.evaluate(() => window.r.violacionesVentana),
    }));

    await paso('fuente', async () => ({
      // Control: the main page loads it from its own linked sheet.
      principal: await page.evaluate(async () => (await document.fonts.load('16px Prueba17')).length),
      ventana: await ventana.evaluate(async () => ({
        cargadas: (await document.fonts.load('16px Prueba17')).length,
        check: document.fonts.check('16px Prueba17'),
        familia: getComputedStyle(document.querySelector('.prueba-fuente')).fontFamily,
      })),
    }));

    await paso('foco', async () => {
      await wait(800);
      const antes = { principal: await page.evaluate(() => document.hasFocus()), ventana: await ventana.evaluate(() => document.hasFocus()) };
      await ventana.evaluate(() => window.opener.focus());
      await wait(800);
      const trasOpener = { principal: await page.evaluate(() => document.hasFocus()), ventana: await ventana.evaluate(() => document.hasFocus()) };
      await page.evaluate(() => window.t.popups.at(-1).focus());
      await wait(800);
      const trasPopup = { principal: await page.evaluate(() => document.hasFocus()), ventana: await ventana.evaluate(() => document.hasFocus()) };
      return { antes, trasOpener, trasPopup };
    });

    await paso('pantallas', () =>
      ventana.evaluate(async () => ({
        api: 'getScreenDetails' in window,
        extendida: screen.isExtended ?? null,
        permiso: await navigator.permissions.query({ name: 'window-management' }).then((p) => p.state, (e) => String(e)),
      })),
    );

    // The six frameworks: group b to its own window, then each tab shown there for the first time.
    let marcos = null;
    await paso('marcos-abrir', async () => {
      await click(page.locator('.tsl-group[data-tsl-node="b"] [data-tsl="group-menu"]'));
      await choose(page, 'Move');
      await page.keyboard.press('ArrowRight');
      await choose(page, 'Separate window');
      const espera = context.waitForEvent('page', { timeout: 5000 });
      await page.keyboard.press('Enter');
      marcos = await espera;
      await marcos.waitForFunction(() => !!document.querySelector('[role="tab"][data-tsl-instance="react"]'));
      return true;
    });
    if (marcos) {
      for (const m of ['react', 'preact', 'vue', 'svelte', 'solid', 'angular']) {
        await paso(`marco-${m}`, async () => {
          await click(marcos.locator(`[role="tab"][data-tsl-instance="${m}"]`));
          await page.waitForFunction((x) => !!window.r.creados[x] || window.r.errores.some((e) => e.startsWith(x)), m);
          const host = marcos.locator(`.tsl-tabpanel[data-tsl-instance="${m}"]`);
          await click(host.locator('[data-prueba="sumar"]'));
          await click(host.locator('[data-prueba="sumar"]'));
          await host.locator('[data-prueba="texto"]').pressSequentially('ab');
          await wait(300);
          return {
            creado: await page.evaluate((x) => window.r.creados[x] ?? null, m),
            cuenta: await host.locator('[data-prueba="cuenta"]').textContent(),
            eco: await host.locator('[data-prueba="eco"]').textContent(),
          };
        });
      }
      out.erroresMarcos = await page.evaluate(() => window.r.errores);
    }

    // Always on top, for real: from a click in the separate window, the main page asks for it.
    const pipApi = await page.evaluate(() => 'documentPictureInPicture' in window);
    out.pipApi = pipApi;
    if (pipApi) {
      let encima = null;
      out.ventanaAntesDeEncima = ventana.isClosed()
        ? 'cerrada'
        : await ventana.evaluate(() => {
            const b = document.querySelector('[data-tsl="group-menu"]');
            const r = b?.getBoundingClientRect();
            return { boton: !!b, rect: r ? [r.x, r.y, r.width, r.height] : null, visible: document.visibilityState, ancho: innerWidth, alto: innerHeight };
          });
      await paso('encima-menu', async () => {
        await click(ventana.locator('[data-tsl="group-menu"]'));
        await wait(300);
        const r = await ventana.evaluate(() =>
          [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].map((m) => `${m.getAttribute('role')}|${m.textContent.trim()}|${m.getAttribute('aria-disabled')}`),
        );
        await ventana.keyboard.press('Escape');
        return r;
      });
      await paso('encima-poner', async () => {
        await click(ventana.locator('[data-tsl="group-menu"]'));
        const espera = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
        await click(ventana.locator('[role="menuitemcheckbox"]', { hasText: 'Always on top' }));
        encima = await espera;
        await wait(1000);
        return page.evaluate(() => {
          const l = window.t.dock.state.doc.layouts.prueba;
          let raiz = Object.values(l.nodes).find((x) => x.kind === 'panel' && x.instance === 'texto');
          while (raiz?.parent) raiz = l.nodes[raiz.parent];
          if (raiz?.place.type !== 'window') raiz = null;
          const pip = window.documentPictureInPicture.window;
          return {
            onTop: raiz ? (raiz.place.onTop ?? false) : null,
            pipAbierta: !!pip,
            contenidoEnPip: !!pip?.document.querySelector('[data-tsl="window"] .prueba-fuente'),
            estilosEnPip: pip ? getComputedStyle(pip.document.querySelector('[role="tab"]')).display : null,
          };
        });
      });
      out.ventanaNormalCerrada = ventana.isClosed();
      if (encima) {
        await paso('encima-quitar', async () => {
          await click(encima.locator('[data-tsl="group-menu"]'));
          const espera = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
          await click(encima.locator('[role="menuitemcheckbox"]', { hasText: 'Always on top' }));
          const normal = await espera;
          await wait(1000);
          if (normal) ventana = normal;
          return page.evaluate(() => {
            const l = window.t.dock.state.doc.layouts.prueba;
            let raiz = Object.values(l.nodes).find((x) => x.kind === 'panel' && x.instance === 'texto');
          while (raiz?.parent) raiz = l.nodes[raiz.parent];
          if (raiz?.place.type !== 'window') raiz = null;
            return { onTop: raiz ? (raiz.place.onTop ?? false) : null, pipAbierta: !!window.documentPictureInPicture.window, ventanaNormal: !!window.t.popups.at(-1) && !window.t.popups.at(-1).closed };
          });
        });
      }
    }

    await paso('volver', async () => {
      const abiertas = context.pages().filter((p) => p !== page && !p.isClosed());
      const con = [];
      for (const p of abiertas) if (await p.locator('[data-tsl="window-back"]').count()) con.push(p);
      for (const p of con) await clickClosing(p.locator('[data-tsl="window-back"]'));
      await wait(800);
      return page.evaluate(() => {
        const l = window.t.dock.state.doc.layouts.prueba;
        return { ventanas: l.roots.filter((id) => l.nodes[id].place.type === 'window').length, popupsAbiertos: window.t.popups.filter((w) => !w.closed).length };
      });
    });

    // The ensayo: the floating window with the video and the iframe, to a separate window and back.
    await paso('ensayo', async () => {
      const e = await context.newPage();
      const consola = [];
      e.on('console', (m) => consola.push(m.text()));
      await e.goto(ENSAYO);
      await e.waitForSelector('[data-tsl="float"]');
      await wait(1000);
      const fallo = await e.evaluate(() => document.querySelector('[data-tsl="float"] [data-tsl="failure"]')?.textContent ?? null);
      if (fallo) return { falloDelPanel: fallo };
      // The iframe gets a mark in its window; a reload loses it. Mark it first in the main page.
      const marcar = (p, valor) =>
        p.evaluate((v) => {
          const f = document.querySelector('iframe');
          const antes = f?.contentWindow?.marca17 ?? null;
          if (f?.contentWindow) f.contentWindow.marca17 = v;
          return antes;
        }, valor);
      await click(e.locator('[data-tsl="float"] [role="tab"]', { hasText: 'Frame' }));
      await e.waitForSelector('[data-tsl="float"] iframe');
      await wait(800);
      await marcar(e, 'principal');
      // Control: a tab switch in the same document keeps the mark (moveBefore).
      await click(e.locator('[data-tsl="float"] [role="tab"]', { hasText: 'Video' }));
      await wait(300);
      await click(e.locator('[data-tsl="float"] [role="tab"]', { hasText: 'Frame' }));
      await wait(500);
      const controlMarca = await marcar(e, 'principal');
      await click(e.locator('[data-tsl="float"] [role="tab"]', { hasText: 'Video' }));
      await wait(300);
      await click(e.locator('[data-tsl="float"] [data-tsl="group-menu"]'));
      const espera = context.waitForEvent('page', { timeout: 5000 });
      await click(e.locator('[role="menuitem"]', { hasText: 'Open in new window' }));
      const w = await espera;
      await w.waitForSelector('video');
      const medir = (p) =>
        p.evaluate(async () => {
          const v = document.querySelector('video');
          const t0 = v.currentTime;
          await new Promise((res) => setTimeout(res, 1500));
          return { pausado: v.paused, avance: +(v.currentTime - t0).toFixed(2) };
        });
      const enVentana = await medir(w);
      await click(w.locator('[role="tab"]', { hasText: 'Frame' }));
      await w.waitForSelector('iframe');
      await wait(800);
      const marcaEnVentana = await marcar(w, 'ventana');
      const avisosIda = consola.filter((x) => /reload|restart/.test(x));
      await click(w.locator('[role="tab"]', { hasText: 'Video' }));
      await wait(300);
      await clickClosing(w.locator('[data-tsl="window-back"]'));
      await wait(1000);
      const enPrincipal = await medir(e);
      await click(e.locator('[role="tab"]', { hasText: 'Frame' }));
      await wait(800);
      const marcaAlVolver = await marcar(e, 'vuelta');
      return {
        controlMarca,
        enVentana,
        marcaEnVentana,
        enPrincipal,
        marcaAlVolver,
        ventanaCerrada: w.isClosed(),
        avisosIda,
        avisos: consola.filter((x) => /reload|restart/.test(x)),
      };
    });
    out.reintentos = retries;
    retries = 0;
    out.consola = logs.filter((x) => /error/i.test(x)).slice(0, 10);
    return out;
  } catch (err) {
    return { ...out, error: String(err?.stack ?? err) };
  } finally {
    console.error(`${name}: cerrar`);
    await Promise.race([browser.close(), wait(10000)]);
  }
}

const res = {};
const ONLY = process.env.SOLO ? process.env.SOLO.split(',') : Object.keys(ENGINES);
for (const name of ONLY) res[name] = await run(name);
const file = await saveResults(process.env.SOLO ? 'tmp/17/diag' : '17-ventana-dock', res);
console.log(JSON.stringify(res, null, 2));
console.log(file);
await repo.close();
await ensayo.close();
