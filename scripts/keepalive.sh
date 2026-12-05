#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# Keep-alive para la demo BIVA Bank en Render (plan free).
# El plan free duerme tras 15 min sin tráfico; esto las mantiene despiertas
# pingeándolas cada N segundos. Dejalo corriendo antes y durante la demo.
#
# Uso:
#   ./scripts/keepalive.sh https://biva-legacy-xxxx.onrender.com https://biva-modern-xxxx.onrender.com
#   # o por variables de entorno:
#   LEGACY=https://... MODERN=https://... ./scripts/keepalive.sh
#   # intervalo propio (segundos, default 600 = 10 min):
#   INTERVAL=300 ./scripts/keepalive.sh https://legacy... https://modern...
#
# Cortar con Ctrl-C.
# ─────────────────────────────────────────────────────────────
set -u

LEGACY="${1:-${LEGACY:-}}"
MODERN="${2:-${MODERN:-}}"
INTERVAL="${INTERVAL:-600}"

if [ -z "$LEGACY" ] && [ -z "$MODERN" ]; then
  echo "Uso: $0 <url-legacy> <url-modern>   (o variables LEGACY / MODERN)"
  exit 1
fi

ping_one() {
  local name="$1" url="$2"
  [ -z "$url" ] && return
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 \
    -H 'X-Keepalive: biva-demo' "$url" 2>/dev/null)
  printf '%s  %-7s %s  → %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$name" "$url" "${code:-timeout}"
}

echo "Keep-alive BIVA Bank — cada ${INTERVAL}s. Ctrl-C para cortar."
[ -n "$LEGACY" ] && echo "  legacy: $LEGACY/"
[ -n "$MODERN" ] && echo "  modern: $MODERN/api/system/health"
echo

while true; do
  ping_one legacy "${LEGACY:+$LEGACY/}"
  ping_one modern "${MODERN:+$MODERN/api/system/health}"
  sleep "$INTERVAL"
done
