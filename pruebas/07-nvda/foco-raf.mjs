// 07d: is one animation frame enough to avoid NVDA's stale "expanded" after Escape,
// and can the page take focus restoration away from a native popover?
// Controls (known to fail): pop-navegador (browser restores focus), div-0 (same task).
// Variants: div-t0, div-raf, div-raf2 (hidden div), pop-t0, pop-raf (native popover,
// Escape intercepted, focus moved out before hidePopover, returned later).
// Usage: node 07-nvda/foco-raf.mjs <portable NVDA dir> <log path> [firefox|chrome]
import { spawnSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
const sufijo = motor === 'firefox' ? '' : '-' + motor;
if (!dir || !log) throw new Error('uso: node 07-nvda/foco-raf.mjs <dir NVDA portátil> <log>');
const activar = () => spawnSync('powershell', ['-NoProfile', '-Command',
  "(New-Object -ComObject WScript.Shell).AppActivate('07 nvda')"], { encoding: 'utf8' }).stdout.trim();

const VARIANTES = [
  ['pop-navegador', 'pop', 'navegador'],
  ['div-0', 'div', 0],
  ['div-t0', 'div', 't0'],
  ['div-raf', 'div', 'raf'],
  ['div-raf2', 'div', 'raf2'],
  ['pop-t0', 'pop', 't0'],
  ['pop-raf', 'pop', 'raf'],
  ['pop-150', 'pop', 150],
];

const { a, close } = await startServers();
let browser;
const pasos = [];
let version;
try {
  await arrancarNvda(dir, log);
  browser = await lanzarNavegador(motor);
  version = browser.version();
  const page = await browser.newPage();
  await page.goto(`${a}/07-nvda/index.html`);
  activar();
  await page.waitForTimeout(2500);

  async function paso(ronda, variante, nombre, accion) {
    const activa = activar();
    await page.waitForTimeout(300);
    const t0 = msDelDia();
    const extra = await accion();
    await page.waitForTimeout(2000);
    pasos.push({ ronda, variante, nombre, t0, t1: msDelDia(), activa, foco: await page.evaluate(() => window.prueba.tieneFoco()), extra });
  }

  for (let ronda = 1; ronda <= 2; ronda++) {
    for (const [variante, tipo, cuando] of VARIANTES) {
      await paso(ronda, variante, 'mixer', () => page.focus('#b-region'));
      await paso(ronda, variante, 'abrir', () => tipo === 'div'
        ? page.evaluate((c) => window.prueba.abrirBorde3(c), cuando)
        : page.evaluate((c) => { window.prueba.modoBorde(c); return window.prueba.abrirBorde(); }, cuando));
      await paso(ronda, variante, 'escape', async () => {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(700);
        return page.evaluate((t) => (t === 'div' ? window.prueba.estadoBorde3() : window.prueba.estadoBorde()), tipo);
      });
    }
  }
} finally {
  await browser?.close();
  pararNvda(dir);
  await close();
}

const habla = await leerHabla(log);
for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => `+${h.ms - p.t0}ms ${h.texto.trim()}`);
const file = await saveResults('07-nvda-foco-raf' + sufijo, { motor, navegador: version, nvda: '2026.3.1', pasos });
console.log(`${motor} ${version}, NVDA 2026.3.1`);
for (const p of pasos.filter((x) => x.nombre === 'escape')) {
  console.log(`ronda ${p.ronda} ${p.variante.padEnd(13)} dom=${JSON.stringify(p.extra)} activa=${p.activa} foco=${p.foco}`);
  for (const h of p.habla) console.log(`    ${h}`);
}
console.log('->', file);
