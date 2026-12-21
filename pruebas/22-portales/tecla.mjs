import { startServers } from '../lib/servidor.mjs';
import { forEachEngine } from '../lib/navegadores.mjs';
const { a, close } = await startServers();
const out = await forEachEngine(async (page) => {
  const r = [];
  for (const marco of ['solid', 'solid1', 'react', 'vue', 'solid', 'solid1', 'react', 'vue'])
    for (const espera of [0, 300]) {
      await page.goto(`${a}/22-portales/index.html?marco=${marco}`);
      await page.waitForFunction(() => window.prueba);
      await page.evaluate(() => window.prueba.crear('a'));
      await page.locator('[data-prueba=texto]').click();
      await page.keyboard.type('hola');
      await page.evaluate(() => {
        window.ev = [];
        for (const t of ['keydown', 'beforeinput', 'input']) addEventListener(t, (e) => window.ev.push(`${t}>${e.target.dataset?.prueba ?? e.target.tagName}`), true);
        window.prueba.mover('b', 'moveBefore');
      });
      await page.waitForTimeout(espera);
      await page.keyboard.type('X');
      await page.waitForTimeout(100);
      r.push(`${marco} ${espera}: ` + JSON.stringify(await page.evaluate(() => ({ v: document.querySelector('[data-prueba=texto]').value, eco: document.querySelector('[data-prueba=eco]').textContent, ev: window.ev.join(' '), act: document.activeElement.dataset.prueba }))));
    }
  return r;
}, ['firefox']);
console.log(out.firefox.error ?? out.firefox.result.join('\n'));
await close();
