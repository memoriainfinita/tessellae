// 18: serves the focus-between-windows page and stores what it posts. Window focus
// needs a real browser and real clicks (Playwright makes every page think it has focus),
// so this script only serves: open the printed URL in Chrome and Firefox and follow it.
// Results go to resultados/18-foco-<browser>.json. Stop with Ctrl+C.
// Usage: node 18-foco-ventanas/servir.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { saveResults } from '../lib/navegadores.mjs';

const PAGINA = new URL('./index.html', import.meta.url);
const MOTORES = new Set(['chrome', 'edge', 'firefox']);

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(await readFile(PAGINA));
    return;
  }
  if (req.method === 'POST' && req.url === '/guardar') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1_000_000) { res.writeHead(413).end(); return; }
    }
    let data;
    try { data = JSON.parse(body); } catch { res.writeHead(400).end(); return; }
    if (!MOTORES.has(data.motor)) { res.writeHead(400).end(); return; }
    const file = await saveResults(`18-foco-${data.motor}`, data);
    console.log(`guardado: ${file} (válida: ${data.valida})`);
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(file);
    return;
  }
  res.writeHead(404).end();
});

server.listen(0, '127.0.0.1', () => {
  // 127.0.0.1, not localhost: browsers may resolve localhost to ::1, where nothing listens.
  console.log(`http://127.0.0.1:${server.address().port}/`);
});
