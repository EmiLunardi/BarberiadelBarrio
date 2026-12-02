<?php
namespace Presentation\Controllers;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Infrastructure\Persistence\CatalogoRepository;
use Exception;

class CatalogoController {
    private CatalogoRepository $catalogoRepo;

    public function __construct(CatalogoRepository $catalogoRepo) {
        $this->catalogoRepo = $catalogoRepo;
    }

    public function listarPeluqueros(Request $request, Response $response): Response {
        try {
            // Ahora devolvemos peluqueros con sus servicios asignados
            $data = $this->catalogoRepo->obtenerPeluquerosConServicios();
            $response->getBody()->write(json_encode(["success" => true, "data" => $data]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function listarServicios(Request $request, Response $response): Response {
        try {
            $data = $this->catalogoRepo->obtenerServicios();
            $response->getBody()->write(json_encode(["success" => true, "data" => $data]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function crearServicio(Request $request, Response $response): Response {
        $datos = json_decode((string)$request->getBody(), true);
        try {
            $precio = isset($datos['precio_base']) ? (float)$datos['precio_base'] : 0;
            $duracion = isset($datos['duracion_minutos']) ? (int)$datos['duracion_minutos'] : 40;
            $id = $this->catalogoRepo->crearServicio($datos['nombre'], $precio, $duracion);
            $response->getBody()->write(json_encode(["success" => true, "message" => "Servicio creado"]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function eliminarServicio(Request $request, Response $response, array $args): Response {
        $id = (int)$args['id'];
        try {
            $this->catalogoRepo->eliminarServicio($id);
            $response->getBody()->write(json_encode(["success" => true, "message" => "Servicio eliminado"]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => "Error al eliminar. Tal vez tiene turnos asignados."]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function crearPeluquero(Request $request, Response $response): Response {
        $datos = json_decode((string)$request->getBody(), true);
        try {
            $id = $this->catalogoRepo->crearPeluquero($datos['nombre'], $datos['telefono'] ?? '', $datos['especialidad'] ?? '');
            if (isset($datos['servicios']) && is_array($datos['servicios'])) {
                $this->catalogoRepo->asignarServiciosPeluquero($id, $datos['servicios']);
            }
            $response->getBody()->write(json_encode(["success" => true, "message" => "Peluquero creado"]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(201);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function eliminarPeluquero(Request $request, Response $response, array $args): Response {
        $id = (int)$args['id'];
        try {
            $this->catalogoRepo->eliminarPeluquero($id);
            $response->getBody()->write(json_encode(["success" => true, "message" => "Peluquero eliminado"]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => "Error al eliminar. Tal vez tiene turnos asignados."]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }

    public function actualizarServiciosPeluquero(Request $request, Response $response, array $args): Response {
        $id = (int)$args['id'];
        $datos = json_decode((string)$request->getBody(), true);
        try {
            $this->catalogoRepo->asignarServiciosPeluquero($id, $datos['servicios']);
            $response->getBody()->write(json_encode(["success" => true, "message" => "Servicios actualizados"]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(200);
        } catch (Exception $e) {
            $response->getBody()->write(json_encode(["success" => false, "message" => $e->getMessage()]));
            return $response->withHeader('Content-Type', 'application/json')->withStatus(500);
        }
    }
}
