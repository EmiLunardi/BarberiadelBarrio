<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$stmt = $db->getConnection()->query("SELECT id_producto, nombre, imagen_url FROM productos");
print_r($stmt->fetchAll(PDO::FETCH_ASSOC));
