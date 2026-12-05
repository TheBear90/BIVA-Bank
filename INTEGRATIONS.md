# Integración con plataformas de seguridad (vendor-neutral)

Este entorno es **agnóstico de proveedor**. Genera dos apps vulnerables, tráfico legítimo,
ataques y un log estructurado. Cualquier plataforma de seguridad se "enchufa" en uno de estos
planos sin tocar el código de las apps. Cuando sumes una tecnología nueva, solo la ponés en el
plano que corresponde.

```
                 ┌───────────────────────────── plano de red (NGFW / IPS) ─────────┐
                 │                                                                  │
   atacante ──► [ WAAP / WAF / API Security / Bot ] ──► origins: biva-legacy, biva-modern
   consola  ──►          (plano perimetral)                         │
   tráfico  ──►                                                     └──► logs JSON ──► SIEM / XDR / SOAR
```

## 1. Plano perimetral — WAAP / WAF / API Security / Bot

Dónde se enchufa: un balanceador o gateway del proveedor adelante de los dos origins
(`biva-legacy` y `biva-modern`), con sus políticas asignadas.

- **WAF / firmas**: lo ejercitan los escenarios `sqli`, `xss`, `traversal`, `cmdi`.
- **API Security**: el inventario de API está en `api/openapi.json` (lo que no esté ahí y
  responda es shadow API). Lo ejercitan `ssrf`, `recon`, `api_abuse`, y los de flujo de
  identidad `broken_auth`, `bola`, `token_tamper`.
- **Protección de bots**: la ejercitan `credential_stuffing`, `enumeration`, `carding`,
  `scraping`, `scanner`, y `advanced_bot` (UA real + cadencia humana, para detección por
  comportamiento/ML).
- **IA y contenido**: `prompt_injection` contra `/api/assistant` (AI firewall / LLM security),
  `malware` contra `/api/uploads/scan` con el archivo de test EICAR (antivirus / sandbox), y
  `data_exposure` en `/api/customers/export` que devuelve PII sintética (DLP / enmascarado).
- **Acceso / ZTNA**: `access_untrusted` e `impossible_travel` contra `/api/admin/console`, que
  evalúa contexto de acceso (device posture, ubicación, MFA) vía headers. Para ZTNA / acceso
  condicional / SASE. El proxy de acceso del proveedor es el punto de control de este plano.
- **Client-side / Magecart**: `magecart` (exfil de skimmer en `/api/payment/collect`) y
  `script_tamper` (script no autorizado en `/api/payment/scripts`). Para defensa client-side e
  integridad de la página de pago — PCI-DSS 4.0 req. 6.4.3 y 11.6.1.

Para apuntar el atacante y la consola al dominio del proveedor, se cambian las variables
`LEGACY` / `MODERN` (ver `DEPLOY.md`). Para el modo **comparar directo vs protegido** de la
consola, se setean además `LEGACY_DIRECT` / `MODERN_DIRECT` con los origins sin protección.

## 2. Plano de red — NGFW / IPS

Dónde se enchufa: las apps detrás del firewall; el mismo tráfico de ataque valida las firmas
de IPS / threat prevention. Es un cambio de topología, sin tocar la app ni el atacante.

## 3. Plano de datos/eventos — SIEM / XDR / SOAR

Las dos apps emiten **un log JSON por request a stdout/stderr** (listo para cualquier
colector). Se ingesta tal cual para armar detecciones y playbooks de respuesta.

Esquema del evento:

```json
{
  "ts": "2026-12-05T16:57:35Z",   // timestamp ISO-8601
  "event": "api_request|web_request",
  "app": "biva-modern|biva-legacy",
  "method": "GET|POST|…",
  "path": "/api/accounts/search",
  "status": 200,
  "scenario": "benign|sqli|xss|traversal|cmdi|ssrf|recon|api_abuse|bola|broken_auth",
  "severity": "info|medium|high",    // solo app moderna
  "apiRisk": "bola|broken_auth|null", // solo app moderna
  "authenticated": true,              // solo app moderna
  "user": "cliente1|null",
  "src": "1.2.3.4|null",              // X-Forwarded-For
  "ua": "user-agent"
}
```

- En contenedor: los logs salen por stdout/stderr → los toma el runtime o un sidecar/shipper.
- Ideas de detección: `scenario != benign`, ráfagas de `event:web_request` con `ua` no-navegador
  (bots), `apiRisk:bola` o `broken_auth` (abuso de API), picos por `src`.

## 4. Postura / IaC / contenedores (CNAPP)

Si la plataforma escanea repos, contenedores o IaC, apunta a los `Dockerfile`, `render.yaml`
y la config del repo. La consola incluye una pestaña **Postura (CNAPP)** con hallazgos
orientativos sobre este repo (contenedores como root, imágenes sin digest fijado, exposición
sin WAAP, límites/health checks, dependencias, secretos), con severidad y control (CIS / PCI).
En la demo real los reporta el escáner de postura del proveedor.

Disponibilidad: el escenario `l7_flood` (grupo `ddos`) genera una ráfaga acotada para validar
rate limiting / protección DDoS en el plano perimetral.

## Resumen: qué cambiar al sumar una tecnología

| Tecnología | Plano | Qué tocás |
|---|---|---|
| WAF / WAAP / API Security / Bot | Perimetral | Ponés su gateway adelante de los dos origins y asignás políticas |
| NGFW / IPS | Red | Ponés las apps detrás del firewall (topología) |
| SIEM / XDR / SOAR | Eventos | Ingestás el log JSON de stdout; armás reglas/playbooks |
| Postura / IaC / contenedores | Build/Repo | Apuntás el escáner al repo y sus Dockerfiles |

En todos los casos, el atacante y la consola siguen igual: solo cambiás a dónde apuntan
(`LEGACY` / `MODERN`) o dónde se ubica el punto de control.
