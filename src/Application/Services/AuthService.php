<?php
namespace Application\Services;

use Domain\Entities\Usuario;
use Infrastructure\Persistence\UsuarioRepository;
use Firebase\JWT\JWT;
use Exception;

class AuthService {
    private UsuarioRepository $usuarioRepo;
    private string $secretKey = 'BarberBookSecretKey2026';

    public function __construct(UsuarioRepository $usuarioRepo) {
        $this->usuarioRepo = $usuarioRepo;
    }

    public function registrar(array $datos): array {
        $telefono = trim($datos['telefono'] ?? '');

        // Validar si el email ya existe
        if ($this->usuarioRepo->obtenerPorEmail($datos['email']) !== null) {
            throw new Exception("El email ya está registrado.");
        }

        // Hashear contraseña (seguridad)
        $passwordHash = password_hash($datos['password'], PASSWORD_BCRYPT);
        // Por defecto rol 2 es Cliente
        $idRol = isset($datos['id_rol']) ? $datos['id_rol'] : 2; 

        $usuario = new Usuario(null, $datos['nombre'], $datos['email'], $passwordHash, $telefono, $idRol);
        
        if ($this->usuarioRepo->crear($usuario)) {
            return ["success" => true, "message" => "Usuario registrado correctamente"];
        }
        
        throw new Exception("Error al registrar el usuario");
    }

    public function login(string $email, string $password): array {
        $usuario = $this->usuarioRepo->obtenerPorEmail($email);

        if (!$usuario || !password_verify($password, $usuario->getPasswordHash())) {
            throw new Exception("Credenciales incorrectas");
        }

        // Generar Token JWT
        $payload = [
            'iat' => time(),
            'exp' => time() + (60 * 60 * 24 * 7), // Expira en 7 días
            'data' => [
                'id_usuario' => $usuario->getIdUsuario(),
                'email' => $usuario->getEmail(),
                'id_rol' => $usuario->getIdRol()
            ]
        ];

        $token = JWT::encode($payload, $this->secretKey, 'HS256');

        return [
            "success" => true,
            "token" => $token,
            "usuario" => [
                "id_usuario" => $usuario->getIdUsuario(),
                "nombre" => $usuario->getNombre(),
                "email" => $usuario->getEmail(),
                "telefono" => $usuario->getTelefono(),
                "id_rol" => $usuario->getIdRol()
            ]
        ];
    }
}
