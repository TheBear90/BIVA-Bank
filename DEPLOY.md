# Despliegue de BIVA Bank (demo F5)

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

## Poner F5 Distributed Cloud adelante

El dominio público de la demo apunta a F5 XC, y F5 XC usa las URLs de Render (o Vercel) como origin.

```
   cliente / equipo
        │
        ▼
   dominio demo  ──►  F5 Distributed Cloud (WAAP + API Protection + Bot Defense)
        (DNS)              │
                           ├──►  origin:  biva-legacy  (Render)
                           └──►  origin:  biva-modern  (Render / Vercel)
```

- Creá un **HTTP Load Balancer** por app, con su origin pool = la URL de Render.
- Asigná WAF, API Protection y Bot Defense a cada LB.
- El equipo entra por el dominio de F5 XC, no por la URL de Render directa.

## Sobre el dominio

- Ya usás `f5latam.app` en la demo (`demoshop.f5latam.app`). Alcanza con un subdominio
  tuyo (por ejemplo `legacy.f5latam.app` y `banco.f5latam.app`) apuntado por F5 XC a los
  origins de Render. **No hace falta comprar nada.**
- Si querés un dominio dedicado al banco (ej. `bivabank.app`), funciona igual: DNS → F5 XC → origins.

## Correr el atacante contra el entorno publicado

```bash
docker compose run --rm \
  -e LEGACY=https://legacy.f5latam.app \
  -e MODERN=https://banco.f5latam.app attacker
```

El atacante corre desde tu máquina (o la del equipo), por fuera del navegador, para que
F5 XC lo vea como tráfico real y lo pueda registrar o bloquear.
