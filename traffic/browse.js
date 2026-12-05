#!/usr/bin/env node
// Tráfico LEGÍTIMO continuo contra las dos apps de BIVA Bank.
//
// Importante para la demo: este tráfico sale server-to-server (no desde el
// navegador), así que apuntando MODERN/LEGACY al dominio de F5 XC, cada request
// pasa por F5 y se ve con su status real en Security Events, Requests y API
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

async function hit(url, method = 'GET', body) {
  try {
    const opts = { method, headers: { 'X-Demo-Traffic': 'legit-user', 'User-Agent': UA } };
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch(url, opts);
    console.log(new Date().toISOString(), method, r.status, url);
  } catch (e) {
    console.log(new Date().toISOString(), method, 'ERR', url, String(e).slice(0, 40));
  }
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
    i++;
  }
}
main();
