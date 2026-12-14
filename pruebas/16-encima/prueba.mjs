// 16: always-on-top window (Document Picture-in-Picture) opened from a separate
// window. Headed: Picture-in-Picture needs a visible browser. WebKit only records
// whether the API exists (WebKit on Windows is not Safari).
// Every step is recorded on its own; a step that fails does not stop the rest.
// Usage: node 16-encima/prueba.mjs
import { chromium, firefox, webkit } from 'playwright';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();
const URL_ = `${a}/16-encima/index.html`;

const ENGINES = {
  chromium: () => chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio'] }),
  firefox: () => firefox.launch({ headless: false, firefoxUserPrefs: { 'media.volume_scale': '0.0' } }),
  webkit: () => webkit.launch(),
};

const wait = (ms) => new Promise((res) => setTimeout(res, ms));
// Real input, without waiting for anything the click may start (a new window).
const click = (loc) => loc.click({ noWaitAfter: true, timeout: 5000 });

async function run(name) {
  const browser = await ENGINES[name]();
  const version = browser.version();
  const fallos = {};
  // Each step logs to stderr and gives up after 15 s.
  const paso = async (id, fn) => {
    console.error(`${name}: ${id}`);
    let timer;
    const limite = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('step timed out (15 s)')), 15000); });
    try { await Promise.race([fn(), limite]); } catch (e) { fallos[id] = String(e?.message ?? e).split('\n')[0]; } finally { clearTimeout(timer); }
    // Keep what the page has measured so far, in case it stops answering later.
    if (pagina) await Promise.race([pagina.evaluate(() => window.r).then((x) => { ultimo = x; }), wait(3000)]).catch(() => {});
  };
  let pagina = null;
  let ultimo = null;
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(URL_);
    pagina = page;
    const soporte = await page.evaluate(() => window.r.soporte);
    if (!soporte) return { version, soporte };

    await paso('control-caducado', async () => { await click(page.locator('#control-caducado')); await wait(7000); });
    await paso('control-main', async () => { await click(page.locator('#control-main')); await wait(800); });
    await paso('pip-marco', async () => { await click(page.frameLocator('#marco').locator('#pip-marco')); await wait(800); });

    let popup = null;
    await paso('abrir', async () => {
      const espera = context.waitForEvent('page', { timeout: 5000 });
      await click(page.locator('#abrir'));
      popup = await espera;
      await popup.waitForLoadState();
    });
    let pipPage = null;
    if (popup) {
      await wait(1500);
      await paso('pip-opener', async () => {
        const espera = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
        await click(popup.locator('#pip-opener'));
        pipPage = await espera;
        await wait(800);
      });
    }
    if (pipPage) {
      await paso('volver-opener', async () => { await click(pipPage.locator('#volver-opener')); await wait(500); });
      await paso('volver-propio', async () => { await click(pipPage.locator('#volver-propio')); await wait(500); });
    }
    await paso('cerrar-popup', () => page.evaluate(() => window.cerrarPopup()));
    await paso('cerrar-pip', () => page.evaluate(() => window.cerrarPip()));
    // Last: the popup's own API. Reopen a popup for it.
    await paso('pip-propio', async () => {
      const espera = context.waitForEvent('page', { timeout: 5000 });
      await click(page.locator('#abrir'));
      const p2 = await espera;
      await p2.waitForLoadState();
      await wait(1500);
      await click(p2.locator('#pip-propio'));
      await wait(800);
    });
    return { version, soporte, pipComoPagina: !!pipPage, fallos, ...(ultimo ?? {}) };
  } catch (err) {
    return { version, fallos, error: String(err?.stack ?? err) };
  } finally {
    console.error(`${name}: cerrar`);
    await Promise.race([browser.close(), wait(10000)]);
  }
}

const out = {};
for (const name of Object.keys(ENGINES)) out[name] = await run(name);
const file = await saveResults('16-encima', out);
console.log(JSON.stringify(out, null, 2));
console.log(file);
await close();
