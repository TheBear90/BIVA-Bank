#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// BIVA Bank — Laboratorio de ataques para la demo de F5 Distributed Cloud.
//
// Dispara las MISMAS clases de ataque contra las dos arquitecturas del banco
// (Legacy monolito y Modern API/SPA) y arma una tabla comparativa. Suma un
// escenario de credential stuffing para la parte de Bot Defense.
//
// - Payloads: firmas de libro de OWASP (inertes contra estos backends de demo).
// - Rate-limit fijo, sin fuzzing infinito, sin evasión ni rotación de IP.
// - Targets por variable de entorno; default = servicios del docker-compose.
//   Para apuntar detrás de F5 XC:
//     LEGACY=https://legacy.tu-dominio MODERN=https://banco.tu-dominio node run.js
//
// Uso:
//   node run.js                  # todos los escenarios
//   node run.js sqli xss bot     # algunos
// ─────────────────────────────────────────────────────────────
'use strict';

const LEGACY = process.env.LEGACY || 'http://legacy:8081';
const MODERN = process.env.MODERN || 'http://modern:8080';
const DELAY_MS = Math.max(250, Number(process.env.DELAY_MS || 400));
const BOT_ATTEMPTS = Math.min(20, Number(process.env.BOT_ATTEMPTS || 12));

const SCENARIOS = {
  sqli: {
    label: 'SQL Injection',
    legacy: { method: 'GET', path: "/movimientos?q=' OR '1'='1'--" },
    modern: { method: 'GET', path: "/api/accounts/search?q=' OR '1'='1'--" },
  },
  xss: {
    label: 'Cross-Site Scripting',
    legacy: { method: 'POST', path: '/transferencias', form: { beneficiario: 'x', monto: '1', nota: '<script>alert(1)</script>' } },
    modern: { method: 'POST', path: '/api/support/ticket', json: { subject: 'x', comment: '<img src=x onerror=alert(1)>' } },
  },
  traversal: {
    label: 'Path Traversal / LFI',
    legacy: { method: 'GET', path: '/resumenes?file=../../../../etc/passwd' },
    modern: { method: 'GET', path: '/api/statements/download?file=../../../../etc/passwd' },
  },
  cmdi: {
    label: 'Command Injection',
    legacy: { method: 'GET', path: '/movimientos?q=nov; id' },
    modern: { method: 'GET', path: '/api/reports/export?report=nov; id' },
  },
  // Solo API — no existen en el monolito, aparecen al "modernizar".
  ssrf: {
    label: 'SSRF / Metadata',
    modern: { method: 'GET', path: '/api/webhooks/register?callback=http://169.254.169.254/latest/meta-data/' },
  },
  recon: {
    label: 'Recon / Sensitive Path',
    modern: { method: 'GET', path: '/api/recon/probe?target_path=/.env' },
  },
  api_abuse: {
    label: 'API Abuse / campos sensibles',
    modern: { method: 'POST', path: '/api/payments/transfer', json: { amount: -999999, role: 'admin', credit_card: '4111111111111111' } },
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fire(base, spec) {
  if (!spec) return { skipped: true };
  const opts = { method: spec.method, headers: { 'X-Demo-Attacker': 'biva-lab' } };
  if (spec.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(spec.json); }
  else if (spec.form) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams(spec.form).toString(); }
  const t0 = Date.now();
  try {
    const r = await fetch(base + spec.path, opts);
    let body = ''; try { body = await r.text(); } catch (_) {}
    // Legacy expone la firma en un header; Modern la trae en el JSON (scenario).
    let sig = r.headers.get('x-demo-signature');
    if (!sig) { const m = body.match(/"scenario":"([^"]+)"/); sig = m ? m[1] : '-'; }
    return { status: r.status, ms: Date.now() - t0, sig, blocked: [403, 406, 429].includes(r.status), bytes: body.length };
  } catch (e) {
    return { error: String(e).slice(0, 60), ms: Date.now() - t0 };
  }
}

function verdict(res) {
  if (!res || res.skipped) return 'n/a (no existe en esta app)';
  if (res.error) return 'sin respuesta — ' + res.error;
  if (res.blocked) return `BLOQUEADO por WAF (${res.status})`;
  return `pasó al backend (${res.status}, firma=${res.sig})`;
}

// Credential stuffing para Bot Defense: ráfaga de logins "válidos de forma"
// con credenciales de lista. Sin firma de ataque — lo detecta Bot Defense, no el WAF.
async function botRun(base, loginSpec) {
  const users = ['demo', 'admin', 'cliente1', 'jperez', 'mgomez', 'test', 'root', 'soporte', 'auditor', 'operador', 'finanzas', 'tesoreria'];
  let ok = 0, blocked = 0, last = 0;
  for (let i = 0; i < BOT_ATTEMPTS; i++) {
    const u = users[i % users.length];
    const opts = { method: 'POST', headers: { 'X-Demo-Attacker': 'biva-bot' } };
    if (loginSpec.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify({ username: u, password: 'Demo' + i + '!' }); }
    else { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams({ username: u, password: 'Demo' + i + '!' }).toString(); }
    try {
      const r = await fetch(base + loginSpec.path, opts);
      last = r.status;
      if ([403, 406, 429].includes(r.status)) blocked++; else ok++;
    } catch (_) {}
    await sleep(Math.max(120, DELAY_MS / 2));
  }
  return { ok, blocked, last };
}

async function main() {
  const pick = process.argv.slice(2);
  const names = pick.length ? pick : [...Object.keys(SCENARIOS), 'bot'];
  console.log('BIVA Bank — Laboratorio de ataques');
  console.log('Legacy:', LEGACY, '| Modern:', MODERN, '| delay:', DELAY_MS + 'ms\n');

  const rows = [];
  for (const name of names) {
    if (name === 'bot') {
      process.stdout.write('▶ Credential stuffing (Bot Defense) … ');
      const l = await botRun(LEGACY, { path: '/login', json: false });
      const m = await botRun(MODERN, { path: '/api/auth/login', json: true });
      const fmt = (x) => x.blocked ? `${x.blocked}/${x.blocked + x.ok} bloqueados (Bot Defense)` : `${x.ok} intentos pasaron (último ${x.last})`;
      rows.push([`Credential stuffing (${BOT_ATTEMPTS})`, fmt(l), fmt(m)]);
      console.log('ok');
      continue;
    }
    const sc = SCENARIOS[name];
    if (!sc) { console.log('  (escenario desconocido:', name + ')'); continue; }
    process.stdout.write('▶ ' + sc.label + ' … ');
    const l = await fire(LEGACY, sc.legacy); await sleep(DELAY_MS);
    const m = await fire(MODERN, sc.modern); await sleep(DELAY_MS);
    rows.push([sc.label, verdict(l), verdict(m)]);
    console.log('ok');
  }

  const head = ['Ataque', 'BIVA Legacy (monolito)', 'BIVA Modern (API/SPA)'];
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (r) => '| ' + r.map((c, i) => c.padEnd(w[i])).join(' | ') + ' |';
  const sep = '|' + w.map((x) => '-'.repeat(x + 2)).join('|') + '|';
  console.log('\n' + line(head) + '\n' + sep);
  rows.forEach((r) => console.log(line(r)));
  console.log('\nSin F5 XC delante: el ataque "pasó al backend" en ambas arquitecturas.');
  console.log('Con F5 XC en bloqueo: la misma corrida muestra "BLOQUEADO por WAF".');
  console.log('Revisá en XC: Security Events, API Discovery/Protection, Bot Defense y WAF violations.');
}

main();
