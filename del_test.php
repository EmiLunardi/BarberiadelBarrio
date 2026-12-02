<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$stmt = $db->getConnection()->prepare("DELETE FROM productos WHERE nombre = 'Pomada' AND categoria = 'Cuidado'");
$stmt->execute();
echo "Deleted test product";
