<?php
namespace Domain\Entities;

class Turno {
    private ?int $idTurno;
    private string $fecha;
    private string $horaInicio;
    private string $horaFin;
    private int $idUsuario;
    private int $idPeluquero;
    private array $idServicios;
    private string $estado;

    public function __construct(
        ?int $idTurno, 
        string $fecha, 
        string $horaInicio, 
        string $horaFin, 
        int $idUsuario, 
        int $idPeluquero, 
        array $idServicios, 
        string $estado = 'Pendiente'
    ) {
        $this->idTurno = $idTurno;
        $this->fecha = $fecha;
        $this->horaInicio = $horaInicio;
        $this->horaFin = $horaFin;
        $this->idUsuario = $idUsuario;
        $this->idPeluquero = $idPeluquero;
        $this->idServicios = $idServicios;
        $this->estado = $estado;
    }

    // Getters
    public function getIdTurno(): ?int { return $this->idTurno; }
    public function getFecha(): string { return $this->fecha; }
    public function getHoraInicio(): string { return $this->horaInicio; }
    public function getHoraFin(): string { return $this->horaFin; }
    public function getIdUsuario(): int { return $this->idUsuario; }
    public function getIdPeluquero(): int { return $this->idPeluquero; }
    public function getIdServicios(): array { return $this->idServicios; }
    public function getEstado(): string { return $this->estado; }

    // Setters
    public function setEstado(string $estado): void { $this->estado = $estado; }
}
