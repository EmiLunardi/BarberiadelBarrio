<?php
namespace Application\Services;

use Infrastructure\Persistence\Database;
use PDO;
use Exception;

class NotificacionTelefonoService {
    private PDO $db;

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
        $this->asegurarTablas();
    }

    private function asegurarTablas(): void {
        $this->db->exec("
            CREATE TABLE IF NOT EXISTS codigos_verificacion (
                id INT AUTO_INCREMENT PRIMARY KEY,
                telefono VARCHAR(30) NOT NULL,
                codigo VARCHAR(10) NOT NULL,
                verificado TINYINT(1) DEFAULT 0,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        $this->db->exec("
            CREATE TABLE IF NOT EXISTS mensajes_chat_telefono (
                id_mensaje INT AUTO_INCREMENT PRIMARY KEY,
                telefono VARCHAR(30) NOT NULL,
                emisor VARCHAR(30) DEFAULT 'barberia',
                mensaje TEXT NOT NULL,
                tipo VARCHAR(30) DEFAULT 'info',
                leido TINYINT(1) DEFAULT 0,
                fecha_envio TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
    }

    public static function normalizarTelefono(string $telefono): string {
        $num = preg_replace('/\D/', '', $telefono);
        if (str_starts_with($num, '0')) {
            $num = substr($num, 1);
        }
        if (strlen($num) === 10) {
            $num = '549' . $num;
        } elseif (strlen($num) === 12 && str_starts_with($num, '54') && !str_starts_with($num, '549')) {
            $num = '549' . substr($num, 2);
        }
        return $num;
    }

    public function agregarMensajeAlChat(string $telefonoRaw, string $mensaje, string $tipo = 'info'): void {
        $telefono = self::normalizarTelefono($telefonoRaw);
        if (empty($telefono)) return;

        $stmt = $this->db->prepare("
            INSERT INTO mensajes_chat_telefono (telefono, emisor, mensaje, tipo, leido)
            VALUES (:tel, 'barberia', :msg, :tipo, 0)
        ");
        $stmt->execute([
            'tel' => $telefono,
            'msg' => $mensaje,
            'tipo' => $tipo
        ]);
    }

    public function obtenerMensajesChat(string $telefonoRaw): array {
        $telefono = self::normalizarTelefono($telefonoRaw);
        if (empty($telefono)) return [];

        $stmt = $this->db->prepare("
            SELECT id_mensaje, telefono, emisor, mensaje, tipo, leido, fecha_envio
            FROM mensajes_chat_telefono
            WHERE telefono = :tel
            ORDER BY id_mensaje ASC
        ");
        $stmt->execute(['tel' => $telefono]);
        return $stmt->fetchAll();
    }

    public function marcarChatLeido(string $telefonoRaw): void {
        $telefono = self::normalizarTelefono($telefonoRaw);
        if (empty($telefono)) return;

        $stmt = $this->db->prepare("UPDATE mensajes_chat_telefono SET leido = 1 WHERE telefono = :tel");
        $stmt->execute(['tel' => $telefono]);
    }

    public function generarYEnviarCodigo(string $telefonoRaw): array {
        $telefono = self::normalizarTelefono($telefonoRaw);
        if (strlen($telefono) < 8) {
            throw new Exception("Ingresá un número de teléfono válido (mínimo 8 dígitos).");
        }

        $codigo = (string) random_int(1000, 9999);

        // Guardar código en la base de datos
        $stmtDel = $this->db->prepare("DELETE FROM codigos_verificacion WHERE telefono = :tel");
        $stmtDel->execute(['tel' => $telefono]);

        $stmtIns = $this->db->prepare("INSERT INTO codigos_verificacion (telefono, codigo, verificado) VALUES (:tel, :cod, 0)");
        $stmtIns->execute(['tel' => $telefono, 'cod' => $codigo]);

        // Agregar mensaje al chat persistente de ese número de teléfono
        $mensajeChat = "👋 ¡Hola! Bienvenido a La Barbería del Barrio.\n🔐 Tu código de verificación para crear tu cuenta es: {$codigo}";
        $this->agregarMensajeAlChat($telefono, $mensajeChat, 'codigo');

        return [
            "success" => true,
            "telefono_normalizado" => $telefono,
            "mensajes" => $this->obtenerMensajesChat($telefono),
            "message" => "Te enviamos un mensaje al chat de tu número."
        ];
    }

    public function verificarCodigo(string $telefonoRaw, string $codigoIngresado): array {
        $telefono = self::normalizarTelefono($telefonoRaw);
        $codigo = trim($codigoIngresado);

        $stmt = $this->db->prepare("SELECT * FROM codigos_verificacion WHERE telefono = :tel ORDER BY id DESC LIMIT 1");
        $stmt->execute(['tel' => $telefono]);
        $fila = $stmt->fetch();

        if (!$fila || $fila['codigo'] !== $codigo) {
            throw new Exception("El código ingresado es incorrecto.");
        }

        $stmtUpd = $this->db->prepare("UPDATE codigos_verificacion SET verificado = 1 WHERE id = :id");
        $stmtUpd->execute(['id' => $fila['id']]);

        $this->agregarMensajeAlChat(
            $telefono,
            "✅ ¡Tu número de teléfono fue verificado con éxito! En este mismo chat te vamos a avisar cuando tus turnos sean confirmados o cancelados.",
            'verificado'
        );

        return [
            "success" => true,
            "telefono_normalizado" => $telefono,
            "mensajes" => $this->obtenerMensajesChat($telefono),
            "message" => "Número de teléfono verificado correctamente."
        ];
    }
}
