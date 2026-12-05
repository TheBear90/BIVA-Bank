# Despliegue de BIVA Bank (demo de seguridad)

Dos formas de publicar, no excluyentes.

## Opción A — Vercel (solo app moderna)

La app moderna corre en Vercel: `index.html` + `/api/*` + `vercel.json`. Sirve para la parte
de WAAP/API, pero **no** incluye el monolito legacy.

> El plan Hobby de Vercel permite máximo **12 funciones serverless**. Por eso todas las rutas
> de `/api/*` se unificaron en una sola función catch-all (`api/[...path].js`): así no supera
> el límite y el preview deja de fallar. Si preferís no depender de Vercel, usá la Opción B.

## Opción B — Render (las dos apps, gratis y públicas) — recomendada para la demo dual

Publica **las dos arquitecturas** con URL pública, que es lo que necesita el relato
"misma vuln, dos arquitecturas".

1. Repo ya en GitHub.
2. En Render: **New → Blueprint**, conectá el repo y usá el `render.yaml` incluido.
3. Quedan dos servicios:
   - `biva-legacy` → monolito PHP
   - `biva-modern` → API + SPA
4. Cada uno te da una URL `https://biva-legacy-xxxx.onrender.com` y `https://biva-modern-xxxx.onrender.com`.

Límite del plan free: duermen tras 15 min de inactividad (~1 min para despertar). Para una
demo, un health check cada pocos minutos los mantiene despiertos.

## Poner la plataforma de seguridad adelante

El dominio público de la demo apunta a la plataforma de seguridad, y la plataforma de seguridad usa las URLs de Render (o Vercel) como origin.

```
   cliente / equipo
        │
        ▼
   dominio demo  ──►  la plataforma de seguridad (WAAP + API Protection + Bot Mitigation)
        (DNS)              │
                           ├──►  origin:  biva-legacy  (Render)
                           └──►  origin:  biva-modern  (Render / Vercel)
```

- Creá un **HTTP Load Balancer** por app, con su origin pool = la URL de Render.
- Asigná WAF, API Protection y Bot Mitigation a cada LB.
- El equipo entra por el dominio de la plataforma de seguridad, no por la URL de Render directa.

## Sobre el dominio

- Ya usás `bivabank.app` en la demo (`demo.bivabank.app`). Alcanza con un subdominio
  tuyo (por ejemplo `legacy.bivabank.app` y `banco.bivabank.app`) apuntado por la plataforma de seguridad a los
  origins de Render. **No hace falta comprar nada.**
- Si querés un dominio dedicado al banco (ej. `bivabank.app`), funciona igual: DNS → la plataforma de seguridad → origins.

## Correr el atacante contra el entorno publicado

```bash
docker compose run --rm \
  -e LEGACY=https://legacy.bivabank.app \
  -e MODERN=https://banco.bivabank.app attacker
```

El atacante corre desde tu máquina (o la del equipo), por fuera del navegador, para que
la plataforma de seguridad lo vea como tráfico real y lo pueda registrar o bloquear.
