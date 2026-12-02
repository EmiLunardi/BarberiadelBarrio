<?php
namespace Infrastructure\Persistence;

use Domain\Entities\Turno;
use PDO;

class TurnoRepository {
    private PDO $db;
    private Database $databaseObj;

    public function __construct(Database $database) {
        $this->databaseObj = $database;
        $this->db = $database->getConnection();
        $this->asegurarTablaNotificaciones();
    }

    private function asegurarTablaNotificaciones(): void {
        try {
            $this->db->exec("
                CREATE TABLE IF NOT EXISTS notificaciones (
                    id_notificacion INT AUTO_INCREMENT PRIMARY KEY,
                    id_usuario INT NOT NULL,
                    id_turno INT NULL,
                    mensaje TEXT NOT NULL,
                    tipo VARCHAR(30) DEFAULT 'info',
                    leida TINYINT(1) DEFAULT 0,
                    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            ");

            $this->db->exec("
                CREATE TABLE IF NOT EXISTS turnos_fijos (
                    id_turno_fijo INT AUTO_INCREMENT PRIMARY KEY,
                    id_peluquero INT NOT NULL,
                    dia_semana INT NOT NULL DEFAULT -1,
                    hora_inicio TIME NOT NULL,
                    hora_fin TIME NOT NULL,
                    cliente_nombre VARCHAR(150) NOT NULL DEFAULT 'Cliente Fijo',
                    servicio_nombre VARCHAR(150) NOT NULL DEFAULT 'Turno Fijo',
                    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (id_peluquero) REFERENCES peluqueros(id_peluquero) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            ");
        } catch (\Exception $e) {
            // Ignorar si ya existe
        }
    }

    public function obtenerTurnosFijosPorPeluquero(int $idPeluquero): array {
        $sql = "SELECT * FROM turnos_fijos WHERE id_peluquero = :id_peluquero ORDER BY dia_semana ASC, hora_inicio ASC";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id_peluquero' => $idPeluquero]);
        return $stmt->fetchAll();
    }

    public function crearTurnoFijo(int $idPeluquero, int $diaSemana, string $horaInicio, string $horaFin, string $clienteNombre, string $servicioNombre): bool {
        // Verificar que no se superponga con otro turno fijo del mismo peluquero en ese mismo día
        $sqlCheck = "SELECT COUNT(*) FROM turnos_fijos
                     WHERE id_peluquero = :id_peluquero
                     AND (dia_semana = -1 OR :dia_semana = -1 OR dia_semana = :dia_semana2)
                     AND hora_inicio < :hora_fin
                     AND hora_fin > :hora_inicio";
        $stmtCheck = $this->db->prepare($sqlCheck);
        $stmtCheck->execute([
            'id_peluquero' => $idPeluquero,
            'dia_semana' => $diaSemana,
            'dia_semana2' => $diaSemana,
            'hora_inicio' => $horaInicio,
            'hora_fin' => $horaFin
        ]);
        if ($stmtCheck->fetchColumn() > 0) {
            throw new \Exception("Ese peluquero ya tiene un turno fijo asignado en ese horario.");
        }

        $sql = "INSERT INTO turnos_fijos (id_peluquero, dia_semana, hora_inicio, hora_fin, cliente_nombre, servicio_nombre)
                VALUES (:id_peluquero, :dia_semana, :hora_inicio, :hora_fin, :cliente_nombre, :servicio_nombre)";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute([
            'id_peluquero' => $idPeluquero,
            'dia_semana' => $diaSemana,
            'hora_inicio' => $horaInicio,
            'hora_fin' => $horaFin,
            'cliente_nombre' => trim($clienteNombre) ?: 'Cliente Fijo',
            'servicio_nombre' => trim($servicioNombre) ?: 'Turno Fijo'
        ]);
    }

    public function eliminarTurnoFijo(int $idTurnoFijo): bool {
        $sql = "DELETE FROM turnos_fijos WHERE id_turno_fijo = :id";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute(['id' => $idTurnoFijo]);
    }

    public function crearTurno(Turno $turno): bool {
        try {
            $this->db->beginTransaction();

            $sql = "INSERT INTO turnos (fecha, hora_inicio, hora_fin, id_usuario, id_peluquero, estado) 
                    VALUES (:fecha, :hora_inicio, :hora_fin, :id_usuario, :id_peluquero, :estado)";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                'fecha' => $turno->getFecha(),
                'hora_inicio' => $turno->getHoraInicio(),
                'hora_fin' => $turno->getHoraFin(),
                'id_usuario' => $turno->getIdUsuario(),
                'id_peluquero' => $turno->getIdPeluquero(),
                'estado' => $turno->getEstado()
            ]);

            $idTurno = (int) $this->db->lastInsertId();

            $sqlServicios = "INSERT INTO turno_servicio (id_turno, id_servicio) VALUES (:id_turno, :id_servicio)";
            $stmtServicios = $this->db->prepare($sqlServicios);
            foreach ($turno->getIdServicios() as $idServicio) {
                $stmtServicios->execute([
                    'id_turno' => $idTurno,
                    'id_servicio' => $idServicio
                ]);
            }

            $this->db->commit();
            return true;
        } catch (\Exception $e) {
            $this->db->rollBack();
            return false;
        }
    }

