# BIVA Bank — Demo de seguridad (WAAP · API Security · Bot Mitigation)

Entorno de demostración, **vendor-neutral**, para presentar a clientes las capacidades de una
plataforma de seguridad (WAAP/WAF, API Security, protección de bots) sobre un banco ficticio,
**BIVA Bank**. La demo viene en **dos arquitecturas de la misma entidad** para mostrar una idea
concreta:

> Modernizar la arquitectura **no elimina** las vulnerabilidades. Las mismas clases de
> ataque siguen pasando, solo cambian de lugar — y La plataforma de seguridad protege la app que el cliente no
> puede reescribir, **sin tocar su código**.

- **BIVA Legacy** — monolito server-side (home banking estilo 2011). La app vieja.
- **BIVA Modern** — misma entidad, arquitectura API + SPA. La app "nueva".

Las dos van detrás de la plataforma de seguridad. Un atacante externo dispara las mismas clases de ataque contra
ambas y arma una tabla comparativa; un generador de tráfico legítimo da la línea base.

> La marca **BIVA** viene de **Bauti y Vito**. Banco nacido en Córdoba, que acompañó toda la
> transformación digital: del CCTV y la sucursal física a los canales digitales de hoy.
> (Dato de storytelling interno; no va en material de cliente.)

---

## Contenido del repositorio

```text
index.html                 # BIVA Modern — SPA (dashboard, APIs, laboratorio de demo de seguridad)
vercel.json                # Deploy en Vercel: rewrites de SPA + headers para /api/*
api/                       # App moderna — serverless
  [...path].js             #   única función Vercel: enruta todo /api/* al handler
  _demo-handler.js         #   handler común (clasifica firmas y flujo de API)
  _demo-state.js           #   identidad (token), pertenencia de cuentas, datos sintéticos

legacy/                    # BIVA Legacy — monolito PHP server-side
  public/index.php         #   router + vistas (ingreso, cuentas, transferencias, resúmenes)
  src/data.php             #   datos sintéticos del banco
  src/scenarios.php        #   clasificación de firmas + respuestas de demostración
  Dockerfile

server/                    # Contenedor de la app moderna (reusa /api sin cambios)
  server.js                #   sirve index.html y enruta /api/* al handler de Vercel
  Dockerfile

console/                   # Consola de seguridad (tercera web)
  server.js                #   backend: dispara ataques a las dos apps server-to-server
  engine.js                #   motor de escenarios (WAF + API + bots)
  public/index.html        #   UI: botones por grupo/ataque y tabla comparativa
  Dockerfile

attacker/                  # Laboratorio de ataques (runner externo, comparativo)
  run.js                   #   mismas clases de ataque contra Legacy y Modern + Bot Mitigation
  Dockerfile

traffic/                   # Tráfico legítimo continuo (línea base de "buenos")
  browse.js
  Dockerfile

brand/                     # Marca BIVA Bank
  biva-mark.svg            #   isotipo
  biva-logo-light.svg      #   lockup para fondos claros
  biva-logo-dark.svg       #   lockup para fondos oscuros

docker-compose.yml         # Entorno local completo (legacy + modern + tráfico + atacante)
render.yaml                # Deploy gratis en Render de las dos apps
README.md · RUNBOOK.md · DEPLOY.md · INTEGRATIONS.md
```

---

## Puesta en marcha local (Docker)

Requiere Docker y Docker Compose.

```bash
docker compose up -d --build
```

| App | URL local | Qué es |
|---|---|---|
| BIVA Legacy | http://localhost:8081 | Monolito PHP (ingreso: `demo` / `demo`) |
| BIVA Modern | http://localhost:8080 | API + SPA |
| Consola | http://localhost:8083 | Ataca las dos a la vez y compara (UI web) |

Generar el evento de ataque (a mano, cuando lo necesites en la demo):

```bash
docker compose run --rm attacker            # WAF + API Protection + Bot Mitigation (todo)
docker compose run --rm attacker waf        # solo firmas WAF
docker compose run --rm attacker api        # solo API Protection
docker compose run --rm attacker bots       # solo Bot Mitigation
docker compose run --rm attacker sqli carding scraping   # escenarios sueltos
```

Apuntar a tus dominios detrás de la plataforma de seguridad:

```bash
docker compose run --rm \
  -e LEGACY=https://legacy.bivabank.app \
  -e MODERN=https://banco.bivabank.app attacker
```

