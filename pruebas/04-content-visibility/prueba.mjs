// 04: what content-visibility: hidden does to a running iframe (same and cross origin)
// and a playing video, compared with visible, visibility: hidden and display: none.
// The visible run is the reference: the rAF counter must tick there, or the detector is not valid.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, b, close } = await startServers();
const URL_ = `${a}/04-content-visibility/index.html?b=${encodeURIComponent(b)}`;
const MODOS = [['visible', ''], ['content-visibility', 'oculta-cv'], ['visibility', 'oculta-vis'], ['display-none', 'oculta-dn']];

const results = await forEachEngine(async (page) => {
  const out = {};
  for (const [nombre, clase] of MODOS) {
    await page.goto(URL_, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.prueba.listo(), null, { timeout: 10000 });
    await page.waitForTimeout(500);
    await page.evaluate((c) => window.prueba.ocultar(c), clase);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => window.prueba.marca());
    await page.waitForTimeout(2000);
    out[nombre] = await page.evaluate((mk) => window.prueba.medir(mk), m);
  }
  // Firefox pauses a hidden video only when it started with the autoplay attribute
  // (allowed by the spec) and resumes it when shown. Recorded as its own case.
  await page.goto(`${URL_}&autoplay=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.prueba.listo(), null, { timeout: 10000 });
  await page.evaluate(() => window.prueba.ocultar('oculta-cv'));
  await page.waitForTimeout(1500);
  const oculto = await page.evaluate(() => window.prueba.estadoVideo());
  await page.evaluate(() => window.prueba.ocultar(''));
  await page.waitForTimeout(1500);
  const visible = await page.evaluate(() => window.prueba.estadoVideo());
  const autoplay = { oculto, visible, pausaOculto: oculto.paused, reanuda: !visible.paused && visible.ct > oculto.ct + 0.5 };
  return { referenciaValida: out.visible.fpsMismo > 20 && out.visible.fpsOtro > 20, modos: out, autoplay };
});

await close();
const file = await saveResults('04-content-visibility', { results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  console.log(`${name} ${r.version}: referencia=${r.result.referenciaValida}`);
  for (const [modo, x] of Object.entries(r.result.modos)) {
    console.log(`  ${modo.padEnd(19)} fps mismo=${x.fpsMismo.toFixed(0)} otro=${x.fpsOtro.toFixed(0)} video avance=${x.videoAvance.toFixed(2)}/${x.reloj.toFixed(2)} paused=${x.videoPaused} pausas=${x.pausas}`);
  }
}
for (const [name, r] of Object.entries(results)) {
  if (r.result) console.log(`${name} autoplay oculto: pausa=${r.result.autoplay.pausaOculto} reanuda=${r.result.autoplay.reanuda}`);
}
console.log('->', file);
