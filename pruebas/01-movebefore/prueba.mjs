// 01: does moveBefore() keep an iframe (same origin and cross origin) without reloading?
// Control: appendChild must be detected as a reload, or the detector is not valid.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, b, close } = await startServers();

async function estable(page) {
  // Wait until both iframes answer; a reloaded iframe needs a moment to come back.
  for (let i = 0; i < 20; i++) {
    try {
      return await page.evaluate(() => window.prueba.estado());
    } catch {
      await page.waitForTimeout(150);
    }
  }
  throw new Error('los iframes no responden');
}

async function caso(page, metodo) {
  await page.goto(`${a}/01-movebefore/index.html?b=${encodeURIComponent(b)}`);
  await page.waitForFunction(() => { const l = window.prueba.loads(); return l.mismo >= 1 && l.otro >= 1; });
  const antes = await estable(page);
  const padres = await page.evaluate((m) => window.prueba.mover(m), metodo);
  await page.waitForTimeout(800);
  const despues = await estable(page);
  const recarga = {};
  for (const k of ['mismo', 'otro']) {
    recarga[k] = {
      nonceCambia: antes[k].nonce !== despues[k].nonce,
      loadsAntes: antes.loads[k],
      loadsDespues: despues.loads[k],
      framesAntes: antes[k].frames,
      framesDespues: despues[k].frames,
      origen: despues[k].origin,
    };
  }
  return { metodo, padres, recarga };
}

const results = await forEachEngine(async (page) => {
  const soporta = await (async () => {
    await page.goto(`${a}/01-movebefore/index.html?b=${encodeURIComponent(b)}`);
    return page.evaluate(() => window.prueba.soporta());
  })();
  const control = await caso(page, 'appendChild');
  const controlDetecta = ['mismo', 'otro'].every(
    (k) => control.recarga[k].nonceCambia && control.recarga[k].loadsDespues > control.recarga[k].loadsAntes,
  );
  let move = null;
  let conserva = null;
  if (soporta) {
    move = await caso(page, 'moveBefore');
    conserva = Object.fromEntries(
      ['mismo', 'otro'].map((k) => {
        const r = move.recarga[k];
        return [k, !r.nonceCambia && r.loadsDespues === r.loadsAntes && r.framesDespues > r.framesAntes];
      }),
    );
  }
  return { soportaMoveBefore: soporta, controlDetecta, conserva, control, move };
});

await close();
const file = await saveResults('01-movebefore', { origins: { a, b }, results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  const { soportaMoveBefore, controlDetecta, conserva } = r.result;
  console.log(`${name} ${r.version}: moveBefore=${soportaMoveBefore} controlDetecta=${controlDetecta} conserva=${JSON.stringify(conserva)}`);
}
console.log('->', file);
