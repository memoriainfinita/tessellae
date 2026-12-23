// 22: what NVDA (silent synth, read from its log) says over the dock as built,
// for what had not been heard: a mosaic grid, a dock inside a panel, a separate
// window, a panel made with an adapter, and the app and the dock speaking at
// once (MountedDock.announce). The page also records what the dock said, through
// onAnnounce: each step compares it with what NVDA said.
// Keys: «sys:» goes through the system, so NVDA's keyboard hook sees it (the
// arrows on a separator, Tab, Enter); the rest goes to the page (F6, Alt+Shift+M).
// The separate window comes last: it takes the front, and no system key follows.
// Usage:
//   node 22-lector/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
//   node 22-lector/prueba.mjs --seco   no NVDA, no window: pages only, three engines
import { strictEqual as igual, ok } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';
import { abrirTeclas } from '../lib/teclas.mjs';

const TITULO = '22 lector nvda';
const SEP = '[data-tsl="separator"]';
const TAB = (i) => `[role="tab"][data-tsl-instance="${i}"]`;

// [step, how, what the dock has to say in it (a part), where focus is after it]
const CASOS = [
  {
    caso: 'rejilla',
    pasos: [
      ['separador', { foco: SEP }, null, 'separator'],
      // Its value is not announced: NVDA reads aria-valuetext as it changes.
      ['flecha', 'sys:right', null, 'separator'],
      ['flecha-2', 'sys:right', null, 'separator'],
    ],
  },
  {
    caso: 'anidado',
    pasos: [
      ['pestana', { foco: TAB('meters') }, null, 'tab'],
      ['f6', 'F6', null, 'tab'],
      ['f6-dentro', 'F6', 'inside Timeline', 'tab'],
      ['f6-2', 'F6', null, 'tab'],
      ['f6-fuera', 'F6', 'in the main dock', 'tab'],
    ],
  },
  {
    caso: 'adaptador',
    pasos: [
      ['pestana', { foco: TAB('counter') }, null, 'tab'],
      ['menu-grupo', 'sys:tab', null, 'group-menu'],
      ['boton', 'sys:tab', null, 'button'],
    ],
  },
  {
    caso: 'juntos',
    pasos: [
      ['boton-app', { foco: '#app' }, null, 'button'],
      ['pulsar', 'sys:enter', 'Notes hidden. Draft saved', 'button'],
    ],
  },
  {
    caso: 'ventana',
    pasos: [
      ['pestana', { foco: TAB('scope') }, null, 'tab'],
      ['mover', 'Alt+Shift+M', null, 'menuitem'],
      ['ventana', 'separate-window', 'Scope in a separate window', null],
    ],
  },
];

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
  return { base: servidor.resolvedUrls.local[0] + 'pruebas/22-lector/index.html?caso=', close: () => servidor.close() };
}

const estado = (page) => page.evaluate(() => window.prueba.estado());
const dicho = (page) => page.evaluate(() => window.prueba.dicho());

// One step. `teclas` sends system keys (NVDA run); without it, the page gets them.
async function hacer(page, como, teclas) {
  if (typeof como === 'object') return page.locator(como.foco).first().focus();
  if (como === 'separate-window') {
    // From the open «Move…» menu: down to «Separate window», then Enter; the window opens.
    for (let k = 0; k < 12; k++) {
      const t = await page.evaluate(() => document.activeElement?.textContent?.trim());
      if (t === 'Separate window') break;
      await page.keyboard.press('ArrowDown');
    }
    const ventana = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    return ventana;
  }
  if (como.startsWith('sys:')) {
    const k = como.slice(4);
    if (!teclas) return page.keyboard.press({ right: 'ArrowRight', tab: 'Tab', enter: 'Enter' }[k]);
    const r = await teclas.orden(k);
    if (r !== 'ok') throw new Error(`tecla ${k}: ${r}; parado`);
    return;
  }
  return page.keyboard.press(como);
}

