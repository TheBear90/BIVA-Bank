#!/usr/bin/env node
// Tráfico LEGÍTIMO continuo contra las dos apps de BIVA Bank.
//
// Importante para la demo: este tráfico sale server-to-server (no desde el
// navegador), así que apuntando MODERN/LEGACY al dominio de la plataforma de seguridad, cada request
// pasa por la plataforma y se ve con su status real en Security Events, Requests y API
// Discovery. Recorre TODA la superficie de API para que Discovery arme el
// inventario completo. Sin payloads maliciosos.
'use strict';

const LEGACY = process.env.LEGACY || 'http://legacy:8081';
const MODERN = process.env.MODERN || 'http://modern:8080';
const DELAY_MS = Math.max(300, Number(process.env.DELAY_MS || 1000));

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// Recorrido de API moderno: método, ruta y (si aplica) cuerpo. Todo benigno.
const MODERN_CALLS = [
  ['GET', '/api/system/health'],
  ['GET', '/api/accounts/search?product=savings&segment=retail'],
  ['GET', '/api/accounts/search?product=credit-card&segment=business'],
  ['GET', '/api/accounts/search?product=loan&segment=retail'],
  ['GET', '/api/products/search?q=plazo-fijo'],
  ['GET', '/api/transactions'],
  ['POST', '/api/auth/login', { username: 'biva.demo', password: 'demo-only' }],
  ['POST', '/api/payments/transfer', { amount: 1250, currency: 'ARS', fromAccount: '001-demo', toAccount: '002-demo' }],
  ['POST', '/api/users/profile', { userId: 'usr_demo', channel: 'web', displayName: 'Cliente Demo' }],
  ['GET', '/api/statements/download?account=001-demo&period=2026-11'],
  ['POST', '/api/cart/checkout', { items: 1, amount: 980 }],
  ['POST', '/api/webhooks/register', { url: 'https://partner.demo/callback', event: 'payment.ok' }],
  ['GET', '/api/support/ticket?status=open'],
  ['GET', '/'],
];

const LEGACY_PATHS = ['/', '/inicio', '/movimientos?q=Transferencia', '/movimientos?q=Pago', '/transferencias', '/resumenes', '/datos'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function hit(url, method = 'GET', body, headers = {}) {
  try {
    const opts = { method, headers: { 'X-Demo-Traffic': 'legit-user', 'User-Agent': UA, ...headers } };
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch(url, opts);
    console.log(new Date().toISOString(), method, r.status, url);
    return r;
  } catch (e) {
    console.log(new Date().toISOString(), method, 'ERR', url, String(e).slice(0, 40));
    return null;
  }
}

// Recorrido autenticado coherente: login → token → operar sobre la cuenta PROPIA.
// Genera una sesión de API con Authorization que la plataforma de seguridad ve como flujo legítimo.
async function journey() {
  try {
    const r = await fetch(MODERN + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ username: 'cliente1', password: 'demo-only' }) });
    const j = await r.json();
    const token = j && j.demoResponse && j.demoResponse.token;
    console.log(new Date().toISOString(), 'POST', r.status, MODERN + '/api/auth/login (journey)');
    if (!token) return;
    const auth = { Authorization: 'Bearer ' + token };
    await sleep(400);
    await hit(MODERN + '/api/accounts/search?account=1004', 'GET', null, auth);   // cuenta propia
    await sleep(400);
    await hit(MODERN + '/api/payments/transfer', 'POST', { amount: 2500, currency: 'ARS', fromAccount: '1004', toAccount: '1008' }, auth);
    await sleep(400);
    await hit(MODERN + '/api/statements/download?account=1004&period=2026-11', 'GET', null, auth);
  } catch (_) {}
}

async function main() {
  console.log('Tráfico legítimo →', LEGACY, '/', MODERN);
  let i = 0;
  for (;;) {
    // Recorre el API moderno en orden (cubre todos los endpoints para Discovery)
    const [m, p, b] = MODERN_CALLS[i % MODERN_CALLS.length];
    await hit(MODERN + p, m, b);
    await sleep(DELAY_MS);
    // Intercala navegación del monolito
    await hit(LEGACY + pick(LEGACY_PATHS));
    await sleep(DELAY_MS);
    // Cada tanto, un recorrido autenticado completo (login → operar sobre lo propio)
    if (i % 5 === 4) { await journey(); await sleep(DELAY_MS); }
    i++;
  }
}
main();
