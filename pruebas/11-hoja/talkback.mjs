// 11 with TalkBack: what TalkBack says when each sheet opens, and at each back press.
// Needs TalkBack on and its log level at VERBOSE (TalkBack > Advanced > Developer settings):
// then every phrase is in logcat as `SpeechControllerImpl: Speaking fragment text="…"`.
// The sheet is always opened by the page's timer: under TalkBack a single tap only moves
// TalkBack's focus, so the tap mode of prueba.mjs is not comparable.
// Controls: TalkBack must say something when the page loads, and back on the plain <div> must
// leave the page. If either fails, the case does not count.
// Usage: node 11-hoja/talkback.mjs [repetitions=2]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { startServers } from '../lib/servidor.mjs';
import { saveResults } from '../lib/navegadores.mjs';

const REPS = Number(process.argv[2] ?? 2);
const CDP_PORT = 9222;
const VARIANTES = ['control', 'dialogModal', 'dialogPopover', 'divPopover', 'closeWatcher'];
const ESPERA = 3000;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sh = (cmd) => adb('shell', cmd);

function pantallaLista() {
  const despierto = /mWakefulness=Awake/.test(sh('dumpsys power'));
  const bloqueado = /isKeyguardShowing=true/.test(sh('dumpsys window'));
  if (!despierto || bloqueado) throw new Error(`phone not ready: awake=${despierto} locked=${bloqueado}`);
}
function talkbackActivo() {
  if (!/label=TalkBack/.test(sh('dumpsys accessibility'))) throw new Error('TalkBack is not on');
}
// Phrases TalkBack spoke since the last call; clears the log.
function dicho() {
  const frases = [...adb('logcat', '-d').matchAll(/Speaking fragment text="(.*?)", utteranceId/g)].map((m) => m[1]);
  adb('logcat', '-c');
  return frases;
}

const { a, close } = await startServers();
const port = new URL(a).port;
const base = `http://localhost:${port}/11-hoja/`;
let browser;
let page;
try {
  pantallaLista();
  talkbackActivo();
  adb('reverse', `tcp:${port}`, `tcp:${port}`);
  adb('forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote');
  sh(`am start -a android.intent.action.VIEW -d '${base}inicio.html?n=tb' com.android.chrome`);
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
  const talkback = sh('dumpsys package com.google.android.marvin.talkback').match(/versionName=(\S+)/)?.[1];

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
  await esperar(2000);

  async function caso(v, n) {
    pantallaLista();
    await ir(`${base}inicio.html?n=${n}`);
    await esperar(ESPERA);
    dicho();
    const pagina = `index.html?v=${v}&modo=script&n=${n}`;
    // The page opens its sheet 600 ms after load: what is said in this window covers load and open.
    await ir(base + pagina);
    await esperar(ESPERA);
    const alAbrir = { dicho: dicho(), estado: await ev('window.prueba.estado()') };
    sh('input keyevent KEYCODE_BACK');
    await esperar(ESPERA);
    const p1 = await donde();
    const atras1 = { dicho: dicho(), pagina: p1 === pagina ? 'sigue' : p1, estado: p1 === pagina ? await ev('window.prueba.estado()') : null };
    let atras2 = null;
    if (p1 === pagina) {
      sh('input keyevent KEYCODE_BACK');
      await esperar(ESPERA);
      const p2 = await donde();
      atras2 = { dicho: dicho(), pagina: p2 === pagina ? 'sigue' : p2 };
    }
    const registro = JSON.parse(await ev(`sessionStorage.getItem("hoja11:${n}")`) ?? '[]');
    return { v, n, alAbrir, atras1, atras2, valido: alAbrir.dicho.length > 0 && alAbrir.estado.abierta, registro };
  }

  const resultados = [];
  let n = 100;
  for (let r = 0; r < REPS; r++) {
    for (const v of VARIANTES) {
      talkbackActivo();
      const res = await caso(v, ++n);
      if (v === 'control') res.controlOk = res.atras1.pagina !== 'sigue';
      resultados.push({ rep: r + 1, ...res });
      const q = (xs) => xs.map((x) => `«${x}»`).join(' ') || '(nada)';
      console.log(`${r + 1} ${v.padEnd(13)} ${res.valido ? 'valido' : 'NO VALE'}${v === 'control' ? (res.controlOk ? ' control-ok' : ' CONTROL FALLA') : ''}`);
      console.log(`   abrir:  ${q(res.alAbrir.dicho)}  foco=${res.alAbrir.estado.foco}`);
      console.log(`   atras1: ${res.atras1.pagina} ${q(res.atras1.dicho)}${res.atras1.estado ? ` foco=${res.atras1.estado.foco}` : ''}`);
      if (res.atras2) console.log(`   atras2: ${res.atras2.pagina} ${q(res.atras2.dicho)}`);
    }
  }

  const file = await saveResults('11-hoja-talkback', { chrome: version, talkback, repeticiones: REPS, resultados });
  console.log('->', file);
} finally {
  if (browser) await browser.close().catch(() => {});
  try { adb('forward', '--remove', `tcp:${CDP_PORT}`); } catch {}
  try { adb('reverse', '--remove', `tcp:${port}`); } catch {}
  await close();
}
