<?php
// ─────────────────────────────────────────────────────────────
// BIVA Bank — Banca en Línea (LEGACY)
// Monolito server-side estilo 2011: PHP, sesión por cookie, HTML renderizado
// en el servidor, un solo proceso. Representa el home banking que el banco
// tiene hace años y no puede reescribir. Respuestas de demostración, datos
// sintéticos; el backend no ejecuta SQL, comandos ni lee archivos.
// ─────────────────────────────────────────────────────────────
require_once __DIR__ . '/../src/data.php';
require_once __DIR__ . '/../src/scenarios.php';

session_name('BIVASESSID');
session_start();

header('X-Powered-By: BIVA-Online/2.3 (legacy)');
header('X-Demo-App: biva-legacy');

$path   = rtrim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/') ?: '/';
$method = $_SERVER['REQUEST_METHOD'];
$scn    = classify_signature(json_encode([$_GET, $_POST, $path]));

// Log estructurado (una línea JSON por request) a stderr → stdout del contenedor.
// Listo para ingestar en cualquier SIEM / XDR / SOAR. Sin datos reales.
error_log(json_encode([
  'ts' => date('c'), 'event' => 'web_request', 'app' => 'biva-legacy',
  'method' => $method, 'path' => $path, 'scenario' => $scn,
  'src' => explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')[0] ?: null,
  'ua' => $_SERVER['HTTP_USER_AGENT'] ?? null,
]));

function money($n, $cur = 'ARS') {
  $s = number_format(abs($n), 2, ',', '.');
  $sign = $n < 0 ? '-' : '';
  return ($cur === 'USD' ? 'US$ ' : '$ ') . $sign . $s;
}

