#!/usr/bin/env node
// Minimal static file server for the exported site (`out/`). Local use only: it lets you try the
// static export and is what the end-to-end tests run against. No dependencies, no telemetry.
// Usage: node scripts/serve-out.mjs [--port 3000] [--dir out]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback;
};
const port = Number(option('--port', process.env.PORT ?? '3000'));
const root = resolve(option('--dir', 'out'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8',
};

if (!existsSync(root)) {
  console.error(`"${root}" does not exist. Run the build first.`);
  process.exit(1);
}

/** Resolves a URL path to a file inside `root`, or undefined. Never leaves `root`. */
function resolveFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const target = normalize(join(root, decoded));
  if (target !== root && !target.startsWith(root + sep)) return undefined;
  const candidates = [target, join(target, 'index.html'), `${target}.html`];
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
}

const server = createServer((request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }
  let file;
  try {
    file = resolveFile(pathname);
  } catch {
    file = undefined;
  }
  const status = file === undefined ? 404 : 200;
  const served = file ?? resolveFile('/404.html');
  if (served === undefined) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(status, {
    'content-type': TYPES[extname(served)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(served).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Serving ${root} at http://localhost:${port}`);
});
