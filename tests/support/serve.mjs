import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

// Serve o jogo como o Playloop faria, com um playloop.js falso.
export function serve({ port = 0, root = ROOT } = {}) {
  const server = http.createServer(async (req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const relative = name === '/playloop.js' ? 'tests/support/fake-playloop.js' : name === '/' ? 'index.html' : name.slice(1);
    const file = path.resolve(root, relative);
    try {
      if (!file.startsWith(path.resolve(root))) throw new Error('fora da raiz');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => {
    server.listen(port, () => resolve({ url: `http://localhost:${server.address().port}/`, close: () => server.close() }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve({ port: 8080 });
  console.log(`Setor Zero em ${url}`);
}
