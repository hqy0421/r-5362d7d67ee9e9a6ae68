import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, resolve, sep, extname } from 'node:path';
import { documentById } from '../app/plan/catalog.mjs';
import { RequestJournal } from './network.mjs';
import { serveProofMedia } from './proofs.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function plain(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(body);
}

function json(response, value) {
  response.writeHead(200, {
    'Content-Type': MIME['.json'],
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(value));
}

function staticPath(url) {
  const route = url.pathname;
  if (route === '/') return 'index.html';
  if (route.startsWith('/proof/') && documentById(route.split('/').at(-1))) return 'proof.html';
  if (route.startsWith('/app/') || route.startsWith('/styles/')) return route.slice(1);
  return null;
}

async function sendFile(request, response, root, path, url, journal) {
  const file = resolve(join(root, path));
  if (!file.startsWith(root + sep)) return plain(response, 404, '页面不存在');
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return plain(response, 404, '页面不存在');
  const ext = extname(file);
  const headers = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=900'
  };
  if (url.pathname.startsWith('/proof/')) {
    const audit = journal.begin(url.pathname, url.searchParams, request, response);
    audit.written = info.size;
  }
  response.writeHead(200, headers);
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).on('error', () => response.destroy()).pipe(response);
}

export function createDeskServer({ files }) {
  const root = resolve(files);
  const journal = new RequestJournal();
  const server = http.createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) return plain(response, 405, '只支持读取');
      const url = new URL(request.url, 'http://127.0.0.1');
      if (url.pathname === '/api/run-requests') return json(response, journal.read(url.searchParams.get('run') ?? ''));
      if (url.pathname.startsWith('/media/') && serveProofMedia(request, response, url, journal)) return;
      if (url.pathname === '/favicon.ico') {
        response.writeHead(204);
        return response.end();
      }
      const path = staticPath(url);
      if (!path) return plain(response, 404, '页面不存在');
      await sendFile(request, response, root, path, url, journal);
    } catch (error) {
      if (response.headersSent) response.destroy();
      else plain(response, 500, '本地校样服务暂时无法读出该页');
      console.error(error.message);
    }
  });
  return server;
}

export async function startDeskServer({ files, port = 0 }) {
  const server = createDeskServer({ files });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    server,
    origin: 'http://127.0.0.1:' + address.port,
    close: () => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    })
  };
}
