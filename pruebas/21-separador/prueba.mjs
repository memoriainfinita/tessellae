// 21: ways for the arrow keys to reach the dock's separator with NVDA, which
// leaves it in browse mode (test 20). Silent synth, read from its log; keys go
// through the system, so NVDA's keyboard hook sees them.
//   dock         the real dock: arrows as they come, then its menu button
//   dock-foco    the real dock: focus mode switched on by hand (NVDA+Space)
//   separator    control, a copy as built: the arrows must not arrive
//   slider       the copy with role="slider"
//   toolbar      the copy inside a role="toolbar"
// Usage:
//   node 21-separador/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
//   node 21-separador/prueba.mjs --seco   no NVDA, no window: pages only, three engines
import { strictEqual as igual, deepStrictEqual as iguales, ok } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';
import { abrirTeclas } from '../lib/teclas.mjs';

const TITULO = '21 separador nvda';
const RONDAS = 2;
const SEP = '[data-tsl="separator"]';

// [step, key or null for focus from script, where focus is after it]
const COPIA = [
  ['separador', 'tab', 'separator'],
  ['flecha', 'right', 'separator'],
  ['flecha-2', 'right', 'separator'],
  ['fin', 'end', 'separator'],
  ['intro-pliega', 'enter', 'separator'],
  ['intro-despliega', 'enter', 'separator'],
  ['boton-menu', 'tab', 'separator-menu'],
  ['pestana-2', 'tab', 'tab'],
];
const CASOS = [
  {
    caso: 'dock',
    pagina: 'dock.html',
    pasos: [
      ['separador', null, 'separator'],
      ['flecha', 'right', 'separator'],
      ['intro', 'enter', 'separator'],
      // If the first one collapsed the group, this one opens it again.
      ['intro-2', 'enter', 'separator'],
      // Focus back on the separator: the steps before may have moved NVDA's cursor.
      ['pestana', 'pestana', 'tab'],
      ['separador-2', null, 'separator'],
      ['boton-menu', 'tab', 'separator-menu'],
      ['abrir-menu', 'enter', 'menuitem'],
      ['mas-grande', 'enter', 'menuitem'],
      ['mas-pequeno', 'down', 'menuitem'],
      ['cerrar-menu', 'escape', 'separator-menu'],
    ],
  },
  {
    caso: 'dock-foco',
    pagina: 'dock.html',
    pasos: [
      ['separador', null, 'separator'],
      ['modo-foco', 'nvda-espacio', 'separator'],
      ['flecha', 'right', 'separator'],
      ['flecha-2', 'right', 'separator'],
      ['fin', 'end', 'separator'],
      ['intro-pliega', 'enter', 'separator'],
      ['intro-despliega', 'enter', 'separator'],
      ['boton-menu', 'tab', 'separator-menu'],
    ],
  },
  { caso: 'separator', pagina: 'index.html?variante=separator', pasos: COPIA },
  { caso: 'slider', pagina: 'index.html?variante=slider', pasos: COPIA },
  { caso: 'toolbar', pagina: 'index.html?variante=toolbar', pasos: COPIA },
];
// Keys a separator answers to: each one has to change its value.
const CAMBIAN = { right: 'ArrowRight', end: 'End', enter: 'Enter' };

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
  return { base: servidor.resolvedUrls.local[0] + 'pruebas/21-separador/', close: () => servidor.close() };
}

const abrir = async (page, url) => {
  await page.goto(url);
  await page.waitForFunction((s) => !!window.prueba && !!document.querySelector(s), SEP);
};
const enfocar = (page, que) => page.locator(que === 'pestana' ? '[role="tab"]' : SEP).first().focus();
const estado = (page) => page.evaluate(() => window.prueba.estado());

