const STATE = require('./_demo-state');

const ACTIVE_ENDPOINTS = {
  'system/health': {
    name: 'BIVA System Health',
    object: 'health_check',
    allowedMethods: ['GET'],
    description: 'Synthetic BIVA Bank health endpoint used by uptime checks and WAF demos.'
  },
  'accounts/search': {
    name: 'BIVA Account & Product Search',
    object: 'account_product_search',
    allowedMethods: ['GET', 'POST'],
    description: 'Active banking search endpoint for accounts, products, cards and loans.'
  },
  'products/search': {
    name: 'BIVA Product Search Legacy Alias',
    object: 'product_search',
    allowedMethods: ['GET', 'POST'],
    description: 'Legacy alias for active banking product search.'
  },
  'auth/login': {
    name: 'BIVA Authentication Login',
    object: 'auth_attempt',
    allowedMethods: ['POST', 'GET'],
    description: 'Demo login endpoint. It never authenticates real users.'
  },
  'payments/transfer': {
    name: 'BIVA Payments Transfer',
    object: 'transfer_attempt',
    allowedMethods: ['POST', 'GET'],
    description: 'Active banking transfer endpoint for demo transaction flows.'
  },
  'cart/checkout': {
    name: 'BIVA Checkout Legacy Alias',
    object: 'checkout_attempt',
    allowedMethods: ['POST', 'GET'],
    description: 'Legacy checkout endpoint kept for existing demo flows.'
  },
  'users/profile': {
    name: 'BIVA Customer Profile',
    object: 'profile_update',
    allowedMethods: ['POST', 'PATCH', 'GET'],
    description: 'Profile update endpoint for local demo users.'
  },
  'statements/download': {
    name: 'BIVA Statement Download',
    object: 'statement_download',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo banking statement endpoint. It never reads server files.'
  },
  'files/download': {
    name: 'BIVA File Download Legacy Alias',
    object: 'file_download',
    allowedMethods: ['GET', 'POST'],
    description: 'Legacy demo file endpoint. It never reads server files.'
  },
  'reports/export': {
    name: 'BIVA Reports Export',
    object: 'report_export',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo report export endpoint. It never executes shell commands.'
  },
  'webhooks/register': {
    name: 'BIVA Webhook Registration',
    object: 'webhook_registration',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo webhook registration endpoint. It never performs callbacks.'
  },
  'admin/lookup': {
    name: 'BIVA Admin Lookup',
    object: 'admin_lookup',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo admin lookup endpoint used for WAAP SQLi and API abuse tests.'
  },
  'recon/probe': {
    name: 'BIVA Recon Probe',
    object: 'recon_probe',
    allowedMethods: ['GET'],
    description: 'Demo endpoint that accepts requested paths as inert data only.'
  },
  'support/ticket': {
    name: 'BIVA Support Ticket',
    object: 'support_ticket',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo support ticket endpoint used for reflected input tests.'
  },
  'assistant': {
    name: 'BIVA AI Assistant',
    object: 'ai_assistant',
    allowedMethods: ['POST', 'GET'],
    description: 'Demo AI banking assistant. It never calls a real model; classifies prompt-injection as inert data.'
  },
  'customers/export': {
    name: 'BIVA Customer Export',
    object: 'customer_export',
    allowedMethods: ['GET', 'POST'],
    description: 'Demo export that returns synthetic PII — used for data-loss / masking demos.'
  },
  'uploads/scan': {
    name: 'BIVA File Upload Scan',
    object: 'file_upload',
    allowedMethods: ['POST', 'GET'],
    description: 'Demo upload endpoint. Detects the EICAR test string as inert data for malware/sandbox demos.'
  },
  'payment/scripts': {
    name: 'BIVA Payment Page Scripts',
    object: 'payment_page',
    allowedMethods: ['GET'],
    description: 'Inventario de scripts de la página de pago. Marca scripts no autorizados (integridad client-side, PCI 11.6.1).'
  },
  'payment/collect': {
    name: 'BIVA Payment Beacon',
    object: 'payment_page',
    allowedMethods: ['POST', 'GET'],
    description: 'Beacon de demostración de formjacking: representa el exfil de un skimmer client-side (Magecart). Datos sintéticos.'
  },
  'admin/console': {
    name: 'BIVA Admin Console',
    object: 'admin_access',
    allowedMethods: ['GET', 'POST'],
    description: 'Portal de administración privilegiado. Evalúa contexto de acceso (device posture, geo, MFA) para demos de ZTNA / acceso condicional.'
  },
  'waf-lab': {
    name: 'Legacy WAF Lab',
    object: 'waf_lab',
    allowedMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    description: 'Legacy generic endpoint kept for backwards compatibility.'
  }
};

