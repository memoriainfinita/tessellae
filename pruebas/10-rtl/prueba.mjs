// 10: what the browser mirrors on its own under dir="rtl", and what the dock must
// handle itself. Control: every measure is also taken in LTR; a property only counts
// as mirrored if the RTL value differs from the LTR one in the expected way.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();

async function medir(page, dir) {
  await page.goto(`${a}/10-rtl/index.html?dir=${dir}`);
  const r = await page.evaluate(() => window.medir());
  // Keyboard on the range: focus, ArrowRight twice.
  await page.focus('#rango');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  r.rango.trasDerecha = Number(await page.inputValue('#rango'));
  // Pointer: click near the visual right end of the range.
  const box = await page.locator('#rango').boundingBox();
  await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2);
  r.rango.clicDerecha = Number(await page.inputValue('#rango'));
  return r;
}

const results = await forEachEngine(async (page) => {
  const ltr = await medir(page, 'ltr');
  const rtl = await medir(page, 'rtl');
  const v = {
    flexEspeja: ltr.fija.inicio < ltr.fija.fin && rtl.fija.inicio > rtl.fija.fin,
    gridEspeja: ltr.rejilla.g1 < ltr.rejilla.g3 && rtl.rejilla.g1 > rtl.rejilla.g3,
    insetInlineEnd: { ltr: ltr.borde, rtl: rtl.borde, espeja: ltr.borde === 480 && rtl.borde === 0 },
    pestanasInicioVisible: rtl.pestanas.scrollInicio === 0 && rtl.pestanas.tab1 > 0,
    scrollLeftAlFinal: { ltr: ltr.pestanas.scrollTrasUltima, rtl: rtl.pestanas.scrollTrasUltima, max: rtl.pestanas.maxScroll },
    scrollLeftNegativoEnRtl: rtl.pestanas.scrollTrasUltima === -rtl.pestanas.maxScroll,
    barraVertical: rtl.barraAncho === 0 ? 'superpuesta, no medible' : { ancho: rtl.barraAncho, izquierdaEnRtl: !ltr.barraIzquierda && rtl.barraIzquierda },
    dirAuto: { ltrPagina: ltr.autoDir, rtlPagina: rtl.autoDir },
    pseudoDir: ltr.pseudoDir,
    rangoFlechaDerecha: { ltr: ltr.rango.trasDerecha - 50, rtl: rtl.rango.trasDerecha - 50 },
    rangoClicDerecha: { ltr: ltr.rango.clicDerecha, rtl: rtl.rango.clicDerecha },
    topLayerHereda: rtl.topLayer.popover === 'rtl' && rtl.topLayer.dialogModal === 'rtl',
    anclaje: { soportado: rtl.anclaje.soportado, ltrALaDerecha: ltr.anclaje.ladoDerecho, rtlALaIzquierda: rtl.anclaje.x < rtl.anclaje.anclaX },
  };
  return { veredicto: v, ltr, rtl };
});

await close();
const file = await saveResults('10-rtl', { results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  console.log(`${name} ${r.version}`);
  for (const [k, val] of Object.entries(r.result.veredicto)) console.log(`  ${k.padEnd(28)} ${JSON.stringify(val)}`);
}
console.log('->', file);