async function seco() {
  const { base, close } = await servir();
  try {
    const r = await forEachEngine(async (page) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(String(e)));
      const visto = [];
      for (const { caso, pasos } of CASOS) {
        await page.goto(base + caso);
        await page.waitForFunction(() => !!window.prueba && !!document.querySelector('[role="tab"]'));
        await page.waitForTimeout(300);
        await dicho(page);
        for (const [paso, como, dice, foco] of pasos) {
          const antes = (await estado(page)).valor;
          const v = await hacer(page, como, null);
          await page.waitForTimeout(300);
          const d = (await dicho(page)).join(' | ');
          if (dice) ok(d.includes(dice), `${caso} ${paso}: dijo «${d}»`);
          const e = await estado(page);
          if (foco) igual(e.foco, foco, `${caso} ${paso}`);
          if (como === 'sys:right') ok(e.valor && e.valor !== antes, `${caso} ${paso}: valor ${antes} -> ${e.valor}`);
          visto.push(`${caso} ${paso}: ${d}${e.valor ? ` [${e.valor}]` : ''}`);
          if (v && typeof v.close === 'function') await v.close();
        }
      }
      igual(errores.join('\n'), '');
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
    for (const { caso, pasos: ps } of CASOS) {
      await page.goto(base + caso);
      await page.waitForFunction(() => !!window.prueba && !!document.querySelector('[role="tab"]'));
      if ((await teclas.orden('activar')) !== 'ok') throw new Error('la ventana de la prueba no está delante');
      await page.waitForTimeout(3000); // NVDA reads the page on load, outside any step
      await dicho(page);
      for (const [paso, como, dice, foco] of ps) {
        const t0 = msDelDia();
        const v = await hacer(page, como, teclas);
        await page.waitForTimeout(2500);
        const e = await estado(page);
        pasos.push({ caso, paso, como: typeof como === 'object' ? 'foco' : como, t0, t1: msDelDia(), esperado: { dice, foco }, dicho: await dicho(page), ...e });
        if (v && typeof v.close === 'function') {
          await v.waitForTimeout(500);
          await v.close();
        } else if (como !== 'Alt+Shift+M' && (await teclas.orden('delante')) !== 'ok') {
          throw new Error(`la ventana ya no está delante tras ${caso} ${paso}; parado`);
        }
      }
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
  const oido = (p, t) => p.habla.join(' ').includes(t);
  const veredicto = {
    // Each text the dock said in a step, heard by NVDA in that step.
    dichoNoOido: pasos.flatMap((p) => p.dicho.filter((t) => !oido(p, t)).map((t) => `${p.caso} ${p.paso}: ${t}`)),
    valorNoOido: pasos.filter((p) => p.como === 'sys:right' && !(p.valor && oido(p, p.valor))).map((p) => `${p.caso} ${p.paso}: ${p.valor}`),
    focoInesperado: pasos.filter((p) => p.esperado.foco && p.foco !== p.esperado.foco).map((p) => `${p.caso} ${p.paso}: ${p.foco}`),
    juntosEnUno: pasos.filter((p) => p.caso === 'juntos' && p.paso === 'pulsar').every((p) => oido(p, 'Notes hidden') && oido(p, 'Draft saved')),
  };
  const file = await saveResults('22-lector' + (motor === 'firefox' ? '' : '-' + motor), { motor, navegador: version, nvda: '2026.3.1', veredicto, pasos });
  console.log(`${motor} ${version}`);
  console.log(JSON.stringify(veredicto, null, 1));
  for (const p of pasos) console.log(`${p.caso} ${p.paso}`.padEnd(24), JSON.stringify(p.dicho), '->', JSON.stringify(p.habla));
  console.log('->', file);
}

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
if (dir === '--seco') await seco();
else if (dir && log && ['firefox', 'chrome'].includes(motor)) await conNvda(dir, log, motor);
else throw new Error('uso: node 22-lector/prueba.mjs <dir NVDA portátil> <log> [firefox|chrome] | --seco');
