// 20: what NVDA (silent synth, read from its log) says on the separators of a
// mosaic grid of 3 columns by 2 rows. Two name forms, and aria-controls with no
// id, one, or every group of the track. Keys go through the system, so NVDA's
// keyboard hook sees them: if it keeps an arrow, the page does not get it.
// Controls: the plain button and the native slider have to be spoken in every
// page, and the aria-describedby marker has to be heard in the "marca" case.
// Usage:
//   node 20-mosaico/prueba.mjs <portable NVDA dir> <log path> [firefox|chrome]
//   node 20-mosaico/prueba.mjs --seco   no NVDA, no window: page only, three engines
import { strictEqual as igual, deepStrictEqual as iguales } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';
import { arrancarNvda, pararNvda, lanzarNavegador, leerHabla, msDelDia } from '../lib/nvda.mjs';
import { abrirTeclas } from '../lib/teclas.mjs';

const TITULO = '20 mosaico nvda';
const RONDAS = 2;
const NOMBRES = ['numero', 'paneles'];
const CONTROLES = ['ninguno', 'uno', 'varios', 'marca'];

// [step, key, id that has focus after it]
const RECORRIDO = [
  ['pestana-1', 'tab', 'tab-1'],
  ['columna-1', 'tab', 'sep-column-1'],
  ['columna-1-flecha', 'right', 'sep-column-1'],
  ['columna-1-flecha-2', 'right', 'sep-column-1'],
  ['columna-1-menu', 'tab', 'menu-column-1'],
  ['pestana-2', 'tab', 'tab-2'],
  ['columna-2', 'tab', 'sep-column-2'],
  ['columna-2-flecha', 'right', 'sep-column-2'],
  ['columna-2-menu', 'tab', 'menu-column-2'],
  ['pestana-3', 'tab', 'tab-3'],
  ['fila-1', 'tab', 'sep-row-1'],
  ['fila-1-flecha', 'down', 'sep-row-1'],
];

const ESPERADO = {
  numero: {
    'columna-1': ['Resize column 1, Meters and 1 more, and column 2, Scope and 1 more', 'Column 1 40%'],
    'columna-1-flecha': [null, 'Column 1 42%'],
    'columna-1-flecha-2': [null, 'Column 1 44%'],
    'columna-2': ['Resize column 2, Scope and 1 more, and column 3, Mixer and 1 more', 'Column 2 26%'],
    'columna-2-flecha': [null, 'Column 2 28%'],
    'fila-1': ['Resize row 1, Meters and 2 more, and row 2, Notes and 2 more', 'Row 1 50%'],
    'fila-1-flecha': [null, 'Row 1 52%'],
  },
  paneles: {
    'columna-1': ['Resize Meters and 1 more, and Scope and 1 more', 'Meters and 1 more 40%'],
    'columna-1-flecha': [null, 'Meters and 1 more 42%'],
    'columna-1-flecha-2': [null, 'Meters and 1 more 44%'],
    'columna-2': ['Resize Scope and 1 more, and Mixer and 1 more', 'Scope and 1 more 26%'],
    'columna-2-flecha': [null, 'Scope and 1 more 28%'],
    'fila-1': ['Resize Meters and 2 more, and Notes and 2 more', 'Meters and 2 more 50%'],
    'fila-1-flecha': [null, 'Meters and 2 more 52%'],
  },
};
const IDS = { ninguno: null, uno: 'grupo-1', varios: 'grupo-1 grupo-4', marca: null };

const url = (base, nombres, controles) => `${base}/20-mosaico/index.html?nombres=${nombres}&controles=${controles}`;

