// 15: touch hold thresholds on the Xiaomi, with real Android touches (adb input).
// What it measures, per browser: when the browser fires its own long-press
// contextmenu, whether a hold-then-move drag gets cancelled by it, and how long adb
// actually holds. Targets: #dock (touch-action none, no selection) and #nativo
// (browser defaults). No CDP: the page polls this script's server for the next
// gesture and posts the previous gesture's log, so Firefox works the same as Chrome.
// Controls: a tap must give click and no contextmenu on both targets; a 1200 ms hold
// on #nativo must give contextmenu. If any rep fails them, the run does not count.
// Usage: node 15-umbral/prueba.mjs chrome|firefox [repetitions=3] [motionevent|swipe]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { saveResults } from '../lib/navegadores.mjs';

const motor = process.argv[2];
const REPS = Number(process.argv[3] ?? 3);
// 'swipe': still holds as `input swipe` on one point and no hold-then-move gestures.
// Firefox for Android gets `input motionevent` UP and MOVE only when the next touch
// starts, so motionevent cannot time gestures there (first Firefox run, 2026-12-12).
const VIA = process.argv[4] === 'swipe' ? 'swipe' : 'motionevent';
const PAQUETES = { chrome: 'com.android.chrome', firefox: 'org.mozilla.firefox' };
if (!PAQUETES[motor]) throw new Error('uso: node 15-umbral/prueba.mjs chrome|firefox [repeticiones]');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' });
const sh = (cmd) => adb('shell', cmd);

function pantallaLista() {
  const despierto = /mWakefulness=Awake/.test(sh('dumpsys power'));
  const bloqueado = /isKeyguardShowing=true/.test(sh('dumpsys window'));
  if (!despierto || bloqueado) throw new Error(`phone not ready: awake=${despierto} locked=${bloqueado}`);
}

