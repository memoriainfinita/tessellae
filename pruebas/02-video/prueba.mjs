// 02: a playing <video> moved inside the same document.
// Pass = not paused, currentTime advanced with the wall clock, no emptied/loadstart/pause.
// The appendChild run is the control: if it does not interrupt playback either,
// a moveBefore pass proves nothing for video in the same document.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();

function sigue(m) {
  return !m.paused && m.avance > m.reloj * 0.7 && !m.eventos.some((e) => ['emptied', 'loadstart', 'pause', 'abort'].includes(e));
}

async function caso(page, metodo) {
  await page.goto(`${a}/02-video/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.prueba.listo(), null, { timeout: 10000 });
  const marca = await page.evaluate(() => window.prueba.marca());
  await page.evaluate((m) => window.prueba.mover(m), metodo);
  await page.waitForTimeout(1500);
  const medida = await page.evaluate((mk) => window.prueba.medir(mk), marca);
  return { metodo, ...medida, sigue: sigue(medida) };
}

const results = await forEachEngine(async (page) => {
  await page.goto(`${a}/02-video/index.html`, { waitUntil: 'domcontentloaded' });
  const soporta = await page.evaluate(() => window.prueba.soporta());
  const fuente = await page.evaluate(() => window.prueba.fuente());
  const control = await caso(page, 'appendChild');
  const move = soporta ? await caso(page, 'moveBefore') : null;
  return { soportaMoveBefore: soporta, fuente, control, move };
});

await close();
const file = await saveResults('02-video', { results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  const { control, move } = r.result;
  const fmt = (c) => c && `${c.metodo} sigue=${c.sigue} paused=${c.paused} avance=${c.avance.toFixed(2)}/${c.reloj.toFixed(2)} eventos=[${c.eventos}]`;
  console.log(`${name} ${r.version}: ${fmt(control)} | ${fmt(move) ?? 'sin moveBefore'}`);
}
console.log('->', file);