async function seco() {
  const { a, close } = await startServers();
  const PULSAR = { tab: 'Tab', right: 'ArrowRight', down: 'ArrowDown' };
  try {
    const r = await forEachEngine(async (page) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(String(e)));
      for (const nombres of NOMBRES) {
        await page.goto(url(a, nombres, 'varios'));
        await page.focus('#b-plano');
        for (const [paso, tecla, foco] of RECORRIDO) {
          await page.keyboard.press(PULSAR[tecla]);
          const e = await page.evaluate(() => window.prueba.estado());
          igual(e.foco, foco, `${nombres} ${paso}`);
          const [nombre, valor] = ESPERADO[nombres][paso] ?? [];
          if (nombre) igual(e.nombre, nombre);
          if (valor) igual(e.valor, valor);
        }
      }
      for (const controles of CONTROLES) {
        await page.goto(url(a, 'numero', controles));
        await page.focus('#sep-column-1');
        igual((await page.evaluate(() => window.prueba.estado())).controls, IDS[controles], controles);
      }
      await page.focus('#rango');
      await page.keyboard.press('ArrowRight');
      igual((await page.evaluate(() => window.prueba.estado())).valor, '41');
      iguales(errores, []);
      return 'ok';
    });
    // The key sender, with a title no window has: it must refuse to send.
    const teclas = await abrirTeclas('20 mosaico sin ventana');
    try {
      igual(await teclas.orden('activar'), 'otra');
      igual(await teclas.orden('tab'), 'otra');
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
  const { a, close } = await startServers();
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

    const cargar = async (nombres, controles) => {
      await page.goto(url(a, nombres, controles));
      if ((await teclas.orden('activar')) !== 'ok') throw new Error('la ventana de la prueba no está delante');
      await page.waitForTimeout(3000); // NVDA reads the page on load, outside any step
    };
    // `tecla` null: focus `foco` from script.
    const paso = async (caso, nombre, tecla, foco) => {
      const t0 = msDelDia();
      const enviada = tecla ? await teclas.orden(tecla) : await page.focus('#' + foco).then(() => 'foco');
      if (enviada === 'otra') throw new Error(`otra ventana delante en ${nombre}; parado sin enviar la tecla`);
      await page.waitForTimeout(2000);
      const delante = (await teclas.orden('activar')) === 'ok';
      const estado = await page.evaluate(() => window.prueba.estado());
      pasos.push({ ...caso, paso: nombre, tecla, t0, t1: msDelDia(), delante, esperado: foco, ...estado });
    };

    for (let ronda = 1; ronda <= RONDAS; ronda++) {
      for (const nombres of NOMBRES) {
        const caso = { ronda, nombres, controles: 'varios' };
        await cargar(nombres, 'varios');
        await paso(caso, 'control-boton', null, 'b-plano');
        for (const p of RECORRIDO) await paso(caso, ...p);
        await paso(caso, 'control-rango', null, 'rango');
        await paso(caso, 'control-rango-flecha', 'right', 'rango');
      }
      for (const controles of CONTROLES) {
        const caso = { ronda, nombres: 'numero', controles };
        await cargar('numero', controles);
        await paso(caso, 'control-boton', null, 'b-plano');
        await paso(caso, 'solo-foco', null, 'sep-column-1');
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
  const crudo = await readFile(log, 'utf8');
  await borrarLog(log);
  for (const p of pasos) p.habla = habla.filter((h) => h.ms >= p.t0 && h.ms <= p.t1).map((h) => h.texto);
  const dice = (p, t) => p.habla.join(' ').includes(t);
  const son = (n) => pasos.filter((p) => p.paso === n);
  const flechas = pasos.filter((p) => /^(columna|fila).*flecha/.test(p.paso));
  const veredicto = {
    siempreDelante: pasos.every((p) => p.delante),
    focoEsperado: pasos.every((p) => p.foco === p.esperado),
    controlBoton: son('control-boton').every((p) => dice(p, 'Plain button')),
    controlRango: son('control-rango').every((p) => dice(p, 'Control slider')) && son('control-rango-flecha').every((p) => p.habla.length > 0),
    controlMarca: son('solo-foco').every((p) => dice(p, 'Described marker') === (p.controles === 'marca')),
    nvdaVeLasTeclas: /Input: kb\([^)]*\):tab/i.test(crudo),
    flechasQueLlegan: `${flechas.filter((p) => p.teclas.some((t) => t.startsWith('Arrow'))).length} de ${flechas.length}`,
    flechasConValorDicho: `${flechas.filter((p) => p.valor && dice(p, p.valor)).length} de ${flechas.length}`,
  };
  const file = await saveResults('20-mosaico' + (motor === 'firefox' ? '' : '-' + motor), {
    motor, navegador: version, nvda: '2026.3.1', rondas: RONDAS, veredicto, pasos,
  });
  console.log(`${motor} ${version}, NVDA 2026.3.1`);
  console.log(JSON.stringify(veredicto, null, 1));
  for (const p of pasos) {
    console.log(`${p.ronda} ${p.nombres} ${p.controles} ${p.paso}`.padEnd(46), JSON.stringify(p.habla), p.teclas.join(' '));
  }
  console.log('->', file);
}

const [dir, log, motor = 'firefox'] = process.argv.slice(2);
if (dir === '--seco') await seco();
else if (dir && log && ['firefox', 'chrome'].includes(motor)) await conNvda(dir, log, motor);
else throw new Error('uso: node 20-mosaico/prueba.mjs <dir NVDA portátil> <log> [firefox|chrome] | --seco');
