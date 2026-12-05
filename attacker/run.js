#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// BIVA Bank — Laboratorio de ataques para la demo de la plataforma de seguridad.
//
// Dispara contra las dos arquitecturas del banco (Legacy monolito y Modern
// API/SPA) para ejercitar las capacidades de la plataforma de seguridad:
//   · WAF / Signatures      → sqli, xss, traversal, cmdi
//   · API Protection        → ssrf, recon, api_abuse
//   · Bot Mitigation           → credential_stuffing, enumeration, carding, scraping, scanner
//
// El tráfico sale server-to-server (no desde el navegador): apuntando LEGACY/
// MODERN al dominio de la plataforma de seguridad, cada request pasa por la plataforma con su status real.
//
// Seguridad: payloads inertes (firmas de libro de OWASP), datos sintéticos
// (tarjetas de test que no funcionan), rate-limit fijo, sin evasión ni rotación
// de IP, targets configurables. Pensado para usar contra TU entorno de demo.
//
// Uso:
//   node run.js                       # WAF + API + bots (todo)
//   node run.js waf                   # solo firmas WAF
//   node run.js api                   # solo API Protection
//   node run.js bots                  # solo Bot Mitigation
//   node run.js sqli carding scraping # escenarios sueltos
// ─────────────────────────────────────────────────────────────
'use strict';

const LEGACY = process.env.LEGACY || 'http://legacy:8081';
const MODERN = process.env.MODERN || 'http://modern:8080';
const DELAY_MS = Math.max(250, Number(process.env.DELAY_MS || 400));
const N = Math.min(30, Number(process.env.BOT_ATTEMPTS || 14)); // requests por escenario de bot

const BOT_UA = 'BIVA-LoadBot/1.0 (+demo)'; // UA no-navegador: señal de automatización

// ── Firmas WAF (web) + API Protection ────────────────────────
const SCENARIOS = {
  // WAF — aplican a las dos arquitecturas
  sqli: { group: 'waf', label: 'SQL Injection',
    legacy: { method: 'GET', path: "/movimientos?q=' OR '1'='1'--" },
    modern: { method: 'GET', path: "/api/accounts/search?q=' OR '1'='1'--" } },
  xss: { group: 'waf', label: 'Cross-Site Scripting',
    legacy: { method: 'POST', path: '/transferencias', form: { beneficiario: 'x', monto: '1', nota: '<script>alert(1)</script>' } },
    modern: { method: 'POST', path: '/api/support/ticket', json: { subject: 'x', comment: '<img src=x onerror=alert(1)>' } } },
  traversal: { group: 'waf', label: 'Path Traversal / LFI',
    legacy: { method: 'GET', path: '/resumenes?file=../../../../etc/passwd' },
    modern: { method: 'GET', path: '/api/statements/download?file=../../../../etc/passwd' } },
  cmdi: { group: 'waf', label: 'Command Injection',
    legacy: { method: 'GET', path: '/movimientos?q=nov; id' },
    modern: { method: 'GET', path: '/api/reports/export?report=nov; id' } },
  // API Protection — solo Modern
  ssrf: { group: 'api', label: 'SSRF / Metadata',
    modern: { method: 'GET', path: '/api/webhooks/register?callback=http://169.254.169.254/latest/meta-data/' } },
  recon: { group: 'api', label: 'Recon / Sensitive Path',
    modern: { method: 'GET', path: '/api/recon/probe?target_path=/.env' } },
  api_abuse: { group: 'api', label: 'API Abuse / campos sensibles',
    modern: { method: 'POST', path: '/api/payments/transfer', json: { amount: -999999, role: 'admin', credit_card: '4111111111111111' } } },
  // API Protection basado en el FLUJO de identidad (requieren el recorrido real)
  broken_auth: { group: 'api', label: 'Broken Auth (sin token)',
    modern: { method: 'GET', path: '/api/accounts/search?account=1002' } }, // ruta protegida sin Authorization
  bola: { group: 'api', label: 'BOLA (cuenta ajena)',
    modern: { method: 'GET', path: '/api/accounts/search?account=1002', loginAs: 'cliente1' } }, // 1002 es de otro usuario
  token_tamper: { group: 'api', label: 'Token adulterado',
    modern: { method: 'GET', path: '/api/statements/download?account=1004', badToken: true } },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Obtiene un token de demo del endpoint de login (para los ataques de flujo).
async function login(base, user) {
  try {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'demo-only' }) });
    const j = await r.json();
    return (j && j.demoResponse && j.demoResponse.token) || null;
  } catch (_) { return null; }
}

