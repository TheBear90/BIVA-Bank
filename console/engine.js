// ─────────────────────────────────────────────────────────────
// Motor de ataque de la consola de demo BIVA Bank.
// Corre los escenarios server-to-server contra las DOS apps (legacy y modern)
// y devuelve resultados estructurados. (Mantener en sync con attacker/run.js.)
// Inerte: firmas de OWASP, datos sintéticos, rate-limit, targets configurables.
// ─────────────────────────────────────────────────────────────
'use strict';

const BOT_UA = 'BIVA-LoadBot/1.0 (+demo)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SCENARIOS = {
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
  ssrf: { group: 'api', label: 'SSRF / Metadata',
    modern: { method: 'GET', path: '/api/webhooks/register?callback=http://169.254.169.254/latest/meta-data/' } },
  recon: { group: 'api', label: 'Recon / Sensitive Path',
    modern: { method: 'GET', path: '/api/recon/probe?target_path=/.env' } },
  api_abuse: { group: 'api', label: 'API Abuse / campos sensibles',
    modern: { method: 'POST', path: '/api/payments/transfer', json: { amount: -999999, role: 'admin', credit_card: '4111111111111111' } } },
  broken_auth: { group: 'api', label: 'Broken Auth (sin token)',
    modern: { method: 'GET', path: '/api/accounts/search?account=1002' } },
  bola: { group: 'api', label: 'BOLA (cuenta ajena)',
    modern: { method: 'GET', path: '/api/accounts/search?account=1002', loginAs: 'cliente1' } },
  token_tamper: { group: 'api', label: 'Token adulterado',
    modern: { method: 'GET', path: '/api/statements/download?account=1004', badToken: true } },
};

const SYN_USERS = ['demo', 'admin', 'cliente1', 'jperez', 'mgomez', 'test', 'root', 'soporte', 'auditor', 'operador', 'finanzas', 'tesoreria', 'mlopez', 'globato'];
const TEST_PAN = (i) => '411111111111' + String(1000 + i).slice(-4);

const BOTS = {
  credential_stuffing: { label: 'Credential stuffing (login)', both: true,
    legacy: (i) => ({ method: 'POST', path: '/login', form: { username: SYN_USERS[i % SYN_USERS.length], password: 'Demo' + i + '!' } }),
    modern: (i) => ({ method: 'POST', path: '/api/auth/login', json: { username: SYN_USERS[i % SYN_USERS.length], password: 'Demo' + i + '!' } }) },
  enumeration: { label: 'Enumeración de cuentas',
    modern: (i) => ({ method: 'GET', path: '/api/accounts/search?customerId=' + (1000 + i) }) },
  carding: { label: 'Card testing (carding)',
    modern: (i) => ({ method: 'POST', path: '/api/payments/transfer', json: { amount: 1, currency: 'ARS', card: TEST_PAN(i) } }) },
  scraping: { label: 'Scraping de datos',
    modern: (i) => ({ method: 'GET', path: '/api/statements/download?account=' + (1000 + i) + '&period=2026-' + String(1 + (i % 12)).padStart(2, '0') }) },
  scanner: { label: 'Escaneo de rutas sensibles',
    modern: (() => { const p = ['/.env', '/.git/config', '/wp-login.php', '/admin/', '/backup.zip', '/config.json', '/.aws/credentials', '/server-status']; return (i) => ({ method: 'GET', path: '/api/recon/probe?target_path=' + encodeURIComponent(p[i % p.length]) }); })() },
};

async function login(base, user) {
  try {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'demo-only' }) });
    const j = await r.json();
    return (j && j.demoResponse && j.demoResponse.token) || null;
  } catch (_) { return null; }
}

