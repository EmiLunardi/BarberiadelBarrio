<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$stmt = $db->getConnection()->query("DESCRIBE pedidos");
print_r($stmt->fetchAll(PDO::FETCH_ASSOC));
