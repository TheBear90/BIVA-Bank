// ─────────────────────────────────────────────────────────────
// BIVA Bank — Consola de demo (tercera web).
// UI + backend que dispara ataques y tráfico contra las DOS apps (legacy y
// modern) en simultáneo, server-to-server, y muestra la comparación.
// El navegador habla solo con esta consola (same-origin); la consola hace los
// requests a las apps, así la plataforma de seguridad ve el status real y no hay problema de CORS.
// ─────────────────────────────────────────────────────────────
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const engine = require('./engine');

const PORT = process.env.PORT || 8083;
// En Render, LEGACY/MODERN llegan como host (sin esquema) vía fromService: le
// anteponemos https://. En local ya vienen con http://.
const norm = (u, d) => { let v = String(u || d).trim(); if (!/^https?:\/\//.test(v)) v = 'https://' + v; return v.replace(/\/+$/, ''); };
const LEGACY = norm(process.env.LEGACY, 'http://legacy:8081');
const MODERN = norm(process.env.MODERN, 'http://modern:8080');

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let d = ''; req.on('data', (c) => { d += c; if (d.length > 8192) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');

  if (u.pathname === '/api/targets') {
    return send(res, 200, { legacy: LEGACY, modern: MODERN });
  }
  if (u.pathname === '/api/health') {
    return send(res, 200, { ok: true, service: 'biva-console' });
  }
  if (u.pathname === '/api/run' && req.method === 'POST') {
    const body = await readBody(req);
    const names = Array.isArray(body.scenarios) && body.scenarios.length ? body.scenarios : ['all'];
    try {
      const rows = await engine.run(LEGACY, MODERN, names, { delay: body.delay || 300, botAttempts: body.botAttempts || 12 });
      return send(res, 200, { ok: true, legacy: LEGACY, modern: MODERN, rows });
    } catch (e) {
      return send(res, 500, { ok: false, error: String(e) });
    }
  }

  // Estáticos
  let rel = u.pathname === '/' ? '/index.html' : u.pathname;
  const fp = path.join(__dirname, 'public', path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (fp.startsWith(path.join(__dirname, 'public')) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
    const ext = path.extname(fp);
    const ct = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.svg' ? 'image/svg+xml' : 'text/plain';
    res.writeHead(200, { 'Content-Type': ct }); return res.end(fs.readFileSync(fp));
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
});

server.listen(PORT, () => console.log('BIVA Console on :' + PORT, '→ legacy', LEGACY, '| modern', MODERN));