### Correr una app suelta sin Docker

```bash
# Legacy (requiere PHP 8.x)
php -S 0.0.0.0:8081 -t legacy/public

# Modern (requiere Node 18+)
PORT=8080 node server/server.js
```

---

## Las dos arquitecturas

### BIVA Legacy (`legacy/`)

Home banking estilo 2011: PHP, HTML renderizado en el servidor, sesión por cookie, un solo
proceso. Pantallas: ingreso, posición consolidada, últimos movimientos, transferencias,
resúmenes y datos personales. Representa la app que el banco tiene hace años y no reescribe.
Las vulnerabilidades web clásicas (SQLi, XSS, Path Traversal, Command Injection) se ejercitan
sobre sus formularios y parámetros.

### BIVA Modern (`index.html` + `api/`)

Misma entidad, arquitectura actual: SPA que consume una API JSON serverless con un **flujo de
identidad real** — `login` emite un token, las rutas protegidas lo exigen, y las cuentas tienen
dueño. Eso da un recorrido con sentido (login → operar sobre lo propio) y habilita riesgos de
API que el monolito no tiene: **Broken Authentication** (ruta protegida sin token), **BOLA**
(un usuario accede a la cuenta de otro), **token adulterado**, además de SSRF, recon, abuso de
API con campos sensibles y shadow APIs. Se despliega en Vercel (`vercel.json` + `api/`, una sola
función catch-all) **o** como contenedor (`server/`) para hosts con Docker.

---

## Endpoints de la API (BIVA Modern)

```text
GET  /api/system/health          POST /api/payments/transfer
GET  /api/accounts/search        POST /api/users/profile
GET  /api/products/search        GET/POST /api/statements/download
POST /api/auth/login             GET/POST /api/files/download
GET  /api/admin/lookup           GET/POST /api/reports/export
GET  /api/recon/probe            GET/POST /api/webhooks/register
GET/POST /api/support/ticket     GET/POST /api/cart/checkout
```

### Mapeo de escenarios

| Escenario | Dónde aplica | Endpoints / vectores | Capacidad la plataforma de seguridad |
|---|---|---|---|
| SQL Injection | Legacy + Modern | `/movimientos`, `/api/accounts/search`, `/api/admin/lookup` | WAF / Signatures |
| Cross-Site Scripting | Legacy + Modern | `/transferencias` (nota), `/api/support/ticket`, `/api/users/profile` | WAF / Signatures |
| Path Traversal / LFI | Legacy + Modern | `/resumenes`, `/api/statements/download` | WAF / Signatures |
| Command Injection | Legacy + Modern | `/movimientos`, `/api/reports/export` | WAF / Signatures |
| SSRF / Metadata | Modern | `/api/webhooks/register` | API Protection |
| Recon / Sensitive Path | Modern | `/api/recon/probe` | API Discovery |
| API Abuse / campos sensibles | Modern | `/api/payments/transfer`, `/api/users/profile` | API Protection / schema |
| Broken Authentication | Modern | ruta protegida sin token | API Protection / auth |
| BOLA (objeto ajeno) | Modern | token de un usuario accede a cuenta de otro | API Protection / authz |
| Token adulterado | Modern | `Authorization` con token inválido | API Protection / auth |
| Prompt Injection (IA) | Modern | `/api/assistant` (payload de manipulación de LLM) | AI firewall / LLM security |
| Malware (EICAR) | Modern | `/api/uploads/scan` (archivo de test EICAR) | Antivirus / sandbox |
| Exposición de datos (PII) | Modern | `/api/customers/export` (PII sintética en respuesta) | DLP / enmascarado |
| Acceso no confiable (ZTNA) | Modern | `/api/admin/console` (device/geo/MFA no confiables) | ZTNA / acceso condicional / SASE |
| Viaje imposible (ZTNA) | Modern | `/api/admin/console` (sesión desde ubicaciones imposibles) | ZTNA / detección de cuenta comprometida |
| Formjacking / Magecart | Modern | `/api/payment/collect` (exfil de skimmer client-side) | Client-side defense (PCI 6.4.3 / 11.6.1) |
| Script no autorizado | Modern | `/api/payment/scripts` (script de tercero en pago) | Integridad de página de pago (PCI 11.6.1) |
| Credential stuffing | Legacy + Modern | `/login`, `/api/auth/login` | Bot Mitigation |
| Bot avanzado (imita humano) | Modern | tráfico con UA real + cadencia humana | Bot Mitigation (comportamiento) |
| DDoS L7 (flood) | Modern | ráfaga acotada a `/api/system/health` | DDoS / rate limiting / disponibilidad |
| Enumeración de cuentas | Modern | `/api/accounts/search?customerId=…` | Bot Mitigation |
| Card testing (carding) | Modern | `/api/payments/transfer` (tarjetas de test) | Bot Mitigation |
| Scraping de datos | Modern | `/api/statements/download` | Bot Mitigation |
| Escaneo de rutas sensibles | Modern | `/api/recon/probe` (barrido de rutas) | Bot Mitigation / scanner |

