// Firebase Hosting の cleanUrls を真似た簡易静的サーバー
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
const types = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };
export function serve(root, port) {
  const srv = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('.html')) { // cleanUrls: .html 付きは拡張子なしへ 301
      const clean = p === '/index.html' ? '/' : p.replace(/(\/index)?\.html$/, '');
      res.writeHead(301, { Location: clean || '/' }); return res.end();
    }
    let f = path.join(root, p);
    try { if ((await stat(f)).isDirectory()) f = path.join(f, 'index.html'); }
    catch { f = f + '.html'; }
    try { const b = await readFile(f); res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
