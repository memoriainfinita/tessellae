// 25: what NVDA (silent synth, read from its log) says over the dock's settings
// windows: the Layout menu, Save as with its error, My layouts with the delete
// confirmation, Preferences and the shortcut help. The page is probe 24's
// (?caso=ajustes), with the Layout button before the dock.
// Keys: «sys:» goes through the system, so NVDA's keyboard hook sees it (Tab,
// Enter, Escape, arrows); typing goes to the page.
// Each step names a text NVDA has to say in it.
// Usage:
//   node 25-ajustes/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
//   node 25-ajustes/prueba.mjs --seco   no NVDA, no window: page only, three engines
import { ok } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';
import { abrirTeclas } from '../lib/teclas.mjs';

const TITULO = '24 lector nvda';
const BOTON = '[data-tsl="layout-button"], .tsl-layout-button';

// [step, how, what NVDA has to say (a part), what the focused element is called (a part)]
// «menu:X»: from the Layout button, open its menu and go down to X (keys to the page).
const PASOS = [
  ['boton', { foco: BOTON }, 'Layout', 'Layout'],
  ['menu', 'sys:enter', 'Write', null],
  ['cerrar-menu', 'sys:escape', 'Layout', 'Layout'],
  ['guardar-como', 'menu:Save as…', 'Save layout as', null],
  ['guardar-vacio', 'sys:enter', 'Enter a name', null],
  ['escribir', 'type:Mine', null, null],
  ['guardar', 'sys:enter', null, 'Layout'],
  ['mis-disposiciones', 'menu:My layouts…', 'My layouts', null],
  ['a-borrar', 'tab-to:Delete Mine', 'Delete Mine', 'Delete Mine'],
  ['borrar', 'sys:enter', 'Delete Mine?', null],
  ['no-borrar', 'sys:escape', 'Delete Mine', null],
  ['cerrar-mis', 'sys:escape', 'Layout', 'Layout'],
  ['preferencias', 'menu:Preferences…', 'Layout preferences', null],
  ['pref-1', 'sys:tab', null, null],
  ['pref-2', 'sys:tab', null, null],
  ['pref-3', 'sys:tab', null, null],
  ['cerrar-pref', 'sys:escape', 'Layout', 'Layout'],
  ['atajos', 'menu:Keyboard shortcuts…', 'Shortcut help', null],
  ['atajos-tab', 'sys:tab', null, null],
  ['cerrar-atajos', 'sys:escape', 'Layout', 'Layout'],
];
const PULSAR = { enter: 'Enter', escape: 'Escape', tab: 'Tab', down: 'ArrowDown' };

async function servir() {
  const servidor = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    appType: 'mpa',
    resolve: { conditions: ['tessellae-source'] },
  });
  await servidor.listen();
  return { base: servidor.resolvedUrls.local[0] + 'pruebas/24-lector/index.html?caso=ajustes', close: () => servidor.close() };
}

// What is open: a menu, and the dialogs, by name.
const abierto = (page) =>
  page.evaluate(() => ({
    menu: !!document.querySelector('[role="menu"]'),
    dialogos: [...document.querySelectorAll('dialog[open]')].map((d) => d.getAttribute('aria-label') ?? d.querySelector('h2')?.textContent ?? '?'),
  }));

const nombreFoco = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().slice(0, 80);
  });

async function tecla(page, k, teclas) {
  if (!teclas) return page.keyboard.press(PULSAR[k]);
  const r = await teclas.orden(k);
  if (r !== 'ok') throw new Error(`tecla ${k}: ${r}; parado`);
}

async function hacer(page, como, teclas) {
  if (typeof como === 'object') return page.locator(como.foco).first().focus();
  if (como.startsWith('sys:')) return tecla(page, como.slice(4), teclas);
  if (como.startsWith('type:')) return page.keyboard.type(como.slice(5));
  if (como.startsWith('menu:')) {
    const label = como.slice(5);
    // Whatever an earlier Escape left open is closed first, from the page; the step records it.
    for (let k = 0; k < 3 && ((await abierto(page)).menu || (await abierto(page)).dialogos.length); k++) await page.keyboard.press('Escape');
    await page.locator(BOTON).first().focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('[role^="menuitem"]');
    for (let k = 0; k < 20 && (await nombreFoco(page)) !== label; k++) await page.keyboard.press('ArrowDown');
    if ((await nombreFoco(page)) !== label) throw new Error(`no llego a «${label}» en el menú`);
    return page.keyboard.press('Enter');
  }
  if (como.startsWith('tab-to:')) {
    const label = como.slice(7);
    for (let k = 0; k < 10 && (await nombreFoco(page)) !== label; k++) await page.keyboard.press('Tab');
    if ((await nombreFoco(page)) !== label) throw new Error(`no llego a «${label}» con Tab`);
    return;
  }
  throw new Error(`paso desconocido ${como}`);
}