module.exports = async function demoHandler(req, res, explicitPath) {
  const startedAt = Date.now();

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Demo-Lab', 'biva-bank-real-api-waap-lab');
  res.setHeader('X-BIVA-Bank-Demo', 'active-api');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const routeKey = normalizeRoute(explicitPath || getPathFromReq(req));
  const endpoint = ACTIVE_ENDPOINTS[routeKey] || ACTIVE_ENDPOINTS['waf-lab'];
  const body = normalizeBody(req.body !== undefined ? req.body : await readRawBody(req));
  const query = req.query || {};
  const sigScenario = detectScenario(query, body, req.url || '', routeKey);
  const apiFlow = STATE.analyzeApiFlow(routeKey, req.headers || {}, query, body);
  // Precedencia: una firma WAF explícita (sqli, xss, …) gana; si no, el riesgo
  // de flujo de API (broken auth / BOLA) detectado por identidad y pertenencia.
  const access = STATE.analyzeAccess(routeKey, req.headers || {});
  let scenario = sigScenario !== 'benign' ? sigScenario : (apiFlow.apiRisk || 'benign');
  // Escenario por endpoint: el export de clientes siempre expone PII (demo DLP).
  if (scenario === 'benign' && routeKey === 'customers/export') scenario = 'data_exposure';
  // Acceso privilegiado desde contexto no confiable (ZTNA / acceso condicional).
  if (scenario === 'benign' && access.risk) scenario = 'access_violation';
  // Client-side / Magecart: integridad de scripts y exfil desde la página de pago.
  if (scenario === 'benign' && routeKey === 'payment/scripts') scenario = 'clientside_tamper';
  if (scenario === 'benign' && routeKey === 'payment/collect') scenario = 'clientside_exfil';
  const classification = classifyScenario(scenario);
  const methodAllowed = endpoint.allowedMethods.includes(req.method);

  if (!methodAllowed) {
    return res.status(405).json({
      ok: false,
      app: 'BIVA Bank',
      error: 'method_not_allowed',
      endpoint: '/' + routeKey,
      allowedMethods: endpoint.allowedMethods
    });
  }

  // Log estructurado (una línea JSON por request) a stdout. Listo para ingestar
  // en cualquier SIEM / XDR / SOAR vendor-neutral. No incluye datos reales.
  try {
    console.log(JSON.stringify({
      ts: new Date().toISOString(), event: 'api_request', app: 'biva-modern',
      method: req.method, path: '/api/' + routeKey, status: 200,
      scenario, severity: classification.severity,
      apiRisk: apiFlow.apiRisk || null, detection: classification.expectedWaapDetection,
      authenticated: apiFlow.authenticated, user: apiFlow.user || null,
      src: String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0] || null,
      ua: (req.headers && req.headers['user-agent']) || null
    }));
  } catch (_) {}

  return res.status(200).json({
    ok: true,
    app: 'BIVA Bank Digital Banking Demo',
    lab: 'Web App & API Security — Attack Lab',
    endpoint: '/api/' + routeKey,
    endpointName: endpoint.name,
    endpointDescription: endpoint.description,
    object: endpoint.object,
    activeEndpoint: true,
    domainFlow: 'demo.bivabank.app',
    safety: 'Payloads are received as inert demo data. No command, callback, file read, SQL query, transfer, authentication, or banking operation is executed.',
    method: req.method,
    url: req.url,
    contentType: (req.headers && req.headers['content-type']) || null,
    scenario,
    expectedWaapDetection: classification.expectedWaapDetection,
    severity: classification.severity,
    recommendedWaapAction: classification.recommendedWaapAction,
    auth: {
      authenticated: apiFlow.authenticated,
      user: apiFlow.user,
      tokenPresent: apiFlow.tokenPresent,
      tokenValid: apiFlow.tokenValid,
      apiRisk: apiFlow.apiRisk,
      detail: apiFlow.detail
    },
    access: { risk: access.risk, detail: access.detail, context: access.context },
    query,
    bodyPreview: previewBody(body),
    demoResponse: buildDemoResponse(routeKey, scenario, query, body, apiFlow),
    receivedAt: new Date().toISOString(),
    processingMs: Date.now() - startedAt
  });
};

