# BIVA Bank — Demo F5 Distributed Cloud (WAAP · API Security · Bot Defense)

Entorno de demostración para presentar a clientes las capacidades de **F5 Distributed
Cloud** sobre un banco ficticio, **BIVA Bank**. La demo viene en **dos arquitecturas de la
misma entidad** para mostrar una idea concreta:

> Modernizar la arquitectura **no elimina** las vulnerabilidades. Las mismas clases de
> ataque siguen pasando, solo cambian de lugar — y F5 protege la app que el cliente no
> puede reescribir, **sin tocar su código**.

- **BIVA Legacy** — monolito server-side (home banking estilo 2011). La app vieja.
- **BIVA Modern** — misma entidad, arquitectura API + SPA. La app "nueva".

Las dos van detrás de F5 XC. Un atacante externo dispara las mismas clases de ataque contra
ambas y arma una tabla comparativa; un generador de tráfico legítimo da la línea base.

> La marca **BIVA** viene de **Bauti y Vito**. Banco nacido en Córdoba, que acompañó toda la
> transformación digital: del CCTV y la sucursal física a los canales digitales de hoy.
> (Dato de storytelling interno; no va en material de cliente.)

---

## Contenido del repositorio

```text
index.html                 # BIVA Modern — SPA (dashboard, APIs, laboratorio de demo F5)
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

console/                   # Consola de seguridad F5 (tercera web)
  server.js                #   backend: dispara ataques a las dos apps server-to-server
  engine.js                #   motor de escenarios (WAF + API + bots)
  public/index.html        #   UI: botones por grupo/ataque y tabla comparativa
  Dockerfile

attacker/                  # Laboratorio de ataques (runner externo, comparativo)
  run.js                   #   mismas clases de ataque contra Legacy y Modern + Bot Defense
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
README.md · RUNBOOK.md · DEPLOY.md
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
| Consola F5 | http://localhost:8083 | Ataca las dos a la vez y compara (UI web) |

Generar el evento de ataque (a mano, cuando lo necesites en la demo):

```bash
docker compose run --rm attacker            # WAF + API Protection + Bot Defense (todo)
docker compose run --rm attacker waf        # solo firmas WAF
docker compose run --rm attacker api        # solo API Protection
docker compose run --rm attacker bots       # solo Bot Defense
docker compose run --rm attacker sqli carding scraping   # escenarios sueltos
```

Apuntar a tus dominios detrás de F5 XC:

```bash
docker compose run --rm \
  -e LEGACY=https://legacy.f5latam.app \
  -e MODERN=https://banco.f5latam.app attacker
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

| Escenario | Dónde aplica | Endpoints / vectores | Capacidad F5 XC |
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
| Credential stuffing | Legacy + Modern | `/login`, `/api/auth/login` | Bot Defense |
| Enumeración de cuentas | Modern | `/api/accounts/search?customerId=…` | Bot Defense |
| Card testing (carding) | Modern | `/api/payments/transfer` (tarjetas de test) | Bot Defense |
| Scraping de datos | Modern | `/api/statements/download` | Bot Defense |
| Escaneo de rutas sensibles | Modern | `/api/recon/probe` (barrido de rutas) | Bot Defense / scanner |

---

## El atacante (`attacker/`)

Runner externo que dispara las mismas clases de ataque contra las dos apps y arma una tabla
comparativa. Las cuatro firmas web pegan igual en las dos arquitecturas; la moderna suma las
de API. El escenario `bot` lanza credential stuffing contra el login de ambas (sin firma de
ataque: lo detecta Bot Defense, no el WAF).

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

Sin F5 XC delante, cada fila figura como "pasó al backend". Con F5 XC en bloqueo, la misma
corrida muestra "BLOQUEADO por WAF". El atacante tiene rate-limit fijo, sin evasión ni rotación
de IP, y los targets son configurables por variable de entorno.

Variables: `LEGACY`, `MODERN` (URLs de destino), `DELAY_MS` (piso 250), `BOT_ATTEMPTS` (requests por escenario de bot, máx 30).

### Grupos de escenarios

- `waf` → `sqli`, `xss`, `traversal`, `cmdi`
- `api` → `ssrf`, `recon`, `api_abuse`, `broken_auth`, `bola`, `token_tamper`
- `bots` → `credential_stuffing`, `enumeration`, `carding`, `scraping`, `scanner`

### Visibilidad en F5 XC

Esto resuelve el problema de que el tráfico de API no se viera en Distributed Cloud. En la
versión en el navegador, las llamadas salían con `no-cors` (respuesta opaca) o se simulaban
localmente, así que F5 XC no las veía con su status real. Acá el atacante y el generador de
tráfico corren **server-to-server** (Node `fetch`, sin navegador): apuntando `MODERN`/`LEGACY`
al dominio de F5 XC, **cada request pasa por F5** y se ve completo en Requests, Security Events,
Bot Defense y API Discovery. El generador de tráfico recorre toda la superficie de API para que
Discovery arme el inventario completo.

---

## Consola de seguridad (`console/`)

Tercera web, para manejar la demo desde el navegador sin terminal. Tiene backend:
el navegador habla solo con la consola (same-origin) y la consola dispara los ataques a
las dos apps **server-to-server**, así que no hay problema de CORS y F5 XC ve el status real.

- Botones por grupo (WAF, API Protection, Bot Defense) y por ataque individual, más
  "Atacar todo".
- Tabla comparativa en vivo: cada ataque contra Legacy y contra Modern, lado a lado.
  Verde = bloqueado/mitigado por F5; rojo = pasó al backend.
- Targets configurables por `LEGACY` / `MODERN` (las URLs de Render, o el dominio de F5 XC).

Local: `http://localhost:8083`. En Render se despliega como tercer servicio (ver `render.yaml`).

## Despliegue

Ver **`DEPLOY.md`** para el detalle. Resumen:

- **Vercel** — publica solo la app moderna (como hasta ahora). No incluye el monolito.
- **Render** (recomendada para la demo dual) — publica **las dos apps** gratis con URL pública,
  usando el `render.yaml` incluido (New → Blueprint). El plan free duerme tras 15 min de
  inactividad (~1 min para despertar).
- **F5 XC adelante** — el dominio de la demo apunta a F5 XC, que usa las URLs de Render/Vercel
  como origin. Un HTTP Load Balancer por app, con WAF + API Protection + Bot Defense asignados.

```text
   cliente / equipo ──► dominio demo (DNS) ──► F5 Distributed Cloud ──► origins (Render/Vercel)
                                                WAAP · API Protection · Bot Defense
```

Dominio: ya se usa `f5latam.app`; alcanza con subdominios (ej. `legacy.f5latam.app`,
`banco.f5latam.app`) apuntados por F5 XC. No hace falta comprar nada.

---

## Guion de la demo

El paso a paso para presentar a un cliente (20–25 min, por actos, mapeado a F5 XC) está en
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
con firmas detectables para que F5 Distributed Cloud las registre o bloquee, sin afectar ningún
sistema productivo.

**BIVA Bank no es un banco real.** Es un entorno de demostración.
