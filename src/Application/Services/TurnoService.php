<?php
namespace Application\Services;

use Domain\Entities\Turno;
use Infrastructure\Persistence\TurnoRepository;
use Exception;

class TurnoService {
    private TurnoRepository $turnoRepository;

    public function __construct(TurnoRepository $turnoRepository) {
        $this->turnoRepository = $turnoRepository;
    }

    public function reservarTurno(array $datos): array {
        // Validar que el día no sea domingo (0) ni lunes (1)
        $fecha = trim((string) ($datos['fecha'] ?? ''));
        $timestamp = strtotime($fecha);
        if ($fecha === '' || $timestamp === false) {
            throw new Exception("La fecha seleccionada no es válida.");
        }
        $diaSemana = (int) date('w', $timestamp);
        if ($diaSemana === 0 || $diaSemana === 1) {
            throw new Exception("La barbería permanece cerrada los domingos y lunes. Elegí un día de martes a sábado.");
        }

        // Validar que el horario esté dentro de las franjas de atención (09:20-13:20 y 15:20-20:00, cada 40 min)
        $horaInicioStr = substr(trim((string) ($datos['hora_inicio'] ?? '')), 0, 5);
        if (!preg_match('/^\d{2}:\d{2}$/', $horaInicioStr)) {
            throw new Exception("El horario seleccionado no es válido.");
        }
        [$hIni, $mIni] = array_map('intval', explode(':', $horaInicioStr));
        $minInicio = $hIni * 60 + $mIni;
        $enManana = $minInicio >= (9 * 60 + 20) && $minInicio <= (13 * 60 + 20) && (($minInicio - (9 * 60 + 20)) % 40 === 0);
        $enTarde = $minInicio >= (15 * 60 + 20) && $minInicio <= (20 * 60) && (($minInicio - (15 * 60 + 20)) % 40 === 0);
        if (!$enManana && !$enTarde) {
            throw new Exception("Horario fuera de atención. Los turnos son de 09:20 a 13:20 y de 15:20 a 20:00 (cada 40 minutos).");
        }

        // Validar que el horario esté libre (Regla de Negocio fundamental)
        $disponible = $this->turnoRepository->verificarDisponibilidad(
            $datos['fecha'], 
            $datos['hora_inicio'], 
            $datos['hora_fin'],
            $datos['id_peluquero']
        );

        if (!$disponible) {
            throw new Exception("El horario seleccionado no se encuentra disponible.");
        }

        if (!isset($datos['id_servicios']) || !is_array($datos['id_servicios']) || empty($datos['id_servicios'])) {
            throw new Exception("Debe seleccionar al menos un servicio.");
        }

        // Crear entidad de Dominio
        $turno = new Turno(
            null,
            $datos['fecha'],
            $datos['hora_inicio'],
            $datos['hora_fin'],
            $datos['id_usuario'],
            $datos['id_peluquero'],
            $datos['id_servicios']
        );

        // Guardar en base de datos
        $exito = $this->turnoRepository->crearTurno($turno);

        if ($exito) {
            // Aquí en un futuro se registraría el log de auditoría
            return ["success" => true, "message" => "Turno reservado correctamente"];
        }

        return ["success" => false, "message" => "Error al guardar el turno"];
    }

    public function obtenerAgendaPeluquero(int $idPeluquero, string $fecha): array {
        return $this->turnoRepository->obtenerTurnosPorPeluquero($idPeluquero, $fecha);
    }

    public function obtenerHistorial(int $idUsuario): array {
        return $this->turnoRepository->obtenerHistorialCliente($idUsuario);
    }

    public function cambiarEstadoTurno(int $idTurno, string $estado): array {
        $validos = ['Pendiente', 'Confirmado', 'Cancelado', 'Completado'];
        if (!in_array($estado, $validos)) {
            throw new Exception("Estado no válido.");
        }

        $res = $this->turnoRepository->actualizarEstado($idTurno, $estado);
        if ($res['ok']) {
            return [
                "success" => true,
                "message" => "Estado actualizado y notificación enviada al cliente",
                "notificacion" => $res['notificacion']
            ];
        }
        throw new Exception("No se pudo actualizar el estado.");
    }

    public function obtenerNotificaciones(int $idUsuario): array {
        return $this->turnoRepository->obtenerNotificacionesCliente($idUsuario);
    }

    public function marcarNotificacionesLeidas(int $idUsuario): bool {
        return $this->turnoRepository->marcarNotificacionesLeidas($idUsuario);
    }

    public function calificarTurno(int $idTurno, int $calificacion, string $comentario): array {
        if ($calificacion < 1 || $calificacion > 5) {
            throw new Exception("La calificación debe estar entre 1 y 5.");
        }

        $exito = $this->turnoRepository->calificarTurno($idTurno, $calificacion, $comentario);
        if ($exito) {
            return ["success" => true, "message" => "Turno calificado correctamente"];
        }
        throw new Exception("No se pudo calificar el turno.");
    }

    public function obtenerTurnosFijos(int $idPeluquero): array {
        return $this->turnoRepository->obtenerTurnosFijosPorPeluquero($idPeluquero);
    }

    public function crearTurnoFijo(array $datos): array {
        $idPeluquero = (int) ($datos['id_peluquero'] ?? 0);
        $diaSemana = isset($datos['dia_semana']) ? (int) $datos['dia_semana'] : -1;
        $horaInicio = trim($datos['hora_inicio'] ?? '');
        $horaFin = trim($datos['hora_fin'] ?? '');
        $clienteNombre = trim($datos['cliente_nombre'] ?? 'Cliente Fijo');
        $servicioNombre = trim($datos['servicio_nombre'] ?? 'Turno Fijo');

        if ($idPeluquero <= 0 || empty($horaInicio) || empty($horaFin)) {
            throw new Exception("Faltan datos obligatorios para el turno fijo.");
        }

        if (strlen($horaInicio) === 5) $horaInicio .= ':00';
        if (strlen($horaFin) === 5) $horaFin .= ':00';

        $this->turnoRepository->crearTurnoFijo(
            $idPeluquero,
            $diaSemana,
            $horaInicio,
            $horaFin,
            $clienteNombre,
            $servicioNombre
        );

        return ["success" => true, "message" => "Turno fijo asignado correctamente"];
    }

    public function eliminarTurnoFijo(int $idTurnoFijo): array {
        $this->turnoRepository->eliminarTurnoFijo($idTurnoFijo);
        return ["success" => true, "message" => "Turno fijo eliminado correctamente"];
    }
}