async function fire(base, spec) {
  if (!base || !spec) return { skipped: true };
  const opts = { method: spec.method, headers: { 'X-Demo-Attacker': 'biva-console' } };
  if (spec.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(spec.json); }
  else if (spec.form) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams(spec.form).toString(); }
  if (spec.loginAs) { const t = await login(base, spec.loginAs); if (t) opts.headers['Authorization'] = 'Bearer ' + t; }
  else if (spec.badToken) { opts.headers['Authorization'] = 'Bearer eyJhbGciOiJub25lIn0.TAMPERED.sig'; }
  const t0 = Date.now();
  try {
    const r = await fetch(base + spec.path, opts);
    let body = ''; try { body = await r.text(); } catch (_) {}
    let sig = r.headers.get('x-demo-signature');
    if (!sig) { const m = body.match(/"scenario":"([^"]+)"/); sig = m ? m[1] : '-'; }
    return { status: r.status, ms: Date.now() - t0, sig, blocked: [403, 406, 429].includes(r.status) };
  } catch (e) { return { error: String(e).slice(0, 80) }; }
}

function verdict(res) {
  if (!res || res.skipped) return { text: 'n/a', state: 'na' };
  if (res.error) return { text: 'sin respuesta', state: 'err' };
  if (res.blocked) return { text: `BLOQUEADO (${res.status})`, state: 'blocked' };
  return { text: `pasó (${res.status}, ${res.sig})`, state: 'passed' };
}

async function botBurst(base, build, N, delay) {
  if (!base || !build) return null;
  let ok = 0, blocked = 0, last = 0;
  for (let i = 0; i < N; i++) {
    const s = build(i);
    const opts = { method: s.method || 'GET', headers: { 'User-Agent': BOT_UA, 'X-Demo-Attacker': 'biva-bot' } };
    if (s.json) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(s.json); }
    else if (s.form) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; opts.body = new URLSearchParams(s.form).toString(); }
    try { const r = await fetch(base + s.path, opts); last = r.status; if ([403, 406, 429].includes(r.status)) blocked++; else ok++; } catch (_) {}
    await sleep(Math.max(80, delay / 3));
  }
  return { ok, blocked, last };
}

function botVerdict(x) {
  if (!x) return { text: 'n/a', state: 'na' };
  if (x.blocked) return { text: `${x.blocked}/${x.blocked + x.ok} mitigados`, state: 'blocked' };
  return { text: `${x.ok} pasaron (${x.last})`, state: 'passed' };
}

function resolve(names) {
  const out = [];
  for (const n of names) {
    if (n === 'all') out.push(...Object.keys(SCENARIOS), ...Object.keys(BOTS));
    else if (n === 'waf') out.push(...Object.keys(SCENARIOS).filter((k) => SCENARIOS[k].group === 'waf'));
    else if (n === 'api') out.push(...Object.keys(SCENARIOS).filter((k) => SCENARIOS[k].group === 'api'));
    else if (n === 'bots') out.push(...Object.keys(BOTS));
    else out.push(n);
  }
  return [...new Set(out)];
}

// Corre los escenarios pedidos contra las dos apps. Devuelve filas estructuradas.
async function run(legacyBase, modernBase, names, opts = {}) {
  const delay = Math.max(150, opts.delay || 300);
  const N = Math.min(30, opts.botAttempts || 12);
  const rows = [];
  for (const name of resolve(names)) {
    if (SCENARIOS[name]) {
      const sc = SCENARIOS[name];
      const l = await fire(legacyBase, sc.legacy); await sleep(delay);
      const m = await fire(modernBase, sc.modern); await sleep(delay);
      rows.push({ kind: sc.group, name, label: sc.label, legacy: verdict(l), modern: verdict(m) });
    } else if (BOTS[name]) {
      const bt = BOTS[name];
      const l = bt.both && bt.legacy ? await botBurst(legacyBase, bt.legacy, N, delay) : null;
      const m = bt.modern ? await botBurst(modernBase, bt.modern, N, delay) : null;
      rows.push({ kind: 'bot', name, label: bt.label, legacy: botVerdict(l), modern: botVerdict(m) });
    }
  }
  return rows;
}

module.exports = { SCENARIOS, BOTS, resolve, run };
