<?php
use Slim\Factory\AppFactory;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Slim\Routing\RouteCollectorProxy;

require __DIR__ . '/../vendor/autoload.php';

// Cargar configuración opcional local/producción (Alwaysdata)
$localConfig = [];
$configFile = __DIR__ . '/../config.local.php';
if (is_file($configFile)) {
    $loaded = require $configFile;
    if (is_array($loaded)) {
        $localConfig = $loaded;
    }
}

$app = AppFactory::create();

// Detectar basePath automáticamente (ej. "/barberia_del_barrio" en XAMPP o "" en Alwaysdata)
$scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
$basePath = '';
if (preg_match('#^(.*)/public/index\.php$#', $scriptName, $m)) {
    $basePath = rtrim($m[1], '/');
} elseif (preg_match('#^(.*)/index\.php$#', $scriptName, $m)) {
    $basePath = rtrim($m[1], '/');
}
if ($basePath !== '' && $basePath !== '/') {
    $app->setBasePath($basePath);
}

$app->addBodyParsingMiddleware();
$app->addRoutingMiddleware();
$app->addErrorMiddleware(true, true, true);

// Middleware CORS global (necesario para Frontend en Vercel -> Backend en Alwaysdata)
$corsOriginConfig = $localConfig['CORS_ORIGIN'] ?? getenv('CORS_ORIGIN') ?: '*';
$app->add(function (Request $request, \Psr\Http\Server\RequestHandlerInterface $handler) use ($corsOriginConfig): Response {
    $origin = $request->getHeaderLine('Origin');
    $allowOrigin = $corsOriginConfig === '*' ? '*' : ($origin === $corsOriginConfig ? $origin : $corsOriginConfig);

    if (strtoupper($request->getMethod()) === 'OPTIONS') {
        $response = new \Slim\Psr7\Response(200);
        return $response
            ->withHeader('Access-Control-Allow-Origin', $allowOrigin)
            ->withHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin')
            ->withHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS')
            ->withHeader('Access-Control-Max-Age', '86400');
    }

    $response = $handler->handle($request);
    return $response
        ->withHeader('Access-Control-Allow-Origin', $allowOrigin)
        ->withHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin')
        ->withHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
});

// 1. Inyección de Dependencias
$db = new \Infrastructure\Persistence\Database();

// Repositorios
$turnoRepo = new \Infrastructure\Persistence\TurnoRepository($db);
$usuarioRepo = new \Infrastructure\Persistence\UsuarioRepository($db);
$catalogoRepo = new \Infrastructure\Persistence\CatalogoRepository($db);
$tiendaRepo = new \Infrastructure\Persistence\TiendaRepository($db);

// Servicios
$turnoService = new \Application\Services\TurnoService($turnoRepo);
$authService = new \Application\Services\AuthService($usuarioRepo);
$emailService = new \Application\Services\EmailService($db);
$mercadoPagoService = new \Application\Services\MercadoPagoService($db);

// Controladores
$turnoController = new \Presentation\Controllers\TurnoController($turnoService);
$authController = new \Presentation\Controllers\AuthController($authService);
$catalogoController = new \Presentation\Controllers\CatalogoController($catalogoRepo);
$tiendaController = new \Presentation\Controllers\TiendaController($tiendaRepo, $mercadoPagoService);

// 2. Definición de Rutas Públicas
$app->get('/', function (Request $request, Response $response, $args) use ($basePath) {
    if ($basePath !== '' && $basePath !== '/') {
        return $response->withHeader('Location', $basePath . '/frontend/')->withStatus(302);
    }
    $response->getBody()->write(json_encode([
        'success' => true,
        'service' => 'La Barbería del Barrio API',
        'status' => 'online'
    ]));
    return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
});

// Servir imágenes subidas incluso si Alwaysdata apunta su DocumentRoot directo a /public
$app->get('/uploads/{filename}', function (Request $request, Response $response, array $args) {
    $filename = basename((string) ($args['filename'] ?? ''));
    $path = __DIR__ . '/../uploads/' . $filename;
    if ($filename === '' || !is_file($path)) {
        return $response->withStatus(404);
    }
    $mime = mime_content_type($path) ?: 'application/octet-stream';
    $response->getBody()->write(file_get_contents($path));
    return $response
        ->withHeader('Content-Type', $mime)
        ->withHeader('Cache-Control', 'public, max-age=86400');
});

$app->post('/api/registro', function(Request $request, Response $response) use ($authController) {
    return $authController->registrar($request, $response);
});