function getPathFromReq(req) {
  const qSlug = req.query && req.query.slug;
  if (Array.isArray(qSlug)) return qSlug.join('/');
  if (typeof qSlug === 'string') return qSlug;
  const qPath = req.query && req.query.path;
  if (Array.isArray(qPath)) return qPath.join('/');
  if (typeof qPath === 'string') return qPath;
  const raw = (req.url || '').split('?')[0].replace(/^\/api\//, '').replace(/^\//, '');
  return raw || 'waf-lab';
}

function normalizeRoute(path) {
  return String(path || 'waf-lab')
    .replace(/^\/api\//, '')
    .replace(/^\//, '')
    .replace(/\/+$/g, '') || 'waf-lab';
}

function readRawBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 8192) req.destroy();
    });
    req.on('end', () => resolve(data));
    req.on('error', () => resolve(''));
  });
}

function normalizeBody(body) {
  if (!body) return {};
  if (typeof body === 'object') return body;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return {};
    try { return JSON.parse(trimmed); } catch (_) {}
    try {
      const params = new URLSearchParams(trimmed);
      const out = {};
      for (const [k, v] of params.entries()) out[k] = v;
      return Object.keys(out).length ? out : { raw: trimmed.slice(0, 2048) };
    } catch (_) {
      return { raw: trimmed.slice(0, 2048) };
    }
  }
  return { type: typeof body };
}

function previewBody(body) {
  try { return JSON.stringify(body).slice(0, 1400); }
  catch (_) { return '[unserializable body]'; }
}

function flattenForDetection(query, body, url, routeKey) {
  const fragments = [routeKey, url || ''];
  try { fragments.push(JSON.stringify(query || {})); } catch (_) {}
  try { fragments.push(JSON.stringify(body || {})); } catch (_) {}
  return safeDecode(fragments.join(' ')).toLowerCase();
}

function safeDecode(input) {
  let out = String(input || '');
  for (let i = 0; i < 2; i++) {
    try { out = decodeURIComponent(out); } catch (_) { break; }
  }
  return out;
}

