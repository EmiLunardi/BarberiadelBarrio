<?php
require __DIR__ . '/vendor/autoload.php';
$db = new \Infrastructure\Persistence\Database();
$repo = new \Infrastructure\Persistence\TiendaRepository($db);
print_r($repo->getProductos());