$app->post('/api/login', function(Request $request, Response $response) use ($authController) {
    return $authController->login($request, $response);
});

$app->get('/api/peluqueros', function(Request $request, Response $response) use ($catalogoController) {
    return $catalogoController->listarPeluqueros($request, $response);
});

$app->get('/api/servicios', function(Request $request, Response $response) use ($catalogoController) {
    return $catalogoController->listarServicios($request, $response);
});

$app->get('/api/tienda/productos', function(Request $request, Response $response) use ($tiendaController) {
    return $tiendaController->getProductos($request, $response);
});

$app->get('/api/tienda/pagos-config', function(Request $request, Response $response) use ($tiendaController) {
    return $tiendaController->getPagosConfigPublica($request, $response);
});

$app->post('/api/webhooks/mercadopago', function(Request $request, Response $response) use ($tiendaController) {
    return $tiendaController->webhookMercadoPago($request, $response);
});

$app->get('/api/apariencia', function(Request $request, Response $response) use ($db) {
    $pdo = $db->getConnection();
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS config_apariencia (
            id INT PRIMARY KEY DEFAULT 1,
            logo_url LONGTEXT NULL,
            fotos_json LONGTEXT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");
    $stmt = $pdo->query("SELECT logo_url, fotos_json FROM config_apariencia WHERE id = 1");
    $row = $stmt ? $stmt->fetch() : false;
    $response->getBody()->write(json_encode([
        "success" => true,
        "logo_url" => $row['logo_url'] ?? '',
        "fotos" => !empty($row['fotos_json']) ? json_decode($row['fotos_json'], true) : []
    ]));
    return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
});

// 3. Definición de Rutas Privadas (Protegidas con JWT)
$app->group('/api/privado', function (RouteCollectorProxy $group) use ($turnoController, $catalogoController, $tiendaController, $emailService, $db) {
    // Apariencia compartida (Logo y Fotos de Trabajos para ver en PC y Celular)
    $group->post('/apariencia', function(Request $request, Response $response) use ($db) {
        $data = json_decode((string)$request->getBody(), true) ?? [];
        $pdo = $db->getConnection();
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS config_apariencia (
                id INT PRIMARY KEY DEFAULT 1,
                logo_url LONGTEXT NULL,
                fotos_json LONGTEXT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
        $stmtActual = $pdo->query("SELECT logo_url, fotos_json FROM config_apariencia WHERE id = 1");
        $actual = $stmtActual ? $stmtActual->fetch() : false;

        $nuevoLogo = array_key_exists('logo_url', $data) ? $data['logo_url'] : ($actual['logo_url'] ?? '');
        $nuevasFotos = array_key_exists('fotos', $data) ? json_encode($data['fotos']) : ($actual['fotos_json'] ?? '[]');

        $stmt = $pdo->prepare("
            INSERT INTO config_apariencia (id, logo_url, fotos_json)
            VALUES (1, :logo, :fotos)
            ON DUPLICATE KEY UPDATE logo_url = VALUES(logo_url), fotos_json = VALUES(fotos_json)
        ");
        $stmt->execute(['logo' => $nuevoLogo, 'fotos' => $nuevasFotos]);

        $response->getBody()->write(json_encode(["success" => true]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    });

    // Turnos
    $group->post('/turnos/reservar', function(Request $request, Response $response) use ($turnoController) {
        return $turnoController->reservar($request, $response);
    });
    
    $group->get('/agenda/{id_peluquero}', function(Request $request, Response $response, array $args) use ($turnoController) {
        return $turnoController->verAgenda($request, $response, $args);
    });
    
    $group->get('/mis-turnos', function(Request $request, Response $response) use ($turnoController) {
        return $turnoController->misTurnos($request, $response);
    });
    
    $group->put('/turnos/{id_turno}/estado', function(Request $request, Response $response, array $args) use ($turnoController) {
        return $turnoController->cambiarEstado($request, $response, $args);
    });
    
    $group->post('/turnos/{id_turno}/calificar', function(Request $request, Response $response, array $args) use ($turnoController) {
        return $turnoController->calificar($request, $response, $args);
    });

    $group->get('/notificaciones', function(Request $request, Response $response) use ($turnoController) {
        return $turnoController->misNotificaciones($request, $response);
    });

    $group->put('/notificaciones/leer', function(Request $request, Response $response) use ($turnoController) {
        return $turnoController->leerNotificaciones($request, $response);
    });

    // Turnos Fijos por Peluquero
    $group->get('/turnos-fijos/{id_peluquero}', function(Request $request, Response $response, array $args) use ($turnoController) {
        return $turnoController->verTurnosFijos($request, $response, $args);
    });

    $group->post('/turnos-fijos', function(Request $request, Response $response) use ($turnoController) {
        return $turnoController->crearTurnoFijo($request, $response);
    });

    $group->delete('/turnos-fijos/{id_turno_fijo}', function(Request $request, Response $response, array $args) use ($turnoController) {
        return $turnoController->eliminarTurnoFijo($request, $response, $args);
    });

    $group->get('/mis-correos', function(Request $request, Response $response) use ($emailService) {
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $correos = $emailService->obtenerCorreosCliente($idUsuario);
        $response->getBody()->write(json_encode([
            "success" => true,
            "data" => $correos
        ]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    });

    $group->put('/mis-correos/leer', function(Request $request, Response $response) use ($emailService) {
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $emailService->marcarCorreosLeidos($idUsuario);
        $response->getBody()->write(json_encode(["success" => true]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    });

    $group->get('/config-correo', function(Request $request, Response $response) use ($emailService) {
        $response->getBody()->write(json_encode(["success" => true, "data" => $emailService->obtenerConfig()]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    });

    $group->post('/config-correo', function(Request $request, Response $response) use ($emailService) {
        $data = json_decode((string)$request->getBody(), true);
        $res = $emailService->guardarYProbarConfig($data['smtp_email'] ?? '', $data['smtp_password'] ?? '', $data['nombre_remitente'] ?? 'La Barbería del Barrio');
        if ($res['exito']) {
            $response->getBody()->write(json_encode([
                "success" => true,
                "message" => "¡Conexión exitosa! Te enviamos un correo de prueba a tu casilla. Ahora todos los turnos enviarán el mail real automáticamente."
            ]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } else {
            $response->getBody()->write(json_encode([
                "success" => false,
                "message" => $res['error'] ?: "No se pudo autenticar con el servidor de correo."
            ]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    });
    
    // Catálogo (Solo Admin)
    $group->post('/peluqueros', function(Request $request, Response $response) use ($catalogoController) {
        return $catalogoController->crearPeluquero($request, $response);
    });
    
    $group->delete('/peluqueros/{id}', function(Request $request, Response $response, array $args) use ($catalogoController) {
        return $catalogoController->eliminarPeluquero($request, $response, $args);
    });
    
    $group->put('/peluqueros/{id}/servicios', function(Request $request, Response $response, array $args) use ($catalogoController) {
        return $catalogoController->actualizarServiciosPeluquero($request, $response, $args);
    });
    
    $group->post('/servicios', function(Request $request, Response $response) use ($catalogoController) {
        return $catalogoController->crearServicio($request, $response);
    });
    
    $group->delete('/servicios/{id}', function(Request $request, Response $response, array $args) use ($catalogoController) {
        return $catalogoController->eliminarServicio($request, $response, $args);
    });

    // Tienda (Protegidas)
    $group->post('/tienda/pedidos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->createPedido($request, $response);
    });

    $group->post('/tienda/pedidos/{id_pedido}/confirmar-demo', function(Request $request, Response $response, array $args) use ($tiendaController) {
        return $tiendaController->confirmarPagoDemo($request, $response, $args);
    });

    $group->get('/tienda/pedidos/{id_pedido}/verificar-pago', function(Request $request, Response $response, array $args) use ($tiendaController) {
        return $tiendaController->verificarPagoPedido($request, $response, $args);
    });

    $group->get('/config-pagos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->getConfigPagosAdmin($request, $response);
    });

    $group->post('/config-pagos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->guardarConfigPagosAdmin($request, $response);
    });

    $group->get('/tienda/pedidos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->getPedidos($request, $response);
    });

    $group->get('/tienda/mis-pedidos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->getMisPedidos($request, $response);
    });

    $group->put('/tienda/pedidos/{id_pedido}/entregar', function(Request $request, Response $response, array $args) use ($tiendaController) {
        return $tiendaController->entregarPedido($request, $response, $args);
    });

    $group->post('/tienda/productos', function(Request $request, Response $response) use ($tiendaController) {
        return $tiendaController->addProducto($request, $response);
    });

    $group->put('/tienda/productos/{id_producto}', function(Request $request, Response $response, array $args) use ($tiendaController) {
        return $tiendaController->updateProducto($request, $response, $args);
    });

    $group->delete('/tienda/productos/{id_producto}', function(Request $request, Response $response, array $args) use ($tiendaController) {
        return $tiendaController->deleteProducto($request, $response, $args);
    });

})->add(new \Presentation\Middleware\JwtMiddleware());

$app->run();
