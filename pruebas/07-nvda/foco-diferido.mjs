// 07c: does NVDA's stale "expanded" after Escape go away?
// nativo: <dialog popover> with popovertarget, focus restored by the browser.
// div-0 / div-150 / div-500: a hidden div closed by the page, which sets
// aria-expanded="false" and returns focus after 0, 150 or 500 ms.
// After each Escape: focus the plain button, then the opener again 2 s later.
// Usage: node 07-nvda/foco-diferido.mjs <portable NVDA dir> <log path>
import { firefox } from 'playwright';
import { spawnSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, leerHabla, msDelDia } from '../lib/nvda.mjs';

const [dir, log] = process.argv.slice(2);
if (!dir || !log) throw new Error('uso: node 07-nvda/foco-diferido.mjs <dir NVDA portátil> <log>');
const activar = () => spawnSync('powershell', ['-NoProfile', '-Command',
  "(New-Object -ComObject WScript.Shell).AppActivate('07 nvda')"], { encoding: 'utf8' }).stdout.trim();

const VARIANTES = {
  nativo: { abrir: () => window.prueba.abrirBorde(), estado: () => window.prueba.estadoBorde(), boton: '#abrir-borde' },
  'div-0': { ms: 0 },
  'div-150': { ms: 150 },
  'div-500': { ms: 500 },
};

const { a, close } = await startServers();
let browser;
const pasos = [];
let version;
try {
  await arrancarNvda(dir, log);
  browser = await firefox.launch({
    headless: false,
    firefoxUserPrefs: { 'media.volume_scale': '0.0', 'accessibility.force_disabled': 0 },
  });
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
    for (const [variante, v] of Object.entries(VARIANTES)) {
      const esDiv = variante !== 'nativo';
      const boton = esDiv ? '#abrir-borde3' : v.boton;
      await paso(ronda, variante, 'mixer', () => page.focus('#b-region'));
      await paso(ronda, variante, 'abrir', () => esDiv
        ? page.evaluate((ms) => window.prueba.abrirBorde3(ms), v.ms)
        : page.evaluate(v.abrir));
      await paso(ronda, variante, 'escape', async () => {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(700);
        return page.evaluate(esDiv ? () => window.prueba.estadoBorde3() : v.estado);
      });
      await paso(ronda, variante, 'plano', () => page.focus('#b-plano'));
      await paso(ronda, variante, 'reenfocar', () => page.focus(boton));
    }
  }
} finally {
  await browser?.close();
  pararNvda(dir);
  await close();
}

const habla = await leerHabla(log);
for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => `+${h.ms - p.t0}ms ${h.texto.trim()}`);
const file = await saveResults('07-nvda-foco-diferido', { firefox: version, nvda: '2026.3.1', pasos });
console.log(`firefox ${version}, NVDA 2026.3.1`);
for (const p of pasos.filter((x) => x.nombre === 'escape' || x.nombre === 'reenfocar')) {
  console.log(`ronda ${p.ronda} ${p.variante.padEnd(8)} ${p.nombre.padEnd(9)} ${p.extra ? 'dom=' + JSON.stringify(p.extra) : ''} activa=${p.activa} foco=${p.foco}`);
  for (const h of p.habla) console.log(`    ${h}`);
}
console.log('->', file);
