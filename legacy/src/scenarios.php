<?php
// Clasificación de firmas de ataque — SOLO etiqueta el request (inerte).
// Mismas firmas de OWASP que la app moderna, para que el "mismo ataque" aplique a las dos.

function classify_signature($haystack) {
  $s = strtolower(urldecode((string)$haystack));
  if (preg_match("/union\s+select|'\s*or\s*'?1'?\s*=\s*'?1|drop\s+table|select\s+.*from/", $s)) return 'sqli';
  if (preg_match('/<script|onerror\s*=|onload\s*=|<svg|<img/', $s)) return 'xss';
  if (preg_match('/\.\.\/|\.\.\\\\|etc\/passwd|win\.ini|etc\/shadow/', $s)) return 'traversal';
  if (preg_match('/;\s*(cat|whoami|id)|&&\s*(id|whoami)|\|\s*(cat|id)|`/', $s)) return 'cmdi';
  return 'benign';
}

function signature_label($scn) {
  $map = [
    'sqli'      => ['SQL Injection / Injection', 'high'],
    'xss'       => ['Cross-Site Scripting', 'high'],
    'traversal' => ['Path Traversal / LFI', 'high'],
    'cmdi'      => ['OS Command Injection', 'high'],
    'benign'    => ['Tráfico de aplicación permitido', 'info'],
  ];
  return $map[$scn] ?? $map['benign'];
}

// Modo demostración: qué devolvería la app SIN protección. Todo sintético.
// Con la plataforma de seguridad en bloqueo, el request ni llega hasta acá.
function demo_outcome($scn) {
  require_once __DIR__ . '/data.php';
  switch ($scn) {
    case 'sqli':      return ['registros_expuestos' => biva_cards_demo(), 'nota' => 'Sin WAF, un SQLi podría devolver estos registros (sintéticos).'];
    case 'xss':       return ['reflejado' => true, 'nota' => 'Sin WAF, el payload se reflejaría en la respuesta al usuario.'];
    case 'traversal': return ['archivo' => 'etc/passwd (demo)', 'contenido' => 'root:x:0:0:(datos de demostración)', 'nota' => 'Sin WAF, se intentaría leer la ruta pedida.'];
    case 'cmdi':      return ['salida_comando' => 'uid=0(demo) gid=0(demo)', 'nota' => 'Sin WAF, el parámetro llegaría a una shell.'];
    default:          return ['ok' => true];
  }
}
