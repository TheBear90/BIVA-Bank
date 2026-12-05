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
// Origins "directos" (sin la plataforma de seguridad adelante) para el modo
// comparación. Si no se setean, se usan los mismos que los protegidos.
const LEGACY_DIRECT = norm(process.env.LEGACY_DIRECT, process.env.LEGACY || 'http://legacy:8081');
const MODERN_DIRECT = norm(process.env.MODERN_DIRECT, process.env.MODERN || 'http://modern:8080');
const MAX_BOT = 30; // tope duro de requests por escenario de bot (modo seguro)

// Hallazgos de postura (CNAPP) — orientativos sobre este repo (contenedores / IaC /
// config / código). No es un escaneo real; representa lo que reportaría un CNAPP.
const POSTURE = [
  { id: 'CWP-001', category: 'CWP · Contenedor', severity: 'high', resource: 'legacy/Dockerfile, server/Dockerfile', control: 'CIS Docker 4.1 / PCI 2.2', finding: 'Los contenedores corren como root (sin instrucción USER)', remediation: 'Agregar un usuario sin privilegios y USER en el Dockerfile' },
  { id: 'IAC-002', category: 'IaC', severity: 'medium', resource: 'render.yaml', control: 'CIS / Supply chain', finding: 'Imágenes base sin digest fijado (node:22-alpine, php:8.3-cli)', remediation: 'Fijar el digest (image@sha256:...) para builds reproducibles' },
  { id: 'CSPM-003', category: 'CSPM · Exposición', severity: 'high', resource: 'biva-legacy, biva-modern (web services)', control: 'PCI 1.3 / Exposición', finding: 'Servicios expuestos a Internet sin una capa de seguridad adelante por defecto', remediation: 'Publicar detrás de WAAP/WAF y restringir el origin al proveedor' },
  { id: 'CWP-004', category: 'CWP · Contenedor', severity: 'medium', resource: 'contenedores', control: 'CIS Docker 5.x', finding: 'Sin límites de recursos ni health checks de liveness/readiness definidos', remediation: 'Definir límites de CPU/memoria y health checks' },
  { id: 'CODE-005', category: 'Code / Dependencias', severity: 'low', resource: 'repo', control: 'Supply chain', finding: 'Sin lockfile ni escaneo de dependencias en CI', remediation: 'Agregar lockfile y escaneo de dependencias (SCA) al pipeline' },
  { id: 'SEC-006', category: 'Secrets', severity: 'info', resource: 'repo', control: 'PCI 3 / 8', finding: 'Sin secretos hardcodeados detectados (datos de demo sintéticos)', remediation: 'Mantener el escaneo de secretos activo en el pipeline' },
];

function summarize(rows) {
  let passed = 0, blocked = 0, na = 0; const lat = [];
  for (const r of rows) {
    for (const cell of [r.legacy, r.modern, r.direct && r.direct.legacy, r.direct && r.direct.modern].filter(Boolean)) {
      if (cell.state === 'passed') passed++; else if (cell.state === 'blocked') blocked++; else if (cell.state === 'na') na++;
      if (cell.ms) lat.push(cell.ms);
    }
  }
  const avgMs = lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : null;
  return { scenarios: rows.length, passed, blocked, na, avgMs };
}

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
    return send(res, 200, {
      protected: { legacy: LEGACY, modern: MODERN },
      direct: { legacy: LEGACY_DIRECT, modern: MODERN_DIRECT }
    });
  }
  if (u.pathname === '/api/health') {
    return send(res, 200, { ok: true, service: 'biva-console' });
  }
  if (u.pathname === '/api/posture') {
    const by = (s) => POSTURE.filter((f) => f.severity === s).length;
    return send(res, 200, { ok: true, findings: POSTURE, summary: { total: POSTURE.length, high: by('high'), medium: by('medium'), low: by('low') } });
  }
  if (u.pathname === '/api/run' && req.method === 'POST') {
    const body = await readBody(req);
    const names = Array.isArray(body.scenarios) && body.scenarios.length ? body.scenarios : ['all'];
    const opts = { delay: body.delay || 300, botAttempts: Math.min(MAX_BOT, Math.max(1, body.botAttempts || 12)) };
    // Targets: los que manda la UI (perfil), o los del server. Normalizados.
    const P = body.targets || {};
    const pLegacy = norm(P.legacy, LEGACY), pModern = norm(P.modern, MODERN);
    try {
      if (body.compare) {
        const D = body.directTargets || {};
        const dLegacy = norm(D.legacy, LEGACY_DIRECT), dModern = norm(D.modern, MODERN_DIRECT);
        const prot = await engine.run(pLegacy, pModern, names, opts);
        const dir = await engine.run(dLegacy, dModern, names, opts);
        const rows = prot.map((r, i) => ({
          kind: r.kind, name: r.name, label: r.label,
          direct: { legacy: (dir[i] || {}).legacy, modern: (dir[i] || {}).modern },
          legacy: r.legacy, modern: r.modern
        }));
        return send(res, 200, { ok: true, compare: true, targets: { protected: { legacy: pLegacy, modern: pModern }, direct: { legacy: dLegacy, modern: dModern } }, rows, summary: summarize(rows) });
      }
      const rows = await engine.run(pLegacy, pModern, names, opts);
      return send(res, 200, { ok: true, compare: false, targets: { legacy: pLegacy, modern: pModern }, rows, summary: summarize(rows) });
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
