<?php
namespace Presentation\Controllers;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Application\Services\TurnoService;
use Exception;

class TurnoController {
    private TurnoService $turnoService;

    public function __construct(TurnoService $turnoService) {
        $this->turnoService = $turnoService;
    }

    public function reservar(Request $request, Response $response): Response {
        $data = json_decode((string)$request->getBody(), true);
        
        try {
            // El servicio procesa la lógica
            $resultado = $this->turnoService->reservarTurno($data);
            
            $response->getBody()->write(json_encode($resultado));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
            
        } catch (Exception $e) {
            // Manejo de Excepciones RNF07 HTTP 400
            $error = ["success" => false, "message" => $e->getMessage()];
            $response->getBody()->write(json_encode($error));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function verAgenda(Request $request, Response $response, array $args): Response {
        $idPeluquero = (int) $args['id_peluquero'];
        $fecha = $request->getQueryParams()['fecha'] ?? date('Y-m-d');
        
        $agenda = $this->turnoService->obtenerAgendaPeluquero($idPeluquero, $fecha);
        
        $response->getBody()->write(json_encode(["success" => true, "data" => $agenda]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function misTurnos(Request $request, Response $response): Response {
        // Obtenemos el id del usuario desde el JWT (agregado por el JwtMiddleware)
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = $usuarioDecoded->data->id_usuario;
        
        $historial = $this->turnoService->obtenerHistorial($idUsuario);
        
        $response->getBody()->write(json_encode(["success" => true, "data" => $historial]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function cambiarEstado(Request $request, Response $response, array $args): Response {
        $idTurno = (int) $args['id_turno'];
        $data = json_decode((string)$request->getBody(), true);
        
        try {
            $resultado = $this->turnoService->cambiarEstadoTurno($idTurno, $data['estado']);
            $response->getBody()->write(json_encode($resultado));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function calificar(Request $request, Response $response, array $args): Response {
        $idTurno = (int) $args['id_turno'];
        $data = json_decode((string)$request->getBody(), true);
        
        try {
            $resultado = $this->turnoService->calificarTurno($idTurno, $data['calificacion'], $data['comentario'] ?? '');
            $response->getBody()->write(json_encode($resultado));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function misNotificaciones(Request $request, Response $response): Response {
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $notificaciones = $this->turnoService->obtenerNotificaciones($idUsuario);
        $response->getBody()->write(json_encode(["success" => true, "data" => $notificaciones]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function leerNotificaciones(Request $request, Response $response): Response {
        $usuarioDecoded = $request->getAttribute('usuario');
        $idUsuario = (int) $usuarioDecoded->data->id_usuario;
        $this->turnoService->marcarNotificacionesLeidas($idUsuario);
        $response->getBody()->write(json_encode(["success" => true]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function verTurnosFijos(Request $request, Response $response, array $args): Response {
        $idPeluquero = (int) $args['id_peluquero'];
        $fijos = $this->turnoService->obtenerTurnosFijos($idPeluquero);
        $response->getBody()->write(json_encode(["success" => true, "data" => $fijos]));
        return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
    }

    public function crearTurnoFijo(Request $request, Response $response): Response {
        $data = json_decode((string)$request->getBody(), true) ?? [];
        try {
            $resultado = $this->turnoService->crearTurnoFijo($data);
            $response->getBody()->write(json_encode($resultado));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }

    public function eliminarTurnoFijo(Request $request, Response $response, array $args): Response {
        $idTurnoFijo = (int) $args['id_turno_fijo'];
        try {
            $resultado = $this->turnoService->eliminarTurnoFijo($idTurnoFijo);
            $response->getBody()->write(json_encode($resultado));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
        }
    }
}
