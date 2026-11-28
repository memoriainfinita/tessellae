// 08: dockview-core 8.9.0 on the Xiaomi's Chrome, the same gestures injected two ways:
// real Android touches (`adb shell input`) and CDP touches (Input.dispatchTouchEvent),
// as Simulacrum did. The page is always read over CDP; it never touches the screen.
// Controls: a calibration tap that must land on #calib where expected, and a tap on an
// empty area that must change nothing. If either fails, the run does not count.
// Usage: node 08-tactil/prueba.mjs [repetitions=5]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';

const REPS = Number(process.argv[2] ?? 5);
const CDP_PORT = 9222;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' });
const sh = (cmd) => adb('shell', cmd);

// dockview-core's UMD build carries its CSS; the server does not serve node_modules.
await mkdir(new URL('vendor/', import.meta.url), { recursive: true });
await copyFile(
  new URL('../node_modules/dockview-core/dist/dockview-core.js', import.meta.url),
  new URL('vendor/dockview-core.js', import.meta.url),
);

function pantallaLista() {
  const despierto = /mWakefulness=Awake/.test(sh('dumpsys power'));
  const bloqueado = /isKeyguardShowing=true/.test(sh('dumpsys window'));
  if (!despierto || bloqueado) throw new Error(`phone not ready: awake=${despierto} locked=${bloqueado}`);
}