// Each key is tried from the place its case describes. If the key before left
// focus elsewhere, put it back: a Tab or an Enter from an unplanned place can
// leave the page for the browser's own buttons. Returns whether it moved.
async function recolocar(page, previo) {
  if ((await estado(page)).foco === previo) return false;
  if (previo === 'menuitem') throw new Error('el menú no está abierto; parado sin enviar la tecla');
  const donde = { separator: SEP, 'separator-menu': '[data-tsl="separator-menu"]', tab: '[role="tab"]' }[previo];
  await page.locator(donde).first().evaluate((el) => el.focus());
  await page.waitForTimeout(150);
  igual((await estado(page)).foco, previo, 'recolocar el foco');
  return true;
}

async function seco() {
  const { base, close } = await servir();
  const PULSAR = { tab: 'Tab', right: 'ArrowRight', end: 'End', enter: 'Enter', down: 'ArrowDown', escape: 'Escape' };
  try {
    const r = await forEachEngine(async (page) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(String(e)));
      const visto = {};
      for (const { caso, pagina, pasos } of CASOS) {
        await abrir(page, base + pagina);
        await enfocar(page, 'pestana');
        let valor = (await estado(page)).valor;
        visto[caso] = [valor];
        // The guard itself: from the wrong place it moves focus, then it does not.
        igual(await recolocar(page, 'separator'), true);
        igual(await recolocar(page, 'separator'), false);
        igual(await recolocar(page, 'tab'), true);
        let previo = 'tab';
        for (const [paso, tecla, foco] of pasos) {
          igual(await recolocar(page, previo), false, `${caso} antes de ${paso}`);
          previo = foco;
          if (tecla === 'nvda-espacio') continue;
          if (tecla === null || tecla === 'pestana') await enfocar(page, tecla ?? 'separador');
          else await page.keyboard.press(PULSAR[tecla]);
          // The dock moves focus after a painted frame.
          await page.waitForTimeout(150);
          const e = await estado(page);
          igual(e.foco, foco, `${caso} ${paso}`);
          if ((foco === 'separator' && tecla in CAMBIAN) || paso === 'mas-grande') {
            ok(e.valor !== valor, `${caso} ${paso}: el valor sigue en ${valor}`);
          } else igual(e.valor, valor, `${caso} ${paso}`);
          valor = e.valor;
          visto[caso].push(`${paso}: ${e.texto} | ${valor}`);
        }
      }
      iguales(errores, []);
      return visto;
    });
    // The key sender, with a title no window has: it must refuse every key.
    const teclas = await abrirTeclas('21 separador sin ventana');
    try {
      for (const t of ['activar', 'tab', 'enter', 'escape', 'end', 'nvda-espacio']) igual(await teclas.orden(t), 'otra', t);
      igual(await teclas.orden('otra-cosa'), 'desconocida');
    } finally {
      teclas.cerrar();
    }
    console.log(JSON.stringify(r, null, 1));
    if (Object.values(r).some((x) => x.error)) process.exitCode = 1;
  } finally {
    await close();
  }
}

