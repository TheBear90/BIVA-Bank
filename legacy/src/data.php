<?php
// BIVA Bank (Legacy) — datos sintéticos de demostración. Nada real.
// El backend nunca ejecuta SQL, comandos ni lee archivos.

function biva_accounts() {
  return [
    ['tipo' => 'Caja de Ahorro en Pesos', 'nro' => '0291 0001 0000 1234 5678 90', 'moneda' => 'ARS', 'saldo' => 1842350.75],
    ['tipo' => 'Cuenta Corriente en Pesos', 'nro' => '0291 0001 0000 9876 5432 10', 'moneda' => 'ARS', 'saldo' => 538120.40],
    ['tipo' => 'Caja de Ahorro en Dólares', 'nro' => '0291 0002 0000 4455 6677 88', 'moneda' => 'USD', 'saldo' => 12480.00],
  ];
}

function biva_movimientos() {
  $base = [
    ['Transferencia recibida — Nómina', 1420000.00],
    ['Pago de servicios — Edenor', -38450.20],
    ['Compra débito — Supermercado Norte', -72310.00],
    ['Transferencia enviada — Proveedor SA', -210000.00],
    ['Acreditación Plazo Fijo', 95000.00],
    ['Débito automático — Seguro', -18900.00],
    ['Compra débito — Farmacia Central', -9540.50],
    ['Transferencia recibida — Cliente 4471', 64000.00],
  ];
  $out = [];
  foreach ($base as $i => [$d, $m]) {
    $out[] = ['fecha' => date('d/m/Y', time() - $i * 86400), 'detalle' => $d, 'monto' => $m];
  }
  return $out;
}

function biva_beneficiarios() {
  return [
    ['alias' => 'proveedor.sa', 'nombre' => 'Proveedor SA', 'cbu' => '0170 2345 6000 0012 3456 78'],
    ['alias' => 'juan.perez.mp', 'nombre' => 'Juan Pérez', 'cbu' => '0000 0031 0000 0098 7654 32'],
  ];
}

// Datos "sensibles" claramente falsos: qué vería un atacante SIN protección.
function biva_cards_demo() {
  return [
    ['titular' => 'Demo Cliente 1001', 'pan' => '4111 1111 1111 1111', 'venc' => '12/29'],
    ['titular' => 'Demo Cliente 1002', 'pan' => '5555 5555 5555 4444', 'venc' => '04/28'],
  ];
}
