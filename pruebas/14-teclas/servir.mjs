// 14: serves the real-keyboard page and stores what it posts. The keys must come
// from a physical keyboard in an installed browser, so this script only serves:
// open the printed URL in Chrome, Edge and Firefox (clean profiles) and press.
// Results go to resultados/14-teclas-<browser>.json. Stop with Ctrl+C.
// Usage: node 14-teclas/servir.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { saveResults } from '../lib/navegadores.mjs';

const PAGINA = new URL('./index.html', import.meta.url);
const MOTORES = new Set(['chrome', 'edge', 'firefox']);

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname; // ignore ?tanda=...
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
    // A later round (?tanda=cs-f6) gets its own file: 14-teclas-<tanda>-<browser>.json.
    const tanda = typeof data.tanda === 'string' && /^[a-z0-9-]+$/.test(data.tanda) ? `${data.tanda}-` : '';
    const file = await saveResults(`14-teclas-${tanda}${data.motor}`, data);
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