---

## El atacante (`attacker/`)

Runner externo que dispara las mismas clases de ataque contra las dos apps y arma una tabla
comparativa. Las cuatro firmas web pegan igual en las dos arquitecturas; la moderna suma las
de API. El escenario `bot` lanza credential stuffing contra el login de ambas (sin firma de
ataque: lo detecta Bot Mitigation, no el WAF).

```text
| Ataque                       | BIVA Legacy (monolito)         | BIVA Modern (API/SPA)          |
|------------------------------|--------------------------------|--------------------------------|
| SQL Injection                | pasó al backend (firma=sqli)   | pasó al backend (firma=sqli)   |
| Cross-Site Scripting         | pasó al backend (firma=xss)    | pasó al backend (firma=xss)    |
| Path Traversal / LFI         | pasó al backend (traversal)    | pasó al backend (traversal)    |
| Command Injection            | pasó al backend (cmdi)         | pasó al backend (cmdi)         |
| SSRF / Metadata              | n/a                            | pasó al backend (ssrf)         |
| Recon / Sensitive Path       | n/a                            | pasó al backend (recon)        |
| API Abuse / campos sensibles | n/a                            | pasó al backend (api_abuse)    |
| Credential stuffing          | intentos pasaron               | intentos pasaron               |
```

Sin la plataforma de seguridad delante, cada fila figura como "pasó al backend". Con la plataforma de seguridad en bloqueo, la misma
corrida muestra "BLOQUEADO por WAF". El atacante tiene rate-limit fijo, sin evasión ni rotación
de IP, y los targets son configurables por variable de entorno.

Variables: `LEGACY`, `MODERN` (URLs de destino), `DELAY_MS` (piso 250), `BOT_ATTEMPTS` (requests por escenario de bot, máx 30).

### Grupos de escenarios

- `waf` → `sqli`, `xss`, `traversal`, `cmdi`
- `api` → `ssrf`, `recon`, `api_abuse`, `broken_auth`, `bola`, `token_tamper`
- `ai` → `prompt_injection`, `malware` (EICAR), `data_exposure` (PII / DLP)
- `access` → `access_untrusted`, `impossible_travel` (ZTNA / acceso condicional)
- `clientside` → `magecart` (formjacking), `script_tamper` (integridad de la página de pago)
- `bots` → `credential_stuffing`, `enumeration`, `carding`, `scraping`, `scanner`, `advanced_bot`
- `ddos` → `l7_flood` (saturación L7 / disponibilidad)

### Visibilidad en la plataforma de seguridad

Esto resuelve el problema de que el tráfico de API no se viera en la plataforma de seguridad. En la
versión en el navegador, las llamadas salían con `no-cors` (respuesta opaca) o se simulaban
localmente, así que la plataforma de seguridad no las veía con su status real. Acá el atacante y el generador de
tráfico corren **server-to-server** (Node `fetch`, sin navegador): apuntando `MODERN`/`LEGACY`
al dominio de la plataforma de seguridad, **cada request pasa por la plataforma** y se ve completo en Requests, Security Events,
Bot Mitigation y API Discovery. El generador de tráfico recorre toda la superficie de API para que
Discovery arme el inventario completo.

---

## Consola de seguridad (`console/`)

Tercera web, para manejar la demo desde el navegador sin terminal. Tiene backend:
el navegador habla solo con la consola (same-origin) y la consola dispara los ataques a
las dos apps **server-to-server**, así que no hay problema de CORS y la plataforma de seguridad ve el status real.

- Botones por grupo (WAF, API Protection, IA y contenido, Bot Mitigation) y por ataque
  individual, más "Atacar todo".