function page($title, $body, $withMenu = true) {
  $logged = isset($_SESSION['uid']);
  $menu = '';
  if ($logged && $withMenu) {
    $items = [
      '/inicio' => 'Posición consolidada',
      '/movimientos' => 'Últimos movimientos',
      '/transferencias' => 'Transferencias',
      '/resumenes' => 'Resúmenes y comprobantes',
      '/datos' => 'Datos personales',
      '/logout' => 'Cerrar sesión',
    ];
    foreach ($items as $href => $txt) $menu .= "<a href=\"$href\">$txt</a>";
  }
  $user = $_SESSION['uname'] ?? '';
  $bar = $logged
    ? "<div class=welcome>Bienvenido/a, <b>" . htmlspecialchars($user) . "</b> · Último ingreso: " . date('d/m/Y H:i', time() - 86400) . " · <span class=secure>Conexión segura</span></div>"
    : '';
  echo "<!doctype html><html lang=es><head><meta charset=utf-8>";
  echo "<meta name=viewport content='width=device-width,initial-scale=1'>";
  echo "<link rel=icon type='image/svg+xml' href='/biva-mark.svg'>";
  echo "<title>$title · BIVA Bank — Banca en Línea</title><style>"
     . "body{font-family:Verdana,Arial,sans-serif;font-size:12px;color:#333;background:#e9eef2;margin:0}"
     . "a{color:#13629b;text-decoration:none}a:hover{text-decoration:underline}"
     . ".top{background:#0b4a7a;background:linear-gradient(#0b5a93,#0b4a7a);color:#fff;padding:0}"
     . ".top-in{max-width:960px;margin:0 auto;padding:12px 16px;display:flex;align-items:center;justify-content:space-between}"
     . ".logo{font-size:22px;font-weight:bold;letter-spacing:1px}.logo span{color:#8fd0ff}"
     . ".logo small{display:block;font-size:10px;font-weight:normal;letter-spacing:2px;color:#cfe6fb}"
     . ".welcome{background:#f4f8fb;border-bottom:1px solid #cdd9e3;padding:7px 16px;font-size:11px;color:#555;max-width:960px;margin:0 auto}"
     . ".secure{color:#2f7d32;font-weight:bold}"
     . ".wrap{max-width:960px;margin:0 auto;display:flex;gap:0;background:#fff;border:1px solid #cdd9e3;border-top:0}"
     . ".menu{width:210px;background:#f4f8fb;border-right:1px solid #cdd9e3;padding:8px 0;flex-shrink:0}"
     . ".menu a{display:block;padding:9px 16px;color:#13629b;border-bottom:1px solid #e4ebf1;font-weight:bold}"
     . ".menu a:hover{background:#e6eef5;text-decoration:none}"
     . ".content{flex:1;padding:18px 20px;min-height:380px}"
     . "h1{font-size:16px;color:#0b4a7a;border-bottom:2px solid #0b4a7a;padding-bottom:6px;margin:0 0 16px}"
     . "h2{font-size:13px;color:#0b4a7a;margin:18px 0 8px}"
     . "table{width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12px}"
     . "th{background:#0b5a93;color:#fff;text-align:left;padding:7px 9px;font-weight:bold}"
     . "td{padding:7px 9px;border-bottom:1px solid #e1e8ee}"
     . "tr.alt td{background:#f4f8fb}"
     . ".neg{color:#b11}.pos{color:#2f7d32}"
     . "input,select{border:1px solid #9bb3c7;padding:6px;font-size:12px;font-family:inherit}"
     . ".btn{background:#f7a600;background:linear-gradient(#ffc24d,#f7a600);border:1px solid #d98f00;color:#5a3d00;font-weight:bold;padding:8px 20px;cursor:pointer;border-radius:3px}"
     . ".field{margin-bottom:12px}.field label{display:block;color:#555;margin-bottom:4px;font-weight:bold}"
     . ".login-box{max-width:360px;margin:40px auto;background:#fff;border:1px solid #cdd9e3;padding:0}"
     . ".login-box .hd{background:#0b5a93;color:#fff;padding:10px 16px;font-weight:bold}"
     . ".login-box .bd{padding:20px}"
     . ".notice{background:#fff8e1;border:1px solid #e8d08a;padding:10px 12px;color:#6b5600;margin-bottom:14px}"
     . ".inspect{background:#fdecea;border:1px solid #e0a9a3;padding:12px;color:#7a1f16}"
     . "pre{background:#f4f8fb;border:1px solid #cdd9e3;padding:10px;overflow:auto;font-size:11px;color:#333}"
     . ".foot{max-width:960px;margin:8px auto 24px;color:#7a8a98;font-size:10px;text-align:center}"
     . "</style></head><body>"
     . "<div class=top><div class=top-in><div style='display:flex;align-items:center;gap:12px'>"
     . "<svg viewBox='0 0 64 64' width='40' height='40' aria-label='BIVA Bank'><rect x='2' y='2' width='60' height='60' rx='15' fill='#ffffff'/><g fill='none' stroke='#0b4a7a' stroke-width='5.4' stroke-linecap='round' stroke-linejoin='round'><path d='M24 17 V47'/><path d='M24 17 H34 a8 8 0 0 1 0 15.5 H24'/><path d='M24 32 H36 a8.5 8.5 0 0 1 0 15 H24'/></g><circle cx='44.5' cy='20.5' r='2.4' fill='#0d5a99'/></svg>"
     . "<div class=logo>BIVA<span>Bank</span><small>BANCA EN LÍNEA</small></div></div>"
     . ($logged ? "<div style='font-size:11px'>Cuenta demo · <a style='color:#8fd0ff' href='/logout'>Salir</a></div>" : "<div style='font-size:11px'>Ayuda · Sucursales · Contacto</div>")
     . "</div></div>$bar"
     . ($logged && $withMenu
        ? "<div class=wrap><div class=menu>$menu</div><div class=content>$body</div></div>"
        : "<div style='max-width:960px;margin:0 auto'>$body</div>")
     . "<div class=foot>BIVA Bank — Entorno de DEMOSTRACIÓN para la plataforma de seguridad. Datos ficticios. No es un banco real.</div>"
     . "</body></html>";
}

