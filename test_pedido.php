<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$stmt = $db->getConnection()->query("SELECT id_usuario FROM usuarios LIMIT 1");
$uid = $stmt->fetchColumn();

$repo = new \Infrastructure\Persistence\TiendaRepository($db);
try {
    $res = $repo->createPedido($uid, [
        ['id_producto' => 2, 'cantidad' => 1]
    ]);
    print_r($res);
} catch (\Exception $e) {
    echo "ERROR: " . $e->getMessage();
}
