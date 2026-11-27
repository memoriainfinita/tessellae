// 07: what NVDA says (silent synth, read from its log) for the dock's containers,
// in a visible browser. Usage: node 07-nvda/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
// Cases: floating panel as non-modal dialog vs named region, edge panel as
// <dialog popover> opened and closed with Escape, ariaNotify, and a live region.
// Control: a button in a plain div must be spoken with no dialog or region word.
import { spawnSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
const sufijo = motor === 'firefox' ? '' : '-' + motor;
if (!dir || !log) throw new Error('uso: node 07-nvda/prueba.mjs <dir NVDA portátil> <log>');

const activar = () => spawnSync('powershell', ['-NoProfile', '-Command',
  "(New-Object -ComObject WScript.Shell).AppActivate('07 nvda')"], { encoding: 'utf8' }).stdout.trim();

const { a, close } = await startServers();
let browser;
const pasos = [];
let version;
let tieneAriaNotify;
try {
  await arrancarNvda(dir, log);
  browser = await lanzarNavegador(motor);
  version = browser.version();
  const page = await browser.newPage();
  await page.goto(`${a}/07-nvda/index.html`);
  tieneAriaNotify = await page.evaluate(() => window.prueba.tieneAriaNotify());
  activar();
  await page.waitForTimeout(2500); // let NVDA read the page on load, outside any step

  async function paso(nombre, accion) {
    const activa = activar();
    await page.waitForTimeout(300);
    const t0 = msDelDia();
    const extra = await accion();
    await page.waitForTimeout(1800);
    const t1 = msDelDia();
    pasos.push({ nombre, t0, t1, activa, foco: await page.evaluate(() => window.prueba.tieneFoco()), extra });
  }

  await paso('control', () => page.focus('#b-plano'));
  await paso('dialog', () => page.focus('#b-dialog'));
  await paso('control-2', () => page.focus('#b-plano'));
  await paso('region', () => page.focus('#b-region'));
  await paso('borde-abrir', () => page.evaluate(() => window.prueba.abrirBorde()));
  await paso('borde-escape', async () => {
    await page.keyboard.press('Escape');
    return page.evaluate(() => window.prueba.estadoBorde());
  });
  if (tieneAriaNotify) await paso('ariaNotify', () => page.evaluate(() => window.prueba.notificar('Panel moved to the right')));
  await paso('vivo', () => page.evaluate(() => window.prueba.vivo('Panel moved to the left')));
} finally {
  await browser?.close();
  pararNvda(dir);
  await close();
}

const habla = await leerHabla(log);
for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => h.texto);
const dice = (p, ...ws) => ws.every((w) => p.habla.join(' ').toLowerCase().includes(w.toLowerCase()));
const P = Object.fromEntries(pasos.map((p) => [p.nombre, p]));
const veredicto = {
  controlNombra: dice(P.control, 'Plain button'),
  controlSinRol: !dice(P.control, 'dialog') && !dice(P.control, 'region'),
  dialog: dice(P.dialog, 'Floating Inspector', 'dialog'),
  region: dice(P.region, 'Floating Mixer', 'region'),
  bordeAbre: dice(P['borde-abrir'], 'Edge Library', 'dialog'),
  bordeEscapeCierra: P['borde-escape'].extra?.abierto === false,
  bordeEscapeDevuelveFoco: P['borde-escape'].extra?.foco === 'abrir-borde',
  bordeEscapeAnuncia: dice(P['borde-escape'], 'Open edge panel'),
  ariaNotify: tieneAriaNotify ? dice(P.ariaNotify, 'moved to the right') : 'no existe',
  vivo: dice(P.vivo, 'moved to the left'),
  siempreEnPrimerPlano: pasos.every((p) => p.activa === 'True' && p.foco),
};
const file = await saveResults('07-nvda' + sufijo, { motor, navegador: version, nvda: '2026.3.1', tieneAriaNotify, veredicto, pasos });
console.log(`${motor} ${version}, NVDA 2026.3.1`);
console.log(JSON.stringify(veredicto, null, 1));
for (const p of pasos) console.log(`${p.nombre.padEnd(14)} ${JSON.stringify(p.habla)}`);
console.log('->', file);