// Server: the page, the current order, and the page's answers.
const PAGINA = new URL('./index.html', import.meta.url);
let orden = { seq: -1, id: null };
const esperando = new Map();
const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/15-umbral/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(await readFile(PAGINA));
  } else if (req.method === 'GET' && req.url === '/orden') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(orden));
  } else if (req.method === 'POST' && req.url === '/listo') {
    let body = '';
    for await (const c of req) body += c;
    res.writeHead(204).end();
    const m = JSON.parse(body);
    esperando.get(m.seq)?.(m);
  } else {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

// Sets the next gesture and waits for the page to confirm it; returns the page's
// message, whose `previo` is the log of the gesture before.
async function cambiar(id) {
  const seq = orden.seq + 1;
  const listo = new Promise((resolve, reject) => {
    esperando.set(seq, resolve);
    setTimeout(() => reject(new Error(`page did not answer order ${seq} (${id})`)), seq === 0 ? 90000 : 30000);
  });
  orden = { seq, id };
  const m = await listo;
  esperando.delete(seq);
  return m;
}

function resumen(eventos, dianaEsperada) {
  const down = eventos.find((e) => e.tipo === 'pointerdown');
  const rel = (tipo) => { const e = eventos.find((x) => x.tipo === tipo); return e && down ? Math.round(e.t - down.t) : null; };
  const fin = eventos.find((e) => e.tipo === 'pointerup' || e.tipo === 'pointercancel');
  return {
    diana: down?.diana ?? null,
    enDiana: down?.diana === dianaEsperada,
    sostenidoMs: down && fin ? Math.round(fin.t - down.t) : null,
    contextmenuMs: rel('contextmenu'),
    pointercancelMs: rel('pointercancel'),
    primerMoveMs: rel('pointermove'),
    click: eventos.some((e) => e.tipo === 'click'),
    selectstart: eventos.some((e) => e.tipo === 'selectstart'),
    cuenta: Object.fromEntries([...new Set(eventos.map((e) => e.tipo))].map((t) => [t, eventos.filter((e) => e.tipo === t).length])),
  };
}

const url = `http://localhost:${port}/15-umbral/index.html`;
const resultados = [];
let info = {};
try {
  pantallaLista();
  const inyeccion = sh('input keyevent 0 2>&1');
  if (/SecurityException/.test(inyeccion)) throw new Error('adb cannot inject touches: enable "USB debugging (security settings)"');
  if (!sh('pm list packages').includes(PAQUETES[motor])) throw new Error(`${PAQUETES[motor]} not installed`);
  const longPress = sh('settings get secure long_press_timeout').trim();
  const [W, H] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number);
  adb('reverse', `tcp:${port}`, `tcp:${port}`);
  sh(`am start -a android.intent.action.VIEW -d '${url}' ${PAQUETES[motor]}`);

  let m = await cambiar('arranque');
  await esperar(1500); // let the address bar settle
  m = await cambiar('calib');
  const { dpr } = m;
  pantallaLista();
  sh(`input tap ${W / 2} ${H / 2}`);
  await esperar(800);

  const gestos = [];
  for (let rep = 1; rep <= REPS; rep++) {
    for (const diana of ['dock', 'nativo']) {
      for (const g of ['tap', 'h200', 'h350', 'h500', 'h800', 'h1200', 'h350m', 'h600m']) {
        if (VIA === 'swipe' && g.endsWith('m')) continue;
        gestos.push({ rep, diana, g });
      }
    }
  }

  m = await cambiar(`${gestos[0].rep}-${gestos[0].diana}-${gestos[0].g}`);
  const pd = m.previo.eventos.find((e) => e.tipo === 'pointerdown');
  if (!pd) throw new Error('calibration tap produced no pointerdown');
  const off = { x: W / 2 / dpr - pd.x, y: H / 2 / dpr - pd.y };
  const fis = (x, y) => [Math.round((x + off.x) * dpr), Math.round((y + off.y) * dpr)];
  info = { ua: m.ua, dpr, longPressTimeout: longPress, pantalla: { W, H }, desfase: off, dianas: m.dianas };
  console.log(`${motor}: ${m.ua}\nlong_press_timeout=${longPress} dpr=${dpr} desfase=${JSON.stringify(off)}`);

  for (let i = 0; i < gestos.length; i++) {
    const { rep, diana, g } = gestos[i];
    const r = m.dianas[diana];
    const p = { x: r.x + 60, y: r.y + r.h / 2 };
    const [x0, y0] = fis(p.x, p.y);
    pantallaLista();
    if (g === 'tap') {
      sh(`input tap ${x0} ${y0}`);
    } else if (VIA === 'swipe') {
      sh(`input swipe ${x0} ${y0} ${x0} ${y0} ${Number(g.match(/\d+/)[0])}`);
    } else {
      const hold = Number(g.match(/\d+/)[0]);
      const moves = [];
      if (g.endsWith('m')) for (let k = 1; k <= 6; k++) moves.push(fis(p.x + (60 * k) / 6, p.y));
      const [x1, y1] = moves.at(-1) ?? [x0, y0];
      sh([`input motionevent DOWN ${x0} ${y0}`, `sleep ${hold / 1000}`,
        ...moves.map(([x, y]) => `input motionevent MOVE ${x} ${y}`), `input motionevent UP ${x1} ${y1}`].join('; '));
    }
    await esperar(900);
    const sig = gestos[i + 1];
    m = await cambiar(sig ? `${sig.rep}-${sig.diana}-${sig.g}` : 'fin');
    const res = { rep, diana, gesto: g, ...resumen(m.previo.eventos, diana), eventos: m.previo.eventos };
    resultados.push(res);
    console.log(`${rep} ${diana.padEnd(6)} ${g.padEnd(6)} en=${res.enDiana} sost=${res.sostenidoMs} cm=${res.contextmenuMs} cancel=${res.pointercancelMs} move=${res.primerMoveMs} click=${res.click} sel=${res.selectstart}`);
  }

  const control = (diana, gesto, ok) => resultados.filter((r) => r.diana === diana && r.gesto === gesto).every(ok);
  const valida = control('dock', 'tap', (r) => r.enDiana && r.click && r.contextmenuMs === null)
    && control('nativo', 'tap', (r) => r.enDiana && r.click && r.contextmenuMs === null)
    && control('nativo', 'h1200', (r) => r.enDiana && r.contextmenuMs !== null)
    && resultados.every((r) => r.enDiana);
  const file = await saveResults(`15-umbral-${motor}${VIA === 'swipe' ? '-swipe' : ''}`, { motor, via: VIA, valida, repeticiones: REPS, ...info, resultados });
  console.log(`valida=${valida} -> ${file}`);
} finally {
  try { adb('reverse', '--remove', `tcp:${port}`); } catch {}
  server.closeAllConnections();
  server.close();
}
