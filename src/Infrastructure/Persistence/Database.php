<?php
namespace Infrastructure\Persistence;

use PDO;
use PDOException;

class Database {
    private string $host;
    private string $port;
    private string $db;
    private string $user;
    private string $pass;
    private string $charset = 'utf8mb4';
    private ?PDO $pdo = null;

    public function __construct() {
        $localConfig = [];
        $configPath = __DIR__ . '/../../../config.local.php';
        if (is_file($configPath)) {
            $loaded = require $configPath;
            if (is_array($loaded)) {
                $localConfig = $loaded;
            }
        }

        $get = function (string $key, string $default) use ($localConfig): string {
            if (array_key_exists($key, $localConfig) && $localConfig[$key] !== '') {
                return (string) $localConfig[$key];
            }
            $val = getenv($key);
            if ($val !== false && $val !== '') {
                return (string) $val;
            }
            if (!empty($_ENV[$key])) {
                return (string) $_ENV[$key];
            }
            if (!empty($_SERVER[$key])) {
                return (string) $_SERVER[$key];
            }
            return $default;
        };

        $this->host = $get('DB_HOST', '127.0.0.1');
        $this->port = $get('DB_PORT', '3306');
        $this->db   = $get('DB_NAME', 'barberia_del_barrio');
        $this->user = $get('DB_USER', 'root');
        $this->pass = $get('DB_PASS', '');
    }

    public function getConnection(): PDO {
        if ($this->pdo === null) {
            $dsn = "mysql:host={$this->host};port={$this->port};dbname={$this->db};charset={$this->charset}";
            $options = [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ];

            try {
                $this->pdo = new PDO($dsn, $this->user, $this->pass, $options);
            } catch (PDOException $e) {
                throw new PDOException($e->getMessage(), (int)$e->getCode());
            }
        }
        return $this->pdo;
    }
}
