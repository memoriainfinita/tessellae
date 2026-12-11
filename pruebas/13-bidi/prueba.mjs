// 13: what NVDA (silent synth, read from its log) receives for an Arabic panel
// name inside an English sentence: in aria-label (bare and wrapped in FSI/PDI),
// via aria-labelledby to dir="auto" elements (with and without lang="ar"), as
// button content, in ariaNotify and in a live region.
// Measures: Arabic text present, FSI/PDI present in what NVDA speaks, language
// change commands. Controls: the plain button must be spoken (or the run does
// not count); the lang="ar" paragraph read on load must yield a language change
// (or language switching is not measurable with this setup).
// Usage: node 13-bidi/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
import { spawnSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
if (!dir || !log) throw new Error('uso: node 13-bidi/prueba.mjs <dir NVDA portátil> <log> [firefox|chrome]');

const NOMBRE = 'مكتبة الأصوات';
const activar = () => spawnSync('powershell', ['-NoProfile', '-Command',
  "(New-Object -ComObject WScript.Shell).AppActivate('13 bidi')"], { encoding: 'utf8' }).stdout.trim();

// Button names as Chrome's accessibility tree computes them.
async function nombresChrome(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  return nodes
    .filter((n) => !n.ignored && n.role?.value === 'button')
    .map((n) => n.name?.value ?? '');
}

const { a, close } = await startServers();
let browser;
const pasos = [];
let version;
let tieneAriaNotify;
let nombresPagina;
let nombresAx = null;
try {
  await arrancarNvda(dir, log);
  browser = await lanzarNavegador(motor);
  version = browser.version();
  const page = await browser.newPage();
  await page.goto(`${a}/13-bidi/index.html`);
  tieneAriaNotify = await page.evaluate(() => window.prueba.tieneAriaNotify());
  nombresPagina = await page.evaluate(() => window.prueba.nombres());
  if (motor === 'chrome') nombresAx = await nombresChrome(page);
  activar();
  await page.waitForTimeout(2500);

  async function paso(nombre, accion, espera = 1800) {
    const activa = activar();
    await page.waitForTimeout(300);
    const t0 = msDelDia();
    const extra = await accion();
    await page.waitForTimeout(espera);
    const t1 = msDelDia();
    pasos.push({ nombre, t0, t1, activa, foco: await page.evaluate(() => window.prueba.tieneFoco()), extra });
  }

  // Reload with the window already in front: NVDA reads the document in browse mode.
  await paso('carga', () => page.reload(), 4000);
  await paso('control', () => page.focus('#b-plano'));
  for (const id of ['n-crudo', 'n-fsi', 'n-auto', 'n-lang', 'n-contenido']) {
    await paso(id, () => page.focus('#' + id));
  }
  await paso('control-2', () => page.focus('#b-plano'));
  if (tieneAriaNotify) {
    for (const k of ['crudo', 'fsi']) await paso('notify-' + k, () => page.evaluate((c) => window.prueba.notificar(c), k));
  }
  for (const k of ['crudo', 'fsi', 'marcado']) {
    await page.evaluate(() => window.prueba.limpiarVivo());
    await page.waitForTimeout(300);
    await paso('vivo-' + k, () => page.evaluate((c) => window.prueba.vivo(c), k));
  }
} finally {
  await browser?.close();
  pararNvda(dir);
  await close();
}

const habla = await leerHabla(log);
for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => h.texto);
const todo = (p) => p.habla.join(' ');
const medir = (p) => {
  const t = todo(p);
  return {
    arabe: t.includes(NOMBRE),
    // The log line is a Python repr: format characters come escaped.
    fsiPdi: /\\u2068|\\u2069|⁨|⁩/.test(t),
    cambioIdioma: /LangChangeCommand\s*\(\s*'ar/.test(t),
    otrosIdioma: [...t.matchAll(/LangChangeCommand\s*\(\s*'([^']*)'/g)].map((m) => m[1]),
  };
};
const P = Object.fromEntries(pasos.map((p) => [p.nombre, p]));
const veredicto = {
  controlNombra: todo(P.control).includes('Plain button') && todo(P['control-2']).includes('Plain button'),
  controlIdioma: medir(P.carga),
  siempreEnPrimerPlano: pasos.every((p) => p.activa === 'True' && p.foco),
  casos: Object.fromEntries(pasos.filter((p) => !['carga', 'control', 'control-2'].includes(p.nombre)).map((p) => [p.nombre, medir(p)])),
};
const sufijo = motor === 'firefox' ? '' : '-' + motor;
const file = await saveResults('13-bidi' + sufijo, {
  motor, navegador: version, nvda: '2026.3.1', tieneAriaNotify, nombresPagina, nombresAx, veredicto, pasos,
});
console.log(`${motor} ${version}, NVDA 2026.3.1`);
console.log(JSON.stringify(veredicto, null, 1));
for (const p of pasos) console.log(`${p.nombre.padEnd(14)} ${JSON.stringify(p.habla)}`);
if (nombresAx) console.log('AX', JSON.stringify(nombresAx));
console.log('->', file);
