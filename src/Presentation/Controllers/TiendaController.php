<?php
namespace Presentation\Controllers;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Infrastructure\Persistence\TiendaRepository;
use Application\Services\MercadoPagoService;

class TiendaController {
    private $repo;
    private ?MercadoPagoService $mpService;

    public function __construct(TiendaRepository $repo, ?MercadoPagoService $mpService = null) {
        $this->repo = $repo;
        $this->mpService = $mpService;
    }

    private function obtenerBasePath(): string {
        $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
        if (preg_match('#^(.*)/public/index\.php$#', $scriptName, $m)) {
            return rtrim($m[1], '/');
        }
        if (preg_match('#^(.*)/index\.php$#', $scriptName, $m)) {
            return rtrim($m[1], '/');
        }
        return '';
    }

    private function obtenerFrontendBaseUrl(Request $request): string {
        $localConfig = [];
        $configPath = __DIR__ . '/../../../config.local.php';
        if (is_file($configPath)) {
            $loaded = require $configPath;
            if (is_array($loaded)) {
                $localConfig = $loaded;
            }
        }

        $origin = trim($request->getHeaderLine('Origin'));
        if ($origin !== '' && preg_match('#^https?://#i', $origin)) {
            $basePath = $this->obtenerBasePath();
            $hostOrigin = parse_url($origin, PHP_URL_HOST) ?? '';
            $hostReq = parse_url($this->obtenerBaseUrl($request), PHP_URL_HOST) ?? '';
            if ($hostOrigin === $hostReq && $basePath !== '') {
                return rtrim($origin, '/') . $basePath . '/frontend';
            }
            return rtrim($origin, '/');
        }

        $configured = $localConfig['FRONTEND_URL'] ?? getenv('FRONTEND_URL') ?: '';
        if ($configured !== '') {
            return rtrim((string) $configured, '/');
        }

        $basePath = $this->obtenerBasePath();
        return rtrim($this->obtenerBaseUrl($request), '/') . $basePath . '/frontend';
    }

    private function obtenerBaseUrl(Request $request): string {
        $proto = $request->getHeaderLine('X-Forwarded-Proto');
        if ($proto === '') {
            $proto = $request->getUri()->getScheme() ?: 'http';
        }
        $proto = trim(explode(',', $proto)[0]);

        $host = $request->getHeaderLine('X-Forwarded-Host');
        if ($host === '') {
            $host = $request->getHeaderLine('Host');
        }
        if ($host === '') {
            $host = $request->getUri()->getAuthority() ?: 'localhost';
        }
        $host = trim(explode(',', $host)[0]);

        return $proto . '://' . $host;
    }

