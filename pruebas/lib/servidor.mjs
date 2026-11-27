// Static server for the isolated tests. Two ports give two origins
// (localhost:A and 127.0.0.1:B) for cross-origin iframes.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
};

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^[\\/]+/, '');
  const file = join(ROOT, rel);
  if (!file.startsWith(ROOT) || rel.split(sep).includes('node_modules')) {
    res.writeHead(403).end();
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const headers = { 'content-type': type, 'cache-control': 'no-store' };
    const range = req.headers.range;
    if (range && type.startsWith('video/')) {
      const [s, e] = range.replace('bytes=', '').split('-');
      const start = Number(s);
      const end = e ? Number(e) : body.length - 1;
      res.writeHead(206, {
        ...headers,
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${body.length}`,
        'content-length': end - start + 1,
      });
      res.end(body.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, { ...headers, 'accept-ranges': 'bytes', 'content-length': body.length });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}

function listen(host) {
  return new Promise((resolve) => {
    const server = createServer(handle);
    server.listen(0, host, () => resolve(server));
  });
}

/** Starts both origins. Returns { a, b, close } where a and b are base URLs. */
export async function startServers() {
  const s1 = await listen('127.0.0.1');
  const s2 = await listen('127.0.0.1');
  const a = `http://localhost:${s1.address().port}`;
  const b = `http://127.0.0.1:${s2.address().port}`;
  const close = () =>
    Promise.all([s1, s2].map((s) => new Promise((r) => { s.closeAllConnections(); s.close(r); })));
  return { a, b, close };
}
