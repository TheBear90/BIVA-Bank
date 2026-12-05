# Runbook de la demo — BIVA Bank / F5 Distributed Cloud

Guion para una demo de 20–25 minutos con un cliente. La idea central:
**F5 protege una aplicación que el cliente no puede reescribir, sin tocar su código**,
y modernizar la arquitectura no elimina las vulnerabilidades — solo cambia dónde aparecen.

Dos versiones del mismo banco:

- **BIVA Legacy** — monolito server-side (home banking estilo 2011). La app vieja.
- **BIVA Modern** — misma entidad, arquitectura API + SPA. La app "nueva".

Las dos van detrás de F5 Distributed Cloud (un Load Balancer por cada una).

## Preparación

1. Las dos apps desplegadas y accesibles (ver `DEPLOY.md`).
2. Publicadas detrás de F5 XC con WAF + API Protection + Bot Defense.
3. WAF en **modo monitoreo** al empezar (para mostrar primero la detección).
4. Subir el inventario de API al API Definition del LB de la app moderna.
5. Dejar el tráfico legítimo corriendo (`docker compose up -d`).

## Acto 1 — La app que no se puede tocar (3 min)

- Mostrar **BIVA Legacy**: ingreso, posición consolidada, movimientos, transferencias.
  Es un monolito de hace años, server-side.
- Mensaje: el banco tiene esto en producción, no lo reescribe de un día para el otro,
  y aun así hay que protegerlo.

## Acto 2 — El mismo ataque, las dos arquitecturas (6 min)

- Con WAF en monitoreo, correr:
  `docker compose run --rm attacker sqli xss traversal cmdi`
- Mostrar la tabla: el mismo SQLi / XSS / Traversal / Command Injection llega al backend
  en Legacy **y** en Modern.
- En F5 XC → Security Events: aparecen los eventos de las dos apps con la misma firma.
- Mensaje: modernizar la arquitectura no sacó la vulnerabilidad. El WAF la ve en las dos.

## Acto 3 — Lo que la modernización agregó (5 min)

- Correr los escenarios de API: `docker compose run --rm attacker ssrf recon api_abuse`
- En F5 XC → API Discovery: mostrar endpoints activos que **no** están en el OpenAPI
  declarado (shadow APIs).
- En API Protection: SSRF sobre `/api/webhooks/register`, acceso a rutas sensibles y
  el abuso de `/api/payments/transfer` con campos sensibles (`role`, `credit_card`).
- Mensaje: la superficie de API es nueva y trae riesgos que el monolito no tenía.

## Acto 4 — Bots (4 min)

- Correr: `docker compose run --rm attacker bots`
  (batería de bots: credential stuffing, enumeración de cuentas, card testing, scraping y
  escaneo de rutas sensibles).
- Con Bot Defense **apagado**: los intentos pasan.
- Activar **Bot Defense** y repetir: quedan mitigados.
- En F5 XC → Bot Defense: mostrar la clasificación de tráfico automatizado vs. humano.
- Mensaje: el mismo banco, atacado por bots con distintos objetivos (robo de credenciales,
  prueba de tarjetas, scraping), antes y después de Bot Defense.

## Acto 5 — Mitigación sin tocar el código (5 min)

- Pasar el WAF a **modo bloqueo**. Repetir `docker compose run --rm attacker`.
- La tabla ahora muestra "BLOQUEADO por WAF" en las filas de firma.
- Ajustar un falso positivo con una exclusión puntual (control fino).
- Activar rate limiting y enforcement de esquema de API.
- Mensaje: todo esto se resolvió en F5 XC, sin desplegar una sola línea en las apps.

## Reset entre demos

- `docker compose restart legacy modern` deja todo limpio (datos sintéticos, en memoria).
- Volver el WAF a modo monitoreo y Bot Defense a su estado inicial.

## Mapeo a capacidades de F5 XC

| Acto | Escenarios | Capacidad F5 XC |
|---|---|---|
| 2 | sqli, xss, traversal, cmdi | WAF / Signatures |
| 3 | ssrf, recon, api_abuse | API Discovery + API Protection |
| 4 | bot (credential stuffing) | Bot Defense |
| 5 | re-corrida en bloqueo | WAF policy, rate limiting, API schema |

## Seguridad de la demo

Los payloads son datos inertes: los backends no ejecutan SQL, comandos, callbacks ni
lecturas de archivos, y no mueven dinero real. Todos los datos son sintéticos. El objetivo
es generar tráfico con firmas detectables para que F5 XC registre o bloquee los eventos.