async function preparar(page, base) {
  await page.goto(base);
  await page.waitForFunction(() => !!document.querySelector('.tsl-layout-button, [data-tsl="layout-button"]'));
  // A clean store: Save as starts with no layouts of one's own.
  await page.evaluate(() => indexedDB.databases?.().then((ds) => Promise.all(ds.map((d) => d.name && indexedDB.deleteDatabase(d.name)))));
}

async function seco() {
  const { base, close } = await servir();
  try {
    const r = await forEachEngine(async (page) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(String(e)));
      await preparar(page, base);
      const visto = [];
      for (const [paso, como, , foco] of PASOS) {
        await hacer(page, como, null);
        await page.waitForTimeout(300);
        const n = await nombreFoco(page);
        if (foco) ok(n.includes(foco), `${paso}: foco en «${n}»`);
        visto.push(`${paso}: ${n}`);
      }
      ok(errores.length === 0, errores.join('\n'));
      return visto;
    });
    console.log(JSON.stringify(r, null, 1));
    if (Object.values(r).some((x) => x.error)) process.exitCode = 1;
  } finally {
    await close();
  }
}

const borrarLog = (log) => rm(log, { force: true, recursive: true, maxRetries: 20, retryDelay: 250 });

async function conNvda(dir, log, motor) {
  if (spawnSync('tasklist', ['/FI', 'IMAGENAME eq nvda.exe'], { encoding: 'utf8' }).stdout.includes('nvda.exe')) {
    throw new Error('ya hay un NVDA en marcha; no se lanza otro');
  }
  const { base, close } = await servir();
  const pasos = [];
  let browser;
  let teclas;
  let version;
  let cortada = false;
  try {
    teclas = await abrirTeclas(TITULO);
    await arrancarNvda(dir, log);
    browser = await lanzarNavegador(motor);
    version = browser.version();
    const page = await browser.newPage();
    await preparar(page, base);
    if ((await teclas.orden('activar')) !== 'ok') throw new Error('la ventana de la prueba no está delante');
    await page.waitForTimeout(3000);
    for (const [paso, como, dice, foco] of PASOS) {
      const t0 = msDelDia();
      await hacer(page, como, teclas);
      await page.waitForTimeout(2500);
      pasos.push({ paso, como: typeof como === 'object' ? 'foco' : como, t0, t1: msDelDia(), dice, foco: await nombreFoco(page), esperadoFoco: foco, abierto: await abierto(page) });
      if ((await teclas.orden('delante')) !== 'ok') throw new Error(`la ventana ya no está delante tras ${paso}; parado`);
    }
  } catch (err) {
    cortada = true;
    throw err;
  } finally {
    await browser?.close();
    teclas?.cerrar();
    pararNvda(dir);
    await close();
    if (cortada) await borrarLog(log);
  }

  const habla = await leerHabla(log);
  await borrarLog(log);
  const limpia = (t) => t.replace(/LangChangeCommand \('\w+'\), |, CancellableSpeech \(still valid\)/g, '');
  for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => limpia(h.texto.trim()));
  const veredicto = {
    noOido: pasos.filter((p) => p.dice && !p.habla.join(' ').includes(p.dice)).map((p) => `${p.paso}: ${p.dice}`),
    focoInesperado: pasos.filter((p) => p.esperadoFoco && !p.foco.includes(p.esperadoFoco)).map((p) => `${p.paso}: ${p.foco}`),
    mudos: pasos.filter((p) => p.habla.length === 0).map((p) => p.paso),
  };
  const file = await saveResults('25-ajustes' + (motor === 'firefox' ? '' : '-' + motor), { motor, navegador: version, nvda: '2026.3.1', veredicto, pasos });
  console.log(`${motor} ${version}`);
  console.log(JSON.stringify(veredicto, null, 1));
  for (const p of pasos) console.log(p.paso.padEnd(18), JSON.stringify(p.abierto), JSON.stringify(p.habla));
  console.log('->', file);
}

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
if (dir === '--seco') await seco();
else if (dir && log && ['firefox', 'chrome'].includes(motor)) await conNvda(dir, log, motor);
else throw new Error('uso: node 25-ajustes/prueba.mjs <dir NVDA portátil> <log> [firefox|chrome] | --seco');
