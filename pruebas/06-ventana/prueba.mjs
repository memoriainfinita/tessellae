// 06: content moved into a separate window (another document) and back.
// Hypotheses: moveBefore throws across documents; iframes reload when adopted;
// framework components may or may not keep handling events in the other document.
// Controls: a same-document appendChild must reload the iframes (detector valid);
// a paused video must show no progress (video detector valid).
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const MARCOS = ['react', 'preact', 'vue', 'svelte', 'solid', 'angular'];
const { a, b, close } = await startServers();
const URL_ = `${a}/06-ventana/index.html?b=${encodeURIComponent(b)}`;

async function leer(loc, esperado) {
  const t0 = Date.now();
  let v = await loc.textContent();
  while (!esperado(v) && Date.now() - t0 < 2000) { await loc.page().waitForTimeout(50); v = await loc.textContent(); }
  return v;
}

async function iframesEstables(page) {
  await page.waitForTimeout(600);
  for (let i = 0; i < 20; i++) {
    try { return await page.evaluate(() => window.prueba.iframes()); } catch { await page.waitForTimeout(150); }
  }
  return null;
}

function recarga(antes, despues) {
  if (!antes || !despues) return null;
  return Object.fromEntries(['mismo', 'otro'].map((k) => [k, antes[k].nonce !== despues[k].nonce]));
}

async function video(page, ms = 1500) {
  const m = await page.evaluate(() => window.prueba.video.marca());
  await page.waitForTimeout(ms);
  return page.evaluate((x) => window.prueba.video.medir(x), m);
}

// Click "sumar" and type into the input, in whichever page now holds the host.
async function usar(pg, marco, cuentaEsperada, letra) {
  const host = pg.locator(`[data-marco="${marco}"]`);
  const q = (k) => host.locator(`[data-prueba="${k}"]`);
  await q('sumar').click();
  const cuenta = await leer(q('cuenta'), (v) => v === String(cuentaEsperada));
  await q('texto').click();
  await pg.keyboard.press('End');
  await pg.keyboard.type(letra);
  const valor = await q('texto').inputValue();
  const eco = await leer(q('eco'), (v) => v.endsWith(letra));
  return { cuenta, valor, eco, clic: cuenta === String(cuentaEsperada), teclado: eco.endsWith(letra) };
}

const results = await forEachEngine(async (page, { context }) => {
  const consola = [];
  const escuchar = (p, donde) => {
    p.on('console', (m) => { if (m.type() === 'error') consola.push(`${donde}: ${m.text()}`); });
    p.on('response', (r) => { if (r.status() >= 400) consola.push(`${donde}: ${r.status()} ${new URL(r.url()).pathname}`); });
  };
  escuchar(page, 'principal');
  await page.goto(URL_);
  await page.waitForFunction(() => window.prueba?.listo);
  await page.waitForFunction(() => { const l = window.prueba.loads(); return l.mismo >= 1 && l.otro >= 1; });

  // Prior state in every framework: cuenta 1, texto "a".
  const inicio = {};
  for (const m of MARCOS) inicio[m] = await usar(page, m, 1, 'a');

  // Control 1: same-document appendChild reloads the iframes.
  const i0 = await iframesEstables(page);
  await page.evaluate(() => window.prueba.mover('b', true));
  const i1 = await iframesEstables(page);
  const controlIframe = recarga(i0, i1);

  // Control 2: a paused video shows no progress.
  await page.evaluate(() => window.prueba.video.pausar());
  const controlVideo = await video(page, 800);
  const reanuda = await page.evaluate(() => window.prueba.video.reanudar());
  const videoAntes = await video(page);

  // Open the window with a real click (user activation).
  const [popup] = await Promise.all([context.waitForEvent('page'), page.click('#abrir')]);
  escuchar(popup, 'ventana');
  await page.waitForFunction(() => window.prueba.ventanaLista());

  const iAntesVentana = await iframesEstables(page);
  const aVentana = await page.evaluate(() => window.prueba.mover('ventana'));
  const iVentana = await iframesEstables(page);
  const videoVentana = await video(page);
  const reanudaVentana = videoVentana.paused ? await page.evaluate(() => window.prueba.video.reanudar()) : null;
  const videoVentanaTrasPlay = videoVentana.paused ? await video(page) : null;
  const enVentana = {};
  for (const m of MARCOS) enVentana[m] = await usar(popup, m, 2, 'b');

  const aPrincipal = await page.evaluate(() => window.prueba.mover('principal'));
  const iVuelta = await iframesEstables(page);
  const videoVuelta = await video(page);
  const deVuelta = {};
  for (const m of MARCOS) deVuelta[m] = await usar(page, m, 3, 'c');

  const errores = [...consola, ...(await page.evaluate(() => window.prueba.errores()))];
  return {
    controles: {
      iframeRecargaEnMismoDocumento: controlIframe,
      videoPausadoAvance: controlVideo.avance,
      videoPausadoDetectado: controlVideo.paused && Math.abs(controlVideo.avance) < 0.05,
      reanuda,
    },
    inicio,
    videoAntes,
    ventana: {
      movimiento: aVentana,
      iframeRecarga: recarga(iAntesVentana, iVentana),
      iframeResponde: !!iVentana,
      video: videoVentana,
      reanudaVentana,
      videoVentanaTrasPlay,
      marcos: enVentana,
    },
    vuelta: {
      movimiento: aPrincipal,
      iframeRecarga: recarga(iVentana, iVuelta),
      video: videoVuelta,
      marcos: deVuelta,
    },
    errores,
  };
});

await close();
const file = await saveResults('06-ventana', { results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  const x = r.result;
  console.log(`${name} ${r.version}`);
  console.log(`  controles ${JSON.stringify(x.controles)}`);
  console.log(`  moveBefore a ventana: ${JSON.stringify(Object.fromEntries(Object.entries(x.ventana.movimiento).map(([k, v]) => [k, v.moveBefore])))}`);
  console.log(`  iframe recarga: ventana ${JSON.stringify(x.ventana.iframeRecarga)} vuelta ${JSON.stringify(x.vuelta.iframeRecarga)}`);
  const vv = (v) => v && `paused=${v.paused} avance=${v.avance.toFixed(2)}/${v.reloj.toFixed(2)} ev=${v.eventos.join(',')}`;
  console.log(`  video antes: ${vv(x.videoAntes)}`);
  console.log(`  video ventana: ${vv(x.ventana.video)} | play()=${x.ventana.reanudaVentana} -> ${vv(x.ventana.videoVentanaTrasPlay)}`);
  console.log(`  video vuelta: ${vv(x.vuelta.video)}`);
  for (const m of MARCOS) {
    const w = x.ventana.marcos[m];
    const d = x.vuelta.marcos[m];
    console.log(`  ${m.padEnd(8)} ventana clic=${w.clic} teclado=${w.teclado} (${w.cuenta}/${w.eco}) | vuelta clic=${d.clic} teclado=${d.teclado} (${d.cuenta}/${d.eco})`);
  }
  console.log(`  errores: ${x.errores.length} ${x.errores.slice(0, 5).join(' | ')}`);
}
console.log('->', file);