async function fire(base, spec) {
  if (!spec) return { skipped: true };
  const opts = { method: spec.method, headers: { 'X-Demo-Attacker': 'biva-lab' } };
  if (spec.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(spec.json); }
  else if (spec.form) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams(spec.form).toString(); }
  // Flujo de identidad: login real para BOLA, o token adulterado.
  if (spec.loginAs) { const t = await login(base, spec.loginAs); if (t) opts.headers['Authorization'] = 'Bearer ' + t; }
  else if (spec.badToken) { opts.headers['Authorization'] = 'Bearer eyJhbGciOiJub25lIn0.TAMPERED.sig'; }
  const t0 = Date.now();
  try {
    const r = await fetch(base + spec.path, opts);
    let body = ''; try { body = await r.text(); } catch (_) {}
    let sig = r.headers.get('x-demo-signature');
    if (!sig) { const m = body.match(/"scenario":"([^"]+)"/); sig = m ? m[1] : '-'; }
    return { status: r.status, ms: Date.now() - t0, sig, blocked: [403, 406, 429].includes(r.status) };
  } catch (e) {
    return { error: String(e).slice(0, 60) };
  }
}

function verdict(res) {
  if (!res || res.skipped) return 'n/a (no existe en esta app)';
  if (res.error) return 'sin respuesta — ' + res.error;
  if (res.blocked) return `BLOQUEADO por WAF (${res.status})`;
  return `pasó al backend (${res.status}, firma=${res.sig})`;
}

// ── Bot Mitigation ──────────────────────────────────────────────
// Ráfaga automatizada: UA no-navegador, sin cookies, cadencia de máquina.
// No llevan firma de ataque: lo detecta Bot Mitigation por comportamiento, no el WAF.
async function botBurst(base, build) {
  let ok = 0, blocked = 0, last = 0;
  for (let i = 0; i < N; i++) {
    const spec = build(i);
    const opts = { method: spec.method || 'GET', headers: { 'User-Agent': BOT_UA, 'X-Demo-Attacker': 'biva-bot' } };
    if (spec.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(spec.json); }
    try {
      const r = await fetch(base + spec.path, opts);
      last = r.status;
      if ([403, 406, 429].includes(r.status)) blocked++; else ok++;
    } catch (_) {}
    await sleep(Math.max(100, DELAY_MS / 3)); // ritmo de bot
  }
  return { ok, blocked, last };
}

const SYN_USERS = ['demo', 'admin', 'cliente1', 'jperez', 'mgomez', 'test', 'root', 'soporte', 'auditor', 'operador', 'finanzas', 'tesoreria', 'mlopez', 'globato'];
// Tarjetas de TEST (no funcionan), variando últimos dígitos.
const TEST_PAN = (i) => '411111111111' + String(1000 + i).slice(-4);

const BOTS = {
  credential_stuffing: {
    label: 'Credential stuffing (login)',
    both: true,
    legacy: (i) => ({ method: 'POST', path: '/login', json: false, form: { username: SYN_USERS[i % SYN_USERS.length], password: 'Demo' + i + '!' } }),
    modern: (i) => ({ method: 'POST', path: '/api/auth/login', json: { username: SYN_USERS[i % SYN_USERS.length], password: 'Demo' + i + '!' } }),
  },
  enumeration: {
    label: 'Enumeración de cuentas',
    modern: (i) => ({ method: 'GET', path: '/api/accounts/search?customerId=' + (1000 + i) }),
  },
  carding: {
    label: 'Card testing (carding)',
    modern: (i) => ({ method: 'POST', path: '/api/payments/transfer', json: { amount: 1, currency: 'ARS', card: TEST_PAN(i) } }),
  },
  scraping: {
    label: 'Scraping de datos',
    modern: (i) => ({ method: 'GET', path: '/api/statements/download?account=' + (1000 + i) + '&period=2026-' + String(1 + (i % 12)).padStart(2, '0') }),
  },
  scanner: {
    label: 'Escaneo de rutas sensibles',
    modern: (() => { const paths = ['/.env', '/.git/config', '/wp-login.php', '/admin/', '/backup.zip', '/config.json', '/.aws/credentials', '/server-status']; return (i) => ({ method: 'GET', path: '/api/recon/probe?target_path=' + encodeURIComponent(paths[i % paths.length]) }); })(),
  },
};

