<?php
namespace Presentation\Middleware;

use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\RequestHandlerInterface as RequestHandler;
use Slim\Psr7\Response;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Exception;

class JwtMiddleware {
    private string $secretKey = 'BarberBookSecretKey2026'; // En prod usar variable de entorno

    public function __invoke(Request $request, RequestHandler $handler): Response {
        $header = $request->getHeaderLine('Authorization');
        if (empty($header) && !empty($_SERVER['HTTP_AUTHORIZATION'])) {
            $header = $_SERVER['HTTP_AUTHORIZATION'];
        }
        if (empty($header) && !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
            $header = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
        }
        if (empty($header) && function_exists('apache_request_headers')) {
            $apacheHeaders = apache_request_headers();
            foreach ($apacheHeaders as $k => $v) {
                if (strtolower($k) === 'authorization') {
                    $header = $v;
                    break;
                }
            }
        }
        
        if (empty($header) || !preg_match('/Bearer\s+(.*)$/i', $header, $matches)) {
            return $this->unauthorizedResponse("Token no proporcionado o formato inválido");
        }

        $token = $matches[1];

        try {
            $decoded = JWT::decode($token, new Key($this->secretKey, 'HS256'));
            // Guardar el payload en el request para usarlo en el controlador
            $request = $request->withAttribute('usuario', $decoded);
        } catch (Exception $e) {
            return $this->unauthorizedResponse("Token inválido o expirado");
        }

        return $handler->handle($request);
    }

    private function unauthorizedResponse(string $message): Response {
        $response = new Response();
        $response->getBody()->write(json_encode(['success' => false, 'message' => $message]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(401);
    }
}