    public function verificarDisponibilidad(string $fecha, string $horaInicio, string $horaFin, int $idPeluquero): bool {
        // 1. Verifica superposición de rangos de horas en turnos normales
        $sql = "SELECT COUNT(*) FROM turnos 
                WHERE fecha = :fecha 
                AND id_peluquero = :id_peluquero
                AND estado IN ('Pendiente', 'Confirmado')
                AND hora_inicio < :hora_fin
                AND hora_fin > :hora_inicio";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            'fecha' => $fecha,
            'hora_inicio' => $horaInicio,
            'hora_fin' => $horaFin,
            'id_peluquero' => $idPeluquero
        ]);

        if ($stmt->fetchColumn() > 0) {
            return false;
        }

        // 2. Verifica superposición con turnos fijos del peluquero para ese día de la semana (o todos los días = -1)
        $diaSemana = (int) date('w', strtotime($fecha)); // 0 (Dom) a 6 (Sáb)
        $sqlFijos = "SELECT COUNT(*) FROM turnos_fijos
                     WHERE id_peluquero = :id_peluquero
                     AND (dia_semana = -1 OR dia_semana = :dia_semana)
                     AND hora_inicio < :hora_fin
                     AND hora_fin > :hora_inicio";
        $stmtFijos = $this->db->prepare($sqlFijos);
        $stmtFijos->execute([
            'id_peluquero' => $idPeluquero,
            'dia_semana' => $diaSemana,
            'hora_inicio' => $horaInicio,
            'hora_fin' => $horaFin
        ]);

        return $stmtFijos->fetchColumn() == 0;
    }

    public function obtenerTurnosPorPeluquero(int $idPeluquero, string $fecha): array {
        $sql = "SELECT t.*, u.nombre as cliente_nombre, u.email as cliente_email, u.telefono as cliente_telefono, GROUP_CONCAT(s.nombre SEPARATOR ', ') as servicio_nombre
                FROM turnos t
                LEFT JOIN turno_servicio ts ON t.id_turno = ts.id_turno
                LEFT JOIN servicios s ON ts.id_servicio = s.id_servicio
                JOIN usuarios u ON t.id_usuario = u.id_usuario
                WHERE t.id_peluquero = :id_peluquero AND t.fecha = :fecha
                GROUP BY t.id_turno";
                
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id_peluquero' => $idPeluquero, 'fecha' => $fecha]);
        $turnosNormales = $stmt->fetchAll();

        // Agregar los turnos fijos que aplican a esta fecha (día de la semana o todos los días)
        $diaSemana = (int) date('w', strtotime($fecha));
        $sqlFijos = "SELECT * FROM turnos_fijos
                     WHERE id_peluquero = :id_peluquero
                     AND (dia_semana = -1 OR dia_semana = :dia_semana)";
        $stmtFijos = $this->db->prepare($sqlFijos);
        $stmtFijos->execute([
            'id_peluquero' => $idPeluquero,
            'dia_semana' => $diaSemana
        ]);
        $fijos = $stmtFijos->fetchAll();

        foreach ($fijos as $f) {
            $turnosNormales[] = [
                'id_turno' => null,
                'id_turno_fijo' => (int) $f['id_turno_fijo'],
                'es_fijo' => 1,
                'dia_semana' => (int) $f['dia_semana'],
                'fecha' => $fecha,
                'hora_inicio' => $f['hora_inicio'],
                'hora_fin' => $f['hora_fin'],
                'id_peluquero' => $idPeluquero,
                'estado' => 'Fijo',
                'cliente_nombre' => $f['cliente_nombre'],
                'cliente_email' => '',
                'cliente_telefono' => '',
                'servicio_nombre' => $f['servicio_nombre']
            ];
        }

        usort($turnosNormales, function($a, $b) {
            return strcmp($a['hora_inicio'], $b['hora_inicio']);
        });

        return $turnosNormales;
    }

    public function obtenerHistorialCliente(int $idUsuario): array {
        $sql = "SELECT t.id_turno, t.fecha, t.hora_inicio, t.estado, t.calificacion, t.comentario, p.nombre as peluquero_nombre, GROUP_CONCAT(s.nombre SEPARATOR ', ') as servicio_nombre
                FROM turnos t
                JOIN peluqueros p ON t.id_peluquero = p.id_peluquero
                LEFT JOIN turno_servicio ts ON t.id_turno = ts.id_turno
                LEFT JOIN servicios s ON ts.id_servicio = s.id_servicio
                WHERE t.id_usuario = :id_usuario
                GROUP BY t.id_turno
                ORDER BY t.fecha DESC, t.hora_inicio DESC";
                
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id_usuario' => $idUsuario]);
        return $stmt->fetchAll();
    }

    public function obtenerTurnosAdmin(): array {
        $sql = "SELECT t.id_turno, t.fecha, t.hora_inicio, t.estado, t.calificacion, t.comentario, p.nombre as peluquero_nombre, u.nombre as cliente_nombre, u.email as cliente_email, u.telefono as cliente_telefono, GROUP_CONCAT(s.nombre SEPARATOR ', ') as servicio_nombre
                FROM turnos t
                JOIN peluqueros p ON t.id_peluquero = p.id_peluquero
                JOIN usuarios u ON t.id_usuario = u.id_usuario
                LEFT JOIN turno_servicio ts ON t.id_turno = ts.id_turno
                LEFT JOIN servicios s ON ts.id_servicio = s.id_servicio
                GROUP BY t.id_turno
                ORDER BY t.fecha DESC, t.hora_inicio DESC";
                
        $stmt = $this->db->prepare($sql);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function actualizarEstado(int $idTurno, string $estado): array {
        $sql = "UPDATE turnos SET estado = :estado WHERE id_turno = :id_turno";
        $stmt = $this->db->prepare($sql);
        $ok = $stmt->execute(['estado' => $estado, 'id_turno' => $idTurno]);

        $notificacionInfo = null;
        if ($ok && in_array($estado, ['Confirmado', 'Cancelado', 'Completado'])) {
            $sqlInfo = "SELECT t.id_turno, t.fecha, t.hora_inicio, t.id_usuario, u.nombre AS cliente_nombre, u.email AS cliente_email, u.telefono AS cliente_telefono,
                               p.nombre AS peluquero_nombre, GROUP_CONCAT(s.nombre SEPARATOR ', ') AS servicio_nombre
                        FROM turnos t
                        JOIN usuarios u ON t.id_usuario = u.id_usuario
                        JOIN peluqueros p ON t.id_peluquero = p.id_peluquero
                        LEFT JOIN turno_servicio ts ON t.id_turno = ts.id_turno
                        LEFT JOIN servicios s ON ts.id_servicio = s.id_servicio
                        WHERE t.id_turno = :id_turno
                        GROUP BY t.id_turno";
            $stmtInfo = $this->db->prepare($sqlInfo);
            $stmtInfo->execute(['id_turno' => $idTurno]);
            $info = $stmtInfo->fetch();

            if ($info) {
                $partesFecha = explode('-', $info['fecha']);
                $fechaFmt = count($partesFecha) === 3 ? "{$partesFecha[2]}/{$partesFecha[1]}/{$partesFecha[0]}" : $info['fecha'];
                $horaFmt = substr($info['hora_inicio'], 0, 5);
                $servicios = $info['servicio_nombre'] ?: 'Corte';

                if ($estado === 'Confirmado') {
                    $mensaje = "✅ ¡Tu turno fue CONFIRMADO! Te esperamos el {$fechaFmt} a las {$horaFmt} hs con {$info['peluquero_nombre']} ({$servicios}).";
                    $tipo = 'confirmado';
                } elseif ($estado === 'Cancelado') {
                    $mensaje = "❌ Tu turno del {$fechaFmt} a las {$horaFmt} hs con {$info['peluquero_nombre']} ({$servicios}) fue CANCELADO.";
                    $tipo = 'cancelado';
                } else {
                    $mensaje = "✂️ Tu turno del {$fechaFmt} con {$info['peluquero_nombre']} fue COMPLETADO. ¡Ya podés calificar tu atención!";
                    $tipo = 'completado';
                }

                $stmtNotif = $this->db->prepare("
                    INSERT INTO notificaciones (id_usuario, id_turno, mensaje, tipo, leida)
                    VALUES (:id_usuario, :id_turno, :mensaje, :tipo, 0)
                ");
                $stmtNotif->execute([
                    'id_usuario' => $info['id_usuario'],
                    'id_turno' => $idTurno,
                    'mensaje' => $mensaje,
                    'tipo' => $tipo
                ]);

                // Enviar y registrar el correo electrónico al cliente
                $emailService = new \Application\Services\EmailService($this->databaseObj);
                $datosCorreo = $emailService->enviarCorreoTurno(
                    (int) $info['id_usuario'],
                    (string) $info['cliente_email'],
                    (string) $info['cliente_nombre'],
                    $estado,
                    $fechaFmt,
                    $horaFmt,
                    (string) $info['peluquero_nombre'],
                    $servicios
                );

                $notificacionInfo = array_merge([
                    'cliente_nombre' => $info['cliente_nombre'],
                    'cliente_email' => $info['cliente_email'],
                    'cliente_telefono' => $info['cliente_telefono'],
                    'mensaje' => $mensaje,
                    'estado' => $estado
                ], $datosCorreo);
            }
        }

        return ['ok' => $ok, 'notificacion' => $notificacionInfo];
    }

    public function obtenerNotificacionesCliente(int $idUsuario): array {
        $sql = "SELECT id_notificacion, id_turno, mensaje, tipo, leida, fecha_creacion
                FROM notificaciones
                WHERE id_usuario = :id_usuario
                ORDER BY fecha_creacion DESC
                LIMIT 25";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id_usuario' => $idUsuario]);
        return $stmt->fetchAll();
    }

    public function marcarNotificacionesLeidas(int $idUsuario): bool {
        $sql = "UPDATE notificaciones SET leida = 1 WHERE id_usuario = :id_usuario";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute(['id_usuario' => $idUsuario]);
    }

    public function calificarTurno(int $idTurno, int $calificacion, string $comentario): bool {
        $sql = "UPDATE turnos SET calificacion = :calif, comentario = :com WHERE id_turno = :id";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute(['calif' => $calificacion, 'com' => $comentario, 'id' => $idTurno]);
    }
}