// The log also holds whatever NVDA read in other windows. NVDA may take a
// moment to let go of it.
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

    let previo = null;
    const paso = async (caso, nombre, tecla, foco) => {
      const desdePagina = tecla === null || tecla === 'pestana';
      const recolocado = !desdePagina && (await recolocar(page, previo));
      if (recolocado) await page.waitForTimeout(1500); // NVDA reads that focus outside the step
      const antes = (await estado(page)).valor;
      const t0 = msDelDia();
      const enviada = desdePagina ? await enfocar(page, tecla ?? 'separador') : await teclas.orden(tecla);
      if (enviada === 'otra') throw new Error(`otra ventana delante en ${nombre}; parado sin enviar la tecla`);
      await page.waitForTimeout(2500);
      const e = await estado(page);
      pasos.push({ ...caso, paso: nombre, tecla, recolocado, t0, t1: msDelDia(), esperado: foco, antes, ...e });
      previo = foco;
      // `activar` is not used here: bringing the window back would hide that it left.
      if ((await teclas.orden('delante')) !== 'ok') throw new Error(`la ventana ya no está delante tras ${caso.caso} ${nombre}; parado`);
      // NVDA always lets Tab through: without it, focus is not in the page.
      if (tecla === 'tab' && !e.teclas.includes('Tab')) throw new Error(`la página no recibió el Tab de ${caso.caso} ${nombre}; parado`);
    };

    for (let ronda = 1; ronda <= RONDAS; ronda++) {
      for (const c of CASOS) {
        await abrir(page, base + c.pagina);
        if ((await teclas.orden('activar')) !== 'ok') throw new Error('la ventana de la prueba no está delante');
        await page.waitForTimeout(3000); // NVDA reads the page on load, outside any step
        const caso = { ronda, caso: c.caso };
        await paso(caso, 'control-pestana', 'pestana', 'tab');
        for (const p of c.pasos) await paso(caso, ...p);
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
  pasos.forEach((p, i) => {
    const suyas = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1);
    p.habla = suyas.map((h) => h.texto.trim());
    p.retrasos = suyas.map((h) => h.ms - p.t0);
    // Said after the step and before the next one: page loads, or NVDA running late.
    const sig = pasos[i + 1];
    p.entrePasos = habla.filter((h) => h.ms > p.t1 && h.ms < (sig ? sig.t0 : p.t1)).length;
  });
  const dice = (p, t) => p.habla.join(' ').includes(t);
  const teclasDe = (caso) => pasos.filter((p) => p.caso === caso && p.esperado === 'separator' && p.tecla in CAMBIAN);
  const cuenta = (caso) => {
    const t = teclasDe(caso);
    const n = (f) => `${t.filter(f).length} de ${t.length}`;
    return {
      llegan: n((p) => p.teclas.includes(CAMBIAN[p.tecla])),
      cambianElValor: n((p) => p.valor !== p.antes),
      valorDicho: n((p) => p.valor !== p.antes && dice(p, p.valor)),
    };
  };
  const de = (caso, paso) => pasos.filter((p) => p.caso === caso && p.paso === paso);
  const veredicto = {
    recolocados: pasos.filter((p) => p.recolocado).map((p) => `${p.ronda} ${p.caso} ${p.paso}`),
    controlPestana: pasos.filter((p) => p.paso === 'control-pestana').every((p) => dice(p, 'Meters')),
    // As in test 20: if the arrows arrive here, the test does not reproduce the fault.
    controlReproduce: [...de('separator', 'flecha'), ...de('separator', 'flecha-2')].every((p) => !p.teclas.includes('ArrowRight')),
    focoInesperado: pasos.filter((p) => p.foco !== p.esperado).map((p) => `${p.ronda} ${p.caso} ${p.paso}: ${p.foco}`),
    teclas: Object.fromEntries(CASOS.map(({ caso }) => [caso, cuenta(caso)])),
    menuCambiaElValor: de('dock', 'mas-grande').every((p) => p.valor !== p.antes),
  };
  const file = await saveResults('21-separador' + (motor === 'firefox' ? '' : '-' + motor), {
    motor, navegador: version, nvda: '2026.3.1', rondas: RONDAS, veredicto, pasos,
  });
  console.log(`${motor} ${version}, NVDA 2026.3.1`);
  console.log(JSON.stringify(veredicto, null, 1));
  for (const p of pasos) {
    const limpia = p.habla.map((h) => h.replace(/LangChangeCommand \('\w+'\), |, CancellableSpeech \(still valid\)/g, ''));
    console.log(`${p.ronda} ${p.caso} ${p.paso}`.padEnd(32), `${p.antes} -> ${p.valor}`.padEnd(28), JSON.stringify(limpia), p.teclas.join(' '), `ms ${p.retrasos} +${p.entrePasos}`);
  }
  console.log('->', file);
}

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
if (dir === '--seco') await seco();
else if (dir && log && ['firefox', 'chrome'].includes(motor)) await conNvda(dir, log, motor);
else throw new Error('uso: node 21-separador/prueba.mjs <dir NVDA portátil> <log> [firefox|chrome] | --seco');
