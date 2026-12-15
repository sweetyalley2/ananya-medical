'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PORT = 3000;
const MAX_PORT_ATTEMPTS = 10;
const EXPLICIT_PORT = process.env.PORT ? Number(process.env.PORT) : null;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_DIR = __dirname;

const STATIC_FILES = new Map([
  ['/', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/styles.css', { file: 'styles.css', type: 'text/css; charset=utf-8' }],
  ['/store.js', { file: 'store.js', type: 'application/javascript; charset=utf-8' }],
  ['/globe.js', { file: 'globe.js', type: 'application/javascript; charset=utf-8' }],
  ['/app.js', { file: 'app.js', type: 'application/javascript; charset=utf-8' }]
]);

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const entry = STATIC_FILES.get(reqPath);

  if (!entry || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const filePath = path.join(ROOT_DIR, entry.file);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, {
      'Content-Type': entry.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(data);
  });
});

server.once('listening', () => {
  const addr = server.address();
  console.log(`Ananya Medicine Notepad listening on http://${addr.address}:${addr.port}`);
});

function startListening(port, attempt) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && !EXPLICIT_PORT && attempt < MAX_PORT_ATTEMPTS) {
      startListening(port + 1, attempt + 1);
      return;
    }
    console.error(`Unable to start server on ${HOST}:${port} (${err.code || err.message})`);
    process.exitCode = 1;
  });

  server.listen(port, HOST);
}

startListening(EXPLICIT_PORT || DEFAULT_PORT, 0);
