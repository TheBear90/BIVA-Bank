# BIVA Bank — F5 Distributed Cloud WAAP/WAF Demo v4

> **v5 — Demo dual (monolito + moderno).** Ahora el banco viene en dos arquitecturas,
> para mostrar que modernizar no elimina las vulnerabilidades, más la parte de Bot Defense:
>
> - **BIVA Legacy** (`/legacy`) — monolito PHP server-side (home banking estilo 2011).
> - **BIVA Modern** (raíz + `/api`) — API + SPA (la de Vercel, ahora también contenedor).
> - **Atacante** (`/attacker`) — dispara las mismas clases de ataque contra las dos y arma
>   una tabla comparativa; incluye credential stuffing para Bot Defense.
> - **Tráfico legítimo** (`/traffic`) — línea base de "buenos".
>
> Puesta en marcha local: `docker compose up -d --build` →
> Legacy en `http://localhost:8081`, Modern en `http://localhost:8080`.
> Generar el ataque: `docker compose run --rm attacker`.
>
> Guion de la demo: **`RUNBOOK.md`** · Despliegue gratis y F5 XC adelante: **`DEPLOY.md`**.
> Marca: **`/brand`** (logo e isotipo).

Demo web 100% ejecutable en Vercel para presentar capacidades de F5 Distributed Cloud WAAP/WAF, API Security y visibilidad de eventos sobre un sitio bancario ficticio: **BIVA Bank**.

Dominio operativo esperado:

```text
https://demoshop.f5latam.app
```

La app no requiere instalación local. Todo corre como SPA + Vercel Serverless Functions.

## Cambios clave v4

- Rebranding completo visible a **BIVA Bank**.
- El **WAF Attack Lab** ya no dispara todo contra un endpoint genérico.
- Se agregaron APIs serverless activas bajo `/api/*` para que F5 XC vea tráfico real hacia endpoints funcionales.
- Los escenarios de ataque están mapeados a endpoints bancarios reales de la demo.
- Se mantiene el target bloqueado a `https://demoshop.f5latam.app`.
- Los payloads son inertes: no ejecutan SQL, comandos, callbacks, lecturas de archivos ni transferencias reales.

## Endpoints activos

Estos endpoints existen como funciones Vercel reales:

```text
/api/system/health
/api/accounts/search
/api/products/search
/api/auth/login
/api/payments/transfer
/api/cart/checkout
/api/users/profile
/api/statements/download
/api/files/download
/api/reports/export
/api/webhooks/register
/api/admin/lookup
/api/recon/probe
/api/support/ticket
/api/waf-lab
```

## Mapeo de escenarios WAAP

| Escenario | Endpoints activos usados |
|---|---|
| SQL Injection | `/api/accounts/search`, `/api/admin/lookup`, `/api/auth/login` |
| XSS | `/api/accounts/search`, `/api/support/ticket`, `/api/users/profile` |
| Path Traversal / LFI | `/api/statements/download`, `/api/reports/export` |
| Command Injection | `/api/reports/export`, `/api/system/health` |
| SSRF | `/api/webhooks/register` |
| Recon / Sensitive Path | `/api/recon/probe` |
| API Abuse / Schema Drift | `/api/payments/transfer`, `/api/users/profile`, `/api/admin/lookup` |

## Estructura

```text
index.html                         # SPA BIVA Bank + Traffic Generator + WAF Attack Lab
vercel.json                        # SPA rewrites + headers para /api/*
api/_demo-handler.js               # Handler común para todas las APIs activas
api/system/health.js
api/accounts/search.js
api/products/search.js
api/auth/login.js
api/payments/transfer.js
api/cart/checkout.js
api/users/profile.js
api/statements/download.js
api/files/download.js
api/reports/export.js
api/webhooks/register.js
api/admin/lookup.js
api/recon/probe.js
api/support/ticket.js
api/waf-lab.js                     # Endpoint legacy compatible
```

## Validación después del deploy

1. Publicar el proyecto en Vercel.
2. Asociar el dominio `demoshop.f5latam.app` al deployment.
3. Abrir:

```text
https://demoshop.f5latam.app
```

4. Entrar a **WAF Attack Lab**.
5. Presionar **Test Active APIs**.
6. Validar que aparezcan requests exitosos hacia:

```text
/api/system/health
/api/accounts/search
/api/auth/login
/api/payments/transfer
```

7. Ejecutar un escenario individual, por ejemplo **SQL Injection**.
8. Revisar eventos en F5 Distributed Cloud para las rutas `/api/accounts/search`, `/api/admin/lookup` y `/api/auth/login`.

## Nota sobre CORS y preflight

Cuando la app corre desde el dominio final `https://demoshop.f5latam.app`, los requests se hacen como same-origin y el navegador puede leer el status real. Si se prueba desde un preview de Vercel u otro dominio, la app usa `no-cors` para evitar que un preflight OPTIONS impida que el payload real salga hacia F5 XC. En ese modo, el navegador no puede leer el status real; la evidencia debe validarse desde **Security Events / WAAP Events** en F5 Distributed Cloud.

## Seguridad de la demo

- No hay ejecución de comandos.
- No hay SQL real.
- No hay callback SSRF real.
- No hay lectura de archivos.
- No hay autenticación ni transferencias reales.
- Todo payload es recibido como dato inerte por la función serverless.
