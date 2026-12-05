# Runbook de la demo — BIVA Bank / la plataforma de seguridad

Guion para una demo de 20–25 minutos con un cliente. La idea central:
**La plataforma de seguridad protege una aplicación que el cliente no puede reescribir, sin tocar su código**,
y modernizar la arquitectura no elimina las vulnerabilidades — solo cambia dónde aparecen.

Dos versiones del mismo banco:

- **BIVA Legacy** — monolito server-side (home banking estilo 2011). La app vieja.
- **BIVA Modern** — misma entidad, arquitectura API + SPA. La app "nueva".

Las dos van detrás de la plataforma de seguridad (un Load Balancer por cada una). La demo se
maneja desde la **Consola de seguridad** (`http://localhost:8083` o `biva-console` en Render):
una web con botones que dispara los ataques a las dos apps a la vez y muestra la comparación
en vivo. No hace falta terminal (igual, cada acto trae el comando equivalente por si lo preferís).

## Preparación

1. Las tres webs desplegadas: Legacy, Modern y Consola (ver `DEPLOY.md`).
2. Legacy y Modern publicadas detrás de la plataforma de seguridad con WAF + API Protection + Bot Mitigation.
3. WAF en **modo monitoreo** al empezar (para mostrar primero la detección).
4. Subir el inventario de API al API Definition del LB de la app moderna.
5. Dejar el tráfico legítimo corriendo (`docker compose up -d`).
6. Abrir la **Consola** en una pestaña y los paneles de la plataforma de seguridad en otra.

## Acto 1 — La app que no se puede tocar (3 min)

- Mostrar **BIVA Legacy**: ingreso, posición consolidada, movimientos, transferencias.
  Es un monolito de hace años, server-side.
- Mensaje: el banco tiene esto en producción, no lo reescribe de un día para el otro,
  y aun así hay que protegerlo.

## Acto 2 — El mismo ataque, las dos arquitecturas (6 min)

- Con WAF en monitoreo, en la Consola apretar **WAF (firmas)**.
  (Terminal equivalente: `docker compose run --rm attacker waf`.)
- Mostrar la tabla: el mismo SQLi / XSS / Traversal / Command Injection llega al backend
  en Legacy **y** en Modern, lado a lado.
- En la plataforma de seguridad → Security Events: aparecen los eventos de las dos apps con la misma firma.
- Mensaje: modernizar la arquitectura no sacó la vulnerabilidad. El WAF la ve en las dos.

## Acto 3 — Lo que la modernización agregó (5 min)

- En la Consola apretar **API Protection**.
  (Terminal equivalente: `docker compose run --rm attacker api`.)
- Mostrar que estas filas tienen "n/a" en Legacy y sí pegan en Modern: son riesgos que el
  monolito no tenía — SSRF, acceso a rutas sensibles, abuso de API con campos sensibles, y los
  de autorización del flujo de API (**Broken Auth**, **BOLA**, **token adulterado**).
- En la plataforma de seguridad → API Discovery: mostrar endpoints activos que **no** están en el OpenAPI declarado
  (shadow APIs). En API Protection: el acceso a objeto ajeno (BOLA) y el acceso sin token.
- Mensaje: la superficie de API es nueva y trae riesgos que el monolito no tenía.

## Acto 3b — IA y contenido (4 min)

- En la Consola apretar **IA y contenido**.
  (Terminal equivalente: `docker compose run --rm attacker ai`.)
- Prompt injection contra el asistente del banco (`/api/assistant`), un archivo de test EICAR
  contra la subida (`/api/uploads/scan`) y exposición de PII en el export (`/api/customers/export`).
- Mensaje: la superficie de IA y contenido trae riesgos nuevos (OWASP LLM, malware, fuga de
  datos) que una plataforma moderna también tiene que cubrir.

## Acto 4 — Bots (4 min)

- En la Consola apretar **Bot Mitigation** (credential stuffing, enumeración, card testing,
  scraping y escaneo).
  (Terminal equivalente: `docker compose run --rm attacker bots`.)
- Con Bot Mitigation **apagado**: los intentos pasan (filas en rojo).
- Activar **Bot Mitigation** y volver a apretar el botón: quedan mitigados (filas en verde).
- En la plataforma de seguridad → Bot Mitigation: mostrar la clasificación de tráfico automatizado vs. humano.
- Mensaje: el mismo banco, atacado por bots con distintos objetivos (robo de credenciales,
  prueba de tarjetas, scraping), antes y después de Bot Mitigation.

## Acto 5 — Mitigación sin tocar el código (5 min)

- Pasar el WAF a **modo bloqueo**. En la Consola activar **Comparar directo vs protegido** y
  apretar **Atacar todo**.
  (Terminal equivalente: `docker compose run --rm attacker`.)
- La tabla muestra, por ataque, el **origin directo en rojo** y el **dominio protegido en
  verde**, lado a lado — el antes/después en una sola pantalla. Las métricas de arriba resumen
  cuántos se bloquearon y la latencia que agrega la plataforma.
- Ajustar un falso positivo con una exclusión puntual (control fino).
- Activar rate limiting y enforcement de esquema de API.
- Mensaje: todo esto se resolvió en la plataforma de seguridad, sin desplegar una sola línea en las apps.

## Reset entre demos

- `docker compose restart legacy modern` deja todo limpio (datos sintéticos, en memoria).
- Volver el WAF a modo monitoreo y Bot Mitigation a su estado inicial.

## Mapeo a capacidades de la plataforma de seguridad

| Acto | Botón de la Consola | Escenarios | Capacidad la plataforma de seguridad |
|---|---|---|---|
| 2 | WAF (firmas) | sqli, xss, traversal, cmdi | WAF / Signatures |
| 3 | API Protection | ssrf, recon, api_abuse, broken_auth, bola, token_tamper | API Discovery + API Protection |
| 3b | IA y contenido | prompt_injection, malware (EICAR), data_exposure | AI firewall / AV / sandbox / DLP |
| 4 | Bot Mitigation | credential stuffing, enumeración, carding, scraping, scanner, advanced_bot | Bot Mitigation |
| 5 | Atacar todo (en bloqueo) | todos | WAF policy, rate limiting, API schema, Bot Mitigation |

## Seguridad de la demo

Los payloads son datos inertes: los backends no ejecutan SQL, comandos, callbacks ni
lecturas de archivos, y no mueven dinero real. Todos los datos son sintéticos. El objetivo
es generar tráfico con firmas detectables para que la plataforma de seguridad registre o bloquee los eventos.
