// Vite plugin serving src/content/world at /world/ during dev (raw gzip bytes, no Content-Encoding)
// and copying it to <outDir>/world during production builds.
import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export function createWorldMiddleware(worldDir: string) {
  const root = resolve(worldDir);
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const method = (req.method ?? 'GET').toUpperCase();
    const path = (req.url ?? '').split('?')[0];
    if (!path.startsWith('/world/')) return next();
    if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405;
      res.end('method-not-allowed');
      return;
    }
    let rel: string;
    try {
      rel = decodeURIComponent(path.slice('/world/'.length));
    } catch {
      res.statusCode = 400;
      res.end('bad-request');
      return;
    }
    if (!rel || rel.includes('\0')) {
      res.statusCode = 404;
      res.end('not-found');
      return;
    }
    const target = resolve(root, rel);
    if (!target.startsWith(root + sep)) {
      res.statusCode = 403;
      res.end('forbidden');
      return;
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      res.statusCode = 404;
      res.end('not-found');
      return;
    }
    const type = target.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('content-type', type);
    res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    if (method === 'HEAD') {
      res.setHeader('content-length', String(statSync(target).size));
      res.end();
      return;
    }
    res.end(readFileSync(target));
  };
}

export function worldPlugin(opts: { dir?: string } = {}): Plugin {
  let worldDir = '';
  let outDir = '';
  let isBuild = false;
  return {
    name: 'qimingxing-world',
    configResolved(config) {
      worldDir = resolve(config.root, opts.dir ?? 'src/content/world');
      outDir = resolve(config.root, config.build.outDir);
      isBuild = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use(createWorldMiddleware(worldDir));
    },
    closeBundle() {
      if (!isBuild || !existsSync(worldDir)) return;
      cpSync(worldDir, join(outDir, 'world'), { recursive: true });
    },
  };
}
