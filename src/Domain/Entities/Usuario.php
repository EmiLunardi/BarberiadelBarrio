<?php
namespace Domain\Entities;

class Usuario {
    private ?int $idUsuario;
    private string $nombre;
    private string $email;
    private string $passwordHash;
    private string $telefono;
    private int $idRol;

    public function __construct(?int $idUsuario, string $nombre, string $email, string $passwordHash, string $telefono, int $idRol) {
        $this->idUsuario = $idUsuario;
        $this->nombre = $nombre;
        $this->email = $email;
        $this->passwordHash = $passwordHash;
        $this->telefono = $telefono;
        $this->idRol = $idRol;
    }

    public function getIdUsuario(): ?int { return $this->idUsuario; }
    public function getNombre(): string { return $this->nombre; }
    public function getEmail(): string { return $this->email; }
    public function getPasswordHash(): string { return $this->passwordHash; }
    public function getTelefono(): string { return $this->telefono; }
    public function getIdRol(): int { return $this->idRol; }
}
