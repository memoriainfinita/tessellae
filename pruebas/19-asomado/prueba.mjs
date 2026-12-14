// 19: does a dock menu used from inside a peeked edge panel (or a sheet) close it?
// The dock's menus are manual popovers appended outside the panel (dom/src/menu/menu.ts).
// For each case: open the peek, open the menu from inside it, click a menu item,
// then press Escape with the focus inside the peek. Fresh page per case.
// Control: with popover="auto", a click outside on the page has to close the peek;
// if it does not, light dismiss is not detected and the results do not count.
// Usage: node 19-asomado/prueba.mjs
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();
const base = `${a}/19-asomado/index.html`;

const CASES = {
  'peek auto, menu manual': 'peek=auto&menu=manual',
  'peek auto, menu auto': 'peek=auto&menu=auto',
  'peek auto, menu auto with source': 'peek=auto&menu=auto&source',
  'peek manual, menu manual': 'peek=manual&menu=manual',
  'peek manual with CloseWatcher, menu manual': 'peek=manual&menu=manual&watcher',
};

const isOpen = (page, id) => page.evaluate((x) => document.getElementById(x).matches(':popover-open'), id);

const results = await forEachEngine(async (page, { context }) => {
  page.setDefaultTimeout(3000);
  const out = { closeWatcher: await page.evaluate(() => 'CloseWatcher' in window) };

  // Control: light dismiss of an auto popover by a click outside it.
  await page.goto(`${base}?peek=auto&menu=manual`);
  await page.click('#strip');
  const before = await isOpen(page, 'peek');
  await page.click('#outside');
  out.control = { openBefore: before, openAfterOutsideClick: await isOpen(page, 'peek') };
  out.control.valid = out.control.openBefore === true && out.control.openAfterOutsideClick === false;

  for (const [name, query] of Object.entries(CASES)) {
    const p = await context.newPage();
    p.setDefaultTimeout(3000);
    const r = {};
    try {
      await p.goto(`${base}?${query}`);
      await p.click('#strip');
      r.openAfterStrip = await isOpen(p, 'peek');
      await p.click('#open');
      r.menuOpen = await isOpen(p, 'menu');
      r.openAfterMenu = await isOpen(p, 'peek');
      if (r.menuOpen) await p.click('#item');
      r.openAfterItem = await isOpen(p, 'peek');
      if (r.openAfterItem) {
        await p.focus('#open');
        await p.keyboard.press('Escape');
      }
      r.openAfterEscape = await isOpen(p, 'peek');
      r.log = await p.evaluate(() => window.log);
    } catch (err) {
      r.error = String(err).slice(0, 300);
    }
    out[name] = r;
    await p.close();
  }
  return out;
});

await close();
const file = await saveResults('19-asomado', { results });
console.log(JSON.stringify(results, null, 1));
console.log(file);
