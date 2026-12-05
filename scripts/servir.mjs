// Servidor estático mínimo para testar o site como no GitHub Pages: dist/ em /odontovoz/.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '../dist');
const prefixo = '/odontovoz/';
const porta = Number(process.env.PORTA ?? 4173);
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain', '.task': 'application/octet-stream',
};

createServer(async (req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!caminho.startsWith(prefixo)) {
    res.writeHead(caminho === '/' ? 302 : 404, { Location: prefixo }).end();
    return;
  }
  let arquivo = normalize(join(raiz, caminho.slice(prefixo.length)));
  if (!arquivo.startsWith(raiz)) return res.writeHead(403).end();
  try {
    if ((await stat(arquivo)).isDirectory()) {
      if (!caminho.endsWith('/')) return res.writeHead(301, { Location: caminho + '/' }).end();
      arquivo = join(arquivo, 'index.html');
    }
    const dados = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': tipos[extname(arquivo)] ?? 'application/octet-stream' }).end(dados);
  } catch {
    res.writeHead(404).end('não encontrado');
  }
}).listen(porta, () => console.log(`http://localhost:${porta}${prefixo}`));
