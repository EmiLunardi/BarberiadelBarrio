<?php
namespace Infrastructure\Persistence;

use Domain\Entities\Usuario;
use PDO;

class UsuarioRepository {
    private PDO $db;

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
    }

    public function obtenerPorEmail(string $email): ?Usuario {
        $sql = "SELECT * FROM usuarios WHERE email = :email";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(['email' => $email]);
        $row = $stmt->fetch();

        if ($row) {
            return new Usuario(
                $row['id_usuario'], 
                $row['nombre'], 
                $row['email'], 
                $row['password_hash'], 
                $row['telefono'], 
                $row['id_rol']
            );
        }
        return null;
    }

    public function crear(Usuario $usuario): bool {
        $sql = "INSERT INTO usuarios (nombre, email, password_hash, telefono, id_rol) 
                VALUES (:nombre, :email, :password_hash, :telefono, :id_rol)";
        
        $stmt = $this->db->prepare($sql);
        return $stmt->execute([
            'nombre' => $usuario->getNombre(),
            'email' => $usuario->getEmail(),
            'password_hash' => $usuario->getPasswordHash(),
            'telefono' => $usuario->getTelefono(),
            'id_rol' => $usuario->getIdRol()
        ]);
    }
}
