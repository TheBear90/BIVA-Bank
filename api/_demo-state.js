// ─────────────────────────────────────────────────────────────
// BIVA Bank — estado sintético compartido para dar FLUJO real entre APIs.
//
// Da identidad (token de demo), pertenencia de cuentas y datos coherentes, para
// que exista un recorrido con sentido (login → operar sobre lo propio) y para
// que la plataforma de seguridad pueda mostrar riesgos de API reales: broken auth, BOLA y exposición
// de datos. Todo es determinístico y sintético: no hay usuarios, cuentas ni
// dinero reales, y funciona igual en Vercel (stateless) y en contenedor.
// ─────────────────────────────────────────────────────────────
'use strict';

const DEMO_USERS = ['cliente1', 'cliente2', 'cliente3', 'biva.demo'];

// Tarjetas de TEST (no funcionan). Solo para mostrar qué se expondría sin control.
const TEST_CARDS = [
  { titular: 'Demo Cliente 1001', pan: '4111 1111 1111 1111', venc: '12/29' },
  { titular: 'Demo Cliente 1002', pan: '5555 5555 5555 4444', venc: '04/28' },
];

// Token de demo (NO es un JWT firmado). Solo transporta el usuario en la sesión.
function issueToken(user) {
  const u = String(user || 'biva.demo').slice(0, 40);
  return Buffer.from(JSON.stringify({ u, iat: Date.now() })).toString('base64url');
}

function decodeToken(authHeader) {
  if (!authHeader) return { present: false, valid: false, user: null };
  const m = String(authHeader).match(/Bearer\s+(.+)/i);
  const raw = m ? m[1] : String(authHeader);
  try {
    const obj = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (obj && typeof obj.u === 'string') return { present: true, valid: true, user: obj.u };
    return { present: true, valid: false, user: null };
  } catch (_) {
    return { present: true, valid: false, user: null };
  }
}

// Pertenencia determinística: la cuenta N pertenece a DEMO_USERS[N % n].
function accountOwner(accountId) {
  const n = parseInt(String(accountId).replace(/\D/g, ''), 10);
  if (!Number.isFinite(n)) return null;
  return DEMO_USERS[n % DEMO_USERS.length];
}

// Rutas que requieren autenticación en el modelo de la demo.
const PROTECTED = new Set(['accounts/search', 'payments/transfer', 'statements/download', 'users/profile']);

// Extrae el id de cuenta referenciado en el request (si hay).
function referencedAccount(query, body) {
  return (
    query.account || query.accountId || query.customerId ||
    body.account || body.accountId || body.fromAccount || body.customerId || null
  );
}

// Analiza el flujo de identidad del request y devuelve el riesgo de API, si hay.
// Precedencia: broken auth (sin/with token inválido en ruta protegida) → BOLA
// (token válido accediendo a cuenta ajena).
function analyzeApiFlow(routeKey, headers, query, body) {
  const out = { authenticated: false, user: null, tokenPresent: false, tokenValid: false, apiRisk: null, detail: null };
  if (!PROTECTED.has(routeKey)) return out;

  const auth = decodeToken(headers && (headers['authorization'] || headers['Authorization']));
  out.tokenPresent = auth.present;
  out.tokenValid = auth.valid;
  out.user = auth.user;
  out.authenticated = auth.valid;

  if (!auth.valid) {
    out.apiRisk = 'broken_auth';
    out.detail = auth.present ? 'Token presente pero inválido (adulterado).' : 'Acceso a recurso protegido sin token.';
    return out;
  }

  const acct = referencedAccount(query, body);
  if (acct) {
    const owner = accountOwner(acct);
    if (owner && owner !== auth.user) {
      out.apiRisk = 'bola';
      out.detail = `El usuario ${auth.user} accede a la cuenta ${acct} (pertenece a ${owner}).`;
    }
  }
  return out;
}

// Evaluación de contexto de acceso para rutas privilegiadas (ZTNA / acceso
// condicional). Un proxy ZTNA decide por device posture, ubicación y MFA. Acá la
// app refleja ese contexto desde headers de demo, de forma inerte.
const PRIVILEGED = new Set(['admin/console']);

function analyzeAccess(routeKey, headers) {
  const out = { risk: null, detail: null, context: {} };
  if (!PRIVILEGED.has(routeKey)) return out;
  const h = headers || {};
  const posture = (h['x-device-posture'] || 'unmanaged').toLowerCase();
  const geo = (h['x-geo-trust'] || 'untrusted').toLowerCase();
  const mfa = (h['x-mfa'] || 'none').toLowerCase();
  const pattern = (h['x-access-pattern'] || '').toLowerCase();
  out.context = { posture, geo, mfa, pattern };
  const reasons = [];
  if (posture !== 'managed') reasons.push('dispositivo no administrado');
  if (geo !== 'trusted') reasons.push('ubicación no confiable');
  if (mfa !== 'passed') reasons.push('sin MFA');
  if (pattern === 'impossible-travel') reasons.push('viaje imposible');
  if (reasons.length) { out.risk = 'access_violation'; out.detail = 'Acceso privilegiado desde contexto no confiable: ' + reasons.join(', ') + '.'; }
  return out;
}

module.exports = {
  DEMO_USERS, TEST_CARDS, issueToken, decodeToken, accountOwner, referencedAccount,
  analyzeApiFlow, analyzeAccess, PROTECTED, PRIVILEGED,
};
