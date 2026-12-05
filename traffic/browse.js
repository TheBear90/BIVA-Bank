#!/usr/bin/env node
// Tráfico legítimo continuo contra las dos apps de BIVA Bank: da una línea base
// de "buenos" para distinguir en F5 XC el tráfico normal del ataque, y para que
// los paneles se vean vivos durante la demo. Sin payloads maliciosos.
'use strict';

const LEGACY = process.env.LEGACY || 'http://legacy:8081';
const MODERN = process.env.MODERN || 'http://modern:8080';
const DELAY_MS = Math.max(300, Number(process.env.DELAY_MS || 1200));

const LEGACY_PATHS = ['/', '/inicio', '/movimientos?q=Transferencia', '/transferencias', '/resumenes', '/datos'];
const MODERN_PATHS = ['/api/system/health', '/api/accounts/search?product=savings', '/api/transactions', '/api/accounts/search?product=credit-card', '/'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function hit(url, body) {
  try {
    const opts = { headers: { 'X-Demo-Traffic': 'legit-user' } };
    if (body) { opts.method = 'POST'; opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch(url, opts);
    console.log(new Date().toISOString(), r.status, url);
  } catch (e) {
    console.log(new Date().toISOString(), 'ERR', url, String(e).slice(0, 40));
  }
}

async function main() {
  console.log('Tráfico legítimo →', LEGACY, '/', MODERN);
  for (;;) {
    await hit(LEGACY + pick(LEGACY_PATHS));
    await sleep(DELAY_MS);
    await hit(MODERN + pick(MODERN_PATHS));
    await sleep(DELAY_MS);
    // un login benigno esporádico en la app moderna
    if (Math.random() < 0.3) { await hit(MODERN + '/api/auth/login', { username: 'biva.demo', password: 'demo-only' }); await sleep(DELAY_MS); }
  }
}
main();
