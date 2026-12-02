<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$tiendaRepo = new \Infrastructure\Persistence\TiendaRepository($db);
try {
    $res = $tiendaRepo->addProducto("Pomada", "Cuidado", 500, 10, null);
    echo "Inserted? " . ($res ? "Yes" : "No");
} catch (\Exception $e) {
    echo "ERROR: " . $e->getMessage();
}
