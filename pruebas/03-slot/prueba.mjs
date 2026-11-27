// 03: content moved by changing its slot assignment (it never leaves the document
// or its parent). Hypothesis: the iframe does not reload, even without moveBefore.
// Control: re-inserting the iframe with appendChild must be detected as a reload.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, b, close } = await startServers();
const URL_ = `${a}/03-slot/index.html?b=${encodeURIComponent(b)}`;

async function estable(page) {
  for (let i = 0; i < 20; i++) {
    try { return await page.evaluate(() => window.prueba.estado()); } catch { await page.waitForTimeout(150); }
  }
  throw new Error('los iframes no responden');
}

async function caso(page, metodo) {
  await page.goto(URL_);
  await page.waitForFunction(() => { const l = window.prueba.loads(); return l.mismo >= 1 && l.otro >= 1; });
  const antes = await estable(page);
  const sitioAntes = await page.evaluate(() => window.prueba.sitio());
  await page.evaluate((m) => window.prueba.mover(m), metodo);
  await page.waitForTimeout(800);
  const despues = await estable(page);
  const sitioDespues = await page.evaluate(() => window.prueba.sitio());
  const recarga = Object.fromEntries(['mismo', 'otro'].map((k) => [k, {
    nonceCambia: antes[k].nonce !== despues[k].nonce,
    loadsAntes: antes.loads[k],
    loadsDespues: despues.loads[k],
    framesAntes: antes[k].frames,
    framesDespues: despues[k].frames,
  }]));
  return { metodo, sitioAntes, sitioDespues, recarga };
}

const results = await forEachEngine(async (page) => {
  const control = await caso(page, 'appendChild');
  const controlDetecta = ['mismo', 'otro'].every((k) => control.recarga[k].nonceCambia);
  const slot = await caso(page, 'slot');
  const seMovio = ['mismo', 'otro'].every((k) => slot.sitioAntes[k] === 'x' && slot.sitioDespues[k] === 'y');
  const conserva = Object.fromEntries(['mismo', 'otro'].map((k) => {
    const r = slot.recarga[k];
    return [k, seMovio && !r.nonceCambia && r.loadsDespues === r.loadsAntes && r.framesDespues > r.framesAntes];
  }));
  return { controlDetecta, seMovio, conserva, control, slot };
});

await close();
const file = await saveResults('03-slot', { results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  const { controlDetecta, seMovio, conserva } = r.result;
  console.log(`${name} ${r.version}: controlDetecta=${controlDetecta} seMovio=${seMovio} conserva=${JSON.stringify(conserva)}`);
}
console.log('->', file);
