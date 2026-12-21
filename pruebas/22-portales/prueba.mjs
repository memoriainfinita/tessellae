// 22: panels as portals of one app root, moved by the dock (test 05 moved roots of their own).
// Hypothesis: a portal keeps its state and goes on reacting, also to the app's context, after
// moveBefore, appendChild and a move to another window, and unmounts there without errors.
// Controls: appendChild loses focus; Solid 1 does not hear clicks in another window until told to listen.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const MARCOS = ['react', 'preact', 'preact10', 'vue', 'solid', 'solid1'];
const { a, close } = await startServers();

const en = (p) => {
  const q = (k) => p.locator(`#host [data-prueba="${k}"]`);
  const llega = async (k, v) => {
    const t0 = Date.now();
    let x;
    do {
      x = await q(k).textContent();
      if (x === v) return true;
      await p.waitForTimeout(30);
    } while (Date.now() - t0 < 1000);
    return `${k}=${x}, no ${v}`;
  };
  return { q, llega };
};
const foco = (p) => p.evaluate(() => document.activeElement?.dataset?.prueba ?? null);

async function caso(page, marco) {
  const r = {};
  const consola = [];
  const oir = (p) => p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404|favicon/.test(m.text())) consola.push(m.text()); });
  oir(page);
  const P = (f, ...args) => page.evaluate(([f2, a2]) => window.prueba[f2](...a2), [f, args]);
  await page.goto(`${a}/22-portales/index.html?marco=${marco}`);
  await page.waitForFunction(() => window.prueba);
  const m = en(page);
  await P('crear', 'a');
  for (let i = 0; i < 3; i++) await m.q('sumar').click();
  await m.q('texto').click();
  await page.keyboard.type('hola');
  r.antes = [await m.llega('cuenta', '3'), await m.llega('eco', 'hola'), await m.llega('contexto', 'uno')];

  if (await P('moveBefore')) {
    await P('mover', 'b', 'moveBefore');
    r.moveBeforeFoco = (await foco(page)) === 'texto';
    // Firefox may send a key typed in the same instant to body (tecla.mjs); not a framework matter.
    await page.waitForTimeout(300);
    await page.keyboard.type('X');
    r.moveBefore = [await m.llega('eco', 'holaX'), await m.llega('cuenta', '3')];
  } else await page.keyboard.type('X');
  await P('mover', 'a', 'appendChild');
  r.controlFocoPerdido = (await foco(page)) !== 'texto';
  await m.q('sumar').click();
  await P('contexto', 'dos');
  r.appendChild = [await m.llega('cuenta', '4'), await m.llega('eco', 'holaX'), await m.llega('contexto', 'dos')];

  const [pop] = await Promise.all([page.waitForEvent('popup'), page.locator('#abrir').click()]);
  oir(pop);
  await P('mover', 'w', 'appendChild');
  const w = en(pop);
  await w.q('sumar').click();
  r.ventanaClic = await w.llega('cuenta', '5');
  if (marco === 'solid1') {
    await P('escuchar');
    await w.q('sumar').click();
    r.ventanaClicTrasEscuchar = await w.llega('cuenta', '5');
  }
  await w.q('texto').click();
  await pop.keyboard.press('End');
  await pop.keyboard.type('!');
  await P('contexto', 'tres');
  r.ventana = [await w.llega('cuenta', '5'), await w.llega('eco', 'holaX!'), await w.llega('contexto', 'tres')];
  await P('mover', 'b', 'appendChild');
  await m.q('sumar').click();
  r.vuelta = [await m.llega('cuenta', '6'), await m.llega('eco', 'holaX!')];
  await P('mover', 'w', 'appendChild');
  await P('desmontar');
  await page.waitForTimeout(50);
  r.desmontadoAlli = (await P('restos')) === '';
  await P('crear', 'w');
  await pop.locator('#host').last().locator('[data-prueba="sumar"]').click();
  r.creadoAlli = (await pop.locator('#host').last().locator('[data-prueba="cuenta"]').textContent().then(async (v) => v === '1' || (await pop.waitForTimeout(200), (await pop.locator('#host').last().locator('[data-prueba="cuenta"]').textContent()) === '1')));
  await P('desmontar');
  await P('cerrar');
  r.errores = [...consola, ...(await P('errores'))];
  page.removeAllListeners('console');
  return r;
}

const results = await forEachEngine(async (page) => {
  const out = {};
  for (const m of MARCOS) {
    try { out[m] = await caso(page, m); } catch (e) { out[m] = { fallo: String(e).split('\n')[0] }; }
  }
  return out;
});
await close();
await saveResults('22-portales', { results });
const malo = (v) => (Array.isArray(v) ? v.filter((x) => x !== true) : v === true ? [] : [v]);
for (const [nav, r] of Object.entries(results)) {
  console.log(`${nav} ${r.version}`, r.error ?? '');
  for (const [m, c] of Object.entries(r.result ?? {})) {
    const fallos = Object.entries(c).map(([k, v]) => [k, malo(v)]).filter(([, v]) => v.length);
    console.log(`  ${m.padEnd(9)}`, fallos.length ? JSON.stringify(Object.fromEntries(fallos)) : 'todo bien');
  }
}
