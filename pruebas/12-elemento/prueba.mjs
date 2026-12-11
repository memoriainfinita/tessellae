// 12: a custom element without shadow DOM, moved with moveBefore().
// Matrix: moveBefore vs appendChild, class with vs without connectedMoveCallback.
// Only moveBefore + connectedMoveCallback should skip disconnect/connect; the
// other three cells are the controls (the element tears down and rebuilds).
// ARIA: id references resolved by the browser (element reflection, and the
// accessibility tree over CDP in Chrome). Control: a tab in a shadow root with
// its panel in light DOM must stay unresolved.
import { startServers } from '../lib/servidor.mjs';
import { forEachEngine, saveResults } from '../lib/navegadores.mjs';

const { a, close } = await startServers();

// Tabpanels as Chrome's accessibility tree names them.
async function arbolChrome(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  return nodes
    .filter((n) => !n.ignored && n.role?.value === 'tabpanel')
    .map((n) => ({ name: n.name?.value ?? '' }));
}

async function caso(page, info, clase, metodo) {
  await page.goto(`${a}/12-elemento/index.html?clase=${clase}`);
  await page.waitForFunction(() => window.prueba.loads() >= 1);
  await page.click('#dock-tab-1');
  await page.focus('#dock-tab-1');
  const antes = await page.evaluate(() => window.prueba.estado());
  const padre = await page.evaluate((m) => window.prueba.mover(m), metodo);
  await page.waitForTimeout(800);
  const despues = await page.evaluate(() => window.prueba.estado());
  const axDespues = info.name === 'chromium' ? await arbolChrome(info.context, page) : null;
  // Listeners still wired, and only once: one click, one handler call.
  await page.click('#dock-tab-0');
  const tras = await page.evaluate(() => window.prueba.estado());
  const conserva = {
    sinDesconectar: despues.reg.disconnected === antes.reg.disconnected && despues.reg.connected === antes.reg.connected,
    moved: despues.reg.moved - antes.reg.moved,
    lista: despues.nonceLista === antes.nonceLista,
    seleccion: despues.sel === antes.sel,
    foco: despues.foco === antes.foco,
    iframe: !despues.iframe.error && despues.iframe.nonce === antes.iframe.nonce && despues.loads === antes.loads,
    clicUnaVez: tras.clics - despues.clics === 1 && tras.sel === 0,
  };
  return { clase, metodo, padre, conserva, antes, despues, tras, axDespues };
}

const results = await forEachEngine(async (page, info) => {
  await page.goto(`${a}/12-elemento/index.html`);
  const soporta = await page.evaluate(() => window.prueba.soporta());
  const casos = [];
  for (const clase of ['con', 'sin']) {
    for (const metodo of soporta ? ['moveBefore', 'appendChild'] : ['appendChild']) {
      casos.push(await caso(page, info, clase, metodo));
    }
  }
  return { soportaMoveBefore: soporta, casos };
});

await close();
const file = await saveResults('12-elemento', { origin: a, results });
for (const [name, r] of Object.entries(results)) {
  if (r.error) { console.log(`${name} ${r.version}: ERROR ${r.error.split('\n')[0]}`); continue; }
  console.log(`${name} ${r.version}: moveBefore=${r.result.soportaMoveBefore}`);
  for (const c of r.result.casos) {
    console.log(`  ${c.clase} ${c.metodo.padEnd(11)} ${JSON.stringify(c.conserva)}`);
    console.log(`    reg antes ${JSON.stringify(c.antes.reg)} despues ${JSON.stringify(c.despues.reg)} foco ${c.antes.foco} -> ${c.despues.foco}`);
    console.log(`    aria despues ${JSON.stringify(c.despues.aria)}`);
    if (c.axDespues) console.log(`    ax ${JSON.stringify(c.axDespues)}`);
  }
}
console.log('->', file);
