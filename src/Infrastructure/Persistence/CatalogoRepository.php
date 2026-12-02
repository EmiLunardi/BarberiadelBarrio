<?php
namespace Infrastructure\Persistence;

use PDO;

class CatalogoRepository {
    private PDO $db;

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
    }

    public function obtenerPeluqueros(): array {
        $sql = "SELECT id_peluquero, nombre, especialidad FROM peluqueros";
        $stmt = $this->db->query($sql);
        return $stmt->fetchAll();
    }

    public function obtenerServicios(): array {
        $sql = "SELECT id_servicio, nombre, precio_base, duracion_minutos FROM servicios";
        $stmt = $this->db->query($sql);
        return $stmt->fetchAll();
    }

    public function crearServicio(string $nombre, float $precio, int $duracion): int {
        $sql = "INSERT INTO servicios (nombre, precio_base, duracion_minutos) VALUES (:n, :p, :d)";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['n' => $nombre, 'p' => $precio, 'd' => $duracion]);
        return (int) $this->db->lastInsertId();
    }

    public function eliminarServicio(int $id): bool {
        $sql = "DELETE FROM servicios WHERE id_servicio = :id";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute(['id' => $id]);
    }

    public function obtenerPeluquerosConServicios(): array {
        $peluqueros = $this->obtenerPeluqueros();
        
        $sql = "SELECT id_peluquero, id_servicio FROM peluquero_servicio";
        $stmt = $this->db->query($sql);
        $relaciones = $stmt->fetchAll();
        
        foreach ($peluqueros as &$p) {
            $p['servicios'] = [];
            foreach ($relaciones as $r) {
                if ($r['id_peluquero'] == $p['id_peluquero']) {
                    $p['servicios'][] = $r['id_servicio'];
                }
            }
        }
        return $peluqueros;
    }

    public function crearPeluquero(string $nombre, string $telefono, string $especialidad): int {
        $sql = "INSERT INTO peluqueros (nombre, telefono, especialidad) VALUES (:n, :t, :e)";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['n' => $nombre, 't' => $telefono, 'e' => $especialidad]);
        return (int) $this->db->lastInsertId();
    }

    public function eliminarPeluquero(int $id): bool {
        $sql = "DELETE FROM peluqueros WHERE id_peluquero = :id";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute(['id' => $id]);
    }

    public function asignarServiciosPeluquero(int $idPeluquero, array $idsServicios): bool {
        // Primero borramos los anteriores
        $sql = "DELETE FROM peluquero_servicio WHERE id_peluquero = :id";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id' => $idPeluquero]);

        // Luego insertamos los nuevos
        if (empty($idsServicios)) return true;

        $sql = "INSERT INTO peluquero_servicio (id_peluquero, id_servicio) VALUES (:p, :s)";
        $stmt = $this->db->prepare($sql);
        foreach ($idsServicios as $s) {
            $stmt->execute(['p' => $idPeluquero, 's' => $s]);
        }
        return true;
    }
}
