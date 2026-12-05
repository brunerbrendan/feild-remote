// Field Remote server: serves the app and, in live mode, forwards /api/* to the
// SmartLink API with your developer key added. Needs Node 18+ and nothing else.
//
//   Sample data:  node server.js
//   Live:         SMARTLINK_API_BASE=... SMARTLINK_API_KEY=... APP_USER=... APP_PASSWORD=... node server.js
//
// Settings (environment variables; see .env.example):
//   PORT                  default 8080
//   SMARTLINK_API_BASE    SmartLink API root URL, from Weathermatic's docs
//   SMARTLINK_API_KEY     your developer key. Setting it turns on live mode.
//   SMARTLINK_KEY_HEADER  header the key goes in (default "Authorization": "Bearer <key>";
//                         any other name sends the bare key). Use what the docs say.
//   APP_USER / APP_PASSWORD  sign-in for the whole app. Required in live mode,
//                         because anyone who reaches this server could run valves.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8080);
const APP_DIR = path.resolve(__dirname, '..', 'docs');
const API_BASE = (process.env.SMARTLINK_API_BASE || '').replace(/\/$/, '');
const API_KEY = process.env.SMARTLINK_API_KEY || '';
const KEY_HEADER = process.env.SMARTLINK_KEY_HEADER || 'Authorization';
const USER = process.env.APP_USER || '';
const PASS = process.env.APP_PASSWORD || '';
const LIVE = Boolean(API_KEY);
const MAX_BODY = 1024 * 1024;

if (LIVE && (!API_BASE || !USER || !PASS)) {
  console.error('Live mode needs SMARTLINK_API_BASE, APP_USER and APP_PASSWORD as well as SMARTLINK_API_KEY.');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon'
};

function same(a, b) {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
}

function signedIn(req) {
  if (!USER) return true;
  const m = /^Basic (.+)$/.exec(req.headers.authorization || '');
  if (!m) return false;
  const [u, ...rest] = Buffer.from(m[1], 'base64').toString().split(':');
  return same(u, USER) & same(rest.join(':'), PASS);
}

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function proxy(req, res, url) {
  if (!LIVE) return send(res, 503, 'Live mode is off: set SMARTLINK_API_KEY on the server.');
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return send(res, 405, 'Method not allowed');
  const target = API_BASE + url.pathname.slice('/api'.length) + url.search;
  const headers = { Accept: 'application/json' };
  headers[KEY_HEADER] = KEY_HEADER.toLowerCase() === 'authorization' ? `Bearer ${API_KEY}` : API_KEY;
  let body;
  if (!['GET', 'DELETE'].includes(req.method)) {
    try { body = await readBody(req); } catch { return send(res, 413, 'Request too large'); }
    headers['Content-Type'] = req.headers['content-type'] || 'application/json';
  }
  try {
    const up = await fetch(target, { method: req.method, headers, body, signal: AbortSignal.timeout(20000) });
    const buf = Buffer.from(await up.arrayBuffer());
    send(res, up.status, buf, up.headers.get('content-type') || 'application/json', { 'Cache-Control': 'no-store' });
  } catch (e) {
    send(res, 502, 'Could not reach SmartLink: ' + e.message);
  }
}

function serveFile(res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.resolve(APP_DIR, '.' + rel);
  if (!file.startsWith(APP_DIR + path.sep)) return send(res, 403, 'Forbidden');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!signedIn(req)) {
    return send(res, 401, 'Sign in required', 'text/plain', { 'WWW-Authenticate': 'Basic realm="Field Remote", charset="UTF-8"' });
  }
  if (url.pathname === '/config.js') {
    const cfg = { dataSource: LIVE ? 'live' : 'mock', apiBase: '/api' };
    return send(res, 200, `window.APP_CONFIG = ${JSON.stringify(cfg)};\n`, TYPES['.js'], { 'Cache-Control': 'no-store' });
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return proxy(req, res, url);
  serveFile(res, url);
});

server.listen(PORT, () => {
  console.log(`Field Remote on http://localhost:${PORT} (${LIVE ? 'live SmartLink' : 'sample data'}${USER ? ', sign-in on' : ''})`);
});
