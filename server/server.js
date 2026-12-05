// ─────────────────────────────────────────────────────────────
// Servidor de contenedor para BIVA Bank (app moderna).
// Permite correr la MISMA app que está en Vercel como un contenedor
// (para Render u otro host con Docker), reutilizando sin cambios el
// handler serverless de /api (../api/_demo-handler.js).
//
// No altera el deploy de Vercel: este archivo solo se usa en el contenedor.
// ─────────────────────────────────────────────────────────────
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const demoHandler = require(path.join(ROOT, 'api', '_demo-handler.js'));
const PORT = process.env.PORT || 8080;

const STATIC = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// Adapta un req/res nativo de Node a la interfaz estilo Vercel que espera el handler.
function shim(req, res, u) {
  req.query = Object.fromEntries(u.searchParams.entries());
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(obj));
    return res;
  };
  return { req, res };
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');

  if (u.pathname.startsWith('/api/')) {
    shim(req, res, u);
    const slug = u.pathname.replace(/^\/api\//, '').replace(/\/+$/, '') || 'waf-lab';
    try {
      await demoHandler(req, res, slug);
    } catch (e) {
      if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ ok: false, error: String(e) })); }
    }
    return;
  }

  // Estáticos + fallback SPA a index.html
  let rel = u.pathname === '/' ? '/index.html' : u.pathname;
  const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  let fp = path.join(ROOT, safe);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
    fp = path.join(ROOT, 'index.html');
  }
  const ct = STATIC[path.extname(fp)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': ct });
  res.end(fs.readFileSync(fp));
});

server.listen(PORT, () => console.log('BIVA Bank (modern) container on :' + PORT));