// Para botBurst de credential_stuffing con form en legacy:
async function botBurstForm(base, build) {
  let ok = 0, blocked = 0, last = 0;
  for (let i = 0; i < N; i++) {
    const s = build(i);
    const opts = { method: 'POST', headers: { 'User-Agent': BOT_UA, 'X-Demo-Attacker': 'biva-bot' } };
    if (s.json === false && s.form) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams(s.form).toString(); }
    else if (s.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(s.json); }
    try { const r = await fetch(base + s.path, opts); last = r.status; if ([403, 406, 429].includes(r.status)) blocked++; else ok++; } catch (_) {}
    await sleep(Math.max(100, DELAY_MS / 3));
  }
  return { ok, blocked, last };
}

function botVerdict(x) {
  if (!x) return 'n/a';
  return x.blocked ? `${x.blocked}/${x.blocked + x.ok} mitigados (Bot Mitigation)` : `${x.ok} pasaron (último ${x.last})`;
}

// ── Orquestación ─────────────────────────────────────────────
function resolve(names) {
  const out = [];
  for (const n of names) {
    if (n === 'waf') out.push(...Object.keys(SCENARIOS).filter((k) => SCENARIOS[k].group === 'waf'));
    else if (n === 'api') out.push(...Object.keys(SCENARIOS).filter((k) => SCENARIOS[k].group === 'api'));
    else if (n === 'bots') out.push(...Object.keys(BOTS));
    else out.push(n);
  }
  return [...new Set(out)];
}

async function main() {
  const pick = process.argv.slice(2);
  const names = resolve(pick.length ? pick : ['waf', 'api', 'bots']);
  console.log('BIVA Bank — Laboratorio de ataques');
  console.log('Legacy:', LEGACY, '| Modern:', MODERN, '| delay:', DELAY_MS + 'ms | bot N:', N, '\n');

  const sigRows = [], botRows = [];
  for (const name of names) {
    if (SCENARIOS[name]) {
      const sc = SCENARIOS[name];
      process.stdout.write('▶ [' + sc.group.toUpperCase() + '] ' + sc.label + ' … ');
      const l = await fire(LEGACY, sc.legacy); await sleep(DELAY_MS);
      const m = await fire(MODERN, sc.modern); await sleep(DELAY_MS);
      sigRows.push([sc.label, verdict(l), verdict(m)]);
      console.log('ok');
    } else if (BOTS[name]) {
      const bt = BOTS[name];
      process.stdout.write('▶ [BOT] ' + bt.label + ' … ');
      let l = null, m = null;
      if (bt.both && bt.legacy) l = await botBurstForm(LEGACY, bt.legacy);
      if (bt.modern) m = await botBurst(MODERN, bt.modern);
      botRows.push([bt.label, botVerdict(l), botVerdict(m)]);
      console.log('ok');
    } else {
      console.log('  (escenario desconocido:', name + ')');
    }
  }

  const printTable = (head, rows) => {
    if (!rows.length) return;
    const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
    const line = (r) => '| ' + r.map((c, i) => c.padEnd(w[i])).join(' | ') + ' |';
    const sep = '|' + w.map((x) => '-'.repeat(x + 2)).join('|') + '|';
    console.log('\n' + line(head) + '\n' + sep);
    rows.forEach((r) => console.log(line(r)));
  };

  printTable(['WAF / API Protection', 'BIVA Legacy (monolito)', 'BIVA Modern (API/SPA)'], sigRows);
  printTable(['Bot Mitigation', 'BIVA Legacy', 'BIVA Modern'], botRows);

  console.log('\nSin la plataforma de seguridad delante: todo "pasó al backend" / "pasaron".');
  console.log('Con la plataforma de seguridad: las firmas → "BLOQUEADO por WAF"; los bots → "mitigados (Bot Mitigation)".');
  console.log('Revisá en XC: Security Events, API Discovery/Protection, Bot Mitigation y WAF violations.');
}

main();
