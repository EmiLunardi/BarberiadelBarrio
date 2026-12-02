<?php
namespace Application\Services;

use Infrastructure\Persistence\Database;
use PDO;

class MercadoPagoService {
    private PDO $db;

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
        $this->asegurarTabla();
    }

    private function asegurarTabla(): void {
        $this->db->exec("
            CREATE TABLE IF NOT EXISTS config_pagos (
                id INT PRIMARY KEY DEFAULT 1,
                mp_habilitado TINYINT(1) NOT NULL DEFAULT 1,
                modo VARCHAR(20) NOT NULL DEFAULT 'demo',
                access_token VARCHAR(255) NOT NULL DEFAULT '',
                public_key VARCHAR(255) NOT NULL DEFAULT ''
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        $stmt = $this->db->query("SELECT COUNT(*) FROM config_pagos WHERE id = 1");
        if ((int) $stmt->fetchColumn() === 0) {
            $this->db->exec("INSERT INTO config_pagos (id, mp_habilitado, modo, access_token, public_key) VALUES (1, 1, 'demo', '', '')");
        }
    }

    private function obtenerConfigCompleta(): array {
        $stmt = $this->db->query("SELECT mp_habilitado, modo, access_token, public_key FROM config_pagos WHERE id = 1");
        $row = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : false;
        return $row ?: [
            'mp_habilitado' => 1,
            'modo' => 'demo',
            'access_token' => '',
            'public_key' => ''
        ];
    }

    public function obtenerConfigPublica(): array {
        $cfg = $this->obtenerConfigCompleta();
        $modo = $cfg['modo'] ?: 'demo';
        $tieneToken = !empty($cfg['access_token']);
        $habilitado = ((int) $cfg['mp_habilitado']) === 1 && ($modo === 'demo' || $tieneToken);

        return [
            'mp_habilitado' => $habilitado,
            'modo' => $modo,
            'public_key' => $cfg['public_key'] ?? ''
        ];
    }

    public function obtenerConfigAdmin(): array {
        $cfg = $this->obtenerConfigCompleta();
        $token = $cfg['access_token'] ?? '';
        $preview = '';
        if ($token !== '') {
            $preview = strlen($token) > 14
                ? substr($token, 0, 10) . '...' . substr($token, -4)
                : str_repeat('*', strlen($token));
        }

        return [
            'mp_habilitado' => ((int) $cfg['mp_habilitado']) === 1,
            'modo' => $cfg['modo'] ?: 'demo',
            'public_key' => $cfg['public_key'] ?? '',
            'tiene_access_token' => $token !== '',
            'access_token_preview' => $preview
        ];
    }

    public function guardarConfig(bool $habilitado, string $modo, string $accessToken, string $publicKey = ''): array {
        $modosValidos = ['demo', 'sandbox', 'produccion'];
        if (!in_array($modo, $modosValidos, true)) {
            $modo = 'demo';
        }

        $tokenLimpio = trim($accessToken);
        $publicKeyLimpia = trim($publicKey);

        $actual = $this->obtenerConfigCompleta();
        $tokenFinal = $tokenLimpio !== '' ? $tokenLimpio : ($actual['access_token'] ?? '');

        if ($modo !== 'demo' && $tokenFinal === '') {
            return [
                'exito' => false,
                'error' => 'Para usar Mercado Pago en modo Sandbox o Producción tenés que pegar un Access Token.'
            ];
        }

        $cuentaMp = null;
        if ($modo !== 'demo' && $tokenFinal !== '') {
            $validacion = $this->requestMp('GET', '/users/me', $tokenFinal);
            if (!$validacion['ok']) {
                return [
                    'exito' => false,
                    'error' => 'El Access Token no fue aceptado por Mercado Pago: ' . ($validacion['error'] ?? 'Credenciales inválidas')
                ];
            }
            $cuentaMp = $validacion['data']['nickname'] ?? ($validacion['data']['email'] ?? null);
        }

        $stmt = $this->db->prepare("
            INSERT INTO config_pagos (id, mp_habilitado, modo, access_token, public_key)
            VALUES (1, :hab, :modo, :token, :pubkey)
            ON DUPLICATE KEY UPDATE
                mp_habilitado = VALUES(mp_habilitado),
                modo = VALUES(modo),
                access_token = VALUES(access_token),
                public_key = VALUES(public_key)
        ");
        $stmt->execute([
            'hab' => $habilitado ? 1 : 0,
            'modo' => $modo,
            'token' => $tokenFinal,
            'pubkey' => $publicKeyLimpia
        ]);

        return [
            'exito' => true,
            'cuenta' => $cuentaMp,
            'config' => $this->obtenerConfigAdmin()
        ];
    }

    public function esModoDemo(): bool {
        $cfg = $this->obtenerConfigCompleta();
        return ($cfg['modo'] ?? 'demo') === 'demo';
    }

    public function crearPreferencia(int $idPedido, array $itemsDetalle, string $backendBaseUrl, ?string $emailComprador = null, ?string $frontendBaseUrl = null): array {
        $cfg = $this->obtenerConfigCompleta();
        if (((int) $cfg['mp_habilitado']) !== 1) {
            throw new \Exception('El pago online con Mercado Pago está deshabilitado actualmente.');
        }

        $modo = $cfg['modo'] ?: 'demo';
        if ($modo === 'demo') {
            return [
                'modo' => 'demo',
                'preference_id' => 'DEMO-PREF-' . $idPedido,
                'init_point' => null
            ];
        }

        $token = $cfg['access_token'] ?? '';
        if ($token === '') {
            throw new \Exception('Falta configurar el Access Token de Mercado Pago en el panel de Ventas.');
        }

        $mpItems = [];
        foreach ($itemsDetalle as $item) {
            $mpItems[] = [
                'id' => (string) $item['id_producto'],
                'title' => (string) $item['nombre'],
                'quantity' => (int) $item['cantidad'],
                'unit_price' => (float) $item['precio'],
                'currency_id' => 'ARS'
            ];
        }

        $backendLimpio = rtrim($backendBaseUrl, '/');
        $frontendLimpio = rtrim($frontendBaseUrl ?: ($backendLimpio . '/frontend'), '/');
        $esBackendHttps = strpos($backendLimpio, 'https://') === 0;
        $esFrontendHttps = strpos($frontendLimpio, 'https://') === 0;

        $payload = [
            'items' => $mpItems,
            'external_reference' => (string) $idPedido,
            'statement_descriptor' => 'BARBERIA DEL BARRIO',
            'back_urls' => [
                'success' => $frontendLimpio . '/?pago=aprobado&pedido=' . $idPedido . '#/tienda',
                'pending' => $frontendLimpio . '/?pago=pendiente&pedido=' . $idPedido . '#/tienda',
                'failure' => $frontendLimpio . '/?pago=rechazado&pedido=' . $idPedido . '#/tienda'
            ]
        ];

        if ($esFrontendHttps) {
            $payload['auto_return'] = 'approved';
        }
        if ($esBackendHttps) {
            $payload['notification_url'] = $backendLimpio . '/api/webhooks/mercadopago';
        }

        if (!empty($emailComprador)) {
            $payload['payer'] = ['email' => $emailComprador];
        }

        $res = $this->requestMp('POST', '/checkout/preferences', $token, $payload);
        if (!$res['ok']) {
            throw new \Exception('No se pudo iniciar el pago en Mercado Pago: ' . ($res['error'] ?? 'Error desconocido'));
        }

        $data = $res['data'];
        $initPoint = ($modo === 'sandbox' && !empty($data['sandbox_init_point']))
            ? $data['sandbox_init_point']
            : ($data['init_point'] ?? null);

        if (!$initPoint) {
            throw new \Exception('Mercado Pago no devolvió un enlace de pago válido.');
        }

        return [
            'modo' => $modo,
            'preference_id' => $data['id'] ?? '',
            'init_point' => $initPoint
        ];
    }

    public function consultarPago(string $paymentId): ?array {
        $cfg = $this->obtenerConfigCompleta();
        $token = $cfg['access_token'] ?? '';
        if ($token === '' || trim($paymentId) === '') {
            return null;
        }

        $res = $this->requestMp('GET', '/v1/payments/' . urlencode(trim($paymentId)), $token);
        return $res['ok'] ? $res['data'] : null;
    }

    public function buscarUltimoPagoPorPedido(int $idPedido): ?array {
        $cfg = $this->obtenerConfigCompleta();
        $token = $cfg['access_token'] ?? '';
        if ($token === '') {
            return null;
        }

        $res = $this->requestMp(
            'GET',
            '/v1/payments/search?external_reference=' . urlencode((string) $idPedido) . '&sort=date_created&criteria=desc',
            $token
        );

        if (!$res['ok'] || empty($res['data']['results'])) {
            return null;
        }

        return $res['data']['results'][0];
    }

    public static function mapearEstadoMp(?string $mpStatus): string {
        switch ($mpStatus) {
            case 'approved':
                return 'aprobado';
            case 'rejected':
            case 'cancelled':
            case 'refunded':
            case 'charged_back':
                return 'rechazado';
            default:
                return 'pendiente';
        }
    }

    public static function mapearMetodoMp(?array $paymentData): string {
        if (!$paymentData) {
            return 'mercadopago';
        }
        $type = $paymentData['payment_type_id'] ?? '';
        if ($type === 'credit_card' || $type === 'debit_card' || $type === 'prepaid_card') {
            return 'tarjeta';
        }
        return 'mercadopago';
    }

    private function requestMp(string $method, string $path, string $token, ?array $body = null): array {
        $ch = curl_init('https://api.mercadopago.com' . $path);
        $headers = [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json',
            'Accept: application/json'
        ];

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_CONNECTTIMEOUT => 10
        ]);

        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
        }

        $raw = curl_exec($ch);
        $curlErr = curl_error($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($raw === false) {
            return ['ok' => false, 'status' => 0, 'error' => $curlErr ?: 'Error de conexión con Mercado Pago'];
        }

        $decoded = json_decode($raw, true);
        if ($httpCode >= 200 && $httpCode < 300) {
            return ['ok' => true, 'status' => $httpCode, 'data' => $decoded];
        }

        $msg = is_array($decoded) ? ($decoded['message'] ?? $decoded['error'] ?? $raw) : $raw;
        return ['ok' => false, 'status' => $httpCode, 'error' => $msg, 'data' => $decoded];
    }
}
