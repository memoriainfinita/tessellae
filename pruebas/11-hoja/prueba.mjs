// 11: a mobile sheet and the Android back button, on the Xiaomi's Chrome.
// Variants: <dialog> modal, <dialog popover>, <div popover>, a <div> with its own CloseWatcher,
// and a plain <div> as control. Each is opened two ways: by a real tap (user activation) and by a
// timer (no activation). Back is a real KEYCODE_BACK. Measured: whether the sheet closes, whether
// the page stays, where focus goes, which events arrive, and what a second back does.
// Control: back on the plain <div> must leave the page; a tap meant for the open button must land
// on it. If either fails, the case does not count.
// The page is only read with raw CDP Runtime.evaluate (userGesture false): Playwright's evaluate
// would hand the page a user activation and change what back does.
// Usage: node 11-hoja/prueba.mjs [repetitions=3]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';

const REPS = Number(process.argv[2] ?? 3);
const CDP_PORT = 9222;
const VARIANTES = ['control', 'dialogModal', 'dialogPopover', 'divPopover', 'closeWatcher'];
const MODOS = ['toque', 'script'];
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' });
const sh = (cmd) => adb('shell', cmd);

function pantallaLista() {
  const despierto = /mWakefulness=Awake/.test(sh('dumpsys power'));
  const bloqueado = /isKeyguardShowing=true/.test(sh('dumpsys window'));
  if (!despierto || bloqueado) throw new Error(`phone not ready: awake=${despierto} locked=${bloqueado}`);
}

const { a, close } = await startServers();
const port = new URL(a).port;
const base = `http://localhost:${port}/11-hoja/`;
let browser;
let page;
try {
  pantallaLista();
  adb('reverse', `tcp:${port}`, `tcp:${port}`);
  adb('forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote');
  sh(`am start -a android.intent.action.VIEW -d '${base}inicio.html?n=cal' com.android.chrome`);
  // Chrome may still be starting: its devtools socket hangs up until it is ready.
  for (let i = 0; i < 20 && !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://localhost:${CDP_PORT}`); } catch (e) { if (i === 19) throw e; await esperar(500); }
  }
  for (let i = 0; i < 40 && !page; i++) {
    page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith(base));
    if (!page) await esperar(250);
  }
  if (!page) throw new Error('test tab not found over CDP');
  const cdp = await page.context().newCDPSession(page);
  const version = browser.version();

  const ev = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: false });
    if (r.exceptionDetails) throw new Error(`evaluate: ${r.exceptionDetails.text} in ${expression}`);
    return r.result.value;
  };
  const donde = () => ev('location.pathname.split("/").pop() + location.search');
  async function ir(url) {
    await cdp.send('Page.navigate', { url });
    const destino = url.slice(base.length);
    for (let i = 0; i < 60; i++) {
      await esperar(150);
      try { if ((await donde()) === destino && (await ev('document.readyState')) === 'complete') return; } catch {}
    }
    throw new Error(`navigation to ${url} did not finish`);
  }
  await ir(`${base}inicio.html?n=cal`);
  await esperar(1500); // let the address bar settle

  // Calibration on inicio.html: one real tap at the screen centre gives the CSS offset.
  pantallaLista();
  await ev('sessionStorage.removeItem("calib11")');
  const [W, H] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number);
  sh(`input tap ${W / 2} ${H / 2}`);
  await esperar(600);
  const pd = JSON.parse(await ev('sessionStorage.getItem("calib11")') ?? 'null');
  if (!pd) throw new Error('calibration tap produced no pointerdown');
  const dpr = await ev('devicePixelRatio');
  const off = { x: W / 2 / dpr - pd.x, y: H / 2 / dpr - pd.y };
  const fis = (x, y) => [Math.round((x + off.x) * dpr), Math.round((y + off.y) * dpr)];

  const atras = async () => { sh('input keyevent KEYCODE_BACK'); await esperar(1500); };
  const registroDe = async (n) => JSON.parse(await ev(`sessionStorage.getItem("hoja11:${n}")`) ?? '[]');

  async function caso(v, modo, n) {
    pantallaLista();
    await ir(`${base}inicio.html?n=${n}`);
    const pagina = `index.html?v=${v}&modo=${modo}&n=${n}`;
    await ir(base + pagina);
    if (modo === 'toque') {
      const p = await ev('window.prueba.abrir()');
      sh(`input tap ${fis(p.cx, p.cy).join(' ')}`);
      await esperar(800);
    } else await esperar(1200);
    const alAbrir = await ev('window.prueba.estado()');

    await atras();
    const tras1 = await donde();
    const sigue1 = tras1 === pagina;
    const estado1 = sigue1 ? await ev('window.prueba.estado()') : null;
    let tras2 = null;
    let estado2 = null;
    if (sigue1) {
      await atras();
      tras2 = await donde();
      if (tras2 === pagina) estado2 = await ev('window.prueba.estado()');
    }
    const registro = await registroDe(n);
    const tocado = registro.find((e) => e.tipo === 'pointerdown');
    const valido = alAbrir.abierta && (modo === 'script' || tocado?.diana === '#abrir');
    const eventos = registro.filter((e) => !['cargada', 'pointerdown'].includes(e.tipo))
      .map((e) => e.tipo + (e.estado ? `:${e.estado}` : '') + (e.key ? `:${e.key}` : ''));
    return {
      v, modo, n, valido, alAbrir,
      atras1: { pagina: sigue1 ? 'sigue' : tras1, estado: estado1 },
      atras2: sigue1 ? { pagina: tras2 === pagina ? 'sigue' : tras2, estado: estado2 } : null,
      eventos, registro,
    };
  }

  const resultados = [];
  let n = 0;
  for (let r = 0; r < REPS; r++) {
    for (const modo of MODOS) {
      for (const v of VARIANTES) {
        const res = await caso(v, modo, ++n);
        if (v === 'control') res.controlOk = res.atras1.pagina !== 'sigue';
        resultados.push({ rep: r + 1, ...res });
        const a1 = res.atras1.pagina === 'sigue' ? `sigue abierta=${res.atras1.estado.abierta} foco=${res.atras1.estado.foco}` : 'sale';
        const a2 = res.atras2 ? (res.atras2.pagina === 'sigue' ? 'sigue' : 'sale') : '-';
        console.log(`${String(r + 1).padStart(2)} ${modo.padEnd(6)} ${v.padEnd(13)} ${res.valido ? 'valido' : 'NO VALE'}`
          + `${v === 'control' ? (res.controlOk ? ' control-ok' : ' CONTROL FALLA') : ''} | atras1: ${a1} | atras2: ${a2} | ${res.eventos.join(' ')}`);
      }
    }
  }

  const file = await saveResults('11-hoja', {
    chrome: version, dpr, desfase: off, pantalla: { W, H }, repeticiones: REPS,
    closeWatcher: await ev('typeof CloseWatcher === "function"'), resultados,
  });
  console.log('->', file);
} finally {
  if (browser) await browser.close().catch(() => {});
  try { adb('forward', '--remove', `tcp:${CDP_PORT}`); } catch {}
  try { adb('reverse', '--remove', `tcp:${port}`); } catch {}
  await close();
}
