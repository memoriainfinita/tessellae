// 05: one host node per framework, mounted by the framework, moved by the dock.
// Hypothesis: moving the host with moveBefore keeps component state, focus and caret,
// and the component keeps reacting afterwards. Control: appendChild must lose focus.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const MARCOS = ['react', 'preact', 'vue', 'svelte', 'solid', 'angular'];
const { a, close } = await startServers();
const URL_ = `${a}/05-marcos/index.html`;

// Frameworks may render asynchronously (Angular zoneless schedules change detection):
// poll up to 2 s for the expected text, then report whatever is there.
async function leer(loc, esperado) {
  const t0 = Date.now();
  let v = await loc.textContent();
  while (!esperado(v) && Date.now() - t0 < 2000) { await loc.page().waitForTimeout(50); v = await loc.textContent(); }
  return v;
}

async function caso(page, marco, metodo) {
  const consola = [];
  const onMsg = (m) => { if (m.type() === 'error') consola.push(m.text()); };
  page.on('console', onMsg);
  await page.goto(URL_);
  await page.waitForFunction(() => window.prueba?.listo);
  const host = page.locator(`[data-marco="${marco}"]`);
  const q = (k) => host.locator(`[data-prueba="${k}"]`);
  for (let i = 0; i < 3; i++) await q('sumar').click();
  await q('texto').click();
  await page.keyboard.type('hola');
  await page.keyboard.press('ArrowLeft');
  const antes = {
    cuenta: await q('cuenta').textContent(),
    eco: await q('eco').textContent(),
    foco: await page.evaluate(() => window.prueba.foco()),
  };
  const destino = await page.evaluate(([m, met]) => window.prueba.mover(m, met), [marco, metodo]);
  const despues = {
    destino,
    valor: await q('texto').inputValue(),
    cuenta: await q('cuenta').textContent(),
    foco: await page.evaluate(() => window.prueba.foco()),
  };
  // Typing without clicking: it only reaches the input if focus survived the move.
  await page.keyboard.type('X');
  despues.ecoTrasTeclear = await leer(q('eco'), (v) => v.endsWith('X'));
  await q('sumar').click();
  despues.cuentaTrasClic = await leer(q('cuenta'), (v) => v === '4');
  await q('texto').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  despues.ecoTrasReenfocar = await leer(q('eco'), (v) => v.endsWith('!'));
  page.off('console', onMsg);
  const errores = [...consola, ...(await page.evaluate(() => window.prueba.errores()))];
  const focoConservado = despues.foco?.marco === marco && despues.foco?.prueba === 'texto';
  return {
    metodo,
    antes,
    despues,
    errores,
    estadoConservado: despues.cuenta === '3' && despues.valor === 'hola',
    focoConservado,
    caretConservado: focoConservado && despues.foco.caret === antes.foco?.caret,
    sigueReaccionando: despues.cuentaTrasClic === '4' && despues.ecoTrasReenfocar?.endsWith('!'),
  };
}

const results = await forEachEngine(async (page) => {
  await page.goto(URL_);
  await page.waitForFunction(() => window.prueba?.listo);
  const tieneMoveBefore = await page.evaluate(() => window.prueba.tieneMoveBefore());
  const out = { tieneMoveBefore, marcos: {} };
  for (const m of MARCOS) {
    const control = await caso(page, m, 'appendChild');
    const mb = tieneMoveBefore ? await caso(page, m, 'moveBefore') : null;
    out.marcos[m] = { control, moveBefore: mb };
  }
  return out;
});

await close();
const file = await saveResults('05-marcos', { results });
const s = (c) => c ? `estado=${c.estadoConservado} foco=${c.focoConservado} caret=${c.caretConservado} reacciona=${c.sigueReaccionando} err=${c.errores.length}` : 'n/a';
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  console.log(`${name} ${r.version}: moveBefore=${r.result.tieneMoveBefore}`);
  for (const [m, c] of Object.entries(r.result.marcos)) {
    console.log(`  ${m.padEnd(8)} control: ${s(c.control)}`);
    console.log(`  ${''.padEnd(8)} moveBef: ${s(c.moveBefore)}`);
  }
}
console.log('->', file);
