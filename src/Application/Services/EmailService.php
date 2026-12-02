<?php
namespace Application\Services;

use Infrastructure\Persistence\Database;
use PDO;

class EmailService {
    private PDO $db;
    private string $ultimoErrorSmtp = '';

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
        $this->asegurarTablas();
    }

    private function asegurarTablas(): void {
        $this->db->exec("
            CREATE TABLE IF NOT EXISTS config_correo (
                id INT PRIMARY KEY DEFAULT 1,
                smtp_email VARCHAR(150) DEFAULT '',
                smtp_password VARCHAR(150) DEFAULT '',
                nombre_remitente VARCHAR(150) DEFAULT 'La Barbería del Barrio'
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        $this->db->exec("
            CREATE TABLE IF NOT EXISTS correos_enviados (
                id_correo INT AUTO_INCREMENT PRIMARY KEY,
                id_usuario INT NOT NULL,
                email_destino VARCHAR(150) NOT NULL,
                asunto VARCHAR(255) NOT NULL,
                cuerpo TEXT NOT NULL,
                estado_turno VARCHAR(50) NOT NULL,
                enviado_smtp TINYINT(1) DEFAULT 0,
                leido TINYINT(1) DEFAULT 0,
                fecha_envio TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
    }

    public function obtenerConfig(): array {
        $stmt = $this->db->query("SELECT smtp_email, nombre_remitente, (smtp_password != '') AS tiene_password FROM config_correo WHERE id = 1");
        $row = $stmt ? $stmt->fetch() : false;
        return $row ?: ['smtp_email' => '', 'nombre_remitente' => 'La Barbería del Barrio', 'tiene_password' => 0];
    }

    public function guardarYProbarConfig(string $email, string $password, string $nombre = 'La Barbería del Barrio'): array {
        $emailLimpio = strtolower(trim($email));
        $passLimpio = str_replace(' ', '', trim($password));
        $nombreLimpio = trim($nombre) ?: 'La Barbería del Barrio';

        $stmt = $this->db->prepare("
            INSERT INTO config_correo (id, smtp_email, smtp_password, nombre_remitente)
            VALUES (1, :email, :pass, :nom)
            ON DUPLICATE KEY UPDATE
                smtp_email = VALUES(smtp_email),
                smtp_password = IF(VALUES(smtp_password) = '', smtp_password, VALUES(smtp_password)),
                nombre_remitente = VALUES(nombre_remitente)
        ");
        $stmt->execute([
            'email' => $emailLimpio,
            'pass' => $passLimpio,
            'nom' => $nombreLimpio
        ]);

        // Probar enviando un correo real de prueba al propio email configurado
        $asuntoPrueba = "Prueba de Correo Automático - La Barbería del Barrio";
        $cuerpoPrueba = "¡Hola!\n\nEl envío automático de correos de La Barbería del Barrio quedó configurado y funcionando correctamente.\n\nCada vez que confirmes o canceles un turno desde la Agenda, el cliente recibirá el mail automáticamente en su bandeja de entrada.";

        $exito = $this->enviarPorSmtp($emailLimpio, $asuntoPrueba, $cuerpoPrueba);

        return [
            'exito' => $exito,
            'error' => $this->ultimoErrorSmtp
        ];
    }

    public function enviarCorreoTurno(int $idUsuario, string $emailDestino, string $nombreCliente, string $estado, string $fechaFmt, string $horaFmt, string $peluquero, string $servicios): array {
        if ($estado === 'Confirmado') {
            $asunto = "Turno Confirmado - La Barbería del Barrio";
            $cuerpo = "Hola {$nombreCliente},\n\n"
                    . "¡Te informamos que tu turno en La Barbería del Barrio fue CONFIRMADO!\n\n"
                    . "• Fecha: {$fechaFmt}\n"
                    . "• Hora: {$horaFmt} hs\n"
                    . "• Peluquero: {$peluquero}\n"
                    . "• Servicio: {$servicios}\n\n"
                    . "¡Te esperamos!";
        } elseif ($estado === 'Cancelado') {
            $asunto = "Turno Cancelado - La Barbería del Barrio";
            $cuerpo = "Hola {$nombreCliente},\n\n"
                    . "Te informamos que tu turno en La Barbería del Barrio para el día {$fechaFmt} a las {$horaFmt} hs con {$peluquero} ({$servicios}) fue CANCELADO.\n\n"
                    . "Podés ingresar a nuestra web cuando quieras para reprogramar un nuevo turno.\n\n"
                    . "Saludos,\nLa Barbería del Barrio";
        } else {
            $asunto = "Turno Completado - La Barbería del Barrio";
            $cuerpo = "Hola {$nombreCliente},\n\n"
                    . "¡Muchas gracias por visitarnos! Tu turno del {$fechaFmt} con {$peluquero} fue completado.\n"
                    . "Ya podés ingresar a la sección 'Mis Turnos' para calificar la atención recibida.\n\n"
                    . "Saludos,\nLa Barbería del Barrio";
        }

        // Intentar envío real por SMTP (Gmail, iCloud, Outlook)
        $enviadoSmtp = $this->enviarPorSmtp($emailDestino, $asunto, $cuerpo);

        // Registrar el correo en la base de datos
        $stmt = $this->db->prepare("
            INSERT INTO correos_enviados (id_usuario, email_destino, asunto, cuerpo, estado_turno, enviado_smtp, leido)
            VALUES (:uid, :email, :asunto, :cuerpo, :estado, :smtp, 0)
        ");
        $stmt->execute([
            'uid' => $idUsuario,
            'email' => $emailDestino,
            'asunto' => $asunto,
            'cuerpo' => $cuerpo,
            'estado' => $estado,
            'smtp' => $enviadoSmtp ? 1 : 0
        ]);

        return [
            'email_destino' => $emailDestino,
            'cliente_nombre' => $nombreCliente,
            'asunto' => $asunto,
            'cuerpo' => $cuerpo,
            'estado' => $estado,
            'enviado_smtp' => (bool) $enviadoSmtp,
            'error_smtp' => $this->ultimoErrorSmtp
        ];
    }

    public function obtenerCorreosCliente(int $idUsuario): array {
        $stmt = $this->db->prepare("
            SELECT id_correo, email_destino, asunto, cuerpo, estado_turno, leido, fecha_envio
            FROM correos_enviados
            WHERE id_usuario = :uid
            ORDER BY id_correo DESC
            LIMIT 25
        ");
        $stmt->execute(['uid' => $idUsuario]);
        return $stmt->fetchAll();
    }

    public function marcarCorreosLeidos(int $idUsuario): void {
        $stmt = $this->db->prepare("UPDATE correos_enviados SET leido = 1 WHERE id_usuario = :uid");
        $stmt->execute(['uid' => $idUsuario]);
    }

    private function enviarPorSmtp(string $para, string $asunto, string $cuerpo): bool {
        $this->ultimoErrorSmtp = '';
        $stmt = $this->db->query("SELECT smtp_email, smtp_password, nombre_remitente FROM config_correo WHERE id = 1");
        $cfg = $stmt ? $stmt->fetch() : null;
        if (!$cfg || empty($cfg['smtp_email']) || empty($cfg['smtp_password'])) {
            $this->ultimoErrorSmtp = 'No se configuró el correo remitente del administrador.';
            return false;
        }

        $user = strtolower(trim($cfg['smtp_email']));
        $pass = str_replace(' ', '', trim($cfg['smtp_password']));
        $fromName = $cfg['nombre_remitente'] ?: 'La Barbería del Barrio';

        // Detectar proveedor SMTP según el dominio del correo remitente
        $usarStartTls = false;
        if (str_contains($user, '@icloud.com') || str_contains($user, '@me.com')) {
            $remote = "tcp://smtp.mail.me.com:587";
            $usarStartTls = true;
        } elseif (str_contains($user, '@outlook.') || str_contains($user, '@hotmail.') || str_contains($user, '@live.')) {
            $remote = "tcp://smtp-mail.outlook.com:587";
            $usarStartTls = true;
        } else {
            // Por defecto Gmail SSL directo
            $remote = "ssl://smtp.gmail.com:465";
            $usarStartTls = false;
        }

        $context = stream_context_create([
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true
            ]
        ]);

        $fp = @stream_socket_client($remote, $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $context);
        if (!$fp) {
            $this->ultimoErrorSmtp = "No se pudo conectar al servidor SMTP ({$errstr}).";
            return false;
        }

        stream_set_timeout($fp, 10);

        $read = function() use ($fp) {
            $data = '';
            while ($str = fgets($fp, 515)) {
                $data .= $str;
                if (substr($str, 3, 1) === ' ') break;
            }
            return $data;
        };
        $write = function($cmd) use ($fp) {
            fwrite($fp, $cmd . "\r\n");
        };

        $read();
        $write("EHLO localhost");
        $read();

        if ($usarStartTls) {
            $write("STARTTLS");
            $tlsRes = $read();
            if (strpos($tlsRes, '220') === false) {
                $this->ultimoErrorSmtp = "El servidor no aceptó STARTTLS: " . trim($tlsRes);
                fclose($fp);
                return false;
            }
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                $this->ultimoErrorSmtp = "Error al activar cifrado TLS.";
                fclose($fp);
                return false;
            }
            $write("EHLO localhost");
            $read();
        }

        $write("AUTH LOGIN");
        $read();
        $write(base64_encode($user));
        $read();
        $write(base64_encode($pass));
        $authRes = $read();
        if (strpos($authRes, '235') === false) {
            $this->ultimoErrorSmtp = "Gmail/iCloud rechazó la contraseña normal. Google y Apple exigen usar una 'Contraseña de aplicación' de 16 letras (no la contraseña común de tu cuenta).";
            fclose($fp);
            return false;
        }

        $write("MAIL FROM:<{$user}>");
        $read();
        $write("RCPT TO:<{$para}>");
        $rcptRes = $read();
        if (strpos($rcptRes, '250') === false && strpos($rcptRes, '251') === false) {
            $this->ultimoErrorSmtp = "El servidor rechazó el destinatario {$para}: " . trim($rcptRes);
            fclose($fp);
            return false;
        }

        $write("DATA");
        $read();

        $subjectEncoded = "=?UTF-8?B?" . base64_encode($asunto) . "?=";
        $fromEncoded = "=?UTF-8?B?" . base64_encode($fromName) . "?=";

        $headers = "Date: " . date('r') . "\r\n"
                 . "From: {$fromEncoded} <{$user}>\r\n"
                 . "To: <{$para}>\r\n"
                 . "Subject: {$subjectEncoded}\r\n"
                 . "MIME-Version: 1.0\r\n"
                 . "Content-Type: text/plain; charset=UTF-8\r\n"
                 . "Content-Transfer-Encoding: 8bit\r\n\r\n";

        $write($headers . $cuerpo . "\r\n.");
        $dataRes = $read();
        $write("QUIT");
        fclose($fp);

        if (strpos($dataRes, '250') === false) {
            $this->ultimoErrorSmtp = "Error al enviar el cuerpo del correo: " . trim($dataRes);
            return false;
        }

        return true;
    }
}