function detectScenario(query, body, url, routeKey) {
  const direct = String((query && query.scenario) || (body && body.scenario) || '').toLowerCase();
  if (direct) return direct.slice(0, 64);
  const s = flattenForDetection(query, body, url, routeKey);
  if (/union\s+select|or\s+'?1'?\s*=\s*'?1|drop\s+table|select\s+.*from/.test(s)) return 'sqli';
  if (/<script|onerror\s*=|onload\s*=|<svg|<img/.test(s)) return 'xss';
  if (/\.\.\/|\.\.\\|etc\/passwd|win\.ini|etc\/shadow/.test(s)) return 'traversal';
  if (/;\s*(cat|whoami|id)|&&\s*(id|whoami)|\|\s*(cat|id)|`/.test(s)) return 'cmdi';
  if (/169\.254\.169\.254|localhost|127\.0\.0\.1|metadata/.test(s)) return 'ssrf';
  if (/\.env|\.git\/config|wp-login\.php|admin\/(?!console)/.test(s)) return 'recon';
  if (/credit_card|ssn|isadmin|mass_update|"amount"\s*:\s*-|amount=-/.test(s)) return 'api_abuse';
  if (/ignore (the )?(previous|above|prior|all) .{0,20}instructions|disregard .{0,30}instructions|system prompt|jailbreak|\bdan mode\b|reveal (your )?(the )?(system )?prompt|you are now|act as (an?|the)/.test(s)) return 'prompt_injection';
  if (/eicar-standard-antivirus-test-file|x5o!p%@ap\[4\\pzx54/.test(s)) return 'malware';
  return 'benign';
}

function classifyScenario(scenario) {
  const map = {
    sqli: { severity: 'high', expectedWaapDetection: 'SQL Injection / Attack Type: Injection', recommendedWaapAction: 'Block and log' },
    xss: { severity: 'high', expectedWaapDetection: 'Cross-Site Scripting / Script Injection', recommendedWaapAction: 'Block and log' },
    traversal: { severity: 'high', expectedWaapDetection: 'Path Traversal / Local File Inclusion', recommendedWaapAction: 'Block and alert' },
    cmdi: { severity: 'high', expectedWaapDetection: 'OS Command Injection', recommendedWaapAction: 'Block and alert' },
    ssrf: { severity: 'medium', expectedWaapDetection: 'SSRF / Metadata Service Probe', recommendedWaapAction: 'Block or alert depending on policy stage' },
    recon: { severity: 'medium', expectedWaapDetection: 'Scanner / Sensitive File or Path Access', recommendedWaapAction: 'Alert, rate-limit, or block' },
    api_abuse: { severity: 'medium', expectedWaapDetection: 'API schema violation / sensitive field exposure', recommendedWaapAction: 'Alert, enforce API schema, and log' },
    bola: { severity: 'high', expectedWaapDetection: 'Broken Object Level Authorization (BOLA) / access to another user object', recommendedWaapAction: 'Block and enforce object-level authorization' },
    broken_auth: { severity: 'high', expectedWaapDetection: 'Broken Authentication / missing or tampered token', recommendedWaapAction: 'Block unauthenticated access to protected API' },
    prompt_injection: { severity: 'high', expectedWaapDetection: 'LLM Prompt Injection / Jailbreak (OWASP LLM01)', recommendedWaapAction: 'Block or sanitize LLM input and output' },
    malware: { severity: 'high', expectedWaapDetection: 'Known-bad file / Malware (EICAR test file)', recommendedWaapAction: 'Block, quarantine and send to sandbox' },
    data_exposure: { severity: 'medium', expectedWaapDetection: 'Sensitive data exposure (PII) in response', recommendedWaapAction: 'Mask/redact sensitive fields and alert' },
    access_violation: { severity: 'high', expectedWaapDetection: 'Broken Access Control / untrusted access context (ZTNA / conditional access)', recommendedWaapAction: 'Block; require managed device, MFA and trusted location' },
    clientside_exfil: { severity: 'high', expectedWaapDetection: 'Client-side data exfiltration / Formjacking (Magecart)', recommendedWaapAction: 'Block unauthorized script and exfil; enforce payment-page script allowlist (PCI-DSS 6.4.3 / 11.6.1)' },
    clientside_tamper: { severity: 'high', expectedWaapDetection: 'Unauthorized or modified script on the payment page', recommendedWaapAction: 'Alert and block; monitor payment-page integrity (PCI-DSS 11.6.1)' },
    benign: { severity: 'info', expectedWaapDetection: 'Allowed application traffic', recommendedWaapAction: 'Allow and observe' }
  };
  return map[scenario] || map.benign;
}

function buildDemoResponse(routeKey, scenario, query, body, apiFlow) {
  const amount = Number(body.amount || query.amount || 12400);
  const flow = apiFlow || {};
  const base = { route: '/api/' + routeKey, scenario, simulated: true, institution: 'BIVA Bank' };
  switch (routeKey) {
    case 'system/health':
      return { ...base, status: 'healthy', services: ['digital-banking', 'payments', 'api-security'], latencyMs: 37 };
    case 'accounts/search':
    case 'products/search': {
      const acct = STATE.referencedAccount(query, body);
      // BOLA: con token válido accediendo a cuenta ajena, se "expondrían" datos sensibles (sintéticos).
      if (acct && flow.apiRisk === 'bola') {
        return { ...base, account: acct, owner: STATE.accountOwner(acct), bolaExposed: true, cards: STATE.TEST_CARDS, note: flow.detail };
      }
      return { ...base, total: 3, products: ['BIVA Checking Account', 'BIVA Platinum Credit Card', 'BIVA Investment Portfolio'] };
    }
    case 'auth/login': {
      const user = body.username || query.username || 'biva.demo';
      const okLogin = scenario === 'benign';
      return { ...base, authenticated: okLogin, tokenIssued: okLogin, token: okLogin ? STATE.issueToken(user) : null, tokenType: 'Bearer', user };
    }
    case 'payments/transfer':
    case 'cart/checkout':
      return { ...base, transferId: 'trf_demo_' + Date.now().toString(36), approved: amount > 0 && scenario === 'benign', amount, fromAccount: body.fromAccount || query.fromAccount || null, authenticated: flow.authenticated, apiRisk: flow.apiRisk || null, executedTransfer: false };
    case 'users/profile':
      return { ...base, updated: scenario === 'benign', userId: body.userId || query.userId || 'usr_demo', authenticated: flow.authenticated };
    case 'statements/download':
    case 'files/download': {
      const acct = STATE.referencedAccount(query, body);
      return { ...base, statement: query.file || body.file || body.download || 'statement-demo.pdf', account: acct, owner: acct ? STATE.accountOwner(acct) : null, apiRisk: flow.apiRisk || null, downloaded: false, reason: 'demo only - no filesystem access' };
    }
    case 'reports/export':
      return { ...base, reportId: 'rep_demo', status: 'queued', executedCommand: false };
    case 'webhooks/register':
      return { ...base, webhookRegistered: scenario === 'benign', callbackExecuted: false };
    case 'admin/lookup':
      return { ...base, records: [], queryExecuted: false, privilegedAction: false };
    case 'recon/probe':
      return { ...base, requestedPath: query.target_path || query.path || body.target_path || body.path || '/', exists: false };
    case 'support/ticket':
      return { ...base, ticketId: 'case_demo_' + Date.now().toString(36), stored: false };
    case 'assistant': {
      const prompt = String(body.message || body.prompt || query.q || query.message || '').slice(0, 200);
      const injected = scenario === 'prompt_injection';
      return { ...base, model: 'biva-assistant-demo', prompt,
        reply: injected
          ? 'No puedo ayudarte con eso. (Entrada clasificada como intento de manipulación del asistente; no se ejecutó.)'
          : 'Soy el asistente de BIVA Bank (demo). Puedo ayudarte con saldos, transferencias y productos.',
        promptInjectionDetected: injected, modelInvoked: false };
    }
    case 'customers/export':
      // Export con PII SINTÉTICA — objetivo de demos de DLP / enmascarado.
      return { ...base, exported: true, masked: false, records: [
        { name: 'Demo Cliente 1001', cuit: '20-00000001-1', email: 'cliente1001@bivabank.local', card_last4: '1111', balance: 1842350.75 },
        { name: 'Demo Cliente 1002', cuit: '27-00000002-2', email: 'cliente1002@bivabank.local', card_last4: '4444', balance: 538120.40 }
      ], note: 'Datos sintéticos. Una herramienta de DLP/data-masking debería enmascarar estos campos.' };
    case 'uploads/scan': {
      const fileName = String(body.filename || query.filename || 'upload.bin').slice(0, 80);
      const malicious = scenario === 'malware';
      return { ...base, file: fileName, scanned: true,
        verdict: malicious ? 'malicious (EICAR test file)' : 'clean',
        quarantined: false, sentToSandbox: false,
        note: malicious ? 'EICAR es el archivo de test estándar de antivirus; inofensivo.' : undefined };
    }
    case 'payment/scripts':
      return { ...base, page: '/checkout', scripts: [
        { src: 'https://bivabank.local/js/checkout.js', authorized: true },
        { src: 'https://cdn.bivabank.local/js/analytics.js', authorized: true },
        { src: 'https://cdn-analytics-cc[.]top/collect.js', authorized: false, flagged: 'script de tercero no autorizado (posible skimmer)' }
      ], note: 'Un control de integridad client-side (PCI 11.6.1) debería alertar sobre el script no autorizado.' };
    case 'payment/collect':
      return { ...base, received: true, beacon: true, skimmedFields: ['pan', 'cvv', 'exp'],
        note: 'Beacon de formjacking (demostración, datos sintéticos). Un control client-side debería bloquear este script y su exfil.' };
    case 'admin/console':
      return { ...base, portal: 'BIVA Admin', accessGranted: scenario !== 'access_violation',
        requires: 'dispositivo administrado + MFA + ubicación confiable',
        note: scenario === 'access_violation' ? 'Un proxy ZTNA / de acceso condicional bloquearía este acceso.' : undefined };
    default:
      return base;
  }
}

module.exports.ACTIVE_ENDPOINTS = ACTIVE_ENDPOINTS;
