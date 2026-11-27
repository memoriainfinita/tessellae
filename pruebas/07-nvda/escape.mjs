// 07b: repeat of the Escape case on the edge panel, three rounds.
// nativo: popovertarget (browser manages the expanded state).
// manual: no popovertarget; aria-expanded set in beforetoggle, before focus returns.
// Each round first focuses the Mixer button, as in the first run, to see whether
// NVDA's "Mixer button" after Escape is its browse-mode caret coming back.
// Usage: node 07-nvda/escape.mjs <portable NVDA dir> <log path>
import { firefox } from 'playwright';
import { spawnSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, leerHabla, msDelDia } from '../lib/nvda.mjs';

const [dir, log] = process.argv.slice(2);
if (!dir || !log) throw new Error('uso: node 07-nvda/escape.mjs <dir NVDA portátil> <log>');
const activar = () => spawnSync('powershell', ['-NoProfile', '-Command',
  "(New-Object -ComObject WScript.Shell).AppActivate('07 nvda')"], { encoding: 'utf8' }).stdout.trim();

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
    await page.waitForTimeout(1800);
    pasos.push({ ronda, variante, nombre, t0, t1: msDelDia(), activa, foco: await page.evaluate(() => window.prueba.tieneFoco()), extra });
  }

  for (let ronda = 1; ronda <= 3; ronda++) {
    for (const variante of ['nativo', 'manual']) {
      const abrir = variante === 'nativo' ? 'abrirBorde' : 'abrirBorde2';
      const estado = variante === 'nativo' ? 'estadoBorde' : 'estadoBorde2';
      await paso(ronda, variante, 'mixer', () => page.focus('#b-region'));
      await paso(ronda, variante, 'abrir', () => page.evaluate((f) => window.prueba[f](), abrir));
      await paso(ronda, variante, 'escape', async () => {
        await page.keyboard.press('Escape');
        return page.evaluate((f) => window.prueba[f](), estado);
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
const file = await saveResults('07-nvda-escape', { firefox: version, nvda: '2026.3.1', pasos });
console.log(`firefox ${version}, NVDA 2026.3.1`);
for (const p of pasos.filter((x) => x.nombre === 'escape')) {
  console.log(`ronda ${p.ronda} ${p.variante.padEnd(6)} dom=${JSON.stringify(p.extra)} activa=${p.activa} foco=${p.foco}`);
  for (const h of p.habla) console.log(`    ${h}`);
}
console.log('->', file);