- **Comparar directo vs protegido**: dispara cada ataque al origin directo y al dominio
  protegido a la vez, y muestra las dos columnas (rojo directo / verde protegido) sin togglear.
- **Métricas en vivo**: escenarios, cuántos pasaron, cuántos se bloquearon, y **latencia**
  promedio (con y sin la plataforma adelante).
- **Perfiles de destino** (en el navegador): "Directo", "WAAP", "Lab NGFW"… se cambia de uno a
  otro sin editar variables. **Intensidad** (suave/normal/fuerte, con tope duro), **exportar
  reporte** (HTML para dejar al cliente) y **modo presentador** con el guion en pantalla.
- Targets por `LEGACY`/`MODERN` (protegido) y `LEGACY_DIRECT`/`MODERN_DIRECT` (origin directo),
  o editables desde la UI.
- Cuatro vistas (pestañas): **Ataques** (la tabla comparativa), **Riesgo y cumplimiento**
  (resumen ejecutivo + mapeo de cada escenario a OWASP / PCI-DSS 4.0 y al riesgo de negocio,
  con estado expuesto/cubierto — para C-level), **SOC · detección y respuesta** (deriva
  incidentes de la corrida y simula el flujo SIEM/SOAR: detección → correlación → respuesta
  automática → ticket, con MTTR — para operaciones) y **Postura (CNAPP)** (hallazgos de
  contenedores / IaC / config / código / secretos sobre el repo, con severidad y control).

Local: `http://localhost:8083`. En Render se despliega como tercer servicio (ver `render.yaml`).

## Integración con plataformas de seguridad (vendor-neutral)

El entorno es agnóstico de proveedor: no hay marcas en el código. Cualquier plataforma se
enchufa en un plano sin tocar las apps — perimetral (WAF/WAAP/API Security/Bot), red (NGFW/IPS)
o eventos (SIEM/XDR/SOAR). Las dos apps emiten **un log JSON por request a stdout**, listo para
ingestar. El detalle, el esquema de eventos y qué cambiar al sumar una tecnología están en
**`INTEGRATIONS.md`**.

## Despliegue

Ver **`DEPLOY.md`** para el detalle. Resumen:

- **Vercel** — publica solo la app moderna (como hasta ahora). No incluye el monolito.
- **Render** (recomendada para la demo dual) — publica **las dos apps** gratis con URL pública,
  usando el `render.yaml` incluido (New → Blueprint). El plan free duerme tras 15 min de
  inactividad (~1 min para despertar).
- **la plataforma de seguridad adelante** — el dominio de la demo apunta a la plataforma de seguridad, que usa las URLs de Render/Vercel
  como origin. Un HTTP Load Balancer por app, con WAF + API Protection + Bot Mitigation asignados.

```text
   cliente / equipo ──► dominio demo (DNS) ──► la plataforma de seguridad ──► origins (Render/Vercel)
                                                WAAP · API Protection · Bot Mitigation
```

Dominio: ya se usa `bivabank.app`; alcanza con subdominios (ej. `legacy.bivabank.app`,
`banco.bivabank.app`) apuntados por la plataforma de seguridad. No hace falta comprar nada.

---

## Guion de la demo

El paso a paso para presentar a un cliente (20–25 min, por actos, mapeado a la plataforma de seguridad) está en
**`RUNBOOK.md`**: la app que no se puede tocar → el mismo ataque en las dos → lo que agregó la
modernización → bots → mitigación sin tocar el código.

---

## Marca

Logo e isotipo en `brand/`. El isotipo es una "B" geométrica de trazo; el contrapunto superior
evoca un lente — guiño sutil al recorrido del banco, del CCTV a lo digital. Paleta: navy
`#0a3f70`–`#0d5a99` con acento `#4f8ef7`.

---

## Seguridad de la demo

Todos los payloads son **datos inertes**. Los backends **no** ejecutan SQL, **no** ejecutan
comandos, **no** abren callbacks SSRF, **no** leen archivos y **no** autentican usuarios ni
mueven dinero real. Todos los datos (cuentas, saldos, tarjetas, clientes) son **sintéticos** —
las tarjetas son números de test que no funcionan. El único objetivo es generar tráfico HTTP
con firmas detectables para que la plataforma de seguridad las registre o bloquee, sin afectar ningún
sistema productivo.

**BIVA Bank no es un banco real.** Es un entorno de demostración.
