<?php
namespace Domain\Entities;

class Servicio {
    private ?int $idServicio;
    private string $nombre;
    private float $precioBase;
    private int $duracionMinutos;

    public function __construct(?int $idServicio, string $nombre, float $precioBase, int $duracionMinutos) {
        $this->idServicio = $idServicio;
        $this->nombre = $nombre;
        $this->precioBase = $precioBase;
        $this->duracionMinutos = $duracionMinutos;
    }

    public function getIdServicio(): ?int { return $this->idServicio; }
    public function getNombre(): string { return $this->nombre; }
    public function getPrecioBase(): float { return $this->precioBase; }
    public function getDuracionMinutos(): int { return $this->duracionMinutos; }
}