const { a, close } = await startServers();
const port = new URL(a).port;
const url = `http://localhost:${port}/08-tactil/index.html`;
let browser;
let page;
try {
  pantallaLista();
  adb('reverse', `tcp:${port}`, `tcp:${port}`);
  adb('forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote');
  sh(`am start -a android.intent.action.VIEW -d '${url}' com.android.chrome`);
  browser = await chromium.connectOverCDP(`http://localhost:${CDP_PORT}`);
  for (let i = 0; i < 40 && !page; i++) {
    page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith(url));
    if (!page) await esperar(250);
  }
  if (!page) throw new Error('test tab not found over CDP');
  await page.waitForFunction(() => window.prueba);
  await esperar(1500); // let the address bar settle
  const cdp = await page.context().newCDPSession(page);
  const version = browser.version();

  const P = (expr) => page.evaluate(expr);
  const estado = () => P(() => window.prueba.estado());
  const reiniciar = async () => { await P(() => window.prueba.reiniciar()); await esperar(400); await P(() => window.prueba.limpiar()); };
  const registro = () => P(() => window.prueba.registro());
  let dianas = await P(() => window.prueba.dianas());
  const dpr = dianas.dpr;

  // Calibration: one real tap at the screen centre gives the CSS offset of the page.
  pantallaLista();
  await reiniciar();
  const [W, H] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number);
  sh(`input tap ${W / 2} ${H / 2}`);
  await esperar(600);
  const pd = (await registro()).find((e) => e.tipo === 'pointerdown');
  if (!pd) throw new Error('calibration tap produced no pointerdown');
  const off = { x: W / 2 / dpr - pd.x, y: H / 2 / dpr - pd.y };
  const fis = (x, y) => [Math.round((x + off.x) * dpr), Math.round((y + off.y) * dpr)];

  // Gestures. Each takes points in CSS px.
  const real = {
    tap: (p) => sh(`input tap ${fis(p.x, p.y).join(' ')}`),
    arrastre: (p, q, ms) => sh(`input swipe ${fis(p.x, p.y).join(' ')} ${fis(q.x, q.y).join(' ')} ${ms}`),
    // Down, hold, then six moves and up, all in one shell so adb latency does not split them.
    mantener: (p, q, holdMs) => {
      const pasos = [];
      for (let i = 1; i <= 6; i++) pasos.push(fis(p.x + ((q.x - p.x) * i) / 6, p.y + ((q.y - p.y) * i) / 6));
      const [x0, y0] = fis(p.x, p.y);
      const [x1, y1] = pasos.at(-1);
      sh([`input motionevent DOWN ${x0} ${y0}`, `sleep ${holdMs / 1000}`,
        ...pasos.map(([x, y]) => `input motionevent MOVE ${x} ${y}`), `input motionevent UP ${x1} ${y1}`].join('; '));
    },
  };
  const toque = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  const viaCdp = {
    tap: async (p) => { await toque('touchStart', p); await esperar(60); await toque('touchEnd'); },
    arrastre: async (p, q, ms) => {
      await toque('touchStart', p);
      for (let i = 1; i <= 10; i++) { await esperar(ms / 10); await toque('touchMove', { x: p.x + ((q.x - p.x) * i) / 10, y: p.y + ((q.y - p.y) * i) / 10 }); }
      await toque('touchEnd');
    },
    mantener: async (p, q, holdMs) => {
      await toque('touchStart', p);
      await esperar(holdMs);
      for (let i = 1; i <= 6; i++) { await toque('touchMove', { x: p.x + ((q.x - p.x) * i) / 6, y: p.y + ((q.y - p.y) * i) / 6 }); await esperar(60); }
      await toque('touchEnd');
    },
  };

  // Summary of what the page saw for one gesture.
  function resumen(reg) {
    const de = (t) => reg.filter((e) => e.tipo === t);
    const down = de('pointerdown')[0];
    const move = de('pointermove')[0];
    return {
      dianaInicial: down?.diana ?? null,
      puntero: down?.puntero ?? null,
      sostenidoMs: down && move ? move.t - down.t : null,
      cuenta: Object.fromEntries(['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'click', 'contextmenu', 'gotpointercapture']
        .map((t) => [t, de(t).length]).filter(([, n]) => n)),
      dockview: reg.filter((e) => e.tipo.startsWith('dv:')).map(({ tipo, panel, grupo }) => `${tipo} ${panel ?? grupo}`),
    };
  }

  async function caso(nombre, gesto, comprobar) {
    pantallaLista();
    await reiniciar();
    dianas = await P(() => window.prueba.dianas());
    const antes = await estado();
    await gesto(dianas);
    await esperar(900);
    const despues = await estado();
    const reg = await registro();
    return { caso: nombre, ok: comprobar(antes, despues, reg), antes, despues, ...resumen(reg), registro: reg };
  }

  const centro = (r) => ({ x: r.cx, y: r.cy });
  const casos = (via) => ({
    calib: () => caso('calib', (d) => via.tap(centro(d.calib)), (_, __, reg) => {
      const pd = reg.find((e) => e.tipo === 'pointerdown');
      return !!pd && pd.diana.includes('#calib') && Math.abs(pd.x - dianas.calib.cx) <= 3 && Math.abs(pd.y - dianas.calib.cy) <= 3;
    }),
    vacio: () => caso('vacio', (d) => via.tap(centro(d.vacio)),
      (antes, despues, reg) => JSON.stringify(antes) === JSON.stringify(despues) && !!reg.find((e) => e.tipo === 'pointerdown' && e.diana.includes('#vacio'))),
    // Centre of the tab, where a finger lands: ok only if it activates without closing.
    tapPestana: () => caso('tapPestana', (d) => via.tap(centro(d.tabA2)),
      (antes, despues) => despues.activoA === 'a2' && despues.paneles.length === 4),
    tapTitulo: () => caso('tapTitulo', (d) => via.tap(centro(d.tituloA2)),
      (antes, despues) => despues.activoA === 'a2' && despues.paneles.length === 4),
    separador: () => caso('separador', (d) => via.arrastre(centro(d.sash), { x: d.sash.cx, y: d.sash.cy + 80 }, 500),
      (antes, despues) => despues.altoA - antes.altoA >= 40),
    moverPestana: () => caso('moverPestana', (d) => via.mantener(centro(d.tituloA3), centro(d.contenidoB1), 350),
      (antes, despues) => despues.a3ConB1 && despues.paneles.length === 4),
  });

  const resultados = { real: [], cdp: [] };
  for (const [via, impl] of [['real', real], ['cdp', viaCdp]]) {
    const c = casos(impl);
    for (let r = 0; r < REPS; r++) {
      for (const k of ['calib', 'vacio', 'tapPestana', 'tapTitulo', 'separador', 'moverPestana']) {
        const res = await c[k]();
        resultados[via].push({ rep: r + 1, ...res });
        console.log(`${via.padEnd(4)} ${String(r + 1).padStart(2)} ${k.padEnd(13)} ${res.ok ? 'ok   ' : 'FALLA'} ${res.dianaInicial ?? '-'} sost=${res.sostenidoMs ?? '-'} ${JSON.stringify(res.cuenta)} ${res.dockview.join(', ')}`);
      }
    }
  }

  const file = await saveResults('08-tactil', {
    chrome: version, dpr, desfase: off, pantalla: { W, H }, dianas, repeticiones: REPS, resultados,
  });
  console.log('->', file);
} finally {
  if (page) await page.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  try { adb('forward', '--remove', `tcp:${CDP_PORT}`); } catch {}
  try { adb('reverse', '--remove', `tcp:${port}`); } catch {}
  await close();
}
