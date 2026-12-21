// 23: an Angular app compiled ahead of time (20 with zone.js, 21 and 22 without), under a CSP with no eval and with Trusted Types.
// Hypothesis: the adapter, compiled with plain tsc and without decorators, works the same in the three.
// Control: from 22 on a failure after mounting reaches the dock by itself (onError); before, only when the app says it.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();

async function caso(page, v) {
  const r = {};
  const consola = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && consola.push(m.text()));
  page.on('pageerror', (e) => consola.push(`pageerror: ${e.stack}`));
  page.setDefaultTimeout(8000);
  await page.goto(`${a}/23-angular/${v}/dist/index.html`);
  await page.waitForFunction(() => window.prueba, null, { timeout: 8000 });
  const q = (k, p = page) => p.locator(`[data-test="${k}"]`);
  const llega = async (k, want, p = page) => {
    const t0 = Date.now();
    let x;
    do {
      x = await q(k, p).first().textContent({ timeout: 2000 }).catch((e) => `(${e.name})`);
      if (x?.trim() === want) return true;
      await p.waitForTimeout(30);
    } while (Date.now() - t0 < 2000);
    return `${k}=${x}, not ${want}`;
  };
  const P = (f, arg) => page.evaluate(f, arg);
  r.version = await P(() => window.prueba.version);
  r.zone = await P(() => window.prueba.zone);
  r.pintado = [await llega('ctx', 'one'), await llega('outside', '2'), await llega('header', 'a one')];
  r.layout = await page.locator('header [data-tsl="layout-button"]').count();
  await q('add').click();
  await q('bump').click();
  await q('plain-add').click();
  r.pulsar = [await llega('count', '1'), await llega('local', '1'), await llega('zone', r.zone ? 'in' : 'out')];
  // A plain field is seen after an event of its own template, with zone.js and without.
  r.campo = await llega('plain', '1');
  await P(() => window.prueba.app.project.name.set('two'));
  r.contexto = [await llega('ctx', 'two'), await llega('header', 'a two')];
  await P(() => window.prueba.dock.dispatch(window.prueba.cmd.panel.move({ instance: 'main', to: { kind: 'group', group: 'b' } })));
  r.mover = [await llega('local', '1'), await llega('count', '1'), await llega('outside', '1')];
  r.oido = (await P(() => window.prueba.control.heard)) > 0;

  // To another window, with the keyboard, and a press there.
  await page.locator('[role="tab"][data-tsl-instance="main"]').click();
  const abre = page.waitForEvent('popup', { timeout: 5000 });
  await page.keyboard.press('Alt+Shift+M');
  const label = () => page.evaluate(() => document.activeElement?.textContent?.trim());
  for (let k = 0; k < 12 && (await label()) !== 'Separate window'; k++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const w = await abre;
  await q('bump', w).click();
  r.ventana = await llega('local', '2', w);
  await w.close();
  r.vuelve = await llega('local', '2');
  // It comes back floating: into its group, so that it covers nothing of what follows.
  await P(() => window.prueba.dock.dispatch(window.prueba.cmd.panel.move({ instance: 'main', to: { kind: 'group', group: 'b' } })));

  // Failing when made, trying again, and failing later.
  await P(() => {
    window.prueba.control.failMade = true;
    window.prueba.dock.dispatch(window.prueba.cmd.panel.open({ panelType: 'fails', at: { kind: 'group', group: 'b' } }));
  });
  const fallo = page.locator('[data-tsl="failure"]');
  const falla = () => fallo.waitFor({ timeout: 2000 }).then(() => true, () => false);
  r.falloAlCrear = await falla();
  await P(() => (window.prueba.control.failMade = false));
  await fallo.getByRole('button', { name: 'Try again' }).click();
  r.otraVez = await llega('fine', 'Fine');
  await q('break').click();
  r.falloDespuesSolo = await falla();
  if (r.falloDespuesSolo) {
    await fallo.getByRole('button', { name: 'Try again' }).click();
    await llega('fine', 'Fine');
  }
  await q('say').click();
  r.falloDicho = await falla();
  r.onError = await P(() => window.prueba.control.errors);
  r.errorHandler = await P(() => window.prueba.control.handled);

  await P(() => window.prueba.dock.dispatch(window.prueba.cmd.panel.activate({ instance: 'main' })));
  await P(() => window.prueba.app.show.set(false));
  await page.locator('[data-tsl="dock"]').waitFor({ state: 'detached', timeout: 2000 });
  await P(() => window.prueba.app.show.set(true));
  r.desmontarYVolver = await llega('count', '1');
  await P(() => window.prueba.destroy());
  r.limpio = await P(() => document.querySelectorAll('[data-tsl]').length);
  r.consola = consola;
  return r;
}

const out = await forEachEngine(async (page, { context }) => {
  const r = {};
  for (const v of ['20', '21', '22']) {
    const p = await context.newPage();
    r[v] = await caso(p, v).catch((e) => ({ error: String(e) }));
    await p.close();
  }
  return r;
});
await close();
console.log(await saveResults('23-angular', { browsers: out }));
console.log(JSON.stringify(out, null, 1));