// Si el request trae una firma de ataque, se inspecciona y responde en modo
// demostración ANTES de la lógica del banco (como haría el WAF: mira el request,
// no la sesión). Con la plataforma de seguridad en bloqueo ni llega hasta acá.
if ($scn !== 'benign') {
  [$label, $sev] = signature_label($scn);
  header('X-Demo-Signature: ' . $scn);
  page('Inspección de seguridad',
    "<h1>Solicitud inspeccionada</h1>"
    . "<div class=inspect><p>Se detectó una firma de ataque en la solicitud.</p>"
    . "<p>Tipo: <b>" . htmlspecialchars($scn) . "</b> — " . htmlspecialchars($label) . " (severidad " . htmlspecialchars($sev) . ")</p></div>"
    . "<h2>Respuesta en modo demostración (sin protección)</h2>"
    . "<pre>" . htmlspecialchars(json_encode(demo_outcome($scn), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)) . "</pre>"
    . "<p style='color:#777'>Con la plataforma de seguridad en modo bloqueo, esta solicitud no llega al backend del banco.</p>",
    false);
  exit;
}

switch (true) {

  case $path === '/' && $method === 'GET':
    if (isset($_SESSION['uid'])) { header('Location: /inicio'); break; }
    page('Ingreso',
      "<div class=login-box><div class=hd>Ingreso a Banca en Línea</div><div class=bd>"
      . "<div class=notice>Demo. Usuario: <b>demo</b> · Clave: <b>demo</b></div>"
      . "<form method=post action=/login>"
      . "<div class=field><label>Usuario</label><input name=username value='demo' style='width:100%'></div>"
      . "<div class=field><label>Clave</label><input name=password type=password value='demo' style='width:100%'></div>"
      . "<button class=btn>Ingresar</button></form></div></div>", false);
    break;

  case $path === '/login' && $method === 'POST':
    $_SESSION['uid'] = 1;
    $_SESSION['uname'] = 'Cliente Demo';
    header('Location: /inicio');
    break;

  case $path === '/inicio' && $method === 'GET':
    if (!isset($_SESSION['uid'])) { header('Location: /'); break; }
    $rows = '';
    foreach (biva_accounts() as $i => $a) {
      $cls = $i % 2 ? ' class=alt' : '';
      $rows .= "<tr$cls><td>" . htmlspecialchars($a['tipo']) . "</td><td>" . $a['nro'] . "</td>"
        . "<td style='text-align:right' class=pos>" . money($a['saldo'], $a['moneda']) . "</td></tr>";
    }
    page('Posición consolidada',
      "<h1>Posición consolidada</h1>"
      . "<table><tr><th>Producto</th><th>Número de cuenta</th><th style='text-align:right'>Saldo disponible</th></tr>$rows</table>"
      . "<h2>Accesos rápidos</h2><p><a href='/transferencias'>Realizar una transferencia</a> &nbsp;·&nbsp; "
      . "<a href='/movimientos'>Ver movimientos</a> &nbsp;·&nbsp; <a href='/resumenes'>Descargar resumen</a></p>");
    break;

  case $path === '/movimientos' && $method === 'GET':
    if (!isset($_SESSION['uid'])) { header('Location: /'); break; }
    $q = trim($_GET['q'] ?? '');
    $rows = '';
    foreach (biva_movimientos() as $i => $m) {
      if ($q !== '' && stripos($m['detalle'], $q) === false) continue;
      $cls = $i % 2 ? ' class=alt' : '';
      $mc = $m['monto'] < 0 ? 'neg' : 'pos';
      $rows .= "<tr$cls><td>{$m['fecha']}</td><td>" . htmlspecialchars($m['detalle']) . "</td>"
        . "<td style='text-align:right' class=$mc>" . money($m['monto']) . "</td></tr>";
    }
    page('Movimientos',
      "<h1>Últimos movimientos</h1>"
      . "<form method=get action=/movimientos style='margin-bottom:14px'>Buscar en el detalle: "
      . "<input name=q value='" . htmlspecialchars($q) . "' style='width:240px'> <button class=btn>Buscar</button></form>"
      . "<table><tr><th>Fecha</th><th>Detalle</th><th style='text-align:right'>Importe</th></tr>"
      . ($rows ?: "<tr><td colspan=3>Sin movimientos para el criterio ingresado.</td></tr>") . "</table>");
    break;

  case $path === '/transferencias' && ($method === 'GET' || $method === 'POST'):
    if (!isset($_SESSION['uid'])) { header('Location: /'); break; }
    $ok = '';
    if ($method === 'POST') {
      $benef = htmlspecialchars($_POST['beneficiario'] ?? '');
      $monto = (float)($_POST['monto'] ?? 0);
      $nota  = htmlspecialchars($_POST['nota'] ?? '');
      $ok = "<div class=notice>Transferencia simulada por " . money($monto) . " a <b>$benef</b>"
        . ($nota ? " — nota: $nota" : "") . ". <i>(demostración, no se mueve dinero real)</i></div>";
    }
    $opts = '';
    foreach (biva_beneficiarios() as $b) $opts .= "<option value='" . htmlspecialchars($b['nombre']) . "'>" . htmlspecialchars($b['nombre']) . " — " . $b['cbu'] . "</option>";
    page('Transferencias',
      "<h1>Transferencias</h1>$ok"
      . "<form method=post action=/transferencias>"
      . "<div class=field><label>Beneficiario</label><select name=beneficiario style='width:100%'>$opts</select></div>"
      . "<div class=field><label>Importe</label><input name=monto value='10000' style='width:160px'></div>"
      . "<div class=field><label>Nota (opcional)</label><input name=nota style='width:100%' placeholder='Referencia de la operación'></div>"
      . "<button class=btn>Transferir</button></form>");
    break;

  case $path === '/resumenes' && $method === 'GET':
    if (!isset($_SESSION['uid'])) { header('Location: /'); break; }
    $file = $_GET['file'] ?? '';
    $done = '';
    if ($file !== '') $done = "<div class=notice>Generando comprobante <b>" . htmlspecialchars($file) . "</b>… (demostración)</div>";
    page('Resúmenes',
      "<h1>Resúmenes y comprobantes</h1>$done"
      . "<p>Descargá el resumen mensual de tus cuentas:</p>"
      . "<table><tr><th>Período</th><th>Cuenta</th><th>Acción</th></tr>"
      . "<tr><td>Noviembre 2026</td><td>Caja de Ahorro ARS</td><td><a href='/resumenes?file=resumen-2026-11.pdf'>Descargar PDF</a></td></tr>"
      . "<tr class=alt><td>Octubre 2026</td><td>Caja de Ahorro ARS</td><td><a href='/resumenes?file=resumen-2026-10.pdf'>Descargar PDF</a></td></tr>"
      . "</table>");
    break;

  case $path === '/datos' && $method === 'GET':
    if (!isset($_SESSION['uid'])) { header('Location: /'); break; }
    page('Datos personales',
      "<h1>Datos personales</h1>"
      . "<table>"
      . "<tr><th>Campo</th><th>Valor</th></tr>"
      . "<tr><td>Titular</td><td>Cliente Demo</td></tr>"
      . "<tr class=alt><td>DNI</td><td>00.000.000 (demo)</td></tr>"
      . "<tr><td>CUIT</td><td>20-00000000-0 (demo)</td></tr>"
      . "<tr class=alt><td>Correo</td><td>cliente.demo@bivabank.local</td></tr>"
      . "</table>");
    break;

  case $path === '/logout':
    session_destroy();
    header('Location: /');
    break;

  default:
    http_response_code(404);
    page('No encontrado', "<div class=login-box><div class=hd>Página no encontrada</div><div class=bd>La página solicitada no existe. <a href='/inicio'>Volver al inicio</a>.</div></div>", false);
}