    public function getPagosConfigPublica(Request $request, Response $response) {
        $cfg = $this->mpService ? $this->mpService->obtenerConfigPublica() : [
            'mp_habilitado' => false,
            'modo' => 'demo',
            'public_key' => ''
        ];
        $response->getBody()->write(json_encode(['success' => true, 'data' => $cfg]));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function getConfigPagosAdmin(Request $request, Response $response) {
        $usuarioDecoded = $request->getAttribute('usuario');
        if ((int) ($usuarioDecoded->data->id_rol ?? 0) !== 1) {
            $response->getBody()->write(json_encode(['success' => false, 'error' => 'Solo administradores']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(403);
        }

        $cfg = $this->mpService->obtenerConfigAdmin();
        $response->getBody()->write(json_encode(['success' => true, 'data' => $cfg]));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function guardarConfigPagosAdmin(Request $request, Response $response) {
        $usuarioDecoded = $request->getAttribute('usuario');
        if ((int) ($usuarioDecoded->data->id_rol ?? 0) !== 1) {
            $response->getBody()->write(json_encode(['success' => false, 'error' => 'Solo administradores']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(403);
        }

        $body = json_decode((string) $request->getBody(), true) ?? [];
        $habilitado = !empty($body['mp_habilitado']);
        $modo = (string) ($body['modo'] ?? 'demo');
        $accessToken = (string) ($body['access_token'] ?? '');
        $publicKey = (string) ($body['public_key'] ?? '');

        $res = $this->mpService->guardarConfig($habilitado, $modo, $accessToken, $publicKey);
        if (!$res['exito']) {
            $response->getBody()->write(json_encode(['success' => false, 'message' => $res['error']]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }

        $msg = $modo === 'demo'
            ? 'Configuración guardada en Modo Demo (Simulador).'
            : ('¡Mercado Pago conectado correctamente!' . (!empty($res['cuenta']) ? ' Cuenta: ' . $res['cuenta'] : ''));

        $response->getBody()->write(json_encode([
            'success' => true,
            'message' => $msg,
            'data' => $res['config']
        ]));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function getProductos(Request $request, Response $response) {
        $productos = $this->repo->getProductos();
        $response->getBody()->write(json_encode($productos));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function addProducto(Request $request, Response $response) {
        try {
            $body = $request->getParsedBody() ?? [];
            $files = $request->getUploadedFiles();

            $imgPath = null;
            if (isset($files['imagen']) && $files['imagen']->getError() === UPLOAD_ERR_OK) {
                $uploadedFile = $files['imagen'];
                $extension = strtolower((string) pathinfo((string) $uploadedFile->getClientFilename(), PATHINFO_EXTENSION));
                $permitidas = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
                if (!in_array($extension, $permitidas, true)) {
                    $extension = 'png';
                }
                $basename = bin2hex(random_bytes(8));
                $filename = sprintf('%s.%s', $basename, $extension);

                $directory = __DIR__ . '/../../../uploads';
                if (!is_dir($directory)) {
                    mkdir($directory, 0775, true);
                }

                $targetPath = $directory . DIRECTORY_SEPARATOR . $filename;
                $stream = $uploadedFile->getStream();
                $stream->rewind();
                $bytes = file_put_contents($targetPath, $stream->getContents());
                if ($bytes === false) {
                    throw new \RuntimeException('No se pudo guardar la imagen en la carpeta uploads.');
                }
                $imgPath = 'uploads/' . $filename;
            }

            $this->repo->addProducto(
                $body['nombre'] ?? '',
                $body['categoria'] ?? '',
                $body['precio'] ?? 0,
                $body['stock'] ?? 0,
                $imgPath
            );

            $response->getBody()->write(json_encode(['message' => 'Producto agregado']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
        } catch (\Throwable $e) {
            $response->getBody()->write(json_encode(['message' => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function updateProducto(Request $request, Response $response, array $args) {
        $id = $args['id_producto'];
        $body = json_decode($request->getBody()->getContents(), true);
        $this->repo->updateProducto($id, $body['nombre'], $body['categoria'], $body['precio'], $body['stock']);
        
        $response->getBody()->write(json_encode(['message' => 'Producto actualizado']));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function deleteProducto(Request $request, Response $response, array $args) {
        $id = $args['id_producto'];
        $this->repo->deleteProducto($id);
        
        $response->getBody()->write(json_encode(['message' => 'Producto eliminado']));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function createPedido(Request $request, Response $response) {
        $body = json_decode($request->getBody()->getContents(), true) ?? [];
        $usuarioDecoded = $request->getAttribute('usuario'); // from JWT
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $emailUsuario = $usuarioDecoded->data->email ?? null;
        $metodoPago = ($body['metodo_pago'] ?? 'local') === 'mercadopago' ? 'mercadopago' : 'local';
        
        try {
            if ($metodoPago === 'local') {
                $result = $this->repo->createPedido($idUsuario, $body['items'] ?? [], 'local', true);
                $response->getBody()->write(json_encode($result));
                return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
            }

            if (!$this->mpService) {
                throw new \Exception('El servicio de Mercado Pago no está disponible.');
            }

            // Crear pedido pendiente (el stock se descuenta al aprobarse el pago)
            $result = $this->repo->createPedido($idUsuario, $body['items'] ?? [], 'mercadopago', false);
            $backendBaseUrl = rtrim($this->obtenerBaseUrl($request), '/') . $this->obtenerBasePath();
            $frontendBaseUrl = $this->obtenerFrontendBaseUrl($request);
            $pref = $this->mpService->crearPreferencia(
                (int) $result['id_pedido'],
                $result['items_detalle'],
                $backendBaseUrl,
                $emailUsuario,
                $frontendBaseUrl
            );

            if (!empty($pref['preference_id'])) {
                $this->repo->guardarPreferenciaPedido((int) $result['id_pedido'], (string) $pref['preference_id']);
            }

            $response->getBody()->write(json_encode([
                'id_pedido' => $result['id_pedido'],
                'total' => $result['total'],
                'metodo_pago' => 'mercadopago',
                'estado_pago' => 'pendiente',
                'modo' => $pref['modo'],
                'init_point' => $pref['init_point'],
                'preference_id' => $pref['preference_id'],
                'items' => $result['items_detalle']
            ]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
        } catch (\Throwable $e) {
            $response->getBody()->write(json_encode(['error' => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function confirmarPagoDemo(Request $request, Response $response, array $args) {
        if (!$this->mpService || !$this->mpService->esModoDemo()) {
            $response->getBody()->write(json_encode(['error' => 'El simulador solo está disponible en Modo Demo.']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(403);
        }

        $idPedido = (int) $args['id_pedido'];
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $idRol = (int) ($usuarioDecoded->data->id_rol ?? 2);

        $pedido = $this->repo->obtenerPedidoPorId($idPedido);
        if (!$pedido || ((int) $pedido['id_usuario'] !== $idUsuario && $idRol !== 1)) {
            $response->getBody()->write(json_encode(['error' => 'Pedido no encontrado.']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(404);
        }

        $body = json_decode((string) $request->getBody(), true) ?? [];
        $resultado = ($body['resultado'] ?? 'aprobado') === 'rechazado' ? 'rechazado' : 'aprobado';
        $submetodo = ($body['submetodo'] ?? 'mercadopago') === 'tarjeta' ? 'tarjeta' : 'mercadopago';
        $demoPaymentId = 'DEMO-' . strtoupper(bin2hex(random_bytes(4)));

        try {
            $actualizado = $this->repo->actualizarEstadoPago($idPedido, $resultado, $demoPaymentId, $submetodo);
            $response->getBody()->write(json_encode([
                'success' => true,
                'pedido' => $actualizado
            ]));
            return $response->withHeader('Content-Type', 'application/json');
        } catch (\Throwable $e) {
            $response->getBody()->write(json_encode(['error' => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function verificarPagoPedido(Request $request, Response $response, array $args) {
        $idPedido = (int) $args['id_pedido'];
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $idRol = (int) ($usuarioDecoded->data->id_rol ?? 2);

        $pedido = $this->repo->obtenerPedidoPorId($idPedido);
        if (!$pedido || ((int) $pedido['id_usuario'] !== $idUsuario && $idRol !== 1)) {
            $response->getBody()->write(json_encode(['error' => 'Pedido no encontrado.']));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(404);
        }

        $query = $request->getQueryParams();
        $paymentId = $query['payment_id'] ?? ($query['collection_id'] ?? null);

        if ($this->mpService && !$this->mpService->esModoDemo() && $pedido['estado_pago'] !== 'aprobado') {
            $paymentData = null;
            if (!empty($paymentId) && $paymentId !== 'null') {
                $candidate = $this->mpService->consultarPago((string) $paymentId);
                if ($candidate && (string) ($candidate['external_reference'] ?? '') === (string) $idPedido) {
                    $paymentData = $candidate;
                }
            }
            if (!$paymentData) {
                $paymentData = $this->mpService->buscarUltimoPagoPorPedido($idPedido);
            }
            if ($paymentData) {
                $estado = MercadoPagoService::mapearEstadoMp($paymentData['status'] ?? null);
                $metodo = MercadoPagoService::mapearMetodoMp($paymentData);
                $pedido = $this->repo->actualizarEstadoPago(
                    $idPedido,
                    $estado,
                    (string) ($paymentData['id'] ?? ''),
                    $metodo
                );
            }
        }

        $response->getBody()->write(json_encode([
            'success' => true,
            'pedido' => $pedido
        ]));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function webhookMercadoPago(Request $request, Response $response) {
        try {
            $query = $request->getQueryParams();
            $body = json_decode((string) $request->getBody(), true) ?? [];

            $topic = $query['topic'] ?? ($query['type'] ?? ($body['type'] ?? ($body['topic'] ?? '')));
            $paymentId = $body['data']['id']
                ?? ($query['data_id'] ?? ($query['id'] ?? ($body['id'] ?? null)));

            if ($this->mpService && !$this->mpService->esModoDemo() && !empty($paymentId) && ($topic === '' || $topic === 'payment')) {
                $paymentData = $this->mpService->consultarPago((string) $paymentId);
                if ($paymentData && !empty($paymentData['external_reference']) && ctype_digit((string) $paymentData['external_reference'])) {
                    $idPedido = (int) $paymentData['external_reference'];
                    $estado = MercadoPagoService::mapearEstadoMp($paymentData['status'] ?? null);
                    $metodo = MercadoPagoService::mapearMetodoMp($paymentData);
                    $this->repo->actualizarEstadoPago(
                        $idPedido,
                        $estado,
                        (string) ($paymentData['id'] ?? ''),
                        $metodo
                    );
                }
            }
        } catch (\Throwable $e) {
            // Registrar silenciosamente para siempre responder 200 a Mercado Pago
        }

        $response->getBody()->write(json_encode(['received' => true]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function getPedidos(Request $request, Response $response) {
        $pedidos = $this->repo->getPedidos();
        $response->getBody()->write(json_encode($pedidos));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function getMisPedidos(Request $request, Response $response) {
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) ($usuarioDecoded->data->id_usuario ?? 0);
        $pedidos = $this->repo->getMisPedidos($idUsuario);
        $response->getBody()->write(json_encode($pedidos));
        return $response->withHeader('Content-Type', 'application/json');
    }

    public function entregarPedido(Request $request, Response $response, array $args) {
        $id = (int) $args['id_pedido'];
        $this->repo->entregarPedido($id);
        $response->getBody()->write(json_encode(['success' => true, 'message' => 'Pedido marcado como entregado']));
        return $response->withHeader('Content-Type', 'application/json');
    }
}
