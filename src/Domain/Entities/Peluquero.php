<?php
namespace Domain\Entities;

class Peluquero {
    private ?int $idPeluquero;
    private string $nombre;
    private string $especialidad;

    public function __construct(?int $idPeluquero, string $nombre, string $especialidad) {
        $this->idPeluquero = $idPeluquero;
        $this->nombre = $nombre;
        $this->especialidad = $especialidad;
    }

    public function getIdPeluquero(): ?int { return $this->idPeluquero; }
    public function getNombre(): string { return $this->nombre; }
    public function getEspecialidad(): string { return $this->especialidad; }
}
